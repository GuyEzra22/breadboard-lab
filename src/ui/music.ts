// Quiet background music. The browser plays it note by note, so there are no audio files.
import type { Settings } from '../board/library';

export type Mood = Settings['music'];

/** Notes are planned this far ahead, in seconds, so a busy moment in the app can't be heard. */
const PLAN_AHEAD = 1.5;
const PLAN_EVERY_MS = 400;
/** How long one music takes to fade out, in seconds. */
const FADE_OUT = 1.2;
const LOUDEST = 0.6;

interface Note {
  /** A piano key by number: 60 is the C in the middle, 61 the next key up. */
  key: number;
  at: number;
  seconds: number;
  volume: number;
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const hertz = (key: number) => 440 * 2 ** ((key - 69) / 12);

/** What the music is played on. Everything goes through one volume. */
export class Instruments {
  readonly out: GainNode;
  private echo: DelayNode;
  private noise: AudioBuffer;
  private loops: AudioBufferSourceNode[] = [];

  constructor(private audio: BaseAudioContext) {
    this.out = audio.createGain();
    this.noise = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    this.echo = audio.createDelay(1);
    this.echo.delayTime.value = 0.42;
    const again = audio.createGain();
    again.gain.value = 0.35;
    this.echo.connect(again).connect(this.echo);
    this.echo.connect(this.out);
  }

  stopLoops() {
    for (const loop of this.loops) loop.stop();
  }

  private filter(type: BiquadFilterType, frequency: number) {
    const filter = this.audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    return filter;
  }

  private tone(
    { key, at, seconds, volume }: Note,
    type: OscillatorType,
    fadeIn: number,
    brightness: number,
  ) {
    const oscillator = this.audio.createOscillator();
    const gain = this.audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = hertz(key);
    // A tiny bit out of tune sounds warmer.
    oscillator.detune.value = Math.random() * 8 - 4;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + fadeIn);
    gain.gain.setTargetAtTime(0, at + fadeIn, (seconds - fadeIn) / 4);
    oscillator.connect(this.filter('lowpass', brightness)).connect(gain).connect(this.out);
    oscillator.start(at);
    oscillator.stop(at + seconds);
    return gain;
  }

  piano(note: Note) {
    this.tone(note, 'triangle', 0.012, 1100);
    this.tone({ ...note, key: note.key + 12, volume: note.volume * 0.2 }, 'sine', 0.012, 3000);
  }
  bell(note: Note) {
    this.tone(note, 'sine', 0.02, 4000).connect(this.echo);
  }
  pad(note: Note) {
    this.tone(note, 'triangle', note.seconds * 0.4, 700);
  }
  bass(note: Note) {
    this.tone(note, 'sine', 0.03, 400);
  }

  kick(at: number, volume: number) {
    const oscillator = this.audio.createOscillator();
    const gain = this.audio.createGain();
    oscillator.frequency.setValueAtTime(110, at);
    oscillator.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.setTargetAtTime(0, at + 0.02, 0.06);
    oscillator.connect(gain).connect(this.out);
    oscillator.start(at);
    oscillator.stop(at + 0.4);
  }
  /** A short hiss: a snare when low, a cymbal when high. */
  hiss(at: number, pitch: number, seconds: number, volume: number) {
    const source = this.audio.createBufferSource();
    const gain = this.audio.createGain();
    source.buffer = this.noise;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.setTargetAtTime(0, at, seconds / 4);
    source.connect(this.filter('bandpass', pitch)).connect(gain).connect(this.out);
    source.start(at, Math.random() * 3, seconds);
  }
  /** A hiss that never stops, like rain. */
  steadyHiss(type: BiquadFilterType, frequency: number, volume: number) {
    const source = this.audio.createBufferSource();
    const gain = this.audio.createGain();
    source.buffer = this.noise;
    source.loop = true;
    gain.gain.value = volume;
    source.connect(this.filter(type, frequency)).connect(gain).connect(this.out);
    source.start();
    this.loops.push(source);
  }
}

interface Piece {
  /** Plays once, at the start. */
  begin?(play: Instruments): void;
  barSeconds: number;
  bar(play: Instruments, at: number, count: number): void;
}

