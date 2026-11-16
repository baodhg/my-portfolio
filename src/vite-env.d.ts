declare module 'virtual:asset-sizes' {
  const sizes: Readonly<Record<string, number>>;
  export default sizes;
}

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}
