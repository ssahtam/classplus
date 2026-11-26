// Procedural Web Audio API Sound Engine (Zero external audio assets)

class TugSoundEngine {
  private ctx: AudioContext | null = null;
  public muted: boolean = false;

  private getContext(): AudioContext | null {
    if (this.muted) return null;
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

  /**
   * Sports Day Referee Whistle (FM pea-trill around 2850Hz)
   */
  public playWhistle(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const mainGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2820, now);
    osc.frequency.linearRampToValueAtTime(2980, now + 0.08);
    osc.frequency.setValueAtTime(2900, now + 0.12);

    // Pea trill modulation (34 Hz)
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(140, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    mainGain.gain.setValueAtTime(0.001, now);
    mainGain.gain.linearRampToValueAtTime(0.22, now + 0.025);
    mainGain.gain.setValueAtTime(0.22, now + 0.34);
    mainGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(mainGain);
    mainGain.connect(ctx.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.46);
    lfo.stop(now + 0.46);
  }

  /**
   * Funny Rope Squeak & Straining Creak (pitch-bent bandpassed sawtooth bursts)
   */
  public playRopeSqueak(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bursts = [
      { offset: 0, startFreq: 210, endFreq: 390, dur: 0.11 },
      { offset: 0.13, startFreq: 260, endFreq: 470, dur: 0.14 },
      { offset: 0.29, startFreq: 190, endFreq: 340, dur: 0.10 }
    ];

    bursts.forEach((b) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.startFreq, now + b.offset);
      osc.frequency.exponentialRampToValueAtTime(b.endFreq, now + b.offset + b.dur);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850, now + b.offset);
      filter.Q.setValueAtTime(4.5, now + b.offset);

      gain.gain.setValueAtTime(0.001, now + b.offset);
      gain.gain.linearRampToValueAtTime(0.16, now + b.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.offset + b.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + b.offset);
      osc.stop(now + b.offset + b.dur + 0.01);
    });
  }

  /**
   * Japanese Quiz Show Correct Chime ("Pin-Pon-Pan!" + Rope Squeak)
   */
  public playCorrectChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, time: 0, dur: 0.11 }, // C5
      { freq: 659.25, time: 0.09, dur: 0.11 }, // E5
      { freq: 783.99, time: 0.18, dur: 0.12 }, // G5
      { freq: 1046.5, time: 0.27, dur: 0.28 } // C6
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.time);

      gain.gain.setValueAtTime(0.001, now + n.time);
      gain.gain.linearRampToValueAtTime(0.24, now + n.time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.time + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.time);
      osc.stop(now + n.time + n.dur + 0.02);
    });

    // Trigger funny rope squeak right after the chime starts
    this.playRopeSqueak();
  }

  /**
   * Comic Wrong Answer Buzz & Slip/Trip Slide ("Bwah-bwah~")
   */
  public playWrongBuzz(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Cartoon slip slide whistle
    const slipOsc = ctx.createOscillator();
    const slipGain = ctx.createGain();
    slipOsc.type = 'sine';
    slipOsc.frequency.setValueAtTime(760, now);
    slipOsc.frequency.exponentialRampToValueAtTime(170, now + 0.22);

    slipGain.gain.setValueAtTime(0.18, now);
    slipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    slipOsc.connect(slipGain);
    slipGain.connect(ctx.destination);
    slipOsc.start(now);
    slipOsc.stop(now + 0.24);

    // 2. Two low comic buzz tones ("Bu-Buu!")
    const tones = [
      { start: 0.1, freqStart: 155, freqEnd: 135, dur: 0.16 },
      { start: 0.28, freqStart: 130, freqEnd: 92, dur: 0.32 }
    ];

    tones.forEach((t) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(t.freqStart, now + t.start);
      osc.frequency.linearRampToValueAtTime(t.freqEnd, now + t.start + t.dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now + t.start);

      gain.gain.setValueAtTime(0.001, now + t.start);
      gain.gain.linearRampToValueAtTime(0.22, now + t.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    });
  }

  /**
   * Triumphant Parade Trumpet Fanfare for Victory Dance!
   */
  public playVictoryTrumpet(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Classic brass fanfare: G4 -> C5 -> E5 -> G5 (short) -> E5 -> G5 (held!)
    const melody = [
      { freq: 392.0, start: 0.0, dur: 0.13 }, // G4
      { freq: 523.25, start: 0.14, dur: 0.13 }, // C5
      { freq: 659.25, start: 0.28, dur: 0.13 }, // E5
      { freq: 783.99, start: 0.42, dur: 0.24 }, // G5
      { freq: 659.25, start: 0.68, dur: 0.14 }, // E5
      { freq: 783.99, start: 0.84, dur: 0.55 } // G5!
    ];

    melody.forEach((note) => {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      harm.type = 'square';
      harm.frequency.setValueAtTime(note.freq * 0.5, now + note.start);

      // Brass formants via lowpass envelope
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now + note.start);
      filter.frequency.linearRampToValueAtTime(2400, now + note.start + 0.04);
      filter.frequency.exponentialRampToValueAtTime(1400, now + note.start + note.dur);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.linearRampToValueAtTime(0.2, now + note.start + 0.025);
      gain.gain.setValueAtTime(0.18, now + note.start + note.dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.07, now + note.start);

      osc.connect(filter);
      harm.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      harm.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
      harm.stop(now + note.start + note.dur + 0.02);
    });
  }

  /**
   * Quick tactile pop for UI button presses
   */
  public playButtonPop(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.055);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.065);
  }
}

export const soundEngine = new TugSoundEngine();
