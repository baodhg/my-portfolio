import { ShaderChunk } from 'three';
import type { IUniform, MeshStandardMaterial, Texture } from 'three';

const CHUNK_INCLUDE = '#include <lights_fragment_maps>';
const DAY_SAMPLE = 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );';
const MIXED_SAMPLE = 'vec4 lightMapTexel = mix( texture2D( lightMap, vLightMapUv ), texture2D( nightLightMap, vLightMapUv ), nightMix );';
const AMBIENT_FROM_ENVIRONMENT = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
const MAIN_START = 'void main() {';
const NIGHT_UNIFORMS = 'uniform sampler2D nightLightMap;\nuniform float nightMix;\n';
const LIGHTMAP_INTENSITY = Math.PI;

export type NightMixUniform = IUniform<number>;

function replaceOnce(source: string, search: string, replacement: string): string {
  const first = source.indexOf(search);
  if (first === -1 || source.indexOf(search, first + search.length) !== -1) {
    throw new Error(`three.js shader no longer contains exactly one "${search}"; update lightmapMaterial.ts`);
  }
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

export function patchFragmentShader(fragmentShader: string, lightmapChunk: string = ShaderChunk.lights_fragment_maps): string {
  const chunk = replaceOnce(replaceOnce(lightmapChunk, DAY_SAMPLE, MIXED_SAMPLE), AMBIENT_FROM_ENVIRONMENT, '');
  return replaceOnce(replaceOnce(fragmentShader, CHUNK_INCLUDE, chunk), MAIN_START, NIGHT_UNIFORMS + MAIN_START);
}

export function applyBakedLighting(material: MeshStandardMaterial, day: Texture, night: Texture, nightMix: NightMixUniform): void {
  material.lightMap = day;
  material.lightMapIntensity = LIGHTMAP_INTENSITY;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nightLightMap = { value: night };
    shader.uniforms.nightMix = nightMix;
    shader.fragmentShader = patchFragmentShader(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => 'baked-day-night';
  material.needsUpdate = true;
}
