# HawaIQ — GenAI Family Air-Pollution Intelligence Platform

**HawaIQ** is a real-time atmospheric intelligence and family respiratory decision-support application built with Next.js 14, TypeScript, Tailwind CSS, React Three Fiber / Three.js, Framer Motion, and grounded Gemini server-side tool calling.

---

## Five Integrated Product Screens

1. **Overview & 3D Globe (`/`)**: Carbonexo-derived interactive 3D WebGL Living Earth with real-time solar lighting, 28 global cities, 4 pollution layers (US EPA AQI, $\text{PM}_{2.5}$, $\text{PM}_{10}$, Smog), a 24-hour boundary-layer scrubber, and a 5-second morning briefing.
2. **Daily Planner (`/planner`)**: Chronological 24-hour family & student schedules (including `₹500` budget student and multi-generational family presets) with personalized inhaled dose savings.
3. **Exposure Digital Twin (`/twin`)**: Deterministic Before vs. After 24-hour inhaled $\text{PM}_{2.5}/\text{PM}_{10}$ dosimetry ($\mu\text{g/day}$) kept explicitly separate from transport carbon emissions ($\text{g CO}_2\text{e/day}$).
4. **Indoor Air Lab (`/home-lab`)**: Single-zone steady-state mass-balance calculator sizing room CADR ($\text{m}^3/\text{h}$ & CFM) across zero-cost, DIY Corsi-Rosenthal, and True HEPA tiers.
5. **Ask HawaIQ Assistant (`/assistant`)**: Conversational assistant backed by 4 deterministic server-side tools (`get_live_city_air_quality`, `simulate_exposure_digital_twin`, `calculate_home_air_lab`, `build_family_routine_plan`) and strict anti-hallucination guardrails.

---

## Local Development & Verification

```bash
npm ci
cp .env.example .env.local   # Optional: add GEMINI_API_KEY, GOOGLE_MAPS_AIR_QUALITY_API_KEY
npm run typecheck            # TypeScript strict check
npm run lint                 # ESLint (next/core-web-vitals)
npm test                     # Vitest unit & integration suites
npm run build                # Production Next.js build
npm run dev                  # Local dev server at http://localhost:3000
npm run test:e2e             # Playwright desktop + mobile smoke tests
```

## Documentation

- [System Architecture & API Boundary Reference](ARCHITECTURE.md)
- [Carbonexo UI Reuse & Adaptation Audit](REUSE_AUDIT.md)
- [Independent Cloud Run & Supabase Deployment Guide](DEPLOYMENT.md)
