import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inventoryServer } from '../server.js';

async function start(t, file = ':memory:') {
  const server = inventoryServer(file);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const close = () => new Promise(resolve => server.close(resolve));
  t.after(() => server.listening && close());
  const base = 'http://127.0.0.1:' + server.address().port;
  return {base, close, call:(path='',options) => fetch(base+'/api/products'+path,options)};
}
const product = {name:'Travel mug',sku:'mg-010',quantity:7};
function send(method, body) {
  return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
}

test('UI assets and create, read, update, delete over HTTP', async t => {
  const {base,call} = await start(t);
  for (const asset of ['/','/app.js','/style.css']) assert.equal((await fetch(base+asset)).status,200);
  const created = await call('',send('POST',product));
  assert.equal(created.status,201);
  const {data} = await created.json();
  assert.equal(data.sku,'MG-010');
  const path = '/' + data.id;
  assert.deepEqual((await (await call(path)).json()).data,data);
  const edited = await call(path,send('PUT',{...product,quantity:0}));
  assert.equal((await edited.json()).data.quantity,0);
  assert.equal((await call(path,{method:'DELETE'})).status,204);
  assert.equal((await call(path)).status,404);
});

test('validation and integration errors have a consistent JSON message', async t => {
  const {call} = await start(t);
  await call('',send('POST',product));
  for (const [path,options,status] of [
    ['',send('POST',product),409], ['',send('POST',{...product,quantity:-1}),422],
    ['',{...send('POST',product),body:'{'},400], ['',{method:'POST',body:'{}'},415],
    ['?page=0',{},400], ['',{method:'PATCH'},405]
  ]) {
    const res = await call(path,options);
    assert.equal(res.status,status);
    assert.equal(typeof (await res.json()).error.message,'string');
  }
});

test('search filters before pagination and pages do not overlap', async t => {
  const {call} = await start(t);
  for (let i=0;i<23;i++)
    assert.equal((await call('',send('POST',{...product,sku:'test-'+i}))).status,201);
  const first = await (await call('?q=TEST-')).json();
  const next = await (await call('?q=TEST-&page=2')).json();
  assert.deepEqual(first.meta,{page:1,pageSize:20,total:23});
  assert.equal(first.data.length,20);
  assert.equal(next.data.length,3);
  assert.equal(new Set([...first.data,...next.data].map(p=>p.id)).size,23);
});

test('saved products survive a server restart', async t => {
  const dir = mkdtempSync(join(tmpdir(),'inventoryhub-'));
  const file = join(dir,'test.sqlite');
  try {
    const first = await start(t,file);
    await first.call('',send('POST',product));
    await first.close();
    const second = await start(t,file);
    try {
      const {data} = await (await second.call('?q=mg-010')).json();
      assert.equal(data[0].name,product.name);
    } finally { await second.close(); }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
