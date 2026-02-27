# Step-by-step: New Railway project from your GitHub repo

Use this when creating a **new** Railway project for the booking API (same repo as this one).

---

## 1. Create the Railway project

1. Go to **[railway.app](https://railway.app)** and sign in (GitHub is easiest).
2. Click **“New Project”**.
3. Choose **“Deploy from GitHub repo”**.
4. Select your repo (e.g. **Ahmed4953/F1RSTWASH**). If it doesn’t appear, click **“Configure GitHub”** and allow Railway to see the repo, then try again.
5. Railway will create a new project and start a deploy. Wait for the first deploy to finish (it may fail once; we’ll fix it with the steps below).

---

## 2. Set the start command (if needed)

1. In the project, click your **service** (the one that was created from the repo).
2. Go to **Settings**.
3. Find **“Build”** or **“Deploy”**.
4. **Start Command:** set to:
   ```bash
   node server/index.js
   ```
   (Or leave empty if you use the `start` script; then Railway will run `npm run start`, which already runs `node server/index.js`.)
5. **Root Directory:** leave **empty** (so the repo root with `package.json` and `server/` is used).
6. **Build Command:** leave default (e.g. `npm install` or blank). Railway will run `npm install` by default.

---

## 3. Add environment variables

1. Still in your **service** → **Settings** (or **Variables** tab).
2. Click **“Variables”** or **“Add variable”**.
3. Add these **one by one** (name = left, value = right):

   | Name            | Value |
   |-----------------|--------|
   | `FRONTEND_URL`  | Your Vercel site URL, e.g. `https://your-site.vercel.app` (no trailing slash) |
   | `NOTIFY_EMAIL`  | Your email (for booking notifications) |
   | `DATA_DIR`      | `/tmp/data` (so the app can write the SQLite DB on Railway) |
   | `BOOKING_TZ`    | `Europe/Berlin` (optional) |

   **Optional (for email notifications from the server):**

   | Name        | Value |
   |-------------|--------|
   | `SMTP_HOST` | e.g. `smtp.gmail.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_USER` | Your email |
   | `SMTP_PASS` | Your app password (e.g. Gmail App Password) |

   **Do NOT add `PORT`** – Railway sets it automatically.

4. Save / apply. Railway will redeploy when you change variables (or trigger a redeploy manually).

---

## 4. Generate a public URL (domain)

1. In the same **service**, open the **“Settings”** or **“Networking”** section.
2. Find **“Public Networking”** or **“Generate Domain”**.
3. Click **“Generate Domain”** (or “Add domain”). Railway will give you a URL like:
   ```text
   https://something-production.up.railway.app
   ```
4. **Copy this full URL (add https:// at the start if needed). Keep it – you will paste it into Vercel in Step 8** – you’ll use it in Vercel.

---

## 5. Check target port (avoid 502)

1. In the **service** → **Settings** → **Networking** (or “Deploy”).
2. Look for **“Target port”** or **“Port”**.
3. Either:
   - Leave it **empty** so Railway uses the same port your app listens on (`process.env.PORT`), or
   - Set it to **8080** if Railway asks for a port (the app uses `process.env.PORT` and falls back to 8080).
4. Save if you changed it. Redeploy if needed.

---

## 6. Redeploy and check logs

1. Go to **“Deployments”** for the service.
2. Open the **latest** deployment.
3. Click **“View logs”** or open the **Logs** tab.
4. Wait until you see something like:
   ```text
   Booking API listening on 0.0.0.0:8080 (env PORT=8080)
   ```
5. If the app **crashes** before that line, the logs will show the error (e.g. missing module, DB error). Fix that and redeploy.

---

## 7. Test the API

1. Open in a browser (replace with your real Railway URL):
   ```text
   https://YOUR-RAILWAY-URL.up.railway.app/api/health
   ```
2. You should see: `{"ok":true}`.
3. If you get 502 or “Application failed to respond”, go back to **step 5** (target port) and **step 6** (logs).

---

## 8. Paste the Railway URL into Vercel (required)

This is where you **use the URL you copied** in Step 4.

1. Open **[vercel.com](https://vercel.com)** and sign in.
2. Open the **project** that hosts your F1RST-WASH website (the frontend).
3. Go to **Settings** → **Environment Variables**.
4. Click **Add** (or **Edit** if `VITE_API_URL` already exists).
5. **Name:** type exactly: `VITE_API_URL`
6. **Value:** **paste the Railway URL** you copied in Step 4, e.g.:
   ```text
   https://f1rstwash-production-4b25.up.railway.app
   ```
   - Use **https://** at the start.
   - **No space, no trailing slash** at the end.
7. Save (e.g. **Save** or **Add**).
8. **Redeploy the Vercel project:** go to **Deployments** → click the **⋯** on the latest deployment → **Redeploy**.  
   Without redeploying, the booking page will not use the new URL.

---

## 9. Test the full flow

1. Open your **Vercel** site (the main website).
2. Go to the **booking** page.
3. Pick a date, time, enter name and phone, submit.
4. You should get a success message and no “Cannot reach the booking server” or 502.

---

## Quick checklist

- [ ] New Railway project created from GitHub repo.
- [ ] Start command: `node server/index.js` (or `npm run start`).
- [ ] Variables set: `FRONTEND_URL`, `NOTIFY_EMAIL`, `DATA_DIR` (and SMTP if you want).
- [ ] Domain generated and URL copied.
- [ ] Target port empty or 8080; logs show “Booking API listening on 0.0.0.0:…”.
- [ ] `https://YOUR-RAILWAY-URL/api/health` returns `{"ok":true}`.
- [ ] Vercel has `VITE_API_URL` = that Railway URL (no trailing slash).
- [ ] Vercel project redeployed.
- [ ] Booking on the live site works.

If something fails, the **deploy logs** on Railway (step 6) and the **exact error** on the booking page or in the browser network tab are the best clues to fix the next issue.
