export interface SoundControl {
  playing(): boolean;
  toggle(): Promise<void>;
}

export function soundLabel(playing: boolean): { text: string; aria: string } {
  return playing
    ? { text: 'Radio on', aria: 'Radio is playing a synthwave loop made in your browser. Turn the sound off.' }
    : { text: 'Radio', aria: 'Play the synthwave radio on the laptop. It is generated in your browser.' };
}

export function mountSoundToggle(button: HTMLButtonElement, sound: SoundControl): void {
  function refresh(): void {
    const label = soundLabel(sound.playing());
    button.textContent = label.text;
    button.setAttribute('aria-label', label.aria);
    button.setAttribute('aria-pressed', String(sound.playing()));
  }
  button.addEventListener('click', () => {
    void sound.toggle().then(refresh);
  });
  refresh();
}
