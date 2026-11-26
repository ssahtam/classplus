'use client';

// Procedural Classroom Sound Synthesizer via Web Audio API (Zero external mp3 files)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private lastDrumTime: number = 0;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  /**
   * Play tactile wooden/clay peg click when a wheel segment passes the pointer.
   * Pitch scales subtly with wheel angular velocity for realistic tension.
   */
  public playTick(angularVelocity: number = 5) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const speedFactor = Math.min(1.6, Math.max(0.75, 0.8 + angularVelocity * 0.04));

    // Crisp marimba/clay block pop oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 580 * speedFactor;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);

    // Secondary high woody transient click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(1450 * speedFactor, now);
    clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    clickGain.gain.setValueAtTime(0.14, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.022);
  }

  /**
   * Play a soft snare/timpani tension drumroll pulse while spinning.
   * Called periodically from the animation loop while isSpinning is true.
   */
  public updateTensionDrumroll(angularVelocity: number) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Faster roll when spinning faster, slowing down as wheel decelerates
    const interval = Math.max(0.055, Math.min(0.22, 0.35 / Math.max(1.2, angularVelocity)));
    if (now - this.lastDrumTime < interval) return;
    this.lastDrumTime = now;

    // Synthesize a soft percussive snare/tom pulse using filtered noise + low body tone
    const bufferSize = Math.floor(ctx.sampleRate * 0.04);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320 + Math.min(400, angularVelocity * 25), now);
    filter.Q.setValueAtTime(2.2, now);

    const gain = ctx.createGain();
    const volume = Math.min(0.08, Math.max(0.015, angularVelocity * 0.005));
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    whiteNoise.start(now);
  }

  /**
   * Play a joyful UI button press pop sound.
   */
  public playButtonPop(pitchMultiplier: number = 1) {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(360 * pitchMultiplier, now);
    osc.frequency.exponentialRampToValueAtTime(680 * pitchMultiplier, now + 0.065);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /**
   * Play a triumphant classroom fanfare / chime + celebratory sparkle when the winner is chosen!
   */
  public playWinnerFanfare() {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Bright C-Major 9th arpeggio + triumphant chord (C5, E5, G5, B5, C6, G6)
    const notes = [
      { freq: 523.25, delay: 0.0, duration: 0.22, type: 'triangle' as OscillatorType, vol: 0.22 },
      { freq: 659.25, delay: 0.09, duration: 0.22, type: 'triangle' as OscillatorType, vol: 0.22 },
      { freq: 783.99, delay: 0.18, duration: 0.25, type: 'triangle' as OscillatorType, vol: 0.24 },
      { freq: 1046.5, delay: 0.28, duration: 0.75, type: 'triangle' as OscillatorType, vol: 0.28 },
      // Harmony chord notes
      { freq: 523.25, delay: 0.28, duration: 0.75, type: 'sine' as OscillatorType, vol: 0.16 },
      { freq: 659.25, delay: 0.28, duration: 0.75, type: 'sine' as OscillatorType, vol: 0.16 },
      { freq: 1318.5, delay: 0.38, duration: 0.65, type: 'sine' as OscillatorType, vol: 0.14 },
      { freq: 1567.98, delay: 0.46, duration: 0.65, type: 'sine' as OscillatorType, vol: 0.12 },
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.delay);

      gain.gain.setValueAtTime(0.001, now + n.delay);
      gain.gain.linearRampToValueAtTime(n.vol, now + n.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + n.delay + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.duration + 0.02);
    });
  }
}

export const soundEngine = new SoundEngine();
