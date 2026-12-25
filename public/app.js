'use strict';
const $=s=>document.querySelector(s);
const editor=$('#editor'), form=$('#book-form'), list=$('#book-list'), notice=$('#notice');
const names={planned:'В планах',reading:'Читаю',finished:'Прочитано'};
const colors=['#39594c','#a25b47','#696f8b','#916a43','#577c78'];
let status='', genres=[], editing=null, request=0, timer;
async function api(url,options){
  const res=await fetch(url,options);
  if(res.status===204)return;
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Ошибка запроса');
  return data;
}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
function render(books){
  list.replaceChildren();
  if(!books.length){list.append(el('div','empty','Книг не найдено. Измените фильтры или добавьте книгу.'));return;}
  for(const book of books){
    const row=el('article','book');
    const cover=el('div','cover',book.title.slice(0,1).toUpperCase());cover.style.setProperty('--cover',colors[book.genre_id%colors.length]);cover.setAttribute('aria-hidden','true');
    const title=el('div');title.append(el('h3','',book.title),el('p','meta',book.author));
    const genre=el('div','genre meta',book.genre);
    const progress=el('div');progress.append(el('span','state '+book.status,names[book.status]));
    const bar=el('progress');bar.max=book.pages;bar.value=book.pages_read;bar.setAttribute('aria-label','Прогресс чтения');
    progress.append(bar,el('div','meta',book.pages_read+' / '+book.pages+' стр.'));
    const actions=el('div','actions');
    const edit=el('button','action','Изменить');edit.type='button';edit.addEventListener('click',()=>open(book));
    const del=el('button','action delete','Удалить');del.type='button';del.addEventListener('click',async()=>{
      if(!confirm('Удалить книгу «'+book.title+'»?'))return;
      del.disabled=true;
      try{await api('/api/books/'+book.id,{method:'DELETE'});await refresh('Книга удалена.');}catch(e){notice.textContent=e.message;del.disabled=false;}
    });
    actions.append(edit,del);row.append(cover,title,genre,progress,actions);list.append(row);
  }
}
async function refresh(message=''){
  const id=++request;
  const params=new URLSearchParams({q:$('#search').value,status,genre:$('#genre-filter').value});
  notice.textContent='Загрузка…';
  try{
    const [books,stats]=await Promise.all([api('/api/books?'+params),api('/api/stats')]);
    if(id!==request)return;
    for(const key of ['total','reading','finished','pages_read'])$('#'+key).textContent=stats[key].toLocaleString('ru-RU');
    render(books);notice.textContent=(message?message+' ':'')+'Найдено: '+books.length;
    $('#connection').textContent='База данных подключена';$('#connection').classList.add('online');
  }catch(e){if(id!==request)return;notice.textContent='Не удалось загрузить данные: '+e.message;$('#connection').textContent='Нет подключения';$('#connection').classList.remove('online');}
}
function syncPages(){
  const s=form.elements.status.value, p=Number(form.elements.pages.value)||0, r=form.elements.pages_read;
  r.max=String(p||100000);
  r.readOnly=s!=='reading';
  if(s==='planned')r.value='0';
  if(s==='finished')r.value=String(p);
  if(s==='reading'&&p>0&&Number(r.value)>=p)r.value=String(p-1);
}
function open(book){
  editing=book?.id??null;form.reset();$('#form-error').textContent='';
  $('#dialog-title').textContent=book?'Изменить книгу':'Добавить книгу';
  if(book)for(const k of ['title','author','genre_id','status','pages','pages_read'])form.elements[k].value=book[k];
  syncPages();editor.showModal();form.elements.title.focus();
}
form.elements.status.addEventListener('change',syncPages);form.elements.pages.addEventListener('input',syncPages);
$('#close').addEventListener('click',()=>editor.close());$('#cancel').addEventListener('click',()=>editor.close());
form.addEventListener('submit',async e=>{
  e.preventDefault();const button=$('#save');button.disabled=true;$('#form-error').textContent='';
  const body=Object.fromEntries(new FormData(form));for(const key of ['genre_id','pages','pages_read'])body[key]=Number(body[key]);
  try{await api('/api/books'+(editing?'/'+editing:''),{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});editor.close();await refresh(editing?'Изменения сохранены.':'Книга добавлена.');}
  catch(err){$('#form-error').textContent=err.message;}finally{button.disabled=false;}
});
$('#add').addEventListener('click',()=>open(null));
document.querySelectorAll('[data-status]').forEach(button=>button.addEventListener('click',()=>{
  status=button.dataset.status;document.querySelectorAll('[data-status]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));refresh();
}));
$('#search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>refresh(),180);});
$('#genre-filter').addEventListener('change',()=>refresh());
(async()=>{try{genres=await api('/api/genres');for(const g of genres){for(const select of [$('#genre-filter'),form.elements.genre_id]){const opt=el('option','',g.name);opt.value=g.id;select.append(opt);}}await refresh();}catch(e){notice.textContent='Не удалось подключиться к базе: '+e.message;$('#connection').textContent='Нет подключения';$('#add').disabled=true;}})();
