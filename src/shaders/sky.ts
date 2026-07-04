// Sky-dome gradient: zenith→horizon blend with a warm glow around a low sun.
// Template-string GLSL per CLAUDE.md (no .glsl loader plugin needed).

export const skyVertexShader = /* glsl */ `
varying vec3 vWorldDirection;

void main() {
  vWorldDirection = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pin the dome to the far plane so it never clips geometry.
  gl_Position = clipPos.xyww;
}
`;

export const skyFragmentShader = /* glsl */ `
uniform vec3 uZenithColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunGlowColor;
uniform float uHorizonFalloff;
uniform vec3 uSunDirection;
uniform float uSunGlowTightness;

varying vec3 vWorldDirection;

void main() {
  vec3 dir = normalize(vWorldDirection);

  // Altitude blend through a pale mid-stop so the warm→blue transition stays
  // luminous instead of graying out (blue↔orange lerps pass through mud).
  float altitude = clamp(dir.y, 0.0, 1.0);
  float t = pow(altitude, uHorizonFalloff);
  vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.45, t));
  sky = mix(sky, uZenithColor, smoothstep(0.4, 1.0, t));

  // Golden-hour bleed around the sun, hugging the horizon so it warms the
  // cream band instead of browning the blue overhead.
  float sunDot = clamp(dot(dir, uSunDirection), 0.0, 1.0);
  float glow = pow(sunDot, uSunGlowTightness) * pow(1.0 - altitude, 1.5);
  sky = mix(sky, uSunGlowColor, glow * 0.75);

  gl_FragColor = vec4(sky, 1.0);
}
`;
