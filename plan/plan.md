# Akron Platform: make Vercel production work like the preview, on Supabase

Akron Platform is a table-service app for restaurants: an Owner console, a Restaurant Menu for tables, and a staff Dashboard.
This plan gets the Vercel site signing in and working the same as the Emergent preview, with Supabase as the one database behind both.

## Who it's for

The platform owner (the single `Gonzo_Admin` account), and the restaurant staff who sign in to the Restaurant Menu and Dashboard with a Restaurant ID and password.

## Findings: why Vercel fails while the preview works

1. **There is no live Vercel site right now.** `akrondigital.vercel.app` answers "deployment not found". Nothing can sign in there until a new deployment exists.
2. **When the site was last live, its backend had no settings.** Every sign-in was answered with "Backend is missing settings…". Settings are never included in Save to GitHub; they have to be entered in Vercel.
3. **Supabase is not connected anywhere yet.** The connection string saved so far still contains a placeholder where the database password belongs, so Supabase refuses it. The project itself was found and its correct address is known.
4. **The preview is on a different database.** It was put back on its old built-in database so it stays usable. That database cannot be reached from Vercel, so the two environments have never shared accounts.
5. **The owner account does not exist in Supabase yet.** It is created automatically from the owner username and password settings the first time the backend connects to an empty database.
6. **Ruled out as causes:** the sign-in system itself (it is the app's own username/ID and password, no Google), cookies and sessions (sign-in uses a token kept in the browser, which behaves the same on any domain), CORS (on Vercel the pages and the backend share one address), and hardcoded preview addresses (the production build calls its own domain).

## Core features and experience

Nothing in the app's design, screens or features changes. The existing sign-in system is kept as it is.

- **One shared database.** Preview and Vercel both use the Supabase project, so an account or restaurant created in one appears in the other.
- **Owner sign-in.** `Gonzo_Admin` with the existing owner password opens the Owner console on both. Only that account can use owner functions; restaurant sign-ins are refused there.
- **Restaurant Menu and Dashboard sign-in.** Restaurant ID plus password, as today.
- **Empty start.** Supabase begins with the owner account only. Restaurants, menus and tables are created again in the Owner console. The preview's old data is left untouched and unused.
- **Owner sign-in required again.** The temporary "skip sign-in" on the owner console is switched off as part of this, since the database will hold production data.
- **Clear failure messages.** If a setting is missing or wrong on Vercel, the sign-in screen names it instead of failing silently.

## User flow

1. The owner enters the Supabase database password in a secure card (not in chat).
2. The Supabase database is prepared and the owner account is created in it.
3. The preview is switched to Supabase and checked end to end: owner sign-in, creating a restaurant, restaurant sign-in, an order through the Dashboard.
4. The owner uses Save to GitHub, then creates or redeploys the Vercel project.
5. The owner pastes one block of five settings into Vercel and redeploys. The block is supplied ready to paste; the only blank is the database password.
6. The owner sends the Vercel address; the live site is tested with the same checks as the preview.

## UI/UX feel

Unchanged. No screen is redesigned, added or removed.

## Implementation phases

**Phase 1 (built now): production working on Supabase**
- Collect the database password securely and connect to the Supabase project.
- Prepare the Supabase database and create the owner account in it.
- Move the preview onto Supabase and switch owner sign-in back on.
- Verify all three sign-ins and the main flows on the preview against Supabase.
- Hand over the exact five Vercel settings and deployment steps, then test the live Vercel address once it exists.

**Phase 2 (later): live updates on Vercel**
- The Dashboard receives new orders over a live connection that may not hold on Vercel. If orders do not appear on their own there, switch to refreshing every few seconds.

**Phase 3 (later): hardening**
- Bring back a limit on repeated wrong passwords (removed earlier on request).
- Confirm dish and restaurant image uploads work from Vercel.

## Assumptions

- The database password typed into chat is not used from there. It is collected again through the secure card. Because it was posted in chat, resetting it in Supabase first is recommended.
- The Vercel site is treated as gone; a fresh deployment under the same or a new address is expected. The live test waits for the owner to send the address.
- Vercel settings can only be entered by the owner; there is no access to the Vercel account from here.
- The owner username stays `Gonzo_Admin` with the existing owner password.
- New security keys are used for the shared database, so anyone signed in on the preview signs in once more after the switch.
- The preview's old data is not copied and not deleted.
- The sample restaurant is not created in Supabase.
- Supabase tables are closed to Supabase's public access; only the app's backend reads them.
