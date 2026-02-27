# Deploying F1RST-WASH (Vercel + Railway)

Your **frontend** is on **Vercel** and your **booking API** must run 24/7 somewhere. Vercel only runs code when someone visits the site (serverless), so the API cannot run on Vercel. Use **Railway** (or similar) to host the API.

---

## Step-by-step (do in this order)

### Part A – Deploy the API (Railway)

1. Push your code to GitHub (if not already).
2. Go to [railway.app](https://railway.app) and sign in with GitHub.
3. Click **New Project** → **Deploy from GitHub repo** → select your repo.
4. Railway will pick the repo. Leave **Root Directory** empty. Set **Start Command** to `node server/index.js` (or use `npm run start` if your `package.json` has it).
5. Open your service → **Settings** → **Variables**. Add these (replace with your values):

   - **`ADMIN_KEY`** = `F1RSTWASH` (or the password you want for the admin dashboard)
   - **`DATA_DIR`** = `/tmp/data`
   - **`FRONTEND_URL`** = your Vercel URL, e.g. `https://your-project.vercel.app`  
   - *(Optional email)* **`SMTP_HOST`** = `smtp.gmail.com`, **`SMTP_PORT`** = `587`, **`SMTP_USER`** = your email, **`SMTP_PASS`** = Gmail App Password

6. In **Settings** → **Networking** (or **Domains**) → **Generate Domain**. Copy the URL (e.g. `https://something.up.railway.app`). This is your **API URL**.
7. Wait for the deploy to finish. Check **Deployments** / **Logs** for “Booking API listening…”. If you see errors, fix them and redeploy.

### Part B – Connect the frontend (Vercel)

8. Go to [vercel.com](https://vercel.com) and open your project (or connect the same GitHub repo and deploy).
9. Go to **Settings** → **Environment Variables**.
10. Add **`VITE_API_URL`** = your Railway API URL from step 6 (e.g. `https://something.up.railway.app`). **No trailing slash.**
11. Go to **Deployments** → open the **⋮** on the latest deployment → **Redeploy**. (This makes Vercel use the new variable.)

### Part C – Test

12. Open your Vercel site (e.g. `https://your-project.vercel.app`).
13. Go to **Book** → pick a date/time, fill the form, submit. You should see a success message.
14. Open **`https://your-project.vercel.app/admin`** → enter the password you set as `ADMIN_KEY` → you should see the booking dashboard and your test booking.

If booking fails: check `VITE_API_URL` in Vercel, that Railway is running, and that you redeployed Vercel after adding the variable. If admin says “Login failed”: check `ADMIN_KEY` is set in Railway and you’re using the same password.

---

## 1. Deploy the API to Railway (24/7) – details

Railway runs your Node server all the time so customers can book anytime.

1. Go to [railway.app](https://railway.app) and sign in (e.g. with GitHub).
2. **New Project** → **Deploy from GitHub repo** → choose your repo (e.g. `Ahmed4953/F1RSTWASH`).
3. Railway will detect the app. Configure:
   - **Root Directory:** leave empty (use repo root).
   - **Build Command:** `npm install` (or leave default).
   - **Start Command:** `npm run start` (runs `node server/index.js`).
4. **Settings** → **Variables** – add:

   | Variable        | Example / description |
   |-----------------|------------------------|
   | `PORT`          | Railway sets this; you can leave it unset. |
   | `ADMIN_KEY`     | **Required for production.** Admin dashboard password (e.g. `F1RSTWASH`). Without it, anyone could access `/admin` and manage bookings. |
   | `FRONTEND_URL`  | Your Vercel URL, e.g. `https://your-site.vercel.app` |
   | `NOTIFY_EMAIL`  | Your email (you get a notification when someone books) |
   | `SMTP_HOST`     | e.g. `smtp.gmail.com` |
   | `SMTP_PORT`     | `587` |
   | `SMTP_USER`     | Your email |
   | `SMTP_PASS`     | App password (Gmail: use an [App Password](https://support.google.com/accounts/answer/185833)) |
   | `BOOKING_TZ`    | `Europe/Berlin` (optional) |
   | `DATA_DIR`      | If you get "Server error" or "Booking storage unavailable" when booking, set this to a writable path. Use **`/tmp/data`** so the app can write the SQLite DB (data is lost on redeploy), or add a **Volume** and set e.g. **`/data`** to keep bookings. |

5. **Deploy.** When it’s running, open the service → **Settings** → **Domains** → **Generate Domain**. Copy the URL (e.g. `https://f1rst-wash-api-production.up.railway.app`).

### If you see 502 Bad Gateway / "Application failed to respond"

1. **Target port** – In Railway: **Service** → **Settings** → **Networking**. Ensure the **target port** matches the port in your deploy logs (e.g. `8080`). The app listens on `process.env.PORT`. If "Target port" is different, set it to match or leave unset.
2. **Deploy logs** – You should see `Booking API listening on 0.0.0.0:XXXX`. If the app crashes before that, the log shows the error.
3. **Health check** – The repo has `railway.toml` with `healthcheckPath = "/api/health"`. That URL must return 200.

### If you see "Server error" or "Booking storage is temporarily unavailable"

Railway’s default filesystem may not be writable for `server/data/`. Add this variable in Railway:

- **`DATA_DIR`** = **`/tmp/data`**

Redeploy. Bookings will work (data is lost on redeploy). To persist data, add a **Volume** in Railway, mount it at `/data`, and set **`DATA_DIR`** = **`/data`**.

### Optional: Keep bookings across deploys (SQLite on Railway)

By default the SQLite file lives in `server/data/`. To keep it across deploys:

- In your Railway project, add a **Volume** and mount it at e.g. `/data`.
- Set **`DATA_DIR`** = **`/data`** in Variables.
- Redeploy.

---

## 2. Point Vercel to your API

So the booking page on Vercel calls your Railway API:

1. **Vercel** → your project → **Settings** → **Environment Variables**.
2. Add:

   | Name            | Value                                      |
   |-----------------|--------------------------------------------|
   | `VITE_API_URL`  | Your Railway API URL, e.g. `https://f1rst-wash-api-production.up.railway.app` |

   Do **not** add a trailing slash.

3. **Redeploy** the Vercel project (e.g. **Deployments** → … → **Redeploy**) so the new variable is baked into the build.

After redeploy, the booking form will send requests to Railway instead of `/api` on Vercel (which was 404).

---

## 3. Quick check

- Open your Vercel site → go to **Book** → pick date/time, fill name/phone → submit.
- If it works, you’ll see a success message and the booking is stored in the API (and you get an email if SMTP is set).
- If you see “Cannot reach the booking server”, check:
  - `VITE_API_URL` in Vercel is correct and you redeployed after adding it.
  - The Railway service is running and the domain is correct.
  - Railway env vars (especially `FRONTEND_URL` if you use it) are set.

---

## Production vs localhost – what’s different

| Thing | Localhost | Production (deploy) |
|-------|-----------|---------------------|
| **Admin dashboard** | `/admin` – no navbar; password from `.env` (`ADMIN_KEY`) | Same URL: `https://your-site.vercel.app/admin`. **Set `ADMIN_KEY` in Railway** (API env) so the same password protects the API. |
| **API URL** | Vite proxies `/api` to `localhost:3336` – no `VITE_API_URL` needed | **Set `VITE_API_URL` in Vercel** to your Railway API URL so the frontend can call the API. |
| **Booking flow** | Works with proxy | Works after `VITE_API_URL` is set and Vercel is redeployed. |
| **Data** | SQLite in `server/data/` on your PC | On Railway: set **`DATA_DIR=/tmp/data`** (or use a Volume for persistence). |
| **Email** | Optional (SMTP not configured = no email) | Set **SMTP_*** in Railway** if you want booking notifications. |

So when you deploy:

1. **Railway:** Add `ADMIN_KEY` (same password you use locally, e.g. `F1RSTWASH`) and any other env vars from the table above.
2. **Vercel:** Add `VITE_API_URL` = your Railway API URL, then redeploy.
3. Open `https://your-vercel-url.vercel.app/admin` on any device and sign in with that password – it will behave like localhost except it’s live.

---

## Summary

| Where     | What runs |
|----------|-----------|
| **Vercel**  | Frontend (React). Redeploy when you change code; set `VITE_API_URL` to your API URL. |
| **Railway** | Booking API (Express + SQLite + email). Runs 24/7; no need to run `npm run dev:api` on your machine. |

Once both are deployed and `VITE_API_URL` is set, customers can book 24/7 without you running anything in the terminal.
