# HawaIQ — Carbonexo UI Reuse & Adaptation Audit

## 1. Source Repository & Read-Only Inspection Guarantee

- **Source Repository**: `https://github.com/Namanns7cr7/Carbonexo.git`
- **Destination Repository**: `https://github.com/Namanns7cr7/Hawaiq.git`
- **Inspection Method**: Isolated read-only clone inside scratch space. The local `Carbonexo` directory and remote `Carbonexo` repository were **never** modified, touched, formatted, committed, or pushed to.
- **Primary Source Commit Audited**: `88176640d5324e42c66d5e0a8cc87c73d689b8d4` (`8817664`, `origin/main`)

### Branch Verification Table

| Requested Branch | Exists on Remote? | Commit SHA | Audit Findings |
| :--- | :--- | :--- | :--- |
| `main` | **Yes** | `8817664` | Contains the complete merged living-world 3D globe (`components/planet/*`), physical camera inertia (`lib/physics/*`), magnetic buttons/cards (`components/physics/*`), and NASA public-domain textures (`public/experience/earth/*`). Selected as the canonical source baseline. |
| `sak` | **Yes** | `2ad7b61` | Earlier PR merge (`Merge PR #2: living-world integration`); already merged into `main`. |
| `feat/carbonexo-living-world` | **Yes** | `ed67a0c` | Original living-world branch; all globe, shader, and physics modules were subsequently merged and refined in `main`. |
| `feature/living-world-integration` | **Yes** | `60c6b04` | Integration branch for living-world components; merged into `main`. |
| `feature/cinematic-experience` | **No** | N/A | Does not exist as a standalone branch on remote; its scroll-driven camera path (`lib/experience/journey.ts` and `components/journey/PlanetJourney.tsx`) is present in `main`. |
| `feature/living-planet-physics` | **No** | N/A | Does not exist as a standalone branch on remote; its damped-spring & inertial globe body (`lib/physics/spring.ts` and `lib/physics/globe.ts`) is present in `main`. |

---

## 2. Reused & Adapted Components Matrix

