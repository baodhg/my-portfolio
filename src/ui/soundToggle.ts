export interface SoundControl {
  playing(): boolean;
  toggle(): Promise<void>;
  onChange(listener: () => void): void;
}

export const SOUND_LABEL = 'Radio';

export function soundText(playing: boolean): string {
  return playing ? 'Radio on' : 'Radio';
}

export function mountSoundToggle(button: HTMLButtonElement, sound: SoundControl): void {
  function refresh(): void {
    button.textContent = soundText(sound.playing());
    button.setAttribute('aria-pressed', String(sound.playing()));
  }
  button.setAttribute('aria-label', SOUND_LABEL);
  button.title = 'Synthwave radio, generated in your browser';
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    sound
      .toggle()
      .catch((error: unknown) => console.warn(`Radio could not start: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => {
        button.removeAttribute('aria-busy');
        refresh();
      });
  });
  sound.onChange(refresh);
  refresh();
}
