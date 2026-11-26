/**
 * GLSL Shaders for HawaIQ Living Earth (Adapted from Carbonexo `components/planet/shaders.ts`).
 *
 * Preserves Carbonexo's real-time subsolar terminator lighting, open-ocean
 * specular sun glint, drifting cloud deck, and perspective-correct limb
 * scattering (`b = length(cross(cameraPosition, dir))`), while adding the
 * `smog` uniform (0 = clean atmosphere, 1 = dense particulate aerosol haze)
 * for HawaIQ's air-pollution visualization.
 */

export const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D waterMap;
  uniform vec3 sunDir;
  // Living World health: 0 = heavy pollution smog · 1 = clean emerald-blue atmosphere.
  uniform float vitality;
  // Aerosol particulate haze intensity (0..1) driven by PM2.5 / PM10.
  uniform float smog;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(sunDir);
    float ndl = dot(N, L);

    // Soft terminator: civil twilight spans a few degrees of arc.
    float day = smoothstep(-0.14, 0.2, ndl);

    vec3 rawDay = texture2D(dayMap, vUv).rgb;
    vec3 nightCol = texture2D(nightMap, vUv).rgb;
    float water = texture2D(waterMap, vUv).r;
    float land = 1.0 - water;

    // Vegetation already in the imagery: green dominant over red and blue.
    float veg = smoothstep(0.0, 0.06, rawDay.g - max(rawDay.r * 0.92, rawDay.b));
    float lum = dot(rawDay, vec3(0.299, 0.587, 0.114));

    // Degraded / high-smog: colour desaturates and shifts toward warm particulate umber.
    vec3 dry = vec3(lum * 1.08, lum * 0.96, lum * 0.82);
    vec3 parched = mix(mix(vec3(lum), rawDay, 0.32), dry, land * 0.42) * 0.80;
    // Clean / high-vitality: existing greenery deepens and seas read crisp.
    vec3 grown = rawDay * vec3(0.72, 1.24, 0.8) + vec3(0.0, 0.03, 0.008);
    vec3 lush = mix(rawDay, grown, land * (0.35 + 0.65 * veg) * (1.0 - smoothstep(0.55, 0.85, lum)));
    lush = mix(lush, rawDay * vec3(0.92, 1.02, 1.08), water * 0.6);

    float down = clamp(1.0 - vitality * 2.0, 0.0, 1.0);
    float up = clamp(vitality * 2.0 - 1.0, 0.0, 1.0);
    vec3 dayCol = mix(mix(rawDay, parched, down), lush, up);

    vec3 lit = dayCol * (0.05 + 1.15 * max(ndl, 0.0));

    // Sun glint on open water only (attenuated by thick aerosol haze).
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 260.0) * water * 0.26 * day * (1.0 - smog * 0.55);

    // City lights diffuse through nocturnal smog layers with a warm sodium-amber scatter.
    vec3 nightSide = nightCol * mix(1.95, 1.25, vitality) * mix(vec3(1.0, 0.78, 0.54), vec3(1.0), vitality) + dayCol * 0.012;

    // Atmospheric Rayleigh + Mie aerosol scattering approximation at the limb.
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);
    float dusk = smoothstep(-0.25, 0.0, ndl) * (1.0 - smoothstep(0.0, 0.35, ndl));
    vec3 cleanSky = mix(vec3(0.28, 0.58, 1.0), vec3(0.24, 0.86, 0.72), up * 0.55);
    vec3 smogSky = vec3(0.62, 0.49, 0.36);
    vec3 sky = mix(smogSky, cleanSky, smoothstep(0.0, 0.65, vitality) * (1.0 - smog * 0.65));
    vec3 rim = mix(sky, vec3(1.0, 0.52, 0.28), dusk * 0.6) * fres * (0.20 + 0.80 * day);

    vec3 col = mix(nightSide, lit, day) + spec * vec3(1.0, 0.94, 0.82) * (0.4 + 0.6 * vitality) + rim;
    // Mie aerosol veil over the lit hemisphere when PM2.5 smog intensity is elevated.
    float aerosolVeil = max(down, smog * 0.85);
    vec3 hazeTint = mix(vec3(0.36, 0.35, 0.34), vec3(0.54, 0.44, 0.33), smog);
    col = mix(col, hazeTint * (0.28 + 0.72 * day), aerosolVeil * (0.09 + 0.36 * fres));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const cloudFragment = /* glsl */ `
  uniform sampler2D cloudMap;
  uniform vec3 sunDir;
  uniform float opacity;
  uniform float smog;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  void main() {
    vec3 N = normalize(vNormalW);
    float ndl = dot(N, normalize(sunDir));
    float lit = smoothstep(-0.18, 0.3, ndl);
    float a = texture2D(cloudMap, vUv).r;
    // Tint cloud deck subtly warm-grey under heavy aerosol loading
    vec3 cloudTint = mix(vec3(1.0), vec3(0.88, 0.83, 0.76), smog * 0.55);
    vec3 col = cloudTint * (0.04 + 0.96 * lit);
    gl_FragColor = vec4(col, a * opacity * (0.2 + 0.8 * lit));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const atmosphereVertex = /* glsl */ `
  varying vec3 vPosW;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const atmosphereFragment = /* glsl */ `
  uniform vec3 sunDir;
  uniform float vitality;
  uniform float smog;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  void main() {
    // Exact, perspective-correct limb glow from Carbonexo.
    vec3 dir = normalize(vPosW - cameraPosition);
    float b = length(cross(cameraPosition, dir));
    float t = clamp((1.1 - b) / 0.1, 0.0, 1.0);
    float intensity = pow(t, 1.8);
    float sunward = smoothstep(-0.35, 0.45, dot(normalize(vNormalW), normalize(sunDir)));
    vec3 clear = mix(vec3(0.32, 0.64, 1.0), vec3(0.26, 0.9, 0.74), clamp(vitality * 2.0 - 1.0, 0.0, 1.0) * 0.5);
    vec3 smogHalo = mix(vec3(0.36, 0.44, 0.58), vec3(0.76, 0.52, 0.32), smog);
    vec3 lit = mix(smogHalo, clear, smoothstep(0.0, 0.6, vitality) * (1.0 - smog * 0.55));
    vec3 col = mix(vec3(0.04, 0.09, 0.22), lit, sunward);
    gl_FragColor = vec4(col * intensity * 1.12, intensity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
