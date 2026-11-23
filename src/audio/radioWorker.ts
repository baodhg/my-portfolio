import { synthesize } from './synth.ts';

self.onmessage = (event: MessageEvent<string>) => {
  const song = synthesize(event.data);
  (self as unknown as Worker).postMessage(song, [song.left.buffer, song.right.buffer, song.frames.buffer, song.envelope.buffer]);
};
