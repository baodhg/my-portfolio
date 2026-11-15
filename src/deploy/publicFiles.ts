const DROPPED_DIRECTORIES = ['scene-draft'];
const LIBRARY_MODELS_IN_SCENE = new Set(['mascot.glb', 'projector.glb']);

export function shipsToProduction(relativePath: string): boolean {
  const [top, ...rest] = relativePath.replaceAll('\\', '/').split('/');
  if (top === undefined || DROPPED_DIRECTORIES.includes(top)) return false;
  if (top === 'library') return rest.length === 1 && LIBRARY_MODELS_IN_SCENE.has(rest[0] ?? '');
  return true;
}
