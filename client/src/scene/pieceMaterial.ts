/**
 * Material for a cut-out piece photo on a gently bent plane.
 * The photo is shown as is; a highlight that follows the camera is added only where the gloss mask
 * says there is glaze, so glazes catch the light as you move and bare clay stays matte.
 */
import * as THREE from "three";

export type SharedLight = {
  uLightDir: { value: THREE.Vector3 };
  uLightColor: { value: THREE.Color };
  uHighlight: { value: number };
};

export function sharedLight(color: string, highlight: number): SharedLight {
  return {
    uLightDir: { value: new THREE.Vector3(-0.7, 0.45, 0.55).normalize() },
    uLightColor: { value: new THREE.Color(color) },
    uHighlight: { value: highlight },
  };
}

let white: THREE.DataTexture | null = null;
function whiteTex() {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
  }
  return white;
}

const vert = /* glsl */ `
  uniform float uTurn;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vFwd;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.x *= 1.0 - 0.16 * sin(3.14159265 * uTurn);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vRight = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
    vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    vFwd = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uMap2;
  uniform sampler2D uGloss;
  uniform float uUseGloss;
  uniform float uTurn;
  uniform float uGlossAmt;
  uniform float uHighlight;
  uniform float uBright;
  uniform float uOpacity;
  uniform float uTintAmt;
  uniform vec3 uTint;
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform vec4 uBox;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vFwd;

  void main() {
    vec4 a = texture2D(uMap, vUv);
    vec4 b = texture2D(uMap2, vUv);
    // Swap views only around the middle of the turn, where the plane is narrowest and moving
    // fastest, so the two silhouettes never sit on top of each other for long.
    float k = smoothstep(0.45, 0.55, uTurn);
    vec4 c = mix(a, b, k);
    if (c.a < 0.03) discard;

    // Glaze preview on bisque forms: keep the shading, take the glaze colour.
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    vec3 tinted = uTint * (0.35 + lum * 0.85);
    vec3 base = mix(c.rgb, tinted, uTintAmt);

    // Pseudo-cylinder normal across the visible body, turned with the piece.
    float uc = 0.5 * (uBox.x + uBox.z);
    float hw = max(0.5 * (uBox.z - uBox.x), 0.001);
    float xn = clamp((vUv.x - uc) / hw, -0.98, 0.98);
    float vTop = 1.0 - uBox.y;
    float vBot = 1.0 - uBox.w;
    float yn = clamp((vUv.y - vBot) / max(vTop - vBot, 0.001), 0.0, 1.0);
    float phi = asin(xn) * 0.92 - uTurn * 1.5707963;
    vec3 nl = normalize(vec3(sin(phi), (yn - 0.55) * 0.35, cos(phi)));
    vec3 N = normalize(vRight * nl.x + vUp * nl.y + vFwd * nl.z);

    // View direction, with its sideways part exaggerated so a small camera move slides the highlight.
    vec3 V = normalize(cameraPosition - vWorldPos);
    float vx = dot(V, vRight) * 3.2;
    V = normalize(vRight * vx + vUp * dot(V, vUp) + vFwd * max(dot(V, vFwd), 0.2));
    vec3 H = normalize(uLightDir + V);
    float nh = max(dot(N, H), 0.0);
    float spec = pow(nh, 110.0) * 0.85 + pow(nh, 16.0) * 0.1;

    float g = mix(texture2D(uGloss, vUv).r, 0.7, k);
    g = mix(g * c.a, c.a, 1.0 - uUseGloss);
    vec3 col = base * uBright + uLightColor * spec * g * uGlossAmt * uHighlight;
    gl_FragColor = vec4(col, c.a * uOpacity);
    #include <colorspace_fragment>
  }
`;

export type PieceUniforms = {
  uMap: { value: THREE.Texture };
  uMap2: { value: THREE.Texture };
  uGloss: { value: THREE.Texture };
  uUseGloss: { value: number };
  uTurn: { value: number };
  uGlossAmt: { value: number };
  uBright: { value: number };
  uOpacity: { value: number };
  uTintAmt: { value: number };
  uTint: { value: THREE.Color };
  uBox: { value: THREE.Vector4 };
} & SharedLight;

export function pieceMaterial(opts: {
  map: THREE.Texture;
  gloss?: THREE.Texture | null;
  glossAmt: number;
  box: [number, number, number, number];
  light: SharedLight;
}) {
  const uniforms: PieceUniforms = {
    uMap: { value: opts.map },
    uMap2: { value: opts.map },
    uGloss: { value: opts.gloss ?? whiteTex() },
    uUseGloss: { value: opts.gloss ? 1 : 0 },
    uTurn: { value: 0 },
    uGlossAmt: { value: opts.glossAmt },
    uBright: { value: 1 },
    uOpacity: { value: 1 },
    uTintAmt: { value: 0 },
    uTint: { value: new THREE.Color("#ffffff") },
    uBox: { value: new THREE.Vector4(...opts.box) },
    ...opts.light,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  });
  return { mat, uniforms };
}

/** Plane covering the whole picture, pivoted at the foot (or at the nail for tiles), gently bent. */
export function piecePlane(planeW: number, planeH: number, pivotU: number, pivotV: number, bend: number) {
  const g = new THREE.PlaneGeometry(planeW, planeH, 24, 1);
  // uv.y = 1 is the top of the picture; pivotV is measured from the top.
  g.translate(-(pivotU - 0.5) * planeW, -((1 - pivotV) - 0.5) * planeH, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const half = planeW / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const n = Math.min(1, Math.abs(x) / half);
    pos.setZ(i, bend * (1 - n * n));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
