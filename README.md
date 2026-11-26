# HawaIQ — GenAI Family Air-Pollution Intelligence Platform

**HawaIQ** is a real-time atmospheric intelligence and family respiratory decision-support application built with Next.js 14, TypeScript, Tailwind CSS, React Three Fiber / Three.js, Framer Motion, and grounded Gemini server-side tool calling.

---

## Five Integrated Product Screens

### 1. Global Pollution Intelligence (`/`)
- **Carbonexo-Powered 3D Living Earth Globe**: Real-time astronomical solar terminator (`subsolarPoint`), NASA Blue Marble & Black Marble 2K/4K textures decoded off the main thread (`ImageBitmapLoader`), drifting cloud deck, and spring-physics camera inertia (`GlobeBody`).
- **4 Atmospheric Data Layers**: Switch dynamically between **US EPA AQI (0–500)**, **Fine PM2.5 ($\mu\text{g/m}^3$)**, **Coarse PM10 ($\mu\text{g/m}^3$)**, and **Atmospheric Smog & Boundary-Layer Haze** (`smog` and `vitality` GLSL shader uniforms).
- **24-Hour Diurnal Boundary-Layer Scrubber**: Scrub across all 24 local hours to watch morning/evening thermal inversion spikes vs afternoon convective solar mixing troughs evolve on the 3D globe.
- **Transboundary Aerosol Corridors**: Visualize major regional transport plumes (*Indo-Gangetic Plain Plume*, *East Asian Continental Outflow*, *Arabian Shamal Dust Corridor*, *Western European Maritime Stream*).

### 2. AI Family Routine Planner (`/planner`)
- Personalized hour-by-hour daily schedules grounded in the active city's 24-hour particulate forecast.
- Dynamically adapts outdoor activity windows, maximum duration caps, respirator grades, and indoor HEPA schedules across 6 physiological profiles: **Toddler (1–5 yrs)**, **School-Age Child (6–14 yrs)**, **Working Adult (18–60 yrs)**, **Older Adult / Grandparent (65+ yrs)**, **Asthma / Sensitive Airways**, and **Expectant Mother**.

### 3. Exposure Digital Twin (`/twin`)
- Deterministic **Before (Baseline Routine)** vs **After (HawaIQ Intervention Routine)** respiratory dosimetry simulator.
- Calculates cumulative 24-hour inhaled $\text{PM}_{2.5}$ and $\text{PM}_{10}$ mass ($\mu\text{g/day}$) using US EPA *Exposure Factors Handbook* (Chapter 6) age- and exertion-specific minute ventilation rates ($\text{m}^3/\text{h}$) and Chen & Zhao (2011) microenvironment infiltration factors.

### 4. Home Air Lab (`/home-lab`)
- Single-zone steady-state indoor particulate mass-balance calculator ($C_{\text{in}} = \frac{P \cdot \lambda_v \cdot C_{\text{out}} + S_{\text{in}}/V}{\lambda_v + \lambda_d + \text{CADR}/V}$).
- Sizes required Clean Air Delivery Rate ($\text{CADR}$ in $\text{m}^3/\text{h}$ and $\text{CFM}$) for target Air Changes per Hour ($\text{ACH}$) and compares evidence-graded interventions across 4 budget tiers ($0 behavioral protocol, DIY Corsi-Rosenthal MERV-13 box filter, True HEPA H13 purifier, and whole-home sanctuary envelope sealing).

### 5. HawaIQ Assistant (`/assistant`)
- Conversational AI assistant executing 4 deterministic server-side tools (`get_live_city_air_quality`, `simulate_exposure_digital_twin`, `calculate_home_air_lab`, `build_family_routine_plan`).
- Strictly enforces anti-hallucination guardrails: **never invents AQI readings, medical diagnoses/prescriptions, or ungrounded exposure reduction percentages**, and renders a full Server-Side Tool Execution Audit Trace on every reply.

---

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

## Documentation

- [Carbonexo UI Reuse & Adaptation Audit](REUSE_AUDIT.md)
- [System Architecture & Mathematical Models](ARCHITECTURE.md)
- [Independent Cloud Run & Supabase Deployment Guide](DEPLOYMENT.md)
