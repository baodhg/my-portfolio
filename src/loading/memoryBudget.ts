import type { Texture } from 'three';

export const PHONE_LIGHTMAP_SIZE = 1024;
export const PHONE_VIEW_WIDTH = 2048;
const LOW_MEMORY_GB = 4;

export interface DeviceTraits {
  coarsePointer: boolean;
  deviceMemory: number | undefined;
}

function constrained(device: DeviceTraits): boolean {
  return device.coarsePointer || (device.deviceMemory !== undefined && device.deviceMemory <= LOW_MEMORY_GB);
}

export function lightmapLimit(device: DeviceTraits): number {
  return constrained(device) ? PHONE_LIGHTMAP_SIZE : Number.POSITIVE_INFINITY;
}

export function viewWidthLimit(device: DeviceTraits): number {
  return constrained(device) ? PHONE_VIEW_WIDTH : Number.POSITIVE_INFINITY;
}

export function fitWidth(width: number, height: number, maxWidth: number): { width: number; height: number } {
  if (width <= maxWidth) return { width, height };
  return { width: maxWidth, height: Math.round((height * maxWidth) / width) };
}

export function browserTraits(): DeviceTraits {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return { coarsePointer: window.matchMedia('(pointer: coarse)').matches, deviceMemory: memory };
}

export function freeAfterUpload(texture: Texture): void {
  texture.onUpdate = () => {
    const image = texture.image as { data: unknown; width: number; height: number };
    image.data = null;
    texture.onUpdate = null;
  };
}
