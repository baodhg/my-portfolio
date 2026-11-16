import {
  DataTexture,
  DataUtils,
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

interface Pixels {
  width: number;
  height: number;
  data: Uint16Array | Float32Array;
}

function halve(pixels: Pixels): Pixels {
  const { width, height, data } = pixels;
  const channels = data.length / (width * height);
  const outWidth = Math.max(1, width >> 1);
  const outHeight = Math.max(1, height >> 1);
  const half = data instanceof Uint16Array;
  const out = half ? new Uint16Array(outWidth * outHeight * channels) : new Float32Array(outWidth * outHeight * channels);
  const read = (index: number) => (half ? DataUtils.fromHalfFloat(data[index] ?? 0) : (data[index] ?? 0));
  for (let y = 0; y < outHeight; y++) {
    const top = Math.min(height - 1, y * 2);
    const bottom = Math.min(height - 1, y * 2 + 1);
    for (let x = 0; x < outWidth; x++) {
      const left = Math.min(width - 1, x * 2);
      const right = Math.min(width - 1, x * 2 + 1);
      for (let channel = 0; channel < channels; channel++) {
        const sum =
          read((top * width + left) * channels + channel) +
          read((top * width + right) * channels + channel) +
          read((bottom * width + left) * channels + channel) +
          read((bottom * width + right) * channels + channel);
        const average = sum / 4;
        out[(y * outWidth + x) * channels + channel] = half ? DataUtils.toHalfFloat(average) : average;
      }
    }
  }
  return { width: outWidth, height: outHeight, data: out };
}

export function decodeExr(buffer: ArrayBuffer, maxSize = Number.POSITIVE_INFINITY): DecodedExr {
  const parsed = loader.parse(buffer);
  const data = parsed.data;
  if (!(data instanceof Uint16Array || data instanceof Float32Array) || !parsed.width || !parsed.height) {
    throw new Error('The EXR decoder returned no pixels');
  }
  let pixels: Pixels = { width: parsed.width, height: parsed.height, data };
  while (Math.max(pixels.width, pixels.height) > maxSize && Math.max(pixels.width, pixels.height) > 1) pixels = halve(pixels);
  return {
    width: pixels.width,
    height: pixels.height,
    data: ownBuffer(pixels.data),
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
