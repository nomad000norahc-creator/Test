"use client";
/**
 * Machine sound engine — pure Web Audio API (no Tone.js needed, ~0 KB).
 * OFF by default; only started after an explicit user gesture on the sound toggle.
 *
 *  - fan hum:  brown noise → lowpass + a quiet 120 Hz sine (mains/fan blade)
 *  - steppers: short filtered clicks, rate driven by scroll velocity / extrusion
 *  - beep:     two-tone "print complete" chirp
 */

class MachineAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hum: GainNode | null = null;
  private enabled = false;
  private lastTick = 0;

  private ensure() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // ── Fan hum: 2 s looped brown noise through a lowpass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    this.hum = ctx.createGain();
    this.hum.gain.value = 0.18;
    noise.connect(lp).connect(this.hum).connect(this.master);
    noise.start();

    const blade = ctx.createOscillator();
    blade.frequency.value = 120;
    const bladeGain = ctx.createGain();
    bladeGain.gain.value = 0.012;
    blade.connect(bladeGain).connect(this.master);
    blade.start();
    return ctx;
  }

  async setEnabled(on: boolean) {
    this.enabled = on;
    if (on) {
      const ctx = this.ensure();
      if (ctx.state === "suspended") await ctx.resume();
      this.master!.gain.setTargetAtTime(0.5, ctx.currentTime, 0.15);
    } else if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  /** One stepper-motor tick. Throttled so callers can spam it from rAF. */
  tick(intensity = 1) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTick < 0.035) return;
    this.lastTick = now;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = 1800 + Math.random() * 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.025 * Math.min(1, intensity), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2400;
    osc.connect(bp).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  /** "Print complete" chirp. */
  beep() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    [0, 0.16, 0.32].forEach((t, i) => {
      const now = ctx.currentTime + t;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = [1318.5, 1568, 2093][i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g).connect(this.master!);
      osc.start(now);
      osc.stop(now + 0.16);
    });
    // fan spins down as the bed cools
    if (this.hum) this.hum.gain.setTargetAtTime(0.06, ctx.currentTime + 0.4, 1.2);
  }

  /** Fan back to full speed (e.g. scrolling back up "un-prints"). */
  spinUp() {
    if (this.hum && this.ctx) this.hum.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.5);
  }
}

export const machineAudio = new MachineAudio();