| Source Path in Carbonexo (`8817664`) | Destination Path in HawaIQ | Reuse Mode | Adaptation Details for HawaIQ |
| :--- | :--- | :--- | :--- |
| `lib/physics/spring.ts` | `lib/physics/spring.ts` | **Copied Verbatim** | Semi-implicit sub-stepped Euler damped spring (`stepSpring`), exponential velocity decay (`decay`), angle wrapping (`nearestAngle`), rubber-banding, and tuned `SPRINGS` presets (`camera`, `zoom`, `limit`, `health`). |
| `lib/physics/globe.ts` | `lib/physics/globe.ts` | **Copied Verbatim** | Physical 3D camera body (`GlobeBody`) with `follow`, `drag`, and `free` inertial glide modes, pointer surface tracking, pinch/wheel zoom clamping, and mid-flight camera pull-back. |
| `lib/physics/physics.test.ts` | `lib/physics/physics.test.ts` | **Copied Verbatim** | Unit test suite verifying spring convergence, critical damping, antimeridian shortest-path flight, inertial glide decay, and rubber-band latitude limits. |
| `lib/experience/geo.ts` | `lib/experience/geo.ts` | **Copied Verbatim** | Geographic spherical trigonometry (`latLonToVec3`, `vec3ToLatLon`, `angularDistance`, `slerpLatLon`, `easeInOutCubic`, `flightSeconds`) matching Three.js `SphereGeometry` UV layout. |
| `lib/experience/sun.ts` | `lib/experience/sun.ts` | **Copied Verbatim** | Real-time NOAA astronomical solar declination, equation of time, and `subsolarPoint()` driving the live day/night terminator on both the 3D globe and CSS poster fallback. |
| `lib/experience/quality.ts` | `lib/experience/quality.ts` | **Copied Verbatim** | Device-tier WebGL render budgets (`earthQuality`), DPR clamping, sphere segment counts, texture resolution map (`EARTH_TEXTURES`), and NASA public-domain attribution string (`EARTH_IMAGERY_CREDIT`). |
| `lib/experience/rail.ts` | `lib/experience/rail.ts` | **Copied Verbatim** | Horizontal drag-constraint math for `InertialRail`. |
| `lib/motion.ts` & `lib/motion.test.ts` | `lib/motion.ts` & `lib/motion.test.ts` | **Copied Verbatim** | Motion capability tier resolver (`full`, `lite`, `still`), `prefers-reduced-motion` compliance, duration scaling, and Framer Motion variant factories. |
| `lib/useMotionTier.ts` | `lib/useMotionTier.ts` | **Copied Verbatim** | Client hook probing `prefers-reduced-motion`, `navigator.deviceMemory`, `hardwareConcurrency`, and one-shot cached WebGL context availability (`hasWebGL`). |
| `components/physics/index.tsx` | `components/physics/index.tsx` | **Copied Verbatim** | `MagneticButton`, `TactileCard`, `InertialRail`, and `Celebrate` spring-physics DOM primitives. |
| `components/planet/EarthPoster.tsx` & `planet.module.css` | `components/planet/EarthPoster.tsx` & `planet.module.css` | **Copied Verbatim** | Non-WebGL CSS fallback disc using the same NASA Blue Marble & Black Marble textures and live astronomical terminator shading for reduced-motion or WebGL-unsupported devices. |
| `components/ui/GlassCard.tsx` & `components/Reveal.tsx` | `components/ui/GlassCard.tsx` & `components/Reveal.tsx` | **Copied Verbatim** | Dark glassmorphic container with subtle atmospheric emerald glow and Framer Motion scroll-reveal wrapper. |
| `tailwind.config.ts` & `app/globals.css` | `tailwind.config.ts` & `app/globals.css` | **Copied Verbatim** | Living-world design tokens (`--bg`, `--surface`, `--lime`, `--canopy`, `--midnight`, `--void`, `--sunlight`, `--mint`, `--elev-1..4`), typography variables, and `@media (prefers-reduced-motion: reduce)` guards. |
| `components/planet/shaders.ts` | `components/planet/shaders.ts` | **Adapted for AQI** | Preserved `earthVertex`, `earthFragment`, `cloudFragment`, `atmosphereVertex`, and perspective-correct `atmosphereFragment`. Added the `smog` uniform ($0\dots 1$) to render Mie/Rayleigh particulate aerosol haze, warm sodium-amber night-light scatter under heavy smog, and tinted cloud decks. |
| `components/planet/EarthCanvas.tsx` | `components/planet/EarthCanvas.tsx` | **Adapted for AQI** | Preserved off-main-thread `ImageBitmapLoader` texture pipeline, `PhysicsRig`, and `Route` arcs. Replaced country CO₂/Grid markers with geographically grounded 3D city `PollutionMarker` spikes (`aqi`, `pm25`, `pm10`, `smog`), concentric surface aerosol dispersion halos, and 24-hour `hourOffset` time scrubbing. |
| `components/planet/LivingEarth.tsx` | `components/planet/LivingEarth.tsx` | **Adapted for AQI** | Preserved lazy dynamic loading (`ssr: false`), `IntersectionObserver` lifecycle, `WebGLBoundary`, keyboard navigation, and zoom controls. Connected camera target anchors and shader `vitality`/`smog` uniforms to `CityPollutionSnapshot` telemetry. |

---

## 3. What Was Explicitly Excluded from Carbonexo

To ensure strict product independence and zero coupling:
- **Excluded**: All Carbonexo Spring Boot (`backend/`) and FastAPI (`backend-py/`) backend code.
- **Excluded**: All Carbonexo carbon-footprint tracking, green-credit minting, bill OCR scanning, ESG reporting, and EcoMind carbon coach logic.
- **Excluded**: All Carbonexo authentication (`lib/api/auth.ts`, `GoogleSignInButton.tsx`), database migrations (`database/migrations/V1..V17`), GCP project IDs, and deployment scripts.

---

## 4. Third-Party Asset Licensing & Attribution

| Asset File | Source & License | Attribution in HawaIQ |
| :--- | :--- | :--- |
| `public/experience/earth/day-2k.jpg`, `day-4k.jpg` | NASA Visible Earth — *Blue Marble: Next Generation* (Public Domain, 17 U.S.C. § 105) | Displayed in globe caption (`EARTH_IMAGERY_CREDIT`) and footer. |
| `public/experience/earth/night-2k.jpg`, `night-4k.jpg` | NASA Earth Observatory — *Black Marble* (Public Domain) | Displayed in globe caption and footer. |
| `public/experience/earth/clouds-2k.jpg`, `water-2k.jpg`, `bump-2k.jpg` | NASA Visible Earth composites via `three-globe` (Public Domain / MIT) | Displayed in globe caption and footer. |
| Live & Reference Air Quality Telemetry | Open-Meteo Air Quality API / Copernicus Atmosphere Monitoring Service (CAMS) & WHO Global Air Quality Database (CC BY 4.0) | Linked with live provenance badge on every screen. |
