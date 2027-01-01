# TileTapTimber — Developer Setup & Architecture Guide

Complete, production-ready static + Vercel serverless website for **TileTapTimber** (`www.tiletaptimber.co.uk`).

---

## 1. Tech Stack & Zero-Build Architecture
- **Frontend:** Pure static HTML5 + CSS3 + Vanilla JS (`styles.css`, `service.css`, `booking.css`, `main.js`, `booking.js`) — **no build step or `npm install` required**.
- **Backend API (Dual-Host Compatible):**
  - **Cloudflare Pages (Recommended — £0/month Commercial Free Tier):** [`functions/api/bookings.js`](./functions/api/bookings.js) (pure Web Standard Edge Function, zero Node dependencies, 100,000 req/day free + unlimited static bandwidth + free custom domain & SSL).
  - **Vercel (Alternative):** [`api/bookings.js`](./api/bookings.js) (Node.js serverless function).
- **Database Storage (Dual-Backend):**
  - **Option A (Recommended — Free, 5,000 req/hr):** Private GitHub JSON store (`bookings.json` in a private repo via `DATA_GH_REPO` + `DATA_GH_TOKEN`, with SHA optimistic concurrency locking + 60s in-memory read cache).
  - **Option B (Fallback):** Private Vercel Blob Store (`BLOB_READ_WRITE_TOKEN`).
- **Lead Email Notifications:** Web3Forms (`WEB3FORMS_KEY` in `main.js` & `booking.js`) + private persistence to `/api/bookings` (`type: 'quote'`) so all quotes also appear in `/admin`.
- **Location Autofill:** Free browser Geolocation API + `api.postcodes.io` (UK postcode lookup) + OpenStreetMap Nominatim reverse geocoding (`initLocationButtons()` in `booking.js`). Zero API keys required.

---

## 2. Project Structure

```text
/
├── index.html                  # Homepage (Hero, 4 service cards, reviews, quote form)
├── contact/index.html          # Contact page + quote form
├── free-quote/index.html       # Dedicated free quote page + live booking section
├── services/                   # 13 active service pages:
│   ├── bidet-shower-fitting/   # £100 fixed booking flow (booking.js drawer)
│   ├── tap-change/             # £100 fixed booking flow (booking.js drawer)
│   ├── tv-mounting/            # £100 fixed booking flow (booking.js drawer)
│   ├── bathroom-fitting/       # Inline Free Quote dropdown + 19 real photos + video
│   ├── carpentry/              # Inline Free Quote dropdown + 5 real photos
│   ├── door-fitting/           # Inline Free Quote dropdown + real photos + 30s video
│   ├── garden-outhouse-shed/   # Inline Free Quote dropdown + 3 real photos
│   ├── garden-slabs-gardening/ # Inline Free Quote dropdown + 5 real photos + 2 videos
│   ├── kitchen-fitting/        # Inline Free Quote dropdown + real photos + video
│   ├── plumbing/               # Inline Free Quote dropdown + 19 real photos + 40s video
│   ├── property-maintenance/   # Inline Free Quote dropdown + 21 real photos
│   ├── refurbishments/         # Inline Free Quote dropdown + 21 real photos
│   └── tiling/                 # Inline Free Quote dropdown + real photos + video
├── admin/index.html            # Owner Admin Dashboard (Calendar, Bookings, Quotations,
│                               # Cancel & Notify modal, UK Invoice/Receipt Builder, Tax Summary)
├── brand/
│   ├── card/index.html         # 2-Sided UK Business Card Studio (85×55mm, 600 DPI PNG/SVG/PDF)
│   └── tshirt/index.html       # Workwear / T-Shirt Print Kit (4000px PNG + SVG)
├── ad/bidet-shower/index.html  # 15s Animated Facebook Video Ad Studio
├── functions/api/bookings.js   # Cloudflare Pages Function (100% Free commercial hosting)
├── api/bookings.js             # Vercel Serverless Function (fallback/alternative)
├── styles.css                  # Global styles & Terracotta/Charcoal brand tokens
├── service.css                 # Service pages, clean 6-thumb hero slider, galleries & quote dropdown
├── booking.css                 # Live schedule calendar & booking drawer styles
├── main.js                     # Navigation, modals, quote form submit, animations
├── booking.js                  # Schedule widget, quote dropdowns, lightbox, GPS Use My Location
├── _redirects                  # Cloudflare Pages 301 permanent redirects for removed services
├── vercel.json                 # Vercel 301 permanent redirects for removed services
├── sitemap.xml                 # Clean XML sitemap (13 services + core pages)
└── .env.example                # Environment variable template
```

