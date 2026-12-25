'use strict';
const express = require('express');
const path = require('node:path');
const { pool, migrate } = require('./db');
const app = express();
app.disable('x-powered-by');
app.use(express.json({limit:'16kb'}));
const statuses = ['planned','reading','finished'];
const projection = 'b.id, b.title, b.author, b.genre_id, g.name AS genre, b.status, b.pages, b.pages_read';
const select = 'SELECT ' + projection + ' FROM books b JOIN genres g ON g.id = b.genre_id';
const validId = n => Number.isInteger(n) && n > 0 && n <= 2147483647;
function validate(input) {
  const b = input || {};
  const title = typeof b.title === 'string' ? b.title.trim() : '';
  const author = typeof b.author === 'string' ? b.author.trim() : '';
  if (!title || title.length > 200 || !author || author.length > 150) return 'Укажите название и автора (до 200 и 150 символов).';
  if (!validId(b.genre_id) || !statuses.includes(b.status)) return 'Выберите жанр и статус.';
  if (!Number.isInteger(b.pages) || b.pages < 1 || b.pages > 100000) return 'Количество страниц: от 1 до 100000.';
  if (!Number.isInteger(b.pages_read) || b.pages_read < 0 || b.pages_read > b.pages) return 'Проверьте количество прочитанных страниц.';
  if ((b.status === 'planned' && b.pages_read !== 0) ||
      (b.status === 'finished' && b.pages_read !== b.pages) ||
      (b.status === 'reading' && b.pages_read === b.pages)) return 'Прогресс должен соответствовать статусу.';
  return null;
}
const fields = b => [b.title.trim(), b.author.trim(), b.genre_id, b.status, b.pages, b.pages_read];
app.get('/api/health', async (req,res) => {
  await pool.query('SELECT 1');
  res.json({status:'ok'});
});
app.get('/api/genres', async (req,res) => {
  res.json((await pool.query('SELECT id,name FROM genres ORDER BY name')).rows);
});
app.get('/api/books', async (req,res) => {
  const q = String(req.query.q || '').trim().slice(0,200);
  const status = String(req.query.status || '');
  const genre = String(req.query.genre || '');
  const params = [], where = [];
  if (status) {
    if (!statuses.includes(status)) return res.status(400).json({error:'Некорректный статус.'});
    params.push(status); where.push('b.status = $'+params.length);
  }
  if (genre) {
    if (!validId(Number(genre))) return res.status(400).json({error:'Некорректный жанр.'});
    params.push(Number(genre)); where.push('b.genre_id = $'+params.length);
  }
  if (q) {
    params.push(q); where.push("strpos(lower(b.title || ' ' || b.author), lower($"+params.length+")) > 0");
  }
  const sql = select + (where.length ? ' WHERE '+where.join(' AND ') : '') + ' ORDER BY b.created_at DESC, b.id DESC';
  res.json((await pool.query(sql,params)).rows);
});
app.get('/api/stats', async (req,res) => {
  const {rows} = await pool.query(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE status='reading')::int AS reading,
    count(*) FILTER (WHERE status='finished')::int AS finished,
    count(*) FILTER (WHERE status='planned')::int AS planned,
    coalesce(sum(pages_read),0)::text AS pages_read FROM books`);
  res.json({...rows[0],pages_read:Number(rows[0].pages_read)});
});
app.post('/api/books', async (req,res) => {
  const error = validate(req.body);
  if (error) return res.status(400).json({error});
  const result = await pool.query(`WITH inserted AS (
    INSERT INTO books(title,author,genre_id,status,pages,pages_read)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING *)
    SELECT ${projection} FROM inserted b JOIN genres g ON g.id=b.genre_id`,fields(req.body));
  res.status(201).json(result.rows[0]);
});
app.put('/api/books/:id', async (req,res) => {
  const id = Number(req.params.id), error = validate(req.body);
  if (!validId(id)) return res.status(400).json({error:'Некорректный ID.'});
  if (error) return res.status(400).json({error});
  const result = await pool.query(`WITH updated AS (
    UPDATE books SET title=$1,author=$2,genre_id=$3,status=$4,pages=$5,pages_read=$6
    WHERE id=$7 RETURNING *)
    SELECT ${projection} FROM updated b JOIN genres g ON g.id=b.genre_id`,[...fields(req.body),id]);
  if (!result.rowCount) return res.status(404).json({error:'Книга не найдена.'});
  res.json(result.rows[0]);
});
app.delete('/api/books/:id', async (req,res) => {
  const id = Number(req.params.id);
  if (!validId(id)) return res.status(400).json({error:'Некорректный ID.'});
  if (!(await pool.query('DELETE FROM books WHERE id=$1',[id])).rowCount)
    return res.status(404).json({error:'Книга не найдена.'});
  res.sendStatus(204);
});
app.use('/api', (req,res)=>res.status(404).json({error:'Маршрут не найден.'}));
app.use(express.static(path.join(__dirname,'public')));
app.use((err,req,res,next)=>{
  if (err.type === 'entity.parse.failed') return res.status(400).json({error:'Некорректный JSON.'});
  if (err.status === 413) return res.status(413).json({error:'Слишком большой запрос.'});
  if (err.code === '23503') return res.status(400).json({error:'Жанр не существует.'});
  if (err.code === '23514') return res.status(400).json({error:'Недопустимые данные.'});
  console.error(err);
  res.status(500).json({error:'Ошибка сервера. Попробуйте ещё раз.'});
});
if (require.main === module) {
  migrate().then(()=>{
    const server=app.listen(Number(process.env.PORT || 3007),process.env.HOST || '127.0.0.1',()=>console.log('Переплёт: http://localhost:'+ (process.env.PORT || 3007)));
    const stop=()=>server.close(()=>pool.end().then(()=>process.exit(0)));
    process.once('SIGINT',stop); process.once('SIGTERM',stop);
  }).catch(async err=>{console.error(err);await pool.end();process.exitCode=1;});
}
module.exports={app};
