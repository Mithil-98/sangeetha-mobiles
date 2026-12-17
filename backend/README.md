# Backend (FastAPI)

The API for the Sangeetha Mobiles portfolio project.

## Folder structure

```
backend/
├── app/
│   ├── main.py        Creates the FastAPI app and registers routes
│   ├── config.py      Settings read from .env
│   ├── auth.py        Who is signed in (session cookie)
│   ├── security.py    Password hashing, sign-in tokens, attempt limits
│   ├── pincodes.py    Which state a PIN code belongs to
│   ├── search.py      Search matching (words, no-space searches like "s25ultra")
│   ├── database.py    PostgreSQL connection (SQLAlchemy)
│   ├── models.py      Python classes mapped to the database tables
│   ├── schemas.py     Shape of the JSON sent and received, with validation
│   └── routers/       One file per group of endpoints (health, catalogue, orders, auth, account, search)
├── .env.example       Template for your private .env file
└── requirements.txt   Python packages
```

## First-time setup (Windows)

Run these from the `backend` folder:

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

`.venv` is a private Python environment for this project, so its packages
don't mix with other projects. We call `.venv\Scripts\python.exe` directly,
which avoids PowerShell's script-permission errors with `Activate.ps1`.

## Connect to the database

1. Create the API's read-only database user (once), from the project root:

   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\roles\001_create_api_role.sql
   ```

2. For checkout: create the order tables, then let the API user save
   orders (once each, in this order):

   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\migrations\002_create_orders_schema.sql
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\roles\002_grant_api_orders.sql
   ```

   The API user can add orders but cannot change or delete them.

3. For accounts: create the account tables, then let the API user create
   accounts and sign people in and out (once each, in this order):

   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\migrations\003_create_accounts_schema.sql
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\roles\003_grant_api_accounts.sql
   ```

   Passwords are stored only as Argon2id hashes, and sign-in tokens only as
   SHA-256 hashes.

4. Copy `backend/.env.example` to `backend/.env` and put that user's password
   in `DATABASE_URL`. `.env` is ignored by Git, so it stays on your computer.

## Run the API

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

`--reload` restarts the server automatically when you save a Python file.

- API health check: http://127.0.0.1:8000/api/health
- Database check: http://127.0.0.1:8000/api/health/db
- Interactive docs: http://127.0.0.1:8000/docs

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | API is running |
| GET | `/api/health/db` | API can reach the database |
| GET | `/api/products?category=smartphones` | Active products with on-sale variants |
| GET | `/api/products/{slug}` | One product, e.g. `apple-iphone-16` |
| GET | `/api/stores` | Active stores |
| GET | `/api/variants/{id}/stock` | Available quantity of a variant in each store |
| POST | `/api/orders` | Place an order, as a guest or signed in. Prices, stock and totals are checked on the server; replies 409 if the cart is out of date |
| POST | `/api/auth/register` | Create an account and sign in (sets an HttpOnly cookie) |
| POST | `/api/auth/login` | Sign in. 5 wrong passwords for one email pause it for 15 minutes |
| POST | `/api/auth/logout` | Sign out on this browser |
| GET | `/api/auth/me` | Who is signed in (`customer` is null if nobody) |
| GET | `/api/account/orders` | The signed-in customer's orders, newest first |
| GET | `/api/account/orders/{orderNumber}` | One of the signed-in customer's orders |
| GET | `/api/search/suggestions?q=gal` | Live search: matching products, brands and categories (empty `q` lists brands and categories). If nothing matches, tries a spelling correction ("samsng" → "Samsung") and returns it as `correctedQuery` |
| GET | `/api/search?q=pro` | Search results: full product details (with each variant's `available` units across active stores) for every matching phone, with the same spelling correction |
| GET | `/api/search/popular` | Real popular searches from the anonymous logs (empty until there are enough) |
| POST | `/api/search/click` | Logs which result was opened, anonymously (query, phone, position). Always 204 |
| GET | `/api/search/insights` | Dev only: summaries of the anonymous logs. 404 unless `SEARCH_DEV_TOOLS=true` |

**Smart search.** Both search endpoints understand everyday searches such as
"Samsung under ₹1,30,000", "256GB iPhone in stock", "cheapest black phone" or
"phones between 70k and 1 lakh" (`app/smart_query.py`). Prices can also be
written the way speech services write them ("1 lakh 30 thousand",
"rupees 80,000"), so voice search on the website works with the same rules. They return what was
understood as `understood` chips (each with `without`, the search minus that
part) and filter by the real brand, price, storage, colour and stock data.
Words about things the catalogue doesn't record (camera, battery, display,
RAM...) are never guessed at: the response carries a plain `note` instead,
e.g. "Camera ranking isn't available yet." When a price limit leaves nothing,
`priceHint` gives the lowest price that matches the rest of the search.

**Search v2** (needs migration `004_create_search_schema.sql` and the grant
file `database/roles/004_grant_api_search.sql`). `/api/search` also takes the
page's filters (`brand`, `storage`, `colour`, `price`, `stock`, `store`) and
`mode=strict|smart`, and adds: hybrid ranking in PostgreSQL (weighted text
search + trigram similarity, an exact SKU always first), live facet counts,
one-rule "constraint breaker" escapes with exact counts, Hinglish and spoken
searches ("sasta samsung", "eye phone two fifty six"), "upgrade from …",
"N phones under …" budget sets from real prices, instant answers (sample
text, labelled as a placeholder) and sample EMI / exchange prices (labelled
as fictional development samples). With `log=true` the search is logged
anonymously: no names, accounts or IP addresses. `xray=true` returns ranking
scores only when `SEARCH_DEV_TOOLS=true`.

**Tests.** `pip install -r requirements-dev.txt`, then `python -m pytest`
from the `backend` folder runs the golden search queries against your
database. Every test runs inside a transaction that is rolled back, so the
data is never changed.

**Store availability.** Every product variant now carries `inStockAt`: the ids
of the active stores holding at least one unit (from the inventory table).
Search understands store cities and area names ("iPhone in Hyderabad",
"Bangalore store", "at Sample Nagar") and keeps only variants in stock there.
Suggestions include `storeCities`. "Near me" isn't guessed: the site doesn't
know where the customer is, so the `note` asks for a city instead.

Requests that change something (POST) are refused with 403 when the browser
says they come from a website not listed in `CORS_ORIGINS`.

### On a real (HTTPS) website

Set `SESSION_COOKIE_SECURE=true` in `.env`, so the sign-in cookie is only
ever sent over HTTPS. It is off by default so sign-in works on
http://localhost during development.

The frontend's Vite dev server forwards `/api/...` to this API, so run both
(`npm run dev` in the project root and Uvicorn here) while developing.
