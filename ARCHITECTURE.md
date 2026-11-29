# HawaIQ — System Architecture & Technical Reference

**HawaIQ** is a GenAI-powered family air-pollution intelligence platform built with Next.js 14 (App Router), TypeScript, Tailwind CSS, React Three Fiber / Three.js, Framer Motion, and server-side grounded AI tool calling.

---

## 1. Modular Project Structure

```text
app/                          Next.js App Router pages & REST API route handlers
├── page.tsx                  Screen 1 entry (Global Pollution & 3D Globe)
├── planner/page.tsx          Screen 2 entry (AI Family Routine Planner)
├── twin/page.tsx             Screen 3 entry (Exposure Digital Twin)
├── home-lab/page.tsx         Screen 4 entry (Indoor Air Lab)
├── assistant/page.tsx        Screen 5 entry (HawaIQ AI Assistant)
└── api/{aqi,planner,twin,home-lab,assistant,profile}/route.ts

components/
├── ui/GlassCard.tsx          Shared atmospheric card container
├── HawaIQShell.tsx           Navigation bar, city switcher, theme toggle & offline banner
├── planet/                   Carbonexo-derived 3D WebGL LivingEarth, shaders & EarthPoster
├── dashboard/                Screen 1 modular cards (MorningBriefing, HourlyHistogram, CityDirectory)
├── planner/                  Screen 2 modular cards (HouseholdConstraints, ScheduleTimeline)
├── twin/                     Screen 3 modular cards (TwinRoutineFormCard)
└── screens/                  Top-level screen composition modules

lib/
├── config/env.ts             Centralized, bounded server environment configuration
├── errors/api-error.ts       Typed HTTP error helpers & error narrowing
├── security/rate-limit.ts    Bounded per-IP sliding-window limiter & prompt sanitizer
├── validation/schemas.ts     Discriminated-union API & browser persistence validators
├── aqi/                      US EPA 2024 & India CPCB NAQI calculators, 28-city registry, Open-Meteo/Google AQI adapters
├── ai/                       Centralized Gemini / Vertex AI client + 4-tool grounded assistant
├── planner/                  Chronological family & student routine optimizer
├── exposure/                 24-hour inhaled PM2.5/PM10 dosimetry vs CO2e simulator
├── home-lab/                 Steady-state indoor particulate mass-balance & CADR engine
├── physics/                  Carbonexo damped springs & globe inertia physics
└── hawaiq-context.tsx        AbortController-guarded client context & household state
```

---

## 2. Gemini Request Lifecycle & Anti-Hallucination Guardrails

1. **Per-IP Rate Limiting & Validation (`app/api/assistant/route.ts`, `app/api/planner/route.ts`)**: Requests pass through `checkRateLimit(getClientIp(...))` and `validateAssistantRequest` / `validatePlannerRequest`. Empty, non-object, or oversized payloads fail fast with `HTTP 400`.
2. **Deterministic Tool Execution (`lib/ai/hawaiq-assistant.ts`)**: Before calling any LLM, the server runs up to four deterministic tools (`get_live_city_air_quality`, `simulate_exposure_digital_twin`, `calculate_home_air_lab`, `build_family_routine_plan`).
3. **Centralized Gemini Client (`lib/ai/gemini-client.ts`)**:
   - Wraps user queries in `<user_query>` XML delimiters after stripping control characters (`sanitizeUserPrompt`).
   - Resolves either `GEMINI_API_KEY` (Google Generative Language API) or Cloud Run Metadata Server ADC tokens for Vertex AI (`GOOGLE_CLOUD_PROJECT`) with bounded `AbortController` timeouts (`5.5s–6s`) and zero paid retry loops.
   - Validates model output against strict numerical grounding predicates (exact AQI / PM2.5 figures must match server tool results). If unconfigured, timed out, rate-limited, or ungrounded, the server cleanly returns the deterministic tool-grounded reply without fabricating values.

---

## 3. Pollution API Integration & Dual AQI Scales (`lib/aqi/*`)

- **Three-Tier Retrieval (`lib/aqi/live-service.ts`)**:
  1. Optional Google Maps Air Quality API (`GOOGLE_MAPS_AIR_QUALITY_API_KEY`).
  2. Open-Meteo Copernicus CAMS Live Air Quality API queried in each city's local IANA `timezone` with bounded `4.5s` timeout.
  3. Calibrated diurnal regional baseline (explicitly labelled `Reference baseline` / `Offline fallback` in the UI—never disguised as live measurements).
- **Caching**: In-memory TTL cache bounded via `getAqiCacheTtlMs()` (`AQI_CACHE_TTL_SECONDS`, default `300s`).
- **Explicit Scales (`lib/aqi/epa.ts`)**: Implements both **US EPA 2024** $\text{PM}_{2.5}/\text{PM}_{10}$ piecewise breakpoints (used across city telemetry) and **Indian CPCB NAQI** categories (`pm25ToCpcbAqi`, `pm10ToCpcbAqi`, `getCpcbAqiBand`).

---

## 4. Exposure, Indoor Mass Balance & Server/Client Separation

- **Dosimetry vs. Carbon Emissions (`lib/exposure/digital-twin.ts`)**: Computes hourly inhaled dose ($\mu\text{g/day}$) using US EPA *Exposure Factors Handbook* (Ch. 6) minute ventilation rates and Chen & Zhao (2011) infiltration factors, while reporting transport emissions ($\text{g CO}_2\text{e/day}$) separately.
- **Indoor Air Lab (`lib/home-lab/indoor-air-lab.ts`)**: Models $C_{\text{in}} = \frac{P \cdot \lambda_v \cdot C_{\text{out}} + S_{\text{in}}/V}{\lambda_v + \lambda_d + \text{CADR}/V}$ (Nazaroff, 2004; ASHRAE 62.2).
- **Strict Server/Client Boundary**: Client components interact strictly with validated `/api/*` endpoints and share pure domain modules (`lib/aqi/epa.ts`, `lib/exposure/digital-twin.ts`, `lib/home-lab/indoor-air-lab.ts`, `lib/validation/schemas.ts`). Server credentials stay inside `lib/config/env.ts`.

---

## 5. Quality Gates, Testing & Deployment

- **Typecheck & Lint**: `npm run typecheck` · `npm run lint`
- **Unit & Integration Tests**: `npm test` (Vitest)
- **Production Build & E2E**: `npm run build` · `npm run test:e2e` (Playwright across desktop & mobile)
- **CI Pipeline**: [.github/workflows/ci.yml](.github/workflows/ci.yml) runs secret scan, typecheck, lint, unit/integration tests, and production build on every push/PR to `main`.
- **Cloud Run Deployment**: Independent containerized build ([Dockerfile](Dockerfile)) and Cloud Run script ([deploy/cloudrun-deploy.ps1](deploy/cloudrun-deploy.ps1) / [deploy/cloudrun-deploy.sh](deploy/cloudrun-deploy.sh)).
