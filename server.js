import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']]
].map(([path, [name, type]]) => [path, { type, body: readFileSync(new URL('./public/' + name, import.meta.url)) }]));

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function productInput(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') reject(415, 'Send application/json.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) reject(413, 'Product data is too large.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString()); }
  catch { reject(400, 'Malformed JSON.'); }
  if (!value || typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 80)
    reject(422, 'Enter a product name of 1 to 80 characters.');
  const sku = typeof value.sku === 'string' ? value.sku.trim().toUpperCase() : '';
  if (!/^[A-Z0-9-]{1,24}$/.test(sku)) reject(422, 'SKU allows up to 24 letters, digits or hyphens.');
  if (!Number.isInteger(value.quantity) || value.quantity < 0 || value.quantity > 999999)
    reject(422, 'Quantity must be a whole number from 0 to 999999.');
  return [value.name.trim(), sku, value.quantity];
}

export function inventoryServer(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE, quantity INTEGER NOT NULL
  )`);
  if (!db.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get('inventory_version')) {
    db.exec(`BEGIN;
      INSERT INTO products(name,sku,quantity) VALUES
      ('Notebook, dotted','ST-001',42),('Desk lamp','LT-012',4),
      ('Cable organizer','AC-018',0),('Laptop stand','OF-024',16);
      CREATE TABLE inventory_version(version INTEGER);
      INSERT INTO inventory_version VALUES (1); COMMIT;`);
  }
  const where = ' WHERE instr(lower(name),lower(?)) > 0 OR instr(lower(sku),lower(?)) > 0';
  const list = db.prepare('SELECT * FROM products' + where + ' ORDER BY id DESC LIMIT 20 OFFSET ?');
  const count = db.prepare('SELECT count(*) AS total FROM products' + where);
  const lookup = db.prepare('SELECT * FROM products WHERE id=?');
  const insert = db.prepare('INSERT INTO products(name,sku,quantity) VALUES(?,?,?) RETURNING *');
  const update = db.prepare('UPDATE products SET name=?,sku=?,quantity=? WHERE id=? RETURNING *');
  const remove = db.prepare('DELETE FROM products WHERE id=?');
  const server = createServer(async (req, res) => {
    function json(status, body) {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    }
    try {
      const url = new URL(req.url, 'http://localhost');
      const asset = files.get(url.pathname);
      if (asset && req.method === 'GET') {
        res.writeHead(200, {'Content-Type':asset.type + '; charset=utf-8'});
        return res.end(asset.body);
      }
      const route = /^\/api\/products(?:\/([1-9]\d*))?$/.exec(url.pathname);
      if (!route) reject(404, 'Route not found.');
      const id = route[1] && Number(route[1]);
      if (!id && req.method === 'GET') {
        const page = Number(url.searchParams.get('page') ?? '1');
        if (!Number.isInteger(page) || page < 1 || page > 1000000) reject(400, 'Invalid page.');
        const q = (url.searchParams.get('q') ?? '').trim();
        return json(200, {data:list.all(q,q,(page-1)*20), meta:{page,pageSize:20,...count.get(q,q)}});
      }
      if (!id && req.method === 'POST') {
        const data = insert.get(...await productInput(req));
        res.setHeader('Location','/api/products/' + data.id);
        return json(201,{data});
      }
      if (id && !lookup.get(id)) reject(404, 'Product no longer exists.');
      if (id && req.method === 'GET') return json(200,{data:lookup.get(id)});
      if (id && req.method === 'PUT') {
        const data = update.get(...await productInput(req),id);
        if (!data) reject(404, 'Product no longer exists.');
        return json(200,{data});
      }
      if (id && req.method === 'DELETE') {
        remove.run(id);
        res.writeHead(204);
        return res.end();
      }
      res.setHeader('Allow', id ? 'GET, PUT, DELETE' : 'GET, POST');
      reject(405, 'Unsupported method.');
    } catch (err) {
      if (err.errcode === 2067) return json(409,{error:{message:'This SKU already exists.'}});
      if (!err.status) console.error(err);
      json(err.status ?? 500,{error:{message:err.status ? err.message : 'Unexpected server error.'}});
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = new URL('./data/', import.meta.url);
  mkdirSync(dir, {recursive:true});
  const server = inventoryServer(fileURLToPath(new URL('inventory.sqlite',dir)));
  server.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () =>
    console.log('InventoryHub running at http://127.0.0.1:' + server.address().port));
}
