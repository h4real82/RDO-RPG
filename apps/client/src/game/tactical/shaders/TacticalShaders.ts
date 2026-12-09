export const terrainVertex = /* glsl */ `
  varying vec3 vTerrain;
  void main() {
    vTerrain = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const terrainFragment = /* glsl */ `
  varying vec3 vTerrain;
  float lineAt(float value, float width) {
    float distanceToLine = abs(fract(value + 0.5) - 0.5);
    float pixel = max(fwidth(value), 0.0001);
    return (1.0 - smoothstep(pixel * width, pixel * (width + 1.0), distanceToLine))
      * (1.0 - smoothstep(0.18, 0.5, pixel));
  }
  void main() {
    vec3 normal = normalize(cross(dFdx(vTerrain), dFdy(vTerrain)));
    float light = clamp(dot(normal, normalize(vec3(-0.3, 1.0, -0.5))), 0.0, 1.0);
    float minor = lineAt(vTerrain.y / 2.0, 0.31);
    float major = lineAt(vTerrain.y / 10.0, 0.54);
    float grid = max(lineAt(vTerrain.x / 25.0, 0.16), lineAt(vTerrain.z / 25.0, 0.16));
    vec3 base = mix(vec3(0.009, 0.037, 0.054), vec3(0.017, 0.073, 0.082), light);
    vec3 contours = vec3(0.22, 0.59, 0.57) * (max(minor * 0.19, major * 0.36) + grid * 0.075);
    gl_FragColor = vec4(base + contours, 1.0);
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
  varying vec3 vNormal;
  void main() {
    float fresnel = pow(1.0 - abs(normalize(vNormal).z), 2.0);
    gl_FragColor = vec4(core + fresnel * vec3(0.12, 0.22, 0.20), 1.0);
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

export const compositeFragment = /* glsl */ `
  uniform sampler2D mapColor;
  uniform sampler2D highlights;
  uniform vec2 glowStep;
  uniform float glow;
  uniform float scanOffset;
  uniform float scanWeight;
  varying vec2 vUv;
  void main() {
    vec3 color = texture2D(mapColor, vUv).rgb;
    if (glow > 0.0) {
      vec3 halo = 4.0 * texture2D(highlights, vUv).rgb;
      halo += texture2D(highlights, vUv + vec2(glowStep.x, 0.0)).rgb;
      halo += texture2D(highlights, vUv - vec2(glowStep.x, 0.0)).rgb;
      halo += texture2D(highlights, vUv + vec2(0.0, glowStep.y)).rgb;
      halo += texture2D(highlights, vUv - vec2(0.0, glowStep.y)).rgb;
      halo += texture2D(highlights, vUv + glowStep).rgb;
      halo += texture2D(highlights, vUv - glowStep).rgb;
      halo += texture2D(highlights, vUv + vec2(glowStep.x, -glowStep.y)).rgb;
      halo += texture2D(highlights, vUv + vec2(-glowStep.x, glowStep.y)).rgb;
      color += halo * (glow / 12.0);
    }
    color *= 1.0 - scanWeight * (0.5 + 0.5 * cos(gl_FragCoord.y * 1.57 + scanOffset));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
