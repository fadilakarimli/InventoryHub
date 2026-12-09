const el = id => document.getElementById(id);
let page = 1;
let request = 0;
let timer;
let editing;
let active;

async function api(path, options) {
  const response = await fetch('/api/products' + path, options);
  if (response.status === 204) return;
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message || 'Request failed.');
  return body;
}

function openEditor(product) {
  editing = product?.id;
  el('title').textContent = product ? 'Edit product' : 'Add product';
  el('name').value = product?.name ?? '';
  el('sku').value = product?.sku ?? '';
  el('qty').value = product?.quantity ?? 0;
  el('problem').textContent = '';
  el('editor').showModal();
}

function action(label, product, handler) {
  const button = document.createElement('button');
  button.textContent = label;
  button.setAttribute('aria-label', label + ' ' + product.name);
  button.className = 'row-action';
  button.onclick = () => handler(product, button);
  return button;
}

async function deleteProduct(product, button) {
  if (!confirm('Delete ' + product.name + ' from inventory?')) return;
  button.disabled = true;
  try {
    await api('/' + product.id, {method:'DELETE'});
    await refresh();
  } catch (err) {
    el('notice').textContent = err.message;
    button.disabled = false;
  }
}

function row(product) {
  const tr = document.createElement('tr');
  for (const value of [product.name, product.sku, product.quantity])
    tr.insertCell().textContent = value;
  const badge = document.createElement('span');
  const empty = product.quantity === 0;
  const low = product.quantity <= 5;
  badge.textContent = empty ? 'Out of stock' : low ? 'Low stock' : 'In stock';
  badge.className = 'badge ' + (empty ? 'empty' : low ? 'low' : '');
  tr.insertCell().append(badge);
  tr.insertCell().append(action('Edit',product,openEditor), action('Delete',product,deleteProduct));
  return tr;
}

async function refresh() {
  const current = ++request;
  active?.abort();
  active = new AbortController();
  el('prev').disabled = el('next').disabled = true;
  el('notice').textContent = 'Loading inventory…';
  try {
    const query = new URLSearchParams({page, q:el('search').value});
    const {data, meta} = await api('?' + query, {signal:active.signal});
    if (request !== current) return;
    const pages = Math.max(1,Math.ceil(meta.total / meta.pageSize));
    if (page > pages) { page = pages; return refresh(); }
    el('rows').replaceChildren(...data.map(row));
    el('notice').textContent = data.length ? '' : 'No products found.';
    el('summary').textContent = meta.total + ' products · Page ' + page + ' of ' + pages;
    el('prev').disabled = page === 1;
    el('next').disabled = page === pages;
  } catch (err) {
    if (request !== current || err.name === 'AbortError') return;
    el('rows').replaceChildren();
    el('summary').textContent = '';
    el('notice').textContent = 'Could not load inventory. ' + err.message;
  }
}

el('search').oninput = () => {
  clearTimeout(timer);
  request++;
  active?.abort();
  page = 1;
  timer = setTimeout(refresh,250);
};
el('prev').onclick = () => { page--; refresh(); };
el('next').onclick = () => { page++; refresh(); };
el('add').onclick = () => openEditor();
el('cancel').onclick = () => el('editor').close();
el('form').onsubmit = async event => {
  event.preventDefault();
  el('save').disabled = el('cancel').disabled = true;
  try {
    await api(editing ? '/' + editing : '', {
      method:editing ? 'PUT' : 'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:el('name').value, sku:el('sku').value, quantity:Number(el('qty').value)})
    });
    if (!editing) { page = 1; el('search').value = ''; }
    el('editor').close();
    await refresh();
  } catch (err) { el('problem').textContent = err.message; }
  finally { el('save').disabled = el('cancel').disabled = false; }
};
el('editor').oncancel = event => { if (el('save').disabled) event.preventDefault(); };
refresh();
