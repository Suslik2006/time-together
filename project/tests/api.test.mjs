import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleApi } from '../server/routes/plans.mjs';
import { openDatabase } from '../server/db/sqlite.mjs';

test('CRUD, persistent completion, validation, and deleted samples stay deleted',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'ryadom-test-'));
  const filename=path.join(directory,'plans.sqlite');
  let db=openDatabase(filename);
  const call=(method='GET',body,id)=>handleApi(new Request('https://ryadom.test/api/plans'+(id?`?id=${id}`:''),{method,...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json',Origin:'https://ryadom.test'}}:{})}),db);
  try {
    let r=await call();assert.equal(r.status,200);assert.equal((await r.json()).plans.length,0);
    r=await call();assert.equal((await r.json()).plans.length,0,'initialization is idempotent');
    for (const category of ['games','movies','books','places']) {
      r=await call('POST',{title:`Новый план ${category}`,category,note:'Наша заметка'});assert.equal(r.status,201);
      const {plan}=await r.json();assert.equal(plan.done,false);
      assert.equal((await call('PATCH',{id:plan.id,done:true})).status,200);
      assert.equal((await call('PATCH',{id:plan.id,title:'  Новое название  ',note:'  Первая строка\nВторая строка  '})).status,200);
      db.close();db=openDatabase(filename);
      r=await call();const saved=(await r.json()).plans.find(p=>p.id===plan.id);
      assert.equal(saved.done,true,'editing preserves completion after reopening DB');
      assert.equal(saved.title,'Новое название');assert.equal(saved.note,'Первая строка\nВторая строка');
      assert.equal(saved.category,category);assert.equal(saved.createdAt,plan.createdAt);
      for (const invalid of [{title:''},{title:'  '},{title:'x'.repeat(101)},{title:null},{note:'x'.repeat(501)},{note:42},{}, {done:'yes',title:'Не сохранять'}]) {
        assert.equal((await call('PATCH',{id:plan.id,...invalid})).status,400);
      }
      assert.equal((await (await call()).json()).plans.find(p=>p.id===plan.id).title,'Новое название','invalid edits leave the record unchanged');
      assert.equal((await call('PATCH',{id:plan.id,note:''})).status,200);
      assert.equal((await (await call()).json()).plans.find(p=>p.id===plan.id).note,'');
      assert.equal((await call('PATCH',{id:plan.id,done:false})).status,200);
      assert.equal((await call('DELETE',null,plan.id)).status,200);
    }
    assert.equal((await call('POST',{title:'  ',category:'books'})).status,400);
    assert.equal((await call('POST',{title:'Тест',category:'unknown'})).status,400);
    assert.equal((await call('POST',{title:'Тест',category:'books',image:'javascript:alert(1)'})).status,400);
    assert.equal((await call('PATCH',{id:'missing',done:true})).status,404);
    assert.equal((await call('PATCH',{id:'missing',title:'Удалённый план'})).status,404);
    assert.equal((await call('PATCH',{id:'missing',done:'yes'})).status,400);
    assert.equal((await handleApi(new Request('https://ryadom.test/api/plans',{method:'POST',headers:{Origin:'https://foreign.test'},body:'{}'}),db)).status,403);
    assert.equal((await handleApi(new Request('https://ryadom.test/api/plans',{method:'POST',body:'null'}),db)).status,400);
    r=await call();for(const p of (await r.json()).plans)await call('DELETE',null,p.id);
    r=await call();assert.deepEqual((await r.json()).plans,[],'deleting all records does not reseed examples');
  } finally {db.close();await rm(directory,{recursive:true,force:true});}
});

test('place coordinates persist, validate, and survive completion changes',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'ryadom-location-'));
  const filename=path.join(directory,'plans.sqlite');
  let db=openDatabase(filename);
  const call=(method='GET',body)=>handleApi(new Request('https://ryadom.test/api/plans',{method,...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{})}),db);
  try{
    const location={lat:56.010563,lng:92.852572,label:'  Вход со стороны набережной  '};
    const response=await call('POST',{title:'Прогулка у реки',category:'places',location});
    assert.equal(response.status,201);
    const {plan}=await response.json();
    assert.deepEqual(plan.location,{...location,label:location.label.trim()});
    await call('PATCH',{id:plan.id,done:true});
    db.close();db=openDatabase(filename);
    const saved=(await (await call()).json()).plans.find(p=>p.id===plan.id);
    assert.equal(saved.done,true);assert.deepEqual(saved.location,plan.location);
    assert.equal((await call('POST',{title:'Нулевые координаты',category:'places',location:{lat:0,lng:0}})).status,201);
    assert.equal((await call('POST',{title:'Место без точки',category:'places'})).status,201);
    for(const invalid of [{lat:91,lng:0},{lat:0,lng:-181},{lat:'56',lng:92},{lat:null,lng:92},{lat:56},{lat:0,lng:0,label:42},{lat:0,lng:0,label:'x'.repeat(201)},[]]){
      assert.equal((await call('POST',{title:'Неверная точка',category:'places',location:invalid})).status,400);
    }
    assert.equal((await call('POST',{title:'Книга',category:'books',location:{lat:0,lng:0}})).status,400);
  }finally{db.close();await rm(directory,{recursive:true,force:true});}
});

