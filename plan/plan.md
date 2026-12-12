# Getting the app working on Vercel

The restaurant table-service app (Restaurant Menu, Dashboard and hidden Owner console) already runs in the Emergent preview.
This plan makes the same app work at https://akrondigital.vercel.app, where every sign-in currently fails.

## Who it's for

- The owner, who is the only person who can open the Owner console.
- Restaurant staff, who sign in to the Restaurant Menu and the Dashboard with a Restaurant ID and password.

## Why it does not work today

The Vercel site's screens load, but its backend has no database and none of its seven required settings. It answers every sign-in with "Backend is missing settings: MONGO_URL, DB_NAME, JWT_SECRET, PASSWORD_ENC_KEY, ADMIN_USERNAME, ADMIN_PASSWORD, DEMO_RESTAURANT_PASSWORD".

These settings live inside the owner's Vercel account and a database account that only the owner can create. They cannot be added from Emergent. No code change can remove this step.

## Core features and experience

**What the owner does (about 15 minutes, no coding)**

1. Create a free MongoDB Atlas database:
   - Sign up at mongodb.com/atlas and create a free cluster.
   - Database Access: add a database user with a password.
   - Network Access: add `0.0.0.0/0` (allow from anywhere), otherwise Vercel cannot connect.
   - Connect → Drivers: copy the connection string and put the database user's password in place of `<password>`.
2. In Vercel, open the `akrondigital` project → Settings → Environment Variables, and add these seven settings with "Production" ticked:

   | Setting | Value |
   |---|---|
   | `MONGO_URL` | the Atlas connection string from step 1 |
   | `DB_NAME` | `tableside` |
   | `JWT_SECRET` | a long random value, supplied in chat during the build |
   | `PASSWORD_ENC_KEY` | a key supplied in chat during the build |
   | `ADMIN_USERNAME` | `Gonzo_Admin` |
   | `ADMIN_PASSWORD` | the owner's own Owner console password |
   | `DEMO_RESTAURANT_PASSWORD` | any password of 10 or more characters, used by the sample restaurant |

3. Use Save to GitHub, then in Vercel go to Deployments → the latest one → Redeploy. Settings only take effect after a redeploy.

**What gets built**

- The Dashboard and the Restaurant Menu check for new orders, waiter requests and status changes every few seconds, instead of relying on a permanent live connection. This is the one code change, chosen so that updates work on Vercel for certain.
- Everything else stays as it is: design, sign-in rules, features and the preview.

**What the Vercel site will be like once it runs**

- The first page is the existing home page with two choices: Restaurant Menu and Dashboard.
- The Owner console is not shown on the home page. It is reached by adding `/admin/login` to the address, and opens only with the single owner username and password.
- The Vercel site has its own new database. It starts with the owner account and one sample restaurant (ID `000000`, using the `DEMO_RESTAURANT_PASSWORD` value). Nothing from the preview is copied over.
- Visiting the home page signs everyone out, as it does in the preview.

## User flow

1. The owner creates the Atlas database and copies its connection string.
2. The owner pastes the seven settings into Vercel.
3. The polling change is made and checked in the preview.
4. The owner uses Save to GitHub and redeploys in Vercel.
5. The live site is tested from Emergent: Owner console sign-in, sample restaurant sign-in on the Restaurant Menu, sign-in on the Dashboard, and a wrong password being refused.
6. If the sign-in screen shows a new message, it names the exact setting or database problem, and that one item is corrected.
7. The owner signs in at `/admin/login`, creates real restaurants, and hands each its Restaurant ID and password.

## UI/UX feel

No visual changes. The only difference staff may notice is that a new order appears on the Dashboard within a few seconds rather than instantly.

## Implementation phases

**Phase 1 — MVP (built now)**
- Dashboard and Restaurant Menu refresh every few seconds.
- Two fresh secret values generated and given to the owner in chat for the Vercel settings.
- After the owner's redeploy, all three sign-ins tested on the live Vercel address and any named problem fixed.

**Phase 2 — later**
- Copy the preview's sample restaurant, menu, tables and order history into the Vercel database, if wanted.
- Confirm restaurant and dish image uploads work on Vercel; they depend on an extra `EMERGENT_LLM_KEY` setting.

**Phase 3 — later**
- Bring back a limit on repeated wrong-password attempts before real restaurants use the site.
- Connect a custom domain.

## Assumptions

- The answer "the default page where you choose either menu or dashboard" was taken to mean: the Vercel site opens on the current home page and starts with a fresh database, with no preview data copied.
- The refresh interval is about 5 seconds.
- The polling change applies to the preview as well, so both sites behave the same.
- The owner username on Vercel is `Gonzo_Admin`, and the owner types their own password into Vercel; it is not written in this plan or in the code.
- The two secret values are newly generated for Vercel and differ from the preview's.
- Image uploads are not part of phase 1 and may not work on Vercel until phase 2.
- The free Atlas tier is enough for now.
- The app stays on Vercel rather than being published through Emergent.
