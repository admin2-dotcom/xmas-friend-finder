"use client";
// "Jingle Bells" (James Lord Pierpont, 1857 – public domain), synthesised with the
// Web Audio API as bell tones plus a sleigh-bell shaker. No audio files needed.

const N: Record<string, number> = {
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
};

// [note, beats]
const MELODY: [string, number][] = [
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
  ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["E5", 1], ["E5", 2],
  ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
  ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
  ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
  ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
];

const BEAT = 0.27; // seconds per beat (lively tempo)

export class JinglePlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;
  private file: HTMLAudioElement | null = null;
  private fileOk = false;

  /** Call inside a click handler so browsers allow audio. */
  unlock() {
    if (!this.file) {
      // Optional custom song: drop a file at public/reveal-song.mp3
      const a = new Audio("/reveal-song.mp3");
      a.preload = "auto";
      a.addEventListener("canplay", () => (this.fileOk = true));
      a.addEventListener("error", () => (this.fileOk = false));
      this.file = a;
      // Play+pause inside the click so mobile browsers allow later playback.
      a.play().then(() => a.pause()).catch(() => {});
    }
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.15);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.file) this.file.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  private bell(freq: number, t: number, dur: number) {
    const ctx = this.ctx!, out = this.master!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, dur * 1.6));
    g.connect(out);
    [[1, 1], [2, 0.35], [3.01, 0.12], [4.2, 0.06]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq * mult;
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + Math.max(0.6, dur * 1.7));
    });
  }

  private shake(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(hp).connect(g).connect(this.master!);
    src.start(t);
  }

  /** Plays the tune; loops `loops` times. */
  play(loops = 2) {
    if (this.file && this.fileOk) {
      this.file.currentTime = 0;
      this.file.muted = this.muted;
      void this.file.play().catch(() => {});
      return;
    }
    if (!this.ctx) return;
    this.stop();
    let t = this.ctx.currentTime + 0.1;
    const start = t;
    for (let l = 0; l < loops; l++) {
      for (const [note, beats] of MELODY) {
        this.bell(N[note], t, beats * BEAT);
        t += beats * BEAT;
      }
    }
    for (let s = start; s < t; s += BEAT) this.shake(s);
    this.timer = setTimeout(() => (this.timer = null), (t - start) * 1000);
    this.setMuted(this.muted);
  }

  stop() {
    if (this.file) this.file.pause();
    if (this.timer) clearTimeout(this.timer);
    if (this.ctx && this.master) {
      // Swap in a fresh master so already-scheduled notes go silent.
      this.master.disconnect();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
    }
  }
}
