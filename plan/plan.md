# Akron Platform: password-only owner sign-in, and Vercel production on Supabase

Akron Platform is a table-service app for restaurants: an Owner console, a Restaurant Menu for tables, and a staff Dashboard.
This plan changes the Owner console to sign in with a password only, and gets the Vercel site working the same as the Emergent preview with Supabase as the one database behind both.

## Who it's for

The platform owner (one owner account), and the restaurant staff who sign in to the Restaurant Menu and Dashboard with a Restaurant ID and password.

## Findings: why Vercel fails while the preview works

1. **There is no live Vercel site right now.** `akrondigital.vercel.app` answers "deployment not found". Nothing can sign in there until a new deployment exists.
2. **When the site was last live, its backend had no settings.** Every sign-in was answered with "Backend is missing settings…". Settings are never included in Save to GitHub; they have to be entered in Vercel.
3. **Supabase is not connected anywhere yet.** The connection string saved so far still contains a placeholder where the database password belongs, so Supabase refuses it. The project itself was found and its correct address is known.
4. **The preview is on a different database.** It was put back on its old built-in database so it stays usable. That database cannot be reached from Vercel, so the two environments have never shared accounts.
5. **The owner account does not exist in Supabase yet.** It is created automatically the first time the backend connects to an empty database.
6. **Ruled out as causes:** the sign-in system itself (the app's own, no Google), cookies and sessions (sign-in uses a token kept in the browser, which behaves the same on any domain), CORS (on Vercel the pages and the backend share one address), and hardcoded preview addresses (the production build calls its own domain).

## Core features and experience

- **Owner console: password only.** The owner sign-in screen shows a single Password field with the show/hide eye button. The Username field is removed. The password is `Gonzo_Admin`.
- **Owner settings.** The "Sign-in details" card shows the current password and lets it be changed, with the existing confirmation step. The username field is removed there too, and the sidebar shows "Owner" in place of a username.
- **Still one owner.** Only that password opens the Owner console; restaurant sign-ins are refused on every owner function.
- **Skip sign-in is switched off.** The temporary "enter without signing in" on the owner console is removed, so the password is always asked for.
- **Restaurant Menu and Dashboard sign-in.** Unchanged: Restaurant ID plus password.
- **One shared database.** Preview and Vercel both use the Supabase project, so a restaurant created in one appears in the other.
- **Empty start.** Supabase begins with the owner account only. Restaurants, menus and tables are created again in the Owner console. The preview's old data is left untouched and unused.
- **Clear failure messages.** If a setting is missing or wrong on Vercel, the sign-in screen names it instead of failing silently.

No other screen, feature or design element changes.

## User flow

1. The owner enters the Supabase database password in a secure card (not in chat).
2. The Supabase database is prepared and the owner account is created in it with the password `Gonzo_Admin`.
3. The preview is switched to Supabase and checked end to end: owner sign-in with the password alone, creating a restaurant, restaurant sign-in, an order through the Dashboard.
4. The owner uses Save to GitHub, then creates or redeploys the Vercel project.
5. The owner pastes one block of four settings into Vercel and redeploys. The block is supplied ready to paste; the only blank is the database password.
6. The owner sends the Vercel address; the live site is tested with the same checks as the preview.

## UI/UX feel

Unchanged, apart from the owner sign-in screen and the owner "Sign-in details" card losing their Username field.

## Implementation phases

**Phase 1 (built now): password-only owner sign-in, production on Supabase**
- Change the owner sign-in to a single password, set to `Gonzo_Admin`, and remove the skip.
- Collect the database password securely and connect to the Supabase project.
- Prepare the Supabase database and create the owner account in it.
- Move the preview onto Supabase.
- Verify all three sign-ins and the main flows on the preview against Supabase.
- Hand over the exact Vercel settings and deployment steps, then test the live Vercel address once it exists.

**Phase 2 (later): live updates on Vercel**
- The Dashboard receives new orders over a live connection that may not hold on Vercel. If orders do not appear on their own there, switch to refreshing every few seconds.

**Phase 3 (later): hardening**
- Bring back a limit on repeated wrong passwords (removed earlier on request).
- Confirm dish and restaurant image uploads work from Vercel.

## Assumptions

- `Gonzo_Admin` is now the owner password, replacing the previous one, on both the preview and Vercel. It is case-sensitive.
- With no username and no limit on wrong attempts, that one password is the only thing protecting the Owner console, which shows every restaurant's ID and password. It was a username until now and has appeared in this chat, so it is easier to guess than the previous password. It can be changed at any time in Settings.
- The owner password can be changed to anything of 8 or more characters.
- The database password typed into chat is not used from there. It is collected again through the secure card. Because it was posted in chat, resetting it in Supabase first is recommended.
- The Vercel site is treated as gone; a fresh deployment under the same or a new address is expected. The live test waits for the owner to send the address.
- Vercel settings can only be entered by the owner; there is no access to the Vercel account from here.
- New security keys are used for the shared database, so anyone signed in on the preview signs in once more after the switch.
- The preview's old data is not copied and not deleted.
- The sample restaurant is not created in Supabase.
- Supabase tables are closed to Supabase's public access; only the app's backend reads them.
