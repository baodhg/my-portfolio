import { ShaderChunk } from 'three';
import type { IUniform, MeshStandardMaterial, Texture } from 'three';

const DAY_SAMPLE = 'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );';
const MIXED_SAMPLE = 'vec4 lightMapTexel = mix( texture2D( lightMap, vLightMapUv ), texture2D( nightLightMap, vLightMapUv ), nightMix );';
const AMBIENT_FROM_ENVIRONMENT = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
const MAIN_START = 'void main() {';
const NIGHT_UNIFORMS = 'uniform sampler2D nightLightMap;\nuniform float nightMix;\n';

export const LIGHTMAP_INTENSITY = Math.PI;

export type NightMixUniform = IUniform<number>;

function patchedLightmapChunk(): string {
  const chunk = ShaderChunk.lights_fragment_maps;
  if (!chunk.includes(DAY_SAMPLE) || !chunk.includes(AMBIENT_FROM_ENVIRONMENT)) {
    throw new Error('three.js lightmap shader chunk changed; update lightmapMaterial.ts');
  }
  return chunk.replace(DAY_SAMPLE, MIXED_SAMPLE).replace(AMBIENT_FROM_ENVIRONMENT, '');
}

export function applyBakedLighting(material: MeshStandardMaterial, day: Texture, night: Texture, nightMix: NightMixUniform): void {
  const chunk = patchedLightmapChunk();
  material.lightMap = day;
  material.lightMapIntensity = LIGHTMAP_INTENSITY;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nightLightMap = { value: night };
    shader.uniforms.nightMix = nightMix;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_fragment_maps>', chunk)
      .replace(MAIN_START, NIGHT_UNIFORMS + MAIN_START);
  };
  material.customProgramCacheKey = () => `baked-${night.uuid}`;
  material.needsUpdate = true;
}