export const PIECES: Record<Exclude<Mood, 'off'>, Piece> = {
  lofi: {
    begin: play => play.steadyHiss('highpass', 3000, 0.004),
    barSeconds: 3.2,
    bar(play, at, count) {
      const beat = 3.2 / 4;
      // Dm9, G13, Cmaj9, Am9
      const chords = [
        [38, 53, 57, 60, 64],
        [43, 53, 57, 59, 64],
        [36, 52, 55, 59, 62],
        [45, 52, 55, 59, 60],
      ];
      const [root, ...keys] = chords[count % chords.length]!;
      keys.forEach((key, i) => {
        play.piano({ key, at: at + i * 0.018, seconds: 3, volume: 0.075 });
        play.piano({ key, at: at + beat * 2.6 + i * 0.012, seconds: 1.4, volume: 0.045 });
      });
      play.bass({ key: root!, at, seconds: 1.9, volume: 0.2 });
      play.bass({ key: root!, at: at + beat * 2.6, seconds: 1.2, volume: 0.15 });
      // The first bars come without drums, so the music sneaks in.
      if (count >= 4) {
        play.kick(at, 0.3);
        play.kick(at + beat * 2.6, 0.24);
        for (const snare of [1, 3]) play.hiss(at + beat * snare, 1800, 0.16, 0.12);
        for (let i = 0; i < 4; i++) {
          play.hiss(at + beat * i, 8000, 0.05, 0.05);
          play.hiss(at + beat * (i + 0.6), 8000, 0.04, 0.03);
        }
      }
      for (const step of [0.6, 1, 1.6, 2, 3, 3.6])
        if (Math.random() < 0.3)
          play.bell({
            key: pick([72, 74, 76, 79, 81]),
            at: at + beat * step,
            seconds: 1.6,
            volume: 0.035,
          });
    },
  },
  calm: {
    barSeconds: 8,
    bar(play, at, count) {
      // Cmaj9, Am9, Fmaj9, G6
      const chords = [
        [48, 55, 59, 62, 64],
        [45, 52, 55, 59, 60],
        [41, 52, 55, 57, 60],
        [43, 50, 55, 59, 64],
      ];
      // Longer than its bar, so the chords melt into each other.
      for (const key of chords[count % chords.length]!)
        play.pad({ key, at, seconds: 12, volume: 0.07 });
      for (let i = 0; i < 4; i++)
        if (Math.random() < 0.6)
          play.bell({
            key: pick([67, 72, 74, 76, 79, 84]),
            at: at + i * 2 + Math.random(),
            seconds: 3.5,
            volume: 0.04,
          });
    },
  },
  rain: {
    begin(play) {
      play.steadyHiss('lowpass', 500, 0.4);
      play.steadyHiss('bandpass', 2500, 0.1);
      play.steadyHiss('highpass', 6000, 0.024);
    },
    barSeconds: 1,
    bar(play, at) {
      for (let i = 0; i < 14; i++)
        play.hiss(at + Math.random(), 1500 + Math.random() * 4500, 0.03, Math.random() * 0.4);
    },
  },
};

export class Music {
  private audio: AudioContext | null = null;
  private volume!: GainNode;
  private playing: { mood: Mood; instruments: Instruments; timer: number } | null = null;

  /** `loudness` goes from 0 to 100. */
  set(mood: Mood, loudness: number) {
    // Browsers allow no sound before the first click or key.
    if (mood !== 'off' && !navigator.userActivation.hasBeenActive) return;
    if (mood !== (this.playing?.mood ?? 'off')) {
      this.stop();
      if (mood !== 'off') this.start(mood);
    }
    // Squared, because that's how loudness feels to the ear.
    this.volume?.gain.setTargetAtTime(
      LOUDEST * (loudness / 100) ** 2,
      this.audio!.currentTime,
      0.05,
    );
  }

  private start(mood: Exclude<Mood, 'off'>) {
    if (!this.audio) {
      this.audio = new AudioContext();
      this.volume = this.audio.createGain();
      this.volume.connect(this.audio.destination);
    }
    const { audio } = this;
    void audio.resume();
    const instruments = new Instruments(audio);
    instruments.out.connect(this.volume);
    instruments.out.gain.setValueAtTime(0, audio.currentTime);
    instruments.out.gain.linearRampToValueAtTime(1, audio.currentTime + 1);

    const piece = PIECES[mood];
    piece.begin?.(instruments);
    let next = audio.currentTime + 0.1;
    let count = 0;
    const plan = () => {
      // After the computer slept, go on from now instead of catching up.
      next = Math.max(next, audio.currentTime);
      for (; next < audio.currentTime + PLAN_AHEAD; next += piece.barSeconds)
        piece.bar(instruments, next, count++);
    };
    plan();
    this.playing = { mood, instruments, timer: window.setInterval(plan, PLAN_EVERY_MS) };
  }

  private stop() {
    if (!this.playing) return;
    const { instruments, timer } = this.playing;
    this.playing = null;
    clearInterval(timer);
    instruments.out.gain.cancelScheduledValues(0);
    instruments.out.gain.setTargetAtTime(0, this.audio!.currentTime, FADE_OUT / 4);
    setTimeout(() => {
      instruments.stopLoops();
      instruments.out.disconnect();
    }, FADE_OUT * 1000);
  }
}
