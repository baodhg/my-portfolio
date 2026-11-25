import { Box3, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { Object3D, Texture } from 'three';

export const SCREEN_ANISOTROPY = 16;

export function sharpen<T extends Texture>(texture: T): T {
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = SCREEN_ANISOTROPY;
  return texture;
}

export function canvasSize(width: number, height: number, density: number): { width: number; height: number } {
  return { width: Math.round(width * density), height: Math.round(height * density) };
}

export interface LiveScreen {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: CanvasTexture;
  bounds: Box3;
  centre: Vector3;
  meshes: Mesh[];
  present(): void;
}

export function liveScreen(room: Object3D, materialName: string, width: number, height: number, density = 1): LiveScreen | null {
  const screens = new Set<MeshStandardMaterial>();
  const meshes: Mesh[] = [];
  const bounds = new Box3();
  room.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial) || node.material.name !== materialName) return;
    screens.add(node.material);
    meshes.push(node);
    bounds.expandByObject(node);
  });
  const canvas = document.createElement('canvas');
  const size = canvasSize(width, height, density);
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (screens.size === 0 || !context) return null;
  context.scale(density, density);
  const texture = sharpen(new CanvasTexture(canvas));
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  let attached = false;
  return {
    canvas,
    context,
    texture,
    bounds,
    centre: bounds.getCenter(new Vector3()),
    meshes,
    present() {
      texture.needsUpdate = true;
      if (attached) return;
      attached = true;
      for (const screen of screens) {
        if (screen.emissiveMap) texture.channel = screen.emissiveMap.channel;
        screen.emissiveMap = texture;
        screen.needsUpdate = true;
      }
    },
  };
}
