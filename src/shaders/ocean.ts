// Gerstner ocean: 4 summed octaves displaced in the vertex shader, analytic
// normals (GPU Gems ch.1 formulation), depth-based color + foam hooks in the
// fragment shader. Template-string GLSL per CLAUDE.md.

export const OCEAN_WAVE_COUNT = 4;

export const oceanVertexShader = /* glsl */ `
#define NUM_WAVES ${OCEAN_WAVE_COUNT}

uniform float uTime;
uniform float uWaveSpeedMul;
uniform float uFadeStart;
uniform float uFadeEnd;
uniform vec2 uWaveDir[NUM_WAVES];
uniform float uWaveAmp[NUM_WAVES];
uniform float uWaveLen[NUM_WAVES];
uniform float uWaveSteep[NUM_WAVES];

// Big-swell packet: one extra long wave inside a traveling gaussian envelope.
// Mirrored on the CPU in src/systems/waves.ts — keep the math identical.
uniform float uSwellAmp;
uniform vec2 uSwellDir;
uniform float uSwellLen;
uniform float uSwellCenter; // scalar position of the packet along uSwellDir
uniform float uSwellSigma;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vCrest;

void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vec2 X = wp.xz;

  // Fade wave amplitude with distance so the near mesh meets the flat far
  // ring seamlessly (and far shading stays calm).
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, distance(X, cameraPosition.xz));

  vec3 disp = vec3(0.0);
  float nx = 0.0;
  float ny = 0.0;
  float nz = 0.0;
  float crest = 0.0;

  for (int i = 0; i < NUM_WAVES; i++) {
    float k = 6.28318530718 / uWaveLen[i];
    float w = sqrt(9.81 * k) * uWaveSpeedMul; // deep-water dispersion
    float a = uWaveAmp[i] * fade;
    float q = uWaveSteep[i];
    vec2 d = uWaveDir[i];
    float f = k * dot(d, X) - w * uTime;
    float s = sin(f);
    float c = cos(f);

    disp += vec3(q * a * d.x * c, a * s, q * a * d.y * c);

    float wa = k * a;
    nx += d.x * wa * c;
    nz += d.y * wa * c;
    ny += q * wa * s;
    crest += q * s;
  }

  // Big-swell packet (vertical only; envelope keeps it local).
  if (uSwellAmp > 0.001) {
    float k = 6.28318530718 / uSwellLen;
    float w = sqrt(9.81 * k) * uWaveSpeedMul;
    float proj = dot(uSwellDir, X);
    float env = exp(-pow(proj - uSwellCenter, 2.0) / (uSwellSigma * uSwellSigma));
    float f = k * proj - w * uTime;
    disp.y += uSwellAmp * env * fade * sin(f);
    float wa = k * uSwellAmp * env * fade;
    nx += uSwellDir.x * wa * cos(f);
    nz += uSwellDir.y * wa * cos(f);
  }

  vWorldPos = wp + disp;
  vNormal = normalize(vec3(-nx, 1.0 - ny, -nz));
  vCrest = crest;

  gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
}
`;

export const oceanFragmentShader = /* glsl */ `
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFoamColor;
uniform vec3 uSpecColor;
uniform vec3 uHazeColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSunDirection;

uniform float uDeepDepth;
uniform float uDepthFalloff;
uniform vec2 uShoalCenter;
uniform float uShoalRadius;
uniform float uShoalHeight;

uniform float uFresnelPower;
uniform float uFresnelStrength;
uniform float uShininess;
uniform float uSpecStrength;

uniform float uFoamCrestMin;
uniform float uFoamCrestMax;
uniform float uShoreFoamDepth;
uniform float uFoamStrength;

uniform float uHazeStart;
uniform float uHazeEnd;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vCrest;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Depth from a procedural seabed: flat deep floor plus one gaussian
  // sandbank, so bright turquoise shallows read in-frame (draft danger later).
  vec2 toShoal = vWorldPos.xz - uShoalCenter;
  float shoal = uShoalHeight * exp(-dot(toShoal, toShoal) / (uShoalRadius * uShoalRadius));
  float depth = max(uDeepDepth - shoal, 0.0);
  float deepMix = 1.0 - exp(-depth * uDepthFalloff);
  vec3 water = mix(uShallowColor, uDeepColor, deepMix);

  // Glossy sky reflection at grazing angles.
  float fres = uFresnelStrength * pow(1.0 - max(dot(N, V), 0.0), uFresnelPower);
  vec3 refl = reflect(-V, N);
  vec3 skyRef = mix(uSkyMid, uSkyZenith, clamp(refl.y, 0.0, 1.0));
  vec3 col = mix(water, skyRef, fres);

  // Golden-hour sun glint.
  vec3 H = normalize(uSunDirection + V);
  float spec = pow(max(dot(N, H), 0.0), uShininess) * uSpecStrength;
  col += uSpecColor * spec;

  // Foam hooks: crest foam from wave steepness, shore foam from shallow
  // depth. Bow foam plugs into the same look at M2.
  float crestFoam = smoothstep(uFoamCrestMin, uFoamCrestMax, vCrest);
  float shoreFoam = 1.0 - smoothstep(0.0, uShoreFoamDepth, depth);
  float foam = clamp(max(crestFoam, shoreFoam) * uFoamStrength, 0.0, 1.0);
  col = mix(col, uFoamColor, foam);

  // Aerial perspective: fade to a pale haze at the horizon.
  float haze = smoothstep(uHazeStart, uHazeEnd, distance(cameraPosition.xz, vWorldPos.xz));
  col = mix(col, uHazeColor, haze);

  gl_FragColor = vec4(col, 1.0);
}
`;