---

## 3. Quick Start (Local & Vercel Deployment)

### Run Locally
```bash
# Static preview (HTML/CSS/JS only):
npx serve .

# Full local dev including /api/bookings serverless function:
cp .env.example .env.local
# Fill in DATA_GH_REPO, DATA_GH_TOKEN, and ADMIN_PIN in .env.local
npx vercel dev
```

### Option A (Recommended — £0/Month Forever, Commercial Use Allowed): Deploy to Cloudflare Pages
1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com) and go to **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your GitHub repository (`tiletaptimber` or your fork):
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/` *(root)*
3. In **Settings → Variables and Secrets**, add 3 **Encrypted Secrets** (for Production & Preview):
   - `DATA_GH_REPO` — private GitHub repo storing `bookings.json` (e.g. `sahabtcuk/tiletaptimber-data`)
   - `DATA_GH_TOKEN` — fine-grained GitHub Personal Access Token with **Contents: Read & Write** permission on that private data repo only
   - `ADMIN_PIN` — secret PIN for `/admin` login
4. Go to **Custom domains → Set up a custom domain** and connect **`www.tiletaptimber.co.uk`** and **`tiletaptimber.co.uk`** (free SSL included automatically!).
5. Trigger a redeploy once after adding the 3 secrets. Everything (`/`, all 13 services, `/api/bookings`, `/admin`, `/brand/card`, and 301 `_redirects`) works at **£0/month forever**.

### Option B: Deploy to Vercel (Alternative)
1. Import the GitHub repo into Vercel (**Framework Preset:** `Other`, **Build Command:** leave empty, **Output Directory:** leave empty / root `.`).
2. Add Environment Variables in **Project Settings → Environment Variables** (Production & Preview):
   - `DATA_GH_REPO` — private GitHub repo storing `bookings.json` (e.g. `your-username/tiletaptimber-data`)
   - `DATA_GH_TOKEN` — fine-grained GitHub Personal Access Token with **Contents: Read & Write** permission on that private data repo only
   - `ADMIN_PIN` — secret PIN for `/admin` login (ask the site owner; `/admin` rejects login if unset)
   - *(Alternative to `DATA_GH_*`: attach a Private Vercel Blob Store so `BLOB_READ_WRITE_TOKEN` is set automatically.)*
3. Redeploy once after saving environment variables.

---

## 4. Brand Tokens & Styling Notes
- **Logo:** `/assets/logo-mark.svg`
- **Primary Brand Orange:** `#e04d0e` (hover `#c54008`), Accent `#ff641e`, Soft Tint `#fff0e6`
- **Architectural Charcoal:** `#161413` / `#261d18`
- **Warm Ceramic Cream:** `#faf9f7`
- **Cache Busting:** Static CSS/JS query strings (`styles.css?v=62`, `service.css?v=29`, `booking.css?v=9`, `main.js?v=41`, `booking.js?v=24`) are referenced across the 16 public HTML pages — bump the version when editing CSS/JS.
- **Media Optimization:** All real project photos are compressed HQ WebP under `/assets/<service>/real/` and videos are H.264 MP4 (`faststart`, portrait/landscape web-optimized).

---

## 5. Security Notes
- `.env.local` and `.vercel/` are gitignored and excluded from this repository.
- Customer bookings, quotations, invoices, and bank details live **only** in the separate private data store — public `GET /api/bookings` returns anonymized slot availability only.
- Never commit API tokens, personal access tokens, or `ADMIN_PIN` values into the repository.
