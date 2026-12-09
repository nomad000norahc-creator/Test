/**
 * Slice / X-ray shader (patched MeshStandardMaterial).
 *
 *  ▸ PRINT REVEAL  — fragments above `uPrintY` are discarded; a hot orange band
 *                    sits right below the moving layer and cools as it rises.
 *  ▸ LAYER LINES   — the shading normal is perturbed with a sine of local Y, so
 *                    real light rakes across visible layer ridges.
 *  ▸ STENCIL-FREE CAPPING — the mesh renders double-sided. Back faces visible
 *                    through the cut are re-projected onto the cut plane by a
 *                    camera ray (in object space) and shaded as a flat cap that
 *                    shows the internal infill (honeycomb or gyroid). That is the
 *                    "inner lattice" you see during printing and in X-ray mode.
 */
import * as THREE from "three";

export interface SliceUniforms {
  uPrintY: { value: number };
  uCutY: { value: number };
  uXray: { value: number };
  uHeight: { value: number };
  uLayerH: { value: number };
  uInfill: { value: number }; // 0 honeycomb · 1 gyroid
  uCamLocal: { value: THREE.Vector3 };
  uHot: { value: THREE.Color };
  uCyan: { value: THREE.Color };
  uPrinting: { value: number };
}

export function createSliceMaterial(color: string, opts: { infill?: "honeycomb" | "gyroid"; roughness?: number; metalness?: number } = {}) {
  const uniforms: SliceUniforms = {
    uPrintY: { value: 10 },
    uCutY: { value: 10 },
    uXray: { value: 0 },
    uHeight: { value: 1 },
    uLayerH: { value: 0.012 },
    uInfill: { value: opts.infill === "honeycomb" ? 0 : 1 },
    uCamLocal: { value: new THREE.Vector3() },
    uHot: { value: new THREE.Color("#FF5A1F") },
    uCyan: { value: new THREE.Color("#3EE6D1") },
    uPrinting: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.05,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vLocal;
         varying vec3 vUpView;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vLocal = position;
         vUpView = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uPrintY, uCutY, uXray, uHeight, uLayerH, uInfill, uPrinting;
         uniform vec3 uCamLocal, uHot, uCyan;
         varying vec3 vLocal;
         varying vec3 vUpView;
         float capPlane(){ return min(uPrintY, mix(1e3, uCutY, step(0.5, uXray))); }
         // honeycomb line mask
         float hexLines(vec2 p){
           p *= 14.0;
           vec2 r = vec2(1.0, 1.7320508);
           vec2 h = r * 0.5;
           vec2 a = mod(p, r) - h;
           vec2 b = mod(p - h, r) - h;
           vec2 g = dot(a,a) < dot(b,b) ? a : b;
           vec2 q = abs(g);
           float d = max(dot(q, normalize(vec2(1.0,1.7320508))), q.x);
           return smoothstep(0.42, 0.47, d);
         }
         float gyroidLines(vec3 p){
           p *= 24.0;
           float g = sin(p.x)*cos(p.y) + sin(p.y)*cos(p.z) + sin(p.z)*cos(p.x);
           return 1.0 - smoothstep(0.12, 0.3, abs(g));
         }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float plane = capPlane();
         if (vLocal.y > plane) discard;
         float capMask = 0.0;
         float cyanMask = 0.0;
         if (!gl_FrontFacing) {
           // re-project onto the cut plane (object space ray from the camera)
           vec3 d = normalize(vLocal - uCamLocal);
           float t = (plane - uCamLocal.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
           vec3 hit = uCamLocal + d * t;
           float lines = uInfill < 0.5 ? hexLines(hit.xz) : gyroidLines(vec3(hit.x, plane, hit.z));
           capMask = 1.0;
           cyanMask = lines * step(0.5, uXray) * step(uCutY, uPrintY);
           vec3 base = mix(diffuseColor.rgb * 0.18, diffuseColor.rgb * 0.9, lines);
           diffuseColor.rgb = mix(base, uCyan * 0.25, cyanMask);
         } else {
           float ridge = 0.93 + 0.07 * abs(sin(vLocal.y / uLayerH * 3.14159));
           diffuseColor.rgb *= ridge;
         }
         // hot band right under the active layer while printing
         float heat = uPrinting * (1.0 - smoothstep(0.0, 0.07 * uHeight, uPrintY - vLocal.y));
         diffuseColor.rgb = mix(diffuseColor.rgb, uHot, heat * 0.8);`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
         if (!gl_FrontFacing) {
           normal = vUpView;
         } else {
           float ph = vLocal.y / uLayerH * 3.14159;
           normal = normalize(normal + vUpView * 0.22 * cos(ph));
         }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += uHot * heat * heat * 1.8;
         totalEmissiveRadiance += uCyan * cyanMask * 1.6;
         totalEmissiveRadiance += uHot * capMask * uPrinting * (1.0 - step(0.5, uXray)) * 0.35;`,
      );
  };
  mat.customProgramCacheKey = () => "slice-v1";
  (mat.userData as { uniforms: SliceUniforms }).uniforms = uniforms;
  return mat as THREE.MeshStandardMaterial & { userData: { uniforms: SliceUniforms } };
}

/** Cyan ghost wireframe of the part ABOVE the X-ray plane. */
export function createGhostMaterial() {
  const uniforms = { uCutY: { value: 10 }, uOpacity: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vY;
      void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uCutY, uOpacity;
      varying float vY;
      void main(){
        if (vY < uCutY) discard;
        float edge = 1.0 - smoothstep(0.0, 0.05, vY - uCutY);
        gl_FragColor = vec4(vec3(0.243, 0.902, 0.82), uOpacity * (0.22 + edge * 0.8));
      }`,
  });
  return mat;
}
