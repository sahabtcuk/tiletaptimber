# TileTapTimber — Vercel Deployment Guide (for Developer)

This package contains the complete, production-ready website for **TileTapTimber** (`www.tiletaptimber.co.uk`), including:
- Homepage (`index.html`), 17 service pages (`/services/*`), Contact (`/contact`), and Free Quote (`/free-quote`)
- Live Shared Booking Schedule (`/api/bookings.js` + `booking.js` + `booking.css`) supporting Morning (`09:00–13:00`), Afternoon (`14:00–18:00`, with 1h break `13:00–14:00`), Full Day (`09:00–18:00`), and Multi-Day (`2–5 consecutive full days`)
- Private Owner Admin Dashboard (`/admin`) with Day Off controls, Slot Blocking, Booking Management, UK Standard Invoice / Receipt Builder (`Your Invoice` / `Your Invoice / Receipt`), and UK Self-Assessment Tax Year (`6 Apr – 5 Apr`) Earnings & CSV/PDF Export
- Brand & Marketing Tools:
  - `/brand/card` — 2-Sided UK Business Card Studio (`85×55mm`, 600 DPI PNG, Vector SVG, Print PDF)
  - `/brand/tshirt` — T-Shirt & Workwear Print Kit (`www.tiletaptimber.co.uk`, 4000px transparent PNG + Vector SVG)
  - `/ad/bidet-shower` — 15s Animated Facebook Video Ad Studio (1:1, 4:5, 9:16 HD export)

---

## Quick Vercel Deployment (3 Minutes)

No build step or `npm install` is required — all frontend pages are static HTML/CSS/JS, and `/api/bookings.js` uses native Node.js `fetch` with zero third-party dependencies.

### 1. Deploy to Vercel
- Import this folder (or GitHub repo) into Vercel as a standard **Other / Static + Serverless Functions** project (Framework Preset: **Other**, Build Command: *(leave empty)*, Output Directory: *(leave empty / root `.`)*).
- Connect your custom domain: **`www.tiletaptimber.co.uk`** and **`tiletaptimber.co.uk`**.

### 2. Attach a Private Vercel Blob Store (Required for Live Bookings, Invoices & Tax Data)
1. In the Vercel project dashboard, go to **Storage → Create Database → Blob**.
2. Choose **Private** access (recommended region: **London `lhr1`**) and connect it to this project.
3. Vercel will automatically set the `BLOB_READ_WRITE_TOKEN` environment variable for Production & Preview.

> Note: `/api/bookings.js` uses the official Vercel Blob REST API v12 (`x-vercel-blob-access: private`, `?cache=0`, ETag concurrency protection) and stores `bookings.json` privately. Public `GET /api/bookings` only exposes anonymized slot availability and never exposes customer details, invoices, or bank settings.

### 3. Set Admin PIN Environment Variable
In **Project Settings → Environment Variables**, add (see `.env.example`):
- **Key:** `ADMIN_PIN`
- **Value:** `<ask-owner-for-secret-pin>` *(required — `/admin` login will reject requests if unset)*
- **Environments:** Production & Preview

Redeploy once after adding the Blob store & `ADMIN_PIN`.

### 4. Verify Live Endpoints
- `https://www.tiletaptimber.co.uk/` — Homepage
- `https://www.tiletaptimber.co.uk/api/bookings` — Returns HTTP `200` JSON slot availability
- `https://www.tiletaptimber.co.uk/admin` — Owner Admin Login (uses `ADMIN_PIN` env var)
- `https://www.tiletaptimber.co.uk/brand/card` — 2-Sided UK Business Card Studio
- `https://www.tiletaptimber.co.uk/brand/tshirt` — Workwear Print Kit
- `https://www.tiletaptimber.co.uk/ad/bidet-shower` — Bidet Shower Facebook Video Ad Studio

---

## Security Note
`.env.local`, `.vercel/`, and `.git/` were intentionally excluded from this package so no personal tokens are shared.
