// Short sounds made on the spot, so there are no audio files.
export type SoundName =
  'pick' | 'place' | 'wire' | 'remove' | 'tap' | 'no' | 'done' | 'press' | 'release' | 'click';

const BUZZER_HERTZ = 2400;
const BUZZER_VOLUME = 0.012;

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private buzzer: OscillatorNode | null = null;

  private tone(
    freq: number,
    to: number,
    at: number,
    length: number,
    volume: number,
    type: OscillatorType = 'sine',
  ) {
    const audio = this.ctx!;
    const o = audio.createOscillator();
    const g = audio.createGain();
    const t = audio.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + length);
  }
  private click(at: number, volume: number, pitch: number) {
    const audio = this.ctx!;
    const n = Math.floor(audio.sampleRate * 0.03);
    const b = audio.createBuffer(1, n, audio.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 6;
    const s = audio.createBufferSource();
    const f = audio.createBiquadFilter();
    const g = audio.createGain();
    s.buffer = b;
    f.type = 'bandpass';
    f.frequency.value = pitch;
    f.Q.value = 1.2;
    g.gain.value = volume;
    s.connect(f).connect(g).connect(audio.destination);
    s.start(audio.currentTime + at);
  }

  private start() {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Starts or stops the tone of the active buzzer. */
  beep(wanted: boolean) {
    const isAllowed = this.on && navigator.userActivation.hasBeenActive;
    if (!wanted || !isAllowed) {
      this.buzzer?.stop();
      this.buzzer = null;
      return;
    }
    if (this.buzzer) return;
    try {
      const audio = this.start();
      const volume = audio.createGain();
      volume.gain.value = BUZZER_VOLUME;
      this.buzzer = audio.createOscillator();
      this.buzzer.type = 'square';
      this.buzzer.frequency.value = BUZZER_HERTZ;
      this.buzzer.connect(volume).connect(audio.destination);
      this.buzzer.start();
    } catch {
      this.buzzer = null;
    }
  }

  play(name: SoundName) {
    if (!this.on) return;
    try {
      this.start();
      switch (name) {
        case 'pick':
          this.click(0, 0.22, 3200);
          this.tone(420, 620, 0, 0.07, 0.03);
          break;
        case 'place':
          this.click(0.02, 0.7, 1500);
          this.click(0.075, 0.4, 2600);
          this.tone(170, 80, 0.02, 0.1, 0.16);
          break;
        case 'wire':
          this.click(0, 0.5, 2300);
          this.tone(300, 190, 0, 0.07, 0.07);
          break;
        case 'remove':
          this.click(0, 0.4, 1900);
          this.tone(240, 460, 0, 0.09, 0.05);
          break;
        case 'press':
          this.click(0, 0.55, 1900);
          this.tone(210, 120, 0, 0.05, 0.08);
          break;
        case 'release':
          this.click(0, 0.3, 2700);
          break;
        case 'click':
          this.click(0, 0.6, 1200);
          break;
        case 'tap':
          this.click(0, 0.16, 2800);
          break;
        case 'no':
          this.tone(190, 150, 0, 0.09, 0.09, 'triangle');
          this.tone(150, 120, 0.1, 0.12, 0.09, 'triangle');
          break;
        case 'done':
          [523, 659, 784, 1047].forEach((f, i) =>
            this.tone(f, f, i * 0.085, 0.34, 0.06, 'triangle'),
          );
          break;
      }
    } catch {
      /* Sound is a nicety. The app works without it. */
    }
  }
}
