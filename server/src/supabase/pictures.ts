import { defaultFetch, supabaseHeaders, type SupabaseConfig } from './rest.ts';

export interface PictureStore {
  put(name: string, bytes: ArrayBuffer): Promise<void>;
  get(name: string): Promise<ArrayBuffer | null>;
}

export interface MemoryPictures extends PictureStore {
  files: Map<string, ArrayBuffer>;
}

export function memoryPictures(): MemoryPictures {
  const files = new Map<string, ArrayBuffer>();
  return {
    files,
    async put(name, bytes) {
      files.set(name, bytes.slice(0));
    },
    async get(name) {
      return files.get(name)?.slice(0) ?? null;
    },
  };
}

const BUCKET = 'room';
const MISSING_BUCKET = /bucket not found/i;

export function supabasePictures(config: SupabaseConfig, fetcher: typeof fetch = defaultFetch): PictureStore {
  const storage = `${config.url.replace(/\/+$/, '')}/storage/v1`;
  const upload = (name: string, bytes: ArrayBuffer) =>
    fetcher(`${storage}/object/${BUCKET}/${name}`, {
      method: 'POST',
      headers: supabaseHeaders(config.key, { 'content-type': 'image/webp', 'x-upsert': 'true', 'cache-control': 'no-cache' }),
      body: bytes,
    });
  return {
    async put(name, bytes) {
      let response = await upload(name, bytes);
      if (!response.ok) {
        const reason = await response.text();
        if (!MISSING_BUCKET.test(reason)) throw new Error(`Supabase storage refused ${name}: ${response.status} ${reason}`);
        const created = await fetcher(`${storage}/bucket`, {
          method: 'POST',
          headers: supabaseHeaders(config.key),
          body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
        });
        if (!created.ok) throw new Error(`Supabase storage could not create the ${BUCKET} bucket: ${created.status} ${await created.text()}`);
        response = await upload(name, bytes);
        if (!response.ok) throw new Error(`Supabase storage refused ${name}: ${response.status} ${await response.text()}`);
      }
    },
    async get(name) {
      const response = await fetcher(`${storage}/object/${BUCKET}/${name}`, { headers: supabaseHeaders(config.key) });
      if (response.ok) return response.arrayBuffer();
      const reason = await response.text();
      if (response.status === 404 || /not.?found/i.test(reason)) return null;
      throw new Error(`Supabase storage could not read ${name}: ${response.status} ${reason}`);
    },
  };
}
