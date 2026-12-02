# Putting maniloveflags live on Vercel

The Vercel project **maniloveflags** already exists in your account (team "aysusu"). The server runs in Mumbai (`bom1`).

## 1. Add the database (in the browser, about 2 minutes)

1. Open https://vercel.com/aysusu/maniloveflags
2. Click the **Storage** tab, then **Create Database**.
3. Choose **Upstash**, then **Upstash for Redis**, then **Continue**.
4. Set:
   - **Region:** Mumbai (`ap-south-1`)
   - **Plan:** Free
5. Click **Create**.
6. Connect it to **maniloveflags** with Production, Preview and Development ticked.

## 2. Upload and go live (in the terminal)

```
cd "$(dirname "$(ls -td ~/interative_map/*/flag-atlas/vercel.json | head -1)")" && pwd
npm install
npx vercel link --yes --project maniloveflags
npx vercel env add ADMIN_PASSWORD production
npx vercel --prod
```

The first line jumps into the newest downloaded `flag-atlas` folder and prints its path. The path must end in `/flag-atlas`.

When asked **Value?**, type the password and press Enter. Nothing appears on screen while you type; that is normal.

- `vercel env add` asks for a value. Type your admin password: at least 12 characters, nothing anyone could guess.
- `npx vercel --prod` prints your live address, **https://maniloveflags.vercel.app** (the old manilovemaps.vercel.app forwards there). Open it, click **Sign in**, and use **admin** with that password.

To update the live site after changing anything, run `npx vercel --prod` again from the project folder.

To change the admin password later:

```
npx vercel env rm ADMIN_PASSWORD production
npx vercel env add ADMIN_PASSWORD production
npx vercel --prod
```

---

## Good to know

- **Fresh accounts on the live site.** Accounts and submissions from your computer (`data/db.json`) are not uploaded. The live site starts empty, apart from the admin.
- **Free plans:**
  - Vercel's free "Hobby" plan is for **non-commercial** use. Adding ads or selling something means switching to Pro.
  - Upstash free allows 500,000 database commands a month, which is plenty for this site.
- **Running locally still works.** `node server.js` works as before and uses `data/db.json`. Locally, the admin password is still `atlas-admin`, unless you set `ADMIN_PASSWORD`.
- **After rebuilding map data.** `npm run build` regenerates `lookup.json`, which the server uses to check places. Vercel runs it automatically on every deploy.
- **Own domain.** In the Vercel project, go to **Settings → Domains**.

## Security review (what was checked and fixed)

| Threat | Status |
|---|---|
| Publicly known admin password (`atlas-admin`) | **Fixed.** The live site has no default password. The admin is created only from `ADMIN_PASSWORD` (12+ characters). The "demo account" hint shows only on localhost. |
| Password guessing (brute force) | **Fixed.** Login is limited to 10 tries per username and 20 per IP every 15 minutes. |
| Spam accounts / spam submissions | **Fixed.** 5 sign-ups per IP per hour; 10 submissions per user per day; at most 10 waiting at once. Names like "admin" or "moderator" are reserved. |
| Weak passwords | Minimum raised to 8 characters for new accounts; passwords are stored as salted scrypt hashes, compared in constant time. |
| Stolen session cookie | Cookie is `HttpOnly` (scripts cannot read it), `Secure` (HTTPS only) and `SameSite=Lax`; sessions expire after 30 days and are deleted on sign-out. |
| Cross-site request forgery | **Fixed.** Requests that change data must come from the site itself and be JSON. |
| Script injection (XSS) through flag designs or text | Designs are rebuilt from a strict whitelist (shapes, hex colours, escaped text, PNG/JPEG/WebP images only), and the SVG is re-drawn on every request, never stored. All text is escaped. Tested with attack payloads. |
| Script injection in general | **Added** a strict Content-Security-Policy: scripts only from the site itself, images only from the site and Wikimedia, no embedding in other sites (clickjacking), HTTPS enforced (HSTS). |
| Reading private files (`db.json`, `server.js`, raw data) | Not reachable: only `public/` is served, and `data/` and `raw/` are not even uploaded. |
| Crafted location IDs (e.g. `constructor`) | **Fixed.** Lookups only accept real location IDs. |
| Huge uploads | Requests are capped at 1 MB; designs at 3 images and about 700 KB. |
| Error messages leaking internals | Visitors only see a plain message; details go to the Vercel logs. |
| Vulnerable packages | `npm audit`: 0 vulnerabilities. Only `express` and `cookie-parser` run on the server. |
| Inappropriate community flags | Nothing is public until an admin approves it. Approved flags can be taken down any time (Review → Approved → Reject). |
| Heavy traffic / DDoS | Vercel's firewall handles this. If the site is ever attacked, turn on **Attack Challenge Mode** in the project's Firewall tab. |
| Data licences | **Added** a "Map data & credits" link in the legend. OpenStreetMap (ODbL), datameet (CC BY-SA), geoBoundaries and historical-basemaps (GPL-3.0) all require visible credit. |