test('upgrading an existing database preserves plans and adds optional locations',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'ryadom-migration-'));
  const filename=path.join(directory,'plans.sqlite');
  const oldDatabase=new DatabaseSync(filename);
  oldDatabase.exec(readFileSync(new URL('../drizzle/0000_plans.sql',import.meta.url),'utf8'));
  oldDatabase.exec("PRAGMA user_version=1; INSERT INTO settings VALUES ('initialized','1'); INSERT INTO plans VALUES ('existing','Наш старый план','places','Наша заметка','',1,1,1);");
  oldDatabase.close();
  let db=openDatabase(filename);
  try{
    const response=await handleApi(new Request('https://ryadom.test/api/plans'),db);
    const {plans}=await response.json();
    assert.equal(plans.length,1);assert.equal(plans[0].title,'Наш старый план');assert.equal(plans[0].done,true);assert.equal(plans[0].location,null);assert.equal(plans[0].author,'');
    db.close();db=openDatabase(filename);
    assert.equal((await (await handleApi(new Request('https://ryadom.test/api/plans'),db)).json()).plans.length,1);
  }finally{db.close();await rm(directory,{recursive:true,force:true});}
});

test('book authors, edition references, and cover URLs persist after restarting SQLite', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ryadom-authors-'));
  const filename = path.join(directory, 'plans.sqlite');
  let db = openDatabase(filename);
  const call = (method, body) => handleApi(new Request('https://ryadom.test/api/plans', { method, ...(body ? { body: JSON.stringify(body) } : {}) }), db);
  try {
    const body = { title: 'Маленький принц', category: 'books', author: 'Antoine de Saint-Exupéry', image: 'https://covers.openlibrary.org/b/id/12525191-L.jpg?default=false', reference: { source: 'openlibrary', id: 'OL36631910M' } };
    const response = await call('POST', body); assert.equal(response.status, 201);
    const { plan } = await response.json(); await call('PATCH', { id: plan.id, done: true });
    db.close(); db = openDatabase(filename);
    const saved = (await (await call('GET')).json()).plans[0];
    assert.equal(saved.author, body.author); assert.equal(saved.image, body.image); assert.deepEqual(saved.reference, body.reference); assert.equal(saved.done, true);
    assert.equal((await call('POST', { ...body, author: 'x'.repeat(301) })).status, 400);
    assert.equal((await call('POST', { ...body, author: ['Wrong type'] })).status, 400);
  } finally { db.close(); await rm(directory, { recursive: true, force: true }); }
});

test('selected external references survive a database restart and mismatched sources are rejected', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ryadom-sources-'));
  const filename = path.join(directory, 'plans.sqlite');
  let db = openDatabase(filename);
  const post = body => handleApi(new Request('https://ryadom.test/api/plans', { method: 'POST', body: JSON.stringify(body) }), db);
  try {
    const reference = { source: 'steam', id: '1426210' };
    const response = await post({ title: 'It Takes Two', category: 'games', reference });
    assert.equal(response.status, 201);
    db.close(); db = openDatabase(filename);
    const { plans } = await (await handleApi(new Request('https://ryadom.test/api/plans'), db)).json();
    assert.deepEqual(plans[0].reference, reference);
    assert.equal((await post({ title: 'Wrong source', category: 'movies', reference })).status, 400);
    assert.equal((await post({ title: 'Wrong ID', category: 'games', reference: { source: 'steam', id: 'javascript:alert(1)' } })).status, 400);
  } finally { db.close(); await rm(directory, { recursive: true, force: true }); }
});
