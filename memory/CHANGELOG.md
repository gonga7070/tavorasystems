# Cleanup record — 2026-12-13

## Deleted
- frontend/src/components/ui: 33 unused component files (accordion, alert, aspect-ratio, avatar, breadcrumb, card, carousel, checkbox, collapsible, command, context-menu, drawer, dropdown-menu, form, hover-card, input-otp, menubar, navigation-menu, pagination, progress, radio-group, resizable, scroll-area, separator, sheet, skeleton, slider, table, toast, toaster, toggle, toggle-group, tooltip)
- frontend/src/hooks/use-toast.js, frontend/src/constants/testIds (unused)
- 34 unused npm packages (18 @radix-ui packages for the files above, @hookform/resolvers, react-hook-form, zod, cmdk, cra-template, dayjs, embla-carousel-react, framer-motion, input-otp, react-resizable-panels, recharts, swr, vaul, lodash, @types/lodash)
- backend/tests: 15 old test files written for the previous email login and MongoDB (all failing); backend/pytest.ini
- Root: tests/, plan/, c1.png, c2.png, menu_waiting.jpeg, stray yarn.lock, frontend/.vercel

## Modified
- backend/server.py: removed dead code (unused password-version counter and token claim, is_online, CODE_ALPHABET, ONLINE_WINDOW, demo seeding); CORS no longer allows credentials (app uses bearer tokens, no cookies); internal names say Akron Platform
- backend/alembic/env.py: unused import
- frontend/package.json, yarn.lock: dependency removals only

## Not changed (needs owner decision)
- MongoDB branch in server.py (`DB_BACKEND="mongo"`), motor/pymongo in requirements.txt: the preview still runs on MongoDB because DATABASE_URL holds a placeholder password. All current records are in MongoDB; Supabase is empty and has no tables yet.
- Unused .env names: ADMIN_EMAIL, ADMIN_USERNAME, QUICK_ACCESS, DEMO_RESTAURANT_PASSWORD (not read by code any more)
- Images are stored in Emergent object storage (EMERGENT_LLM_KEY), not Supabase Storage
- frontend/public/index.html Emergent/PostHog scripts, craco.config.js + plugins/health-check (preview tooling)

## Verified
- tests/smoke_flow.py 37/37 on preview (MongoDB) and on local Postgres 15 (Supabase code path)
- Testing agent iteration_21: frontend regression 100%, no console/module errors, responsive OK
- Production build passes
