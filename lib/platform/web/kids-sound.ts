import type { KidsSound, KidsSfx } from "../types";

/** Sounds for the children's area, all made with Web Audio on the device: no audio files, no downloads, no licenses. Short, soft and friendly (never loud or startling). */
export class WebKidsSound implements KidsSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private loops = new Map<string, { stop(): void }>();
  private music: { stop(): void } | null = null;

  isSupported() { return typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window); }

  /** Must be called from a tap (browsers keep audio closed until then). */
  unlock() {
    if (!this.isSupported()) return;
    if (!this.ctx) { this.ctx = new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.7; this.master.connect(this.ctx.destination); }
    void this.ctx.resume();
  }
  setMuted(m: boolean) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.7; }
  isMuted() { return this.muted; }

  private tone(freq: number, t0: number, dur: number, type: OscillatorType = "sine", vol = 0.25, glideTo?: number, dest?: AudioNode) {
    const ctx = this.ctx!; const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest ?? this.master!); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  private noiseBuf(seconds: number) {
    const ctx = this.ctx!; const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
  }
  private burst(t0: number, dur: number, freq: number, q = 1, vol = 0.25, type: BiquadFilterType = "bandpass") {
    const ctx = this.ctx!; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.master!); s.start(t0); s.stop(t0 + dur + 0.1);
  }

  play(name: KidsSfx) {
    if (!this.isSupported() || this.muted) return;
    this.unlock(); const ctx = this.ctx!; const t = ctx.currentTime;
    switch (name) {
      case "pop": this.tone(520, t, 0.12, "sine", 0.3, 880); break;
      case "boing": this.tone(260, t, 0.35, "sine", 0.3, 620); this.tone(620, t + 0.3, 0.25, "sine", 0.2, 300); break;
      case "chime": [784, 988, 1175].forEach((f, i) => this.tone(f, t + i * 0.1, 0.5, "sine", 0.2)); break;
      case "sparkle": [1319, 1568, 1976, 2349, 2637].forEach((f, i) => this.tone(f, t + i * 0.06, 0.3, "triangle", 0.12)); break;
      case "splash": this.burst(t, 0.5, 1400, 0.7, 0.3); this.burst(t + 0.05, 0.4, 600, 0.8, 0.2); break;
      case "whoosh": this.burst(t, 0.6, 500, 0.6, 0.18, "lowpass"); break;
      case "drum": this.tone(120, t, 0.25, "sine", 0.5, 60); this.burst(t, 0.08, 800, 1, 0.15); break;
      case "tada": [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.12, 0.45, "triangle", 0.22)); break;
      case "oops": this.tone(300, t, 0.3, "sine", 0.22, 200); break;
      case "bleat": { for (let i = 0; i < 2; i++) { this.tone(340, t + i * 0.28, 0.26, "sawtooth", 0.1, 300); } break; }
      case "bird": [2200, 2800, 2400, 3000].forEach((f, i) => this.tone(f, t + i * 0.09, 0.08, "sine", 0.12, f * 1.2)); break;
      case "dove": this.tone(380, t, 0.3, "sine", 0.18, 330); this.tone(330, t + 0.32, 0.4, "sine", 0.16, 290); break;
      case "frog": for (let i = 0; i < 2; i++) this.tone(180, t + i * 0.22, 0.14, "square", 0.08, 120); break;
      case "cow": this.tone(150, t, 0.7, "sawtooth", 0.12, 110); break;
      case "duck": for (let i = 0; i < 2; i++) this.tone(520, t + i * 0.18, 0.13, "square", 0.08, 420); break;
      case "lion": this.tone(140, t, 0.6, "sawtooth", 0.14, 90); this.burst(t, 0.4, 300, 0.8, 0.08); break;
      case "elephant": this.tone(300, t, 0.6, "sawtooth", 0.12, 600); this.tone(600, t + 0.55, 0.3, "sawtooth", 0.1, 420); break;
      case "donkey": for (let i = 0; i < 3; i++) this.tone(i % 2 ? 420 : 560, t + i * 0.2, 0.2, "sawtooth", 0.09, i % 2 ? 560 : 420); break;
      case "whale": this.tone(110, t, 1.0, "sine", 0.25, 200); this.tone(220, t + 0.2, 0.9, "sine", 0.12, 130); break;
      case "step": this.tone(140, t, 0.08, "sine", 0.3, 90); break;
      case "wind": this.burst(t, 1.2, 380, 0.5, 0.16, "lowpass"); break;
      case "magic": [392, 494, 587, 740, 988, 1175].forEach((f, i) => this.tone(f, t + i * 0.07, 0.6, "sine", 0.14)); break;
    }
  }

  note(index: number) {
    if (!this.isSupported() || this.muted) return; this.unlock();
    const scale = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7];
    const f = scale[Math.abs(index) % scale.length] * (Math.floor(Math.abs(index) / scale.length) % 2 ? 2 : 1);
    this.tone(f, this.ctx!.currentTime, 0.7, "triangle", 0.22);
  }

  /** A soft sound that keeps going (rain, waves, wind, night crickets, campfire) until stopped. */
  loop(name: "rain" | "waves" | "wind" | "night" | "fire" | "birds" | "storm", volume = 0.5) {
    if (!this.isSupported()) return; this.unlock(); this.stopLoop(name);
    const ctx = this.ctx!; const src = ctx.createBufferSource(); src.buffer = this.noiseBuf(3); src.loop = true;
    const f = ctx.createBiquadFilter(); const g = ctx.createGain(); g.gain.value = this.muted ? 0 : volume * 0.18;
    const timers: ReturnType<typeof setInterval>[] = []; const extra: { stop(): void }[] = [];
    if (name === "rain") { f.type = "highpass"; f.frequency.value = 3000; }
    else if (name === "storm") { f.type = "lowpass"; f.frequency.value = 700; }
    else if (name === "waves") { f.type = "lowpass"; f.frequency.value = 600; const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = 0.16; lg.gain.value = volume * 0.12; lfo.connect(lg); lg.connect(g.gain); lfo.start(); extra.push({ stop: () => lfo.stop() }); }
    else if (name === "wind") { f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 0.5; const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = 0.12; lg.gain.value = volume * 0.1; lfo.connect(lg); lg.connect(g.gain); lfo.start(); extra.push({ stop: () => lfo.stop() }); }
    else if (name === "fire") { f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.7; timers.push(setInterval(() => { g.gain.setTargetAtTime(volume * (0.06 + Math.random() * 0.18), ctx.currentTime, 0.05); }, 140)); }
    else { f.type = "lowpass"; f.frequency.value = 200; g.gain.value = 0; }
    if (name === "night") timers.push(setInterval(() => { if (!this.muted) { const t = ctx.currentTime; for (let i = 0; i < 3; i++) this.tone(4200, t + i * 0.07, 0.04, "sine", 0.025 * volume * 4); } }, 1600));
    if (name === "birds") timers.push(setInterval(() => { if (!this.muted && Math.random() < 0.7) this.play("bird"); }, 2600));
    src.connect(f); f.connect(g); g.connect(this.master!); src.start();
    this.loops.set(name, { stop: () => { timers.forEach(clearInterval); extra.forEach((e) => e.stop()); try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); src.stop(ctx.currentTime + 0.8); } catch { /* already stopped */ } } });
  }
  stopLoop(name: string) { this.loops.get(name)?.stop(); this.loops.delete(name); }
  stopAll() { for (const k of [...this.loops.keys()]) this.stopLoop(k); this.stopMusic(); }

  /** A gentle tune that plays by itself: "play" is lively, "lullaby" is slow and soft (bedtime). Made of notes of a pentatonic scale, so it always sounds pleasant. */
  startMusic(kind: "play" | "lullaby") {
    if (!this.isSupported()) return; this.unlock(); this.stopMusic();
    const ctx = this.ctx!; const scale = kind === "lullaby" ? [261.6, 293.7, 329.6, 392, 440, 523.3] : [293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
    const step = kind === "lullaby" ? 1.1 : 0.42; let i = 2; let n = 0;
    const next = () => {
      if (this.muted) return;
      const t = ctx.currentTime; i = Math.max(0, Math.min(scale.length - 1, i + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      this.tone(scale[i], t, step * 1.8, kind === "lullaby" ? "sine" : "triangle", kind === "lullaby" ? 0.07 : 0.06);
      if (kind === "play" && n % 4 === 0) this.tone(scale[0] / 2, t, step * 3, "sine", 0.05);
      if (kind === "lullaby" && n % 4 === 0) this.tone(scale[0] / 2, t, step * 4, "sine", 0.05);
      n++;
    };
    const id = setInterval(next, step * 1000); next();
    this.music = { stop: () => clearInterval(id) };
  }
  stopMusic() { this.music?.stop(); this.music = null; }
}
