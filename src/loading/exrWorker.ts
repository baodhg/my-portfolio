import { decodeExr } from './exrDecode.ts';

interface DecodeRequest {
  id: number;
  buffer: ArrayBuffer;
}

globalThis.addEventListener('message', (event: MessageEvent<DecodeRequest>) => {
  const { id, buffer } = event.data;
  try {
    const decoded = decodeExr(buffer);
    globalThis.postMessage({ id, decoded }, { transfer: [decoded.data.buffer as ArrayBuffer] });
  } catch (error) {
    globalThis.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
