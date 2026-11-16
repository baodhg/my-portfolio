import { decodeExr } from './exrDecode.ts';

interface DecodeRequest {
  id: number;
  buffer: ArrayBuffer;
  maxSize?: number;
}

globalThis.addEventListener('message', (event: MessageEvent<DecodeRequest>) => {
  const { id, buffer, maxSize } = event.data;
  try {
    const decoded = decodeExr(buffer, maxSize ?? Number.POSITIVE_INFINITY);
    globalThis.postMessage({ id, decoded }, { transfer: [decoded.data.buffer as ArrayBuffer] });
  } catch (error) {
    globalThis.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
