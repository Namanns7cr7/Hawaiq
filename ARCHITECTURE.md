# HawaIQ — System Architecture & Technical Reference

**HawaIQ** is a GenAI-powered family air-pollution intelligence platform built with Next.js 14 (App Router), TypeScript, Tailwind CSS, React Three Fiber / Three.js, Framer Motion, and server-side grounded AI tool calling.

```mermaid
flowchart LR
  subgraph Client["Frontend (Next.js 14 + React Three Fiber)"]
    S1["1. Global Pollution Intelligence\n(3D LivingEarth + 24h Scrubber)"]
    S2["2. AI Family Routine Planner\n(Profile-Adaptive Schedule)"]
    S3["3. Exposure Digital Twin\n(Before/After Dosimetry)"]
    S4["4. Home Air Lab\n(Mass-Balance & CADR)"]
    S5["5. HawaIQ Assistant\n(Grounded Chat + Tool Trace)"]
  end

  subgraph Server["Next.js App Router API & Grounding Layer"]
    A1["GET /api/aqi"]
    A2["POST /api/planner"]
    A3["POST /api/twin"]
    A4["POST /api/home-lab"]
    A5["POST /api/assistant"]
    T1["Tool: get_live_city_air_quality"]
    T2["Tool: simulate_exposure_digital_twin"]
    T3["Tool: calculate_home_air_lab"]
    T4["Tool: build_family_routine_plan"]
  end

  subgraph External["External Data, AI & Storage"]
    G["Google Maps Air Quality API"]
    O["Open-Meteo Copernicus CAMS Live API"]
    V["Vertex AI / Gemini 2.5 Flash"]
    DB["Supabase PostgreSQL"]
  end

  S1 --> A1
  S2 --> A2
  S3 --> A3
  S4 --> A4
  S5 --> A5
  A1 --> G
  A1 --> O
  A2 --> V
  A5 --> T1 & T2 & T3 & T4
  A5 --> V
  Server --> DB
```

---

## 1. 3D Atmospheric Globe & Shader Pipeline (`components/planet/*`)

HawaIQ reuses Carbonexo's physical globe engine (`GlobeBody` in `lib/physics/globe.ts` + damped springs in `lib/physics/spring.ts`) and extends the WebGL shaders (`components/planet/shaders.ts`) for atmospheric aerosol intelligence:

1. **Real Astronomical Lighting (`lib/experience/sun.ts`)**: Computes solar declination and the equation of time (`subsolarPoint()`) so the day/night terminator matches Earth's real illumination at the viewer's clock time.
2. **Dynamic `vitality` and `smog` Uniforms**:
   - `vitality` ($0 \dots 1$, derived via `vitalityFromAqi(aqi)`) and `smog` ($0 \dots 1$, derived via `smogFromPm25(pm25)`) are spring-integrated every frame (`stepSpring(..., SPRINGS.health, dt)`).
   - High particulate loading (`smog -> 1`) attenuates open-ocean specular sun glint, shifts limb scattering from Rayleigh cyan-blue to Mie aerosol amber-umber, and renders a realistic particulate veil across the lit hemisphere.
3. **Geographically Grounded 3D Markers & Aerosol Plumes**:
   - 28 global cities are mapped via `latLonToVec3` to exact equirectangular UV positions on the unit sphere.
   - Each city renders a spring-animated 3D vertical stem (`PollutionMarker`), a surface-tangent aerosol dispersion ring (`circleGeometry`), and a targeting ring when selected.
   - Four transboundary aerosol corridors (`TRANSBOUNDARY_CORRIDORS`) render animated 3D great-circle trajectories (`slerpLatLon`).
4. **Resilience & Accessibility**:
   - Off-main-thread texture decoding via `THREE.ImageBitmapLoader`.
   - `IntersectionObserver` pauses the WebGL render loop (`frameloop="never"`) when off-screen or when the browser tab is hidden.
   - Automatic downgrade to the CSS `<EarthPoster />` when `prefers-reduced-motion: reduce` is active, on low-memory devices (`MotionTier !== 'full'`), or on WebGL context loss.

---

## 2. Deterministic Mathematical Engines

### A. US EPA 2024 AQI Breakpoints (`lib/aqi/epa.ts`)
Implements the revised 2024 US EPA piecewise linear breakpoint equations for $\text{PM}_{2.5}$ ($0.0\text{–}9.0\ \mu\text{g/m}^3 \rightarrow \text{AQI } 0\text{–}50$, $9.1\text{–}35.4 \rightarrow 51\text{–}100$, $35.5\text{–}55.4 \rightarrow 101\text{–}150$, $55.5\text{–}125.4 \rightarrow 151\text{–}200$, $125.5\text{–}225.4 \rightarrow 201\text{–}300$, $225.5\text{–}500.4 \rightarrow 301\text{–}500$) and $\text{PM}_{10}$.

### B. Exposure Digital Twin Dosimetry (`lib/exposure/digital-twin.ts`)
Calculates cumulative 24-hour inhaled particulate dose ($\mu\text{g/day}$) across 24 hourly activity slots:

$$\text{Dose}_{\text{PM}_{2.5}} (\mu\text{g}) = \sum_{h=0}^{23} C_{\text{ambient}}(h) \cdot F_{\text{inf}}(\text{env}_h) \cdot \bigl(1 - \eta_{\text{mask}}(h)\bigr) \cdot \bigl(1 - \eta_{\text{HEPA}}(h)\bigr) \cdot \dot{V}_E(\text{role}, \text{activity}_h) \cdot \Delta t$$

- **Minute Ventilation Rates ($\dot{V}_E$, $\text{m}^3/\text{h}$)**: Sourced from US EPA *Exposure Factors Handbook* Chapter 6 across 6 physiological profiles (`toddler`, `child`, `adult`, `senior`, `asthmatic`, `pregnant`) and 5 exertion levels (`sleep`, `rest`, `light`, `moderate`, `vigorous`).
- **Microenvironment Penetration Factors ($F_{\text{inf}}$)**: Sourced from Chen & Zhao (2011) *Atmospheric Environment*.

### C. Home Air Lab Single-Zone Mass Balance (`lib/home-lab/indoor-air-lab.ts`)
Computes steady-state indoor $\text{PM}_{2.5}$ ($\mu\text{g/m}^3$) and required Clean Air Delivery Rate ($\text{CADR} = V \times \text{ACH}_{\text{target}}$):

$$C_{\text{indoor}} = \frac{P \cdot \lambda_v \cdot C_{\text{outdoor}} + \frac{S_{\text{indoor}}}{V}}{\lambda_v + \lambda_d + \frac{\text{CADR}}{V}}$$

---

## 3. Anti-Hallucination AI Guardrails (`lib/ai/hawaiq-assistant.ts`)

1. **Mandatory Server-Side Tool Execution**: Every assistant turn executes deterministic tools (`get_live_city_air_quality`, `simulate_exposure_digital_twin`, `calculate_home_air_lab`, `build_family_routine_plan`) before generating text.
2. **Numerical Verification**: Any Gemini completion is checked to ensure the exact grounded AQI and $\text{PM}_{2.5}$ figures from the tool output are preserved; otherwise the deterministic tool-grounded response is returned.
3. **Clinical Boundary Guard**: Requests asking for medication dosages, steroids, or medical diagnoses trigger an explicit clinical boundary notice.
