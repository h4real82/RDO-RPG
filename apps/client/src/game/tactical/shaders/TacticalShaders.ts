export const terrainVertex = /* glsl */ `
  attribute vec2 cellOrigin;
  attribute vec4 cellHeights;
  varying vec3 vTerrain;
  void main() {
    float height = position.z == 0.0
      ? (position.x == 0.0 ? cellHeights.x : cellHeights.y)
      : (position.x == 0.0 ? cellHeights.z : cellHeights.w);
    vTerrain = vec3(cellOrigin.x + position.x, height, cellOrigin.y + position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vTerrain, 1.0);
  }
`;

export const terrainFragment = /* glsl */ `
  uniform float radarRadius;
  uniform vec2 radarCentre;
  uniform float radarExtent;
  uniform sampler2D boundaryMask;
  uniform vec2 terrainOrigin;
  uniform vec2 terrainSize;
  uniform float useBoundaryMask;
  varying vec3 vTerrain;
  float lineAt(float value, float width) {
    float distanceToLine = abs(fract(value + 0.5) - 0.5);
    float pixel = max(fwidth(value), 0.0001);
    return (1.0 - smoothstep(pixel * width, pixel * (width + 1.0), distanceToLine))
      * (1.0 - smoothstep(0.18, 0.5, pixel));
  }
  void main() {
    float edgeMask = 1.0;
    if (useBoundaryMask > 0.5) {
      vec2 bUv = (vTerrain.xz - terrainOrigin) / terrainSize;
      edgeMask = texture2D(boundaryMask, bUv).r;
      if (edgeMask < 0.05) discard;
    }
    vec3 normal = normalize(cross(dFdx(vTerrain), dFdy(vTerrain)));
    float light = clamp(dot(normal, normalize(vec3(-0.35, 1.0, -0.45))), 0.0, 1.0);
    float minor = lineAt(vTerrain.y / 2.0, 0.28);
    float major = lineAt(vTerrain.y / 10.0, 0.52);
    float gridFine = max(lineAt(vTerrain.x / 20.0, 0.14), lineAt(vTerrain.z / 20.0, 0.14));
    float gridMajor = max(lineAt(vTerrain.x / 100.0, 0.28), lineAt(vTerrain.z / 100.0, 0.28));
    vec3 base = mix(vec3(0.008, 0.032, 0.052), vec3(0.016, 0.068, 0.088), light);
    vec3 contours = vec3(0.16, 0.68, 0.72) * (max(minor * 0.18, major * 0.34) + gridFine * 0.11 + gridMajor * 0.22);
    if (radarRadius >= 0.0) {
      float behind = radarRadius * radarExtent - distance(vTerrain.xz, radarCentre);
      float front = 1.0 - smoothstep(0.7, 3.6, abs(behind));
      float trail = smoothstep(-1.0, 3.0, behind) * (1.0 - smoothstep(3.0, 24.0, behind));
      base += vec3(0.04, 0.22, 0.20) * (front + 0.45 * trail) * smoothstep(0.0, 0.045, radarRadius);
    }
    // Subtle inner cyan rim fade where the terrain meets the smooth boundary vector line.
    float rimGlow = (1.0 - smoothstep(0.05, 0.92, edgeMask)) * 0.35;
    vec3 color = base + contours + vec3(0.18, 0.85, 0.95) * rimGlow;
    gl_FragColor = vec4(color, 0.92 * smoothstep(0.05, 0.65, edgeMask));
    #include <colorspace_fragment>
  }
`;

export const particleVertex = /* glsl */ `
  uniform float particleClock;
  attribute float phase;
  varying float vAlpha;
  void main() {
    float age = fract(phase + particleClock);
    vec3 anchor = position + vec3(0.0, mix(1.0, 29.0, age), 0.0);
    vAlpha = smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(0.38, 1.0, age));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(anchor, 1.0);
    gl_PointSize = 3.0;
  }
`;

export const particleFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float edge = 1.0 - smoothstep(0.14, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(0.22, 0.88, 0.84, vAlpha * edge * 0.75);
    #include <colorspace_fragment>
  }
`;

export const edgeVertex = /* glsl */ `
  attribute vec3 edgeStart;
  attribute vec3 edgeEnd;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(edgeStart, edgeEnd, position.x), 1.0);
  }
`;

export const edgeFragment = /* glsl */ `
  uniform vec3 color;
  void main() {
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export const proxyVertex = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const proxyFragment = /* glsl */ `
  uniform vec3 core;
  uniform float surfaceOpacity;
  varying vec3 vNormal;
  void main() {
    float fresnel = pow(1.0 - abs(normalize(vNormal).z), 2.2);
    gl_FragColor = vec4(core + fresnel * vec3(0.14, 0.34, 0.38), surfaceOpacity * (0.45 + 0.55 * fresnel));
    #include <colorspace_fragment>
  }
`;

export const routeVertex = /* glsl */ `
  attribute float routeDistance;
  varying float vDistance;
  void main() {
    vDistance = routeDistance;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const routeFragment = /* glsl */ `
  uniform vec3 color;
  uniform float flowOffset;
  varying float vDistance;
  void main() {
    float wave = 0.5 + 0.5 * sin(vDistance * 0.45 - flowOffset);
    float pulse = smoothstep(0.35, 0.98, wave);
    vec3 finalColor = mix(color, vec3(0.95, 1.0, 0.98), pulse * 0.55);
    gl_FragColor = vec4(finalColor, 0.78 + 0.22 * pulse);
    #include <colorspace_fragment>
  }
`;

export const compositeVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Separable 1D Gaussian blur pass for smooth selective bloom halos. */
export const blurFragment = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 direction;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(source, vUv).rgb * 0.227027;
    sum += texture2D(source, vUv + direction * 1.384615).rgb * 0.316216;
    sum += texture2D(source, vUv - direction * 1.384615).rgb * 0.316216;
    sum += texture2D(source, vUv + direction * 3.230769).rgb * 0.070270;
    sum += texture2D(source, vUv - direction * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

export const compositeFragment = /* glsl */ `
  uniform sampler2D mapColor;
  uniform sampler2D highlights;
  uniform float glow;
  uniform float scanOffset;
  uniform float scanWeight;
  uniform float outputAlpha;
  varying vec2 vUv;
  void main() {
    vec4 base = texture2D(mapColor, vUv);
    vec3 color = base.rgb;
    if (glow > 0.0) {
      color += texture2D(highlights, vUv).rgb * glow;
    }
    color *= 1.0 - scanWeight * (0.5 + 0.5 * cos(gl_FragCoord.y * 1.57 + scanOffset));
    gl_FragColor = vec4(color, base.a * outputAlpha);
    #include <colorspace_fragment>
  }
`;
