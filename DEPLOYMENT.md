# HawaIQ — Independent Deployment Guide

> [!IMPORTANT]
> **Strict Infrastructure Isolation**: HawaIQ is a completely independent product from Carbonexo. Never deploy HawaIQ to a Carbonexo Google Cloud project, Cloud Run service, or Supabase instance, and never reuse Carbonexo environment variables or secrets.

---

## 1. Local Development Setup

```bash
# 1. Clone the independent HawaIQ repository
git clone https://github.com/Namanns7cr7/Hawaiq.git
cd Hawaiq

# 2. Install dependencies
npm install

# 3. Copy the environment template
cp .env.example .env.local

# 4. Run validation & start development server
npm run typecheck
npm test
npm run dev
```

HawaIQ works out-of-the-box with zero private secrets by automatically connecting to the **Open-Meteo Copernicus CAMS Live Air Quality API** and the deterministic dosimetry/mass-balance engines.

---

## 2. Optional Cloud Integrations (`.env.local`)

| Variable | Description | Default / Fallback Behavior |
| :--- | :--- | :--- |
| `GOOGLE_MAPS_AIR_QUALITY_API_KEY` | Google Maps Air Quality API v1 key | Falls back to Open-Meteo Live Air Quality API (Copernicus CAMS) |
| `GEMINI_API_KEY` | Gemini / Vertex AI API key for narrative synthesis | Falls back to deterministic tool-grounded synthesis |
| `GOOGLE_CLOUD_PROJECT` | Isolated GCP project ID (e.g. `hawaiq-air-intelligence`) | Enforced by deploy scripts to reject any `*carbonexo*` ID |
| `NEXT_PUBLIC_SUPABASE_URL` | Dedicated HawaIQ Supabase project URL | Falls back to in-memory / session persistence |
| `SUPABASE_SERVICE_ROLE_KEY` | Dedicated HawaIQ Supabase service key | Falls back to in-memory / session persistence |
| `AQI_CACHE_TTL_SECONDS` | Server-side AQI cache TTL in seconds | `300` (5 minutes) |
| `AI_RATE_LIMIT_PER_MINUTE` | Per-instance AI endpoint quota per minute | `30` requests/min |

---

## 3. Supabase PostgreSQL Setup

1. Create a **new** Supabase project dedicated to HawaIQ (e.g., `hawaiq-production`).
2. Open the SQL Editor and execute [`database/schema.sql`](database/schema.sql) to create:
   - `hawaiq_family_profiles`
   - `hawaiq_aqi_cache`
   - `hawaiq_exposure_scenarios`
   - `hawaiq_assistant_logs`
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your Cloud Run service environment.

---

## 4. Google Cloud Run Deployment

HawaIQ compiles to a standalone Next.js container (`output: 'standalone'` in `next.config.mjs`) via the root [`Dockerfile`](Dockerfile).

### Linux / macOS / Cloud Shell
```bash
export GOOGLE_CLOUD_PROJECT="hawaiq-air-intelligence"
export GOOGLE_CLOUD_LOCATION="us-central1"
chmod +x deploy/cloudrun-deploy.sh
./deploy/cloudrun-deploy.sh
```

### Windows PowerShell
```powershell
$env:GOOGLE_CLOUD_PROJECT = "hawaiq-air-intelligence"
$env:GOOGLE_CLOUD_LOCATION = "us-central1"
.\deploy\cloudrun-deploy.ps1
```

Both deployment scripts contain a hard safety check that immediately aborts if `GOOGLE_CLOUD_PROJECT` contains `carbonexo`.
