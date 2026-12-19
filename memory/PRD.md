# Tableside — PRD

## Original problem statement
Build a fully functional multi-restaurant restaurant service-request SaaS platform (not a prototype): an owner/master admin console to manage many restaurants (menus, branding, credentials, settings), a customer menu for food and service requests per table, and a restaurant staff Order Desk that receives, manages and completes orders in real time. No payment processing. Later direction from the user: simple, practical, light design (optional dark mode); no iPad system; staff-controlled Restaurant ID + table selection on the menu.

## Architecture
- React frontend (/app/frontend), FastAPI backend (/app/backend/server.py), MongoDB.
- Realtime via WebSocket /api/ws (request.*, menu.updated, waiters.updated, tables.presence).
- Roles: admin (owner), restaurant (menu + Order Desk). Device/iPad role removed.

## Implemented (dated)
- Earlier: owner console (restaurants, CAD default, ID/password copy, categories, photos, PIN-protected delete, settings), menu with Table Order cart, Request receipt, Waiting panel, sold out, vegan leaf, Kids kind, glass buttons, Order Desk (receipt cards, waiters/Tables tab, sold-out + mark all available, light/dark).
- 2026-12-11: iPad system removed again after rollback (pages, pairing, admin device endpoints, wording). Owner detail tab is now "Tables" (manage table numbers only). Tested (iteration_13).
- 2026-12-11: Menu tab order Food, Drinks, Kids, Other; Kids tab = dishes from Kids-kind categories only.
- 2026-12-11: Table presence: menu screen reports its table over the websocket; Order Desk Tables tab shows "Table screens" with Active/Inactive per table, live. Tested (iteration_13).
- 2026-12-11: Order Desk cards have a "Pending" button (status in_progress, label Pending, blue) next to Delivered; card stays in place in Waiting.
- 2026-12-11: Order Desk status tabs are now Waiting / Pending / Delivered (Cancelled tab removed). Pending orders show in both Waiting and Pending. Tapping Pending again undoes it (back to Waiting).
- 2026-12-11: Order Desk "Order history" button (next to sun/moon and Sign out) opens the last 30 days of requests grouped by day with totals (GET /api/staff/history). Requests auto-delete after 45 days via a MongoDB TTL index on expires_at (backfilled at startup). Maison Demo has 70 made-up past orders (demo_history: true). Tested (iteration_16).
- 2026-12-11: Order history calendar: pick one or several days; only days that have orders are selectable (others greyed). Summary and list follow the picked days; "Show all" clears.
- 2026-12-11: History day headers read "· N orders". Owner console: Mark inactive / Mark active toggle (with confirm) on restaurant header and Account card; inactive restaurants are signed out immediately (desk + menu), can't log in, and come back intact when reactivated. Tested (iteration_17).
- 2026-12-11: Order Desk Tables view: "Table screens" (active/inactive) moved to a right-side panel as a wrapping grid on large screens; on phones it stays a swipeable strip above the waiters.
- 2026-12-11: Menu "Off" button (table bar). Off screen shows only "Activate" + Sign out (glass pill border); table shows Inactive on the desk while off; state survives reload (localStorage menu_off). Turn off moved to the footer beside Sign out and requires the Restaurant ID; Activate needs no PIN.
- 2026-12-11: Dishes priced 0.00 show "Free" (menu, cart lines, waiting, receipts, staff menu, owner menu) via price() helper in lib/api.js; totals unchanged.
- 2026-12-11: Owner can edit restaurant ID number (4–12 digits, unique) and set a password (min 10) in Profile & account → Sign-in details (PUT /api/admin/restaurants/{rid}/credentials; password change signs staff out). Dark-mode menu: removed white glow in the top-left corner.
- 2026-12-11: ID number rule tightened to 6–12 digits; live "already used" check (GET /api/admin/restaurants/{rid}/code-available) disables Save.
- 2026-12-11: ID number must be exactly 6 digits. "Random" button fills an unused ID (GET /api/admin/restaurants/{rid}/random-code). Save sign-in details and Generate random password both ask to confirm (ConfirmDialog).
- 2026-12-11: Removed "Menu and prices are managed by your platform provider" from the menu. Request waiter button is dark green glass (.glass-green) in light and dark mode.
- 2026-12-11: All Restaurant ID inputs (restaurant sign-in, menu sign-out/turn-off, change-table unlock, delete-restaurant confirm, owner ID editor) accept digits only, max 6. Passwords unrestricted.
- 2026-12-11: "Restaurant dashboard" renamed "Restaurant Menu". Removed orange "T" badge beside Tableside. Accent colour changed from orange to light green (#4caf6e, hover #3d9a5d) for all accent buttons/labels.
- 2026-12-11: Menu dishes without a photo use a compact card (name/description/price left, add button right) and no longer stretch to the height of a photo card in the same row (grid items-start).
- 2026-12-11: Waiter table picker hides tables already assigned to another waiter; a waiter's own tables still show while editing so they can be released.
- 2026-12-11: Waiter table chips restyled: selected = solid dark chip (light mode) / near-white chip (dark mode), no double ring, no edge clipping; mobile editor puts name on its own row with buttons below; Save only enables when the table set really changes. Tested iteration_18/19.
- 2026-12-11: Landing card "Order Desk" → "Dashboard"; restaurant page links "Restaurant Menu Login" + new "Dashboard Login". Password-free "Enter without password" removed entirely (frontend button + backend /api/auth/quick/* endpoints). Login pages have a "Go back" button.
- 2026-12-11: "Go back" undoes an accidental sign-out: sign-out (menu, Dashboard, owner console) stashes the session in sessionStorage; Go back restores it and returns to the exact page. With no recent sign-out it returns to the previous page (e.g. home). Signing in clears the stash. (Replaced same day: Go back now always opens the home page with the three choices.)
- 2026-12-11: Dashboard (Order Desk) has its own sign-in (separate token ts_desk_token / deskApi), so being signed in to the Restaurant Menu no longer opens the Dashboard. Signing out of one doesn't sign out the other. Dashboard login page eyebrow reads "Dashboard".
- 2026-12-11: Sessions only end on manual Sign out (or restaurant marked inactive, with a toast explaining why). Password/ID changes no longer sign out open menus/dashboards; restaurant tokens last 365 days. Menu sub-category chip strip constrained to the width of the section tabs. Tested iteration_20.
- 2026-12-11: Menu table bar (Table N / Change table / Request waiter) now sits inside the menu's scroll area and scrolls away with the dishes on every screen size (user asked it NOT to stay on top). "Managed by your platform provider" note shows only on xl screens.
- 2026-12-11: Owner Menu tab: deleting a dish opens an in-app confirm dialog ("Keep it" / "Yes, delete").
- 2026-12-11: Responsive pass (phone 390, iPad 820/1180, desktop): Order Desk header compact on phones; menu/owner grids no overflow; owner item rows wrap; owner restaurant list shows cards below lg (table on desktop); dark-mode sold-out switch red when on; bigger tap targets for desk sign-out, owner mobile nav, copy/show buttons. Audited (iteration_15).
- 2026-12-11: Logo is optional everywhere (no placeholder letter when missing); New restaurant dialog has an optional logo upload. Owner can edit name/logo/details anytime: "Edit" button on each restaurant row (opens Profile & account). Header edit button removed at user request. Tested (iteration_14).
- 2026-12-11: Order Desk Orders tab has an "All waiters" filter (only waiters with tables); picking a waiter shows orders from their tables (or tagged with their name); Waiting count follows the filter.

## Notes
- Temporary password-free quick entry still exists; disable before going live.

## Backlog
- P1: Waiter filter on Orders; delivered alert on menu; daily auto reset of sold out
- P2: Table delete confirm in owner Tables tab; analytics; multi-language menus

## 2026-12-11 — Owner console open access (temporary)
- `OWNER_OPEN_ACCESS="true"` in backend/.env enables `POST /api/auth/admin/open`, which issues an admin token with no password. AdminLayout calls it automatically, so /admin opens without login. Sign out goes to home.
- To require login again: set the flag to anything else and restart backend (endpoint returns 404, console falls back to /admin/login). MUST be turned off before real restaurants use the app.

## 2026-12-11 — Vercel services config
- Root `vercel.json`: services `backend` (FastAPI, entrypoint server:app, public on /api/*) and `frontend` (CRA, public on everything else, SPA rewrite). No bindings (browser is the only caller).
- `frontend/src/lib/api.js`: BACKEND falls back to window.location.origin when REACT_APP_BACKEND_URL is unset.
- Not deployed or run with `vercel dev`. Open risk: WebSocket /api/ws + in-memory connection list may not work on Vercel; polling fallback offered, not built.
- Menu-off screen no longer shows the restaurant image.
- Vercel blocker fixed: full backend/requirements.txt unpacks to ~719 MB (Vercel Python limit 500 MB). Added backend/pyproject.toml with only the 10 packages server.py imports (~77 MB); Vercel prefers pyproject.toml over requirements.txt. requirements.txt untouched for Emergent. If a new backend import is added, add it to pyproject.toml too.

## 2026-12-12 — Owner console sign-in (username + password)
- Open access removed (`/api/auth/admin/open` deleted, OWNER_OPEN_ACCESS gone). Single admin signs in with username + password at /admin/login.
- Admin doc: username, username_key (lowercase), password_hash, password_enc (Fernet, so the owner can view it). GET/PUT /api/admin/credentials; Settings → "Sign-in details" card shows and edits both with confirm dialog. Old /admin/change-password removed.
- seed_admin only runs when no admin exists; uses ADMIN_USERNAME + ADMIN_PASSWORD env. ADMIN_EMAIL no longer used. A fresh database (new deployment) seeds the password from ADMIN_PASSWORD, which still holds the OLD value — update that secret or change the password in Settings after first login.
- Older backend tests that log in with email need updating.
- 2026-12-12: Landing (home) page clears all tokens (admin, restaurant, desk) on load, so every mode asks for login again after visiting home. Refresh inside a mode keeps the session. seed_admin also migrates a pre-existing admin without username to ADMIN_USERNAME/ADMIN_PASSWORD.
- 2026-12-12: Vercel site https://akrondigital.vercel.app — every /api call returned 500 FUNCTION_INVOCATION_FAILED (backend crashing on start; almost certainly missing env vars / no Atlas MONGO_URL). Added backend/index.py as the Vercel entrypoint (vercel.json + pyproject): if required settings are missing or MONGO_URL is localhost it answers 503 with the names of the missing settings, otherwise imports server.app. Supervisor still runs server:app. Home page no longer shows the Owner console card (reach it at /admin/login). Owner username now Gonz_Admin; login has show-password toggle.

## 2026-12-12 — Vercel auth fix (verified with a real anonymous Vercel deploy)
- Root causes found by running `vercel deploy --temporary`: (1) BUILD FAILED "Handler function app not found in index.py" because `app` was defined inside if/else — Vercel needs a top-level `app = ...`; so Vercel kept serving the older crashing build. (2) pyproject requires-python must be >=3.12 (vercel-runtime needs it). (3) Any startup failure (missing env, unreachable DB) = FUNCTION_INVOCATION_FAILED with no message.
- Fixes: backend/index.py now `app = load_app()` (top level); backend/diagnose.py turns startup/import errors into a 503 JSON message; server.py startup wrapped (run_startup + startup_guard middleware retries and returns 503 with reason); Mongo serverSelectionTimeoutMS=8000; root .vercelignore (memory, test_reports, .emergent, .screenshots).
- Verified: temp Vercel deploy builds, function boots, returns the readable 503 for an unreachable DB. Prod-like run (Python 3.12, pyproject deps only, index:app, copy of DB): owner login, restaurant login, dashboard endpoints, WebSocket, 401 on wrong passwords, 403 for restaurant token on owner APIs all pass.
- NOT done: user's Vercel project still needs env vars + an Atlas DB; existing accounts live only in the preview Mongo and must be copied to Atlas (offer: collect Atlas URL via secrets card, copy collections).
- When testing vercel CLI locally: move backend/.env away first (prebuilt bundle would include it) and delete backend/.vercel, .python-version, uv.lock afterwards.

## 2026-12-13 — Database switched from MongoDB to Supabase Postgres (user request, start empty)
- backend/database.py (lazy SQLAlchemy async engine, asyncpg, statement_cache_size=0 for the transaction pooler), backend/models.py (one table per collection: pk bigserial + doc JSONB), backend/pgdb.py (Mongo-style `db.<collection>.find/find_one/insert/update/delete` on top of JSONB so server.py logic is unchanged), Alembic migration backend/alembic/versions/0001_initial.py (tables, unique indexes on id/code/username_key, RLS enabled on every table so Supabase's public API cannot read them).
- server.py: motor removed; demo restaurant seeding no longer runs (start empty: only the owner account is seeded from ADMIN_USERNAME/ADMIN_PASSWORD); expired orders purged at startup (replaces Mongo TTL).
- Vercel settings now: DATABASE_URL, JWT_SECRET, PASSWORD_ENC_KEY, ADMIN_USERNAME, ADMIN_PASSWORD (MONGO_URL/DB_NAME/DEMO_RESTAURANT_PASSWORD no longer needed). pyproject.toml deps updated.
- Verified with backend/tests/smoke_flow.py (37 checks) against a local Postgres 15. Run: BASE=<url>/api OWNER_USER=.. OWNER_PASS=.. python tests/smoke_flow.py
- To set up a new Supabase DB: cd backend && alembic upgrade head (needs DATABASE_URL = transaction pooler string, port 6543).
- Old Mongo tests under backend/tests and /app/tests are stale.
- 2026-12-13 (temporary): preview put back on MongoDB via `DB_BACKEND="mongo"` in backend/.env because the saved DATABASE_URL still has the [YOUR-DATABASE-PASSWORD] placeholder (pooler host aws-1-us-west-2, project ref svumzjmhrroofstbyxau; SUPABASE_POOLER_HOST lets a direct db.<ref>.supabase.co URL work). To go live on Supabase: get valid DATABASE_URL via secrets card, `cd backend && alembic upgrade head`, remove DB_BACKEND line, restart, run tests/smoke_flow.py. Vercel uses Supabase when DB_BACKEND is unset.
- 2026-12-13 (temporary): `OWNER_OPEN_ACCESS="true"` → POST /api/auth/admin/open gives an owner token with no password; /admin/login calls it on load and goes straight in. Remove the flag to require sign-in again. Must be off before real use.
- App display name is now "Akron Platform" (Landing h1, AdminLayout, index.html title).
- 2026-12-13 review: removed dead demo-seed functions and unused params; startup guard now also runs startup if the platform skipped it. smoke_flow.py passes on preview (Mongo) and local Postgres. Temp Vercel deploy with the Supabase deps builds, boots and returns the readable 503 for an unreachable DB.
- 2026-12-13: owner open access removed completely (endpoint, flag and auto-enter on /admin/login deleted). Owner console requires username + password again.
- 2026-12-13: owner console sign-in is PASSWORD ONLY (no username anywhere: login, settings, sidebar shows admin name). Preview password set to the user's chosen value (see test_credentials.md). seed_admin creates the single admin from ADMIN_PASSWORD only; ADMIN_USERNAME no longer used. Vercel settings needed: DATABASE_URL, JWT_SECRET, PASSWORD_ENC_KEY, ADMIN_PASSWORD (+ SUPABASE_POOLER_HOST if a direct db.<ref>.supabase.co URL is used).
- 2026-12-13 cleanup: see /app/memory/CHANGELOG.md. PENDING owner decision: connect Supabase (valid DATABASE_URL), copy Mongo data into Supabase, then delete the Mongo branch (server.py lines ~26-37), motor/pymongo, DB_BACKEND. Do NOT remove Mongo before data is copied.

## 2026-12-13 — Supabase is now the only database (LIVE on preview)
- Connected (project ref svumzjmhrroofstbyxau, pooler aws-1-us-west-2:6543). Password comes from secret SUPABASE_DB_PASSWORD (overrides the password inside DATABASE_URL; SUPABASE_POOLER_HOST maps a direct db.<ref> URL to the pooler).
- `alembic upgrade head` run on Supabase; all Mongo records copied 1:1 (admins 1, restaurants 1, categories 7, menu_items 13, tables 25, waiters 2, requests 125, files 15, meta 1). RLS on for every table.
- Mongo code branch removed from server.py; motor/pymongo uninstalled and removed from requirements.txt. DB_BACKEND, MONGO_URL, DB_NAME are no longer read. Old Mongo data left untouched as a backup.
- smoke_flow.py 37/37 on preview against Supabase; owner + restaurant login, menu, overview, history verified with the copied data.
- Vercel settings: DATABASE_URL (pooler string; password part can be any filler), SUPABASE_DB_PASSWORD, JWT_SECRET, PASSWORD_ENC_KEY (same value as preview or saved restaurant/owner passwords can't be displayed), ADMIN_PASSWORD (only used if DB has no owner).
- Images still in Emergent object storage, not Supabase Storage.
- 2026-12-13: name is "Tavora Systems". Only required backend setting: SUPABASE_DB_PASSWORD (Supabase pooler address is fixed in backend/database.py; JWT secret + password encryption key live in Supabase meta 'app_keys'). prepared_statement_cache_size=0 fixes 500s under concurrent requests. backend/tests removed; TEST_Burst restaurants deleted. USER RULE: do not add anything not asked for; do not leave TEST_ data behind.
- 2026-12-16: owner console theme toggle is the sun/moon corner button only (removed from Settings). Cancelling from the menu: POST /api/staff/requests/{id}/cancel — non-order requests cancel immediately; orders set cancel_requested=true and the Dashboard card shows Approve cancel (PATCH status cancelled) / Keep order (POST .../keep).
- 2026-12-16: restaurants can edit their own menu from Dashboard > Menu: pencil per dish (name, price, photo, description, category, vegan) and "Add dish" per category. Endpoints POST /api/staff/items, PUT /api/staff/items/{id}, POST /api/staff/upload (restaurant-scoped). ItemDialog/ImageUpload take api/base props. Staff cannot delete dishes, change categories list, or toggle Available.
- Production is deployed on Emergent at https://tavorasystems.com (redeploy needed after preview changes). Dashboard no longer shows the new-request toast. USER RULE: only do exactly what is asked.
- 2026-12-17: landscape only = full-screen "turn your device sideways" notice on touch devices in portrait (#rotate-notice in index.html + App.css); a browser tab cannot truly lock rotation. Menu/Dashboard no longer sign out or toast on a 401 from /staff/overview while a token is stored (retry 3s); missing token → silent redirect to sign-in; 403 inactive restaurant still returns to sign-in. Owner console dark-mode dish switch has class owner-switch (glossy edge). Verified by iteration_24 (read-only). NOTE: preview and production (tavorasystems.com) share the same Supabase database — test data created in preview appears live.
- 2026-12-18: TABLE SESSIONS. Supabase table `sessions` (alembic 0002, applied; shared by preview + production). Session = {table, mode person|together, people[{id,name}], started_at, ended_at}; starts via dialog whenever a table is set and has no open session (after Activate / first table pick / change table); ends on menu Turn off or change table. Orders (menu orders only) carry session_id + people. Endpoints: GET/POST /api/staff/sessions, GET /api/staff/sessions/current, PUT /api/staff/sessions/{id}, POST /api/staff/sessions/end. Menu: people button (rename/add, change mode), "Who is ordering?" chips in order receipt (required in person mode; several allowed = one shared order). Dashboard: modes Orders, Sessions, Menu, Tables; Cancelled scope tab removed; cards show "For <names>". Sessions kept 45 days. Verified by iteration_25 (100%).
- Tab icon was added then removed at user's request.
- 2026-12-19: sessions follow-ups. Menu: counter dialog button "Save" then naming screen opens automatically; people button needs Restaurant ID; "Who is ordering?" only asked once at least one person has a non-default name. Dashboard Sessions: All/Active/Inactive filter; undelivered orders on light green strip; per-session Edit (rename/add/remove with confirm, change mode; works on ended sessions; PUT /staff/sessions/{id} also renames people on orders) and "Edit order" (person-mode sessions with orders; PUT /api/staff/requests/{id}/people {person_ids}). Orders whose people were all removed show under Whole table.
