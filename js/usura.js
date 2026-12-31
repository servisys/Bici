// Materiali consumati: il ferro fa la ruggine (chiazze e colature, più opache della vernice) e il
// legno le venature, lo sbiancato del sole e il verde-nero dove lo bagna l'acqua. Tutto calcolato
// dalla posizione: nessuna immagine da scaricare.
const RUMORE = `
float usCaso(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float usGrana(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(usCaso(i), usCaso(i + vec3(1, 0, 0)), f.x), mix(usCaso(i + vec3(0, 1, 0)), usCaso(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(usCaso(i + vec3(0, 0, 1)), usCaso(i + vec3(1, 0, 1)), f.x), mix(usCaso(i + vec3(0, 1, 1)), usCaso(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const TINTE = {
  ferro: `
    float chiazza = usGrana(vUsura * 2.3) * 0.6 + usGrana(vUsura * 9.0) * 0.4;
    float cola = usGrana(vec3(vUsura.x * 14.0, vUsura.y * 0.9, vUsura.z * 14.0));
    float ruggine = clamp(smoothstep(0.52, 0.68, chiazza) + smoothstep(0.62, 0.86, cola) * 0.55, 0.0, 1.0);
    vec3 marrone = mix(vec3(0.085, 0.030, 0.012), vec3(0.27, 0.105, 0.030), usGrana(vUsura * 23.0));
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.24 * usGrana(vUsura * 5.0)), marrone, ruggine);`,
  legno: `
    float vena = usGrana(vec3(vUsura.x * 22.0, vUsura.y * 22.0, vUsura.z * 1.6));
    float sole = usGrana(vUsura * 1.7);
    diffuseColor.rgb *= 0.72 + 0.5 * vena;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * 1.15, smoothstep(0.45, 0.8, sole) * 0.6);
    float ruggine = 0.0;`,
  palo: `
    float vena = usGrana(vec3(vUsura.x * 16.0, vUsura.y * 1.4, vUsura.z * 16.0));
    float crepa = smoothstep(0.7, 0.86, usGrana(vec3(vUsura.x * 34.0, vUsura.y * 2.6, vUsura.z * 34.0)));
    diffuseColor.rgb *= (0.7 + 0.55 * vena) * (1.0 - 0.55 * crepa);
    float marcio = 1.0 - smoothstep(0.25, 0.9, vUsura.y + (usGrana(vUsura * 4.0) - 0.5) * 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020, 0.030, 0.014), marcio * 0.85);
    float ruggine = 0.0;`,
};
export function usura(material, tipo) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    prima.call(material, shader, renderer);
    shader.vertexShader = 'varying vec3 vUsura;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vUsura = transformed;
      #ifdef USE_INSTANCING
      vUsura = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      vUsura.y = transformed.y;
      #endif`);
    shader.fragmentShader = 'varying vec3 vUsura;\n' + RUMORE + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n {${TINTE[tipo]} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + 0.35 * usGrana(vUsura * 6.0) - 0.1, 0.05, 1.0);`);
  };
  material.customProgramCacheKey = () => `usura-${tipo}-${chiave}`;
  return material;
}
