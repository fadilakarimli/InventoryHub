# InventoryHub

A local full-stack inventory manager. Add a product, edit its quantity, search by name or SKU, and delete discontinued items. The catalog flags zero stock and low stock (1–5 units).

## Run locally

Install Node.js 24 or newer. From the folder containing `package.json`, run:

```sh
npm start
```

Open http://127.0.0.1:3000. Four sample products appear on the first launch. Edits persist in `data/inventory.sqlite`. The project uses built-in Node modules and requires no dependency installation. GitHub hosts the source code. Run the server locally to use the application.

## Verify

```sh
npm test
```

The suite uses temporary databases and real HTTP requests. It checks CRUD operations, error responses, filtered pagination, static asset delivery and persistence after restarting the server.

## Front-end and back-end integration

The browser loads HTML, CSS and JavaScript from the same Node server that exposes the API. Relative fetch URLs work on the default port and on a custom `PORT`. The product form converts the quantity to a number before encoding JSON. The shared fetch helper reads errors from the API and handles an empty 204 response before attempting JSON parsing.

| Method | Route | Result |
| --- | --- | --- |
| GET | /api/products?q=mug&page=1 | Filtered list and pagination metadata |
| GET | /api/products/5 | One product |
| POST | /api/products | Create a product (201) |
| PUT | /api/products/5 | Replace product fields (200) |
| DELETE | /api/products/5 | Delete a product (204) |

For POST and PUT send `Content-Type: application/json` and a body such as:

```json
{"name":"Travel mug","sku":"MG-010","quantity":7}
```

Example filtered response after creation:

```json
{"data":[{"id":5,"name":"Travel mug","sku":"MG-010","quantity":7}],"meta":{"page":1,"pageSize":20,"total":1}}
```

Single-product responses wrap the product in `data`. Sending the same SKU again returns HTTP 409 with:

```json
{"error":{"message":"This SKU already exists."}}
```

## Performance

The browser waits 250 ms after typing before searching. It cancels superseded requests and checks request order before updating the table. SQLite filters before pagination and returns at most 20 rows per response. The server reuses prepared statements and reads static assets once at startup. Substring search still scans the catalog, so pagination bounds the response size rather than the search cost.

