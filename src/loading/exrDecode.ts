import {
  DataTexture,
  LinearFilter,
  type MagnificationTextureFilter,
  type MinificationTextureFilter,
  type PixelFormat,
  RGBAFormat,
  type TextureDataType,
} from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

export interface DecodedExr {
  width: number;
  height: number;
  data: Uint16Array | Float32Array;
  format: PixelFormat;
  type: TextureDataType;
  colorSpace: string;
  minFilter: MinificationTextureFilter;
  magFilter: MagnificationTextureFilter;
  generateMipmaps: boolean;
  flipY: boolean;
}

const loader = new EXRLoader();

function ownBuffer(data: Uint16Array | Float32Array): Uint16Array | Float32Array {
  if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data;
  return data.slice();
}

export function decodeExr(buffer: ArrayBuffer): DecodedExr {
  const parsed = loader.parse(buffer);
  const data = parsed.data;
  if (!(data instanceof Uint16Array || data instanceof Float32Array) || !parsed.width || !parsed.height) {
    throw new Error('The EXR decoder returned no pixels');
  }
  return {
    width: parsed.width,
    height: parsed.height,
    data: ownBuffer(data),
    format: parsed.format ?? RGBAFormat,
    type: parsed.type ?? loader.type,
    colorSpace: parsed.colorSpace ?? '',
    minFilter: parsed.minFilter ?? LinearFilter,
    magFilter: parsed.magFilter ?? LinearFilter,
    generateMipmaps: parsed.generateMipmaps ?? false,
    flipY: parsed.flipY ?? false,
  };
}

export function textureFromDecoded(decoded: DecodedExr): DataTexture {
  const texture = new DataTexture(decoded.data, decoded.width, decoded.height, decoded.format, decoded.type);
  texture.colorSpace = decoded.colorSpace;
  texture.minFilter = decoded.minFilter;
  texture.magFilter = decoded.magFilter;
  texture.generateMipmaps = decoded.generateMipmaps;
  texture.flipY = decoded.flipY;
  texture.needsUpdate = true;
  return texture;
}
