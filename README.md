# 🚗 VehicleBook — Full-Stack Vehicle Rental System

A premium vehicle rental management platform with real-time GPS tracking, KYC verification, and admin fleet control.

---

## ✅ Project Completion Checklist

### Files Created
```
vehicle book/
├── index.html                   ✅ Login / Register (Email + Google OAuth)
├── dashboard.html               ✅ User Dashboard (stats, bookings, SOS)
├── verify.html                  ✅ Document Upload Portal (Drag & Drop)
├── catalog.html                 ✅ Vehicle Booking Catalog + Price Calculator
├── tracker.html                 ✅ Live GPS Tracker (Leaflet Maps)
├── supabase-schema.sql          ✅ Full DB Schema + RLS + Trigger + Sample Data
├── .env.example                 ✅ Environment variables template
├── assets/
│   ├── css/
│   │   ├── main.css             ✅ Global Design System (dark theme)
│   │   ├── auth.css             ✅ Auth split-layout styles
│   │   ├── dashboard.css        ✅ Dashboard component styles
│   │   ├── catalog.css          ✅ Vehicle card + filter styles
│   │   └── admin.css            ✅ Admin panel sidebar + fleet map
│   └── js/
│       ├── supabase-client.js   ✅ Supabase init + shared helpers
│       ├── auth.js              ✅ Login, Register, Google OAuth
│       ├── dashboard.js         ✅ Stats, booking history, SOS
│       ├── verify.js            ✅ Doc upload (drag-drop + Supabase Storage)
│       ├── catalog.js           ✅ Filtering, price calc, booking, realtime
│       ├── tracker.js           ✅ watchPosition → Supabase Realtime sync
│       ├── admin.js             ✅ Fleet stats, SOS alerts, revenue
│       └── fleet-map.js         ✅ Live markers, geofence + breach detection
├── admin/
│   ├── index.html               ✅ Admin Login (role-gated)
│   ├── dashboard.html           ✅ Admin Command Center
│   ├── verify-users.html        ✅ KYC Approval Interface
│   └── fleet-map.html           ✅ Live Fleet Tracking Map
├── php/
│   ├── config.php               ✅ Supabase REST config + helpers
│   ├── upload-docs.php          ✅ Document upload handler
│   ├── generate-invoice.php     ✅ HTML Invoice generator
│   └── send-alert.php           ✅ SOS alert + webhook sender
└── python/
    └── geofence_monitor.py      ✅ Haversine geofence daemon
```

---

## 🚀 Setup Instructions

### Step 1 — Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Note your **Project URL** and **anon public key** (Settings → API)
3. Also copy your **service_role key** (keep it secret — server-side only)

### Step 2 — Run the Database Schema

1. Open **Supabase Dashboard → SQL Editor**
2. Click **New Query**
3. Paste the entire contents of `supabase-schema.sql`
4. Click **Run**

This creates all tables, RLS policies, indexes, and sample vehicles.

### Step 3 — Enable Supabase Auth

1. Dashboard → **Authentication → Providers**
2. Enable **Email** (enabled by default)
3. For Google OAuth:
   - Enable **Google** provider
   - Add your Google OAuth Client ID and Secret
   - Add `http://localhost` and your domain to **Redirect URLs**

### Step 4 — Create Storage Bucket

1. Dashboard → **Storage → New Bucket**
2. Name: `kyc-documents`
3. Set to **Private** (not public)
4. Add policy: Allow authenticated users to upload to their own folder

### Step 5 — Fill in Credentials

Open `assets/js/supabase-client.js` and replace:
```js
const SUPABASE_URL     = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY_HERE';
```

Open `php/config.php` and replace:
```php
define('SUPABASE_URL',         'https://YOUR_PROJECT_ID.supabase.co');
define('SUPABASE_ANON_KEY',    'YOUR_ANON_KEY_HERE');
define('SUPABASE_SERVICE_KEY', 'YOUR_SERVICE_ROLE_KEY_HERE');
```

### Step 6 — Create Your First Admin User

1. Sign up through the app normally (creates a `customer` account)
2. Go to **Supabase Dashboard → Auth → Users** — copy your user UUID
3. Open **SQL Editor** and run:
```sql
UPDATE public.profiles
SET role = 'admin', verification_status = 'verified'
WHERE id = 'PASTE-YOUR-UUID-HERE';
```
4. Now log in at `admin/index.html`

### Step 7 — Run the Python Geofence Monitor

```bash
cd python
pip install supabase python-dotenv requests
cp ../.env.example .env
# Edit .env with your Supabase credentials
python geofence_monitor.py
```

### Step 8 — Serve with PHP (for backend features)

Using XAMPP/WAMP/Laragon:
1. Copy the entire `vehicle book` folder to `htdocs/` (XAMPP) or `www/` (WAMP)
2. Access at `http://localhost/vehicle book/`

For static-only preview (no PHP features):
- Just open `index.html` directly in your browser
- Upload docs and invoice will fall back to Supabase JS SDK only

---

## 🔑 Key Technical Decisions

| Feature | Implementation |
|---------|---------------|
| Auth | Supabase Auth (Email + Google OAuth) |
| Session | Supabase JWT — no manual cookie management |
| File Upload | Supabase Storage (JS) / PHP fallback |
| Double-booking prevention | Supabase RLS atomic update |
| GPS Tracking | `navigator.geolocation.watchPosition` → Supabase |
| Live Map Updates | Supabase Realtime `postgres_changes` subscription |
| Geofencing | Browser (Haversine JS) + Python daemon |
| Map | Leaflet.js (free, no API key) |
| Invoice | PHP-generated HTML (printable to PDF) |

---

## 🎨 Design System

- **Theme**: Dark mode with purple primary (`#6C63FF`) + orange accent (`#FF6B35`)
- **Fonts**: Space Grotesk (display) + Inter (body) from Google Fonts
- **Components**: Cards, badges, modals, toasts, filter chips — all CSS-only

---

## 📞 Support

For issues, check the browser Console (`F12`) for error messages.
All Supabase operations print descriptive errors via `showToast()`.
