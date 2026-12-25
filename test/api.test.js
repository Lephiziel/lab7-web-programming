const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const {app}=require('../server');
const {migrate,pool}=require('../db');
let server,base,created;
before(async()=>{
  await migrate();await migrate();
  await new Promise(r=>{server=app.listen(0,'127.0.0.1',r);});
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(created)await pool.query('DELETE FROM books WHERE id=$1',[created]);if(server)await new Promise(r=>server.close(r));await pool.end();});
async function call(path,method='GET',body,status=200){
  const res=await fetch(base+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  assert.equal(res.status,status,method+' '+path);
  return status===204?undefined:res.json();
}
test('migrations are applied once; frontend is served',async()=>{
  const {rows}=await pool.query('SELECT version FROM schema_migrations ORDER BY version');assert.deepEqual(rows.map(x=>x.version),['001_schema.sql','002_seed.sql']);
  const res=await fetch(base+'/');assert.equal(res.status,200);assert.match(await res.text(),/Переплёт/);
  assert.equal((await call('/api/health')).status,'ok');
});
test('catalog, search and stats come from DB',async()=>{
  const genres=await call('/api/genres');assert.ok(genres.length>=5);
  const books=await call('/api/books');assert.ok(books.every(b=>b.genre));
  const stats=await call('/api/stats');assert.equal(stats.total,books.length);
  assert.ok((await call('/api/books?status=finished')).every(b=>b.status==='finished'));
  assert.ok((await call('/api/books?genre='+genres[0].id)).every(b=>b.genre_id===genres[0].id));
});
test('create, update, reload from database and delete a book',async()=>{
  const genre=(await call('/api/genres'))[0].id;
  const data={title:'Проверочная книга '+Date.now(),author:'Тест',genre_id:genre,status:'reading',pages:150,pages_read:20};
  const book=await call('/api/books','POST',data,201);created=book.id;
  const rows=await call('/api/books?q='+encodeURIComponent(data.title));assert.equal(rows.length,1);assert.equal(rows[0].id,created);
  const updated=await call('/api/books/'+created,'PUT',{...data,status:'finished',pages_read:150});assert.equal(updated.status,'finished');
  const db=await pool.query('SELECT pages_read,status FROM books WHERE id=$1',[created]);assert.equal(db.rows[0].pages_read,150);assert.equal(db.rows[0].status,'finished');
  await call('/api/books/'+created,'DELETE',undefined,204);assert.equal((await call('/api/books?q='+encodeURIComponent(data.title))).length,0);created=null;
});
test('invalid input and missing resources',async()=>{
  await call('/api/books','POST',{title:''},400);
  const genre=(await call('/api/genres'))[0].id;
  await call('/api/books','POST',{title:'Тест',author:'Тест',genre_id:genre,status:'finished',pages:20,pages_read:1},400);
  await call('/api/books','POST',{title:'Тест',author:'Тест',genre_id:2147483647,status:'planned',pages:20,pages_read:0},400);
  await call('/api/books?status=bad','GET',undefined,400);
  await call('/api/books/2147483647','DELETE',undefined,404);
});
