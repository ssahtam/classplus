// Web Audio API Synthesizer for PuffyQuiz Arena
// Pure procedural audio: Chill Lobby BGM, Accelerating Countdown, Correct/Wrong SFX, Podium Celebration

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private bgmTimer: number | null = null;
  private currentBgmMode: 'NONE' | 'LOBBY' | 'COUNTDOWN' | 'PODIUM' = 'NONE';
  private stepIndex: number = 0;

  private ensureContext(): AudioContext | null {
    if (this.isMuted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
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
    if (muted) {
      this.stopBgm();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public getCurrentBgmMode() {
    return this.currentBgmMode;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.18,
    delay: number = 0,
    slideToFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // Squishy 3D Puffy Button Pop
  public playPop(variant: number = 0) {
    const baseFreqs = [380, 440, 520, 600];
    const f = baseFreqs[variant % baseFreqs.length];
    this.playTone(f, 0.13, 'sine', 0.24, 0, f * 1.65);
    this.playTone(f * 1.5, 0.08, 'triangle', 0.12, 0.03, f * 2.1);
  }

  // Funny Gag Boing SFX
  public playGagBoing() {
    this.playTone(180, 0.35, 'sawtooth', 0.15, 0, 620);
    this.playTone(620, 0.25, 'sine', 0.2, 0.12, 240);
  }

  // Duel Buzzer for Smart Board 2-Player mode
  public playBuzzer(side: 'LEFT' | 'RIGHT') {
    if (side === 'LEFT') {
      this.playTone(523.25, 0.12, 'square', 0.2, 0, 659.25);
      this.playTone(783.99, 0.2, 'square', 0.22, 0.09, 1046.5);
    } else {
      this.playTone(440, 0.12, 'triangle', 0.25, 0, 587.33);
      this.playTone(659.25, 0.2, 'triangle', 0.25, 0.09, 880);
    }
  }

  // Countdown single tick (accelerates when urgent)
  public playTick(urgent: boolean = false) {
    if (urgent) {
      this.playTone(880, 0.09, 'square', 0.18, 0, 987.77);
      this.playTone(440, 0.08, 'triangle', 0.15, 0.04);
    } else {
      this.playTone(660, 0.07, 'triangle', 0.15, 0, 720);
    }
  }

  // Correct Answer Chime + Sparkle
  public playCorrect() {
    // C5 - E5 - G5 - C6 bright major arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.22, idx * 0.075);
      this.playTone(n * 2, 0.15, 'sine', 0.09, idx * 0.075 + 0.02);
    });
  }

  // Wrong Answer Comical Trombone Slide
  public playWrong() {
    // Descending comical wah-wah-waaah
    this.playTone(392.0, 0.18, 'sawtooth', 0.16, 0, 370.0);
    this.playTone(369.99, 0.18, 'sawtooth', 0.16, 0.18, 349.23);
    this.playTone(349.23, 0.42, 'sawtooth', 0.18, 0.36, 261.63);
  }

  // Drumroll before Reveal
  public playDrumroll() {
    for (let i = 0; i < 10; i++) {
      this.playTone(140 + i * 12, 0.045, 'triangle', 0.15, i * 0.045);
    }
    this.playTone(587.33, 0.25, 'sine', 0.22, 0.46, 880);
  }

  // Synthesized Applause / Cheer burst
  public playApplause() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 0.7;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.3));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.7);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    // Add cheerful whistle chord
    this.playTone(587.33, 0.3, 'triangle', 0.14, 0.05, 880);
    this.playTone(880, 0.35, 'sine', 0.14, 0.12, 1174.66);
  }

  // Stop any active background loop
  public stopBgm() {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentBgmMode = 'NONE';
  }

  // 1. Chill & Bouncy Gag-Cartoon Lobby BGM
  public startLobbyMusic() {
    this.stopBgm();
    if (this.isMuted) return;
    this.currentBgmMode = 'LOBBY';
    this.stepIndex = 0;

    // Playful major pentatonic marimba groove
    const melody = [
      523.25, 659.25, 783.99, 659.25,
      880.0, 783.99, 659.25, 587.33,
      523.25, 587.33, 659.25, 783.99,
      659.25, 587.33, 523.25, 0,
    ];
    const bass = [
      261.63, 0, 196.0, 0,
      220.0, 0, 196.0, 0,
      174.61, 0, 196.0, 0,
      261.63, 196.0, 261.63, 0,
    ];

    const loopStep = () => {
      if (this.currentBgmMode !== 'LOBBY' || this.isMuted) return;
      const idx = this.stepIndex % melody.length;
      const mNote = melody[idx];
      const bNote = bass[idx];

      if (mNote > 0) {
        this.playTone(mNote, 0.19, 'triangle', 0.11, 0);
        this.playTone(mNote * 2, 0.07, 'sine', 0.04, 0);
      }
      if (bNote > 0) {
        this.playTone(bNote, 0.24, 'sine', 0.14, 0);
      }

      this.stepIndex++;
      this.bgmTimer = window.setTimeout(loopStep, 230);
    };

    loopStep();
  }

  // 2. Accelerating Quiz Countdown Music
  public startCountdownMusic(getRemainingRatio: () => number) {
    this.stopBgm();
    if (this.isMuted) return;
    this.currentBgmMode = 'COUNTDOWN';
    this.stepIndex = 0;

    const groove = [
      330.0, 392.0, 440.0, 392.0,
      493.88, 440.0, 392.0, 330.0,
      349.23, 440.0, 523.25, 440.0,
      493.88, 392.0, 440.0, 493.88,
    ];

    const loopStep = () => {
      if (this.currentBgmMode !== 'COUNTDOWN' || this.isMuted) return;
      const ratio = Math.max(0.05, Math.min(1, getRemainingRatio()));
      const idx = this.stepIndex % groove.length;
      const note = groove[idx];

      // Pitch shifts up slightly when time is almost up (< 30%)
      const urgentMultiplier = ratio < 0.3 ? 1.122 : 1.0;
      this.playTone(note * urgentMultiplier, 0.13, 'triangle', 0.12, 0);

      if (idx % 2 === 0) {
        this.playTone((note / 2) * urgentMultiplier, 0.15, 'sine', 0.13, 0);
      }

      this.stepIndex++;
      // Tempo accelerates from 240ms down to 125ms as timer runs out
      const intervalMs = Math.round(125 + ratio * 115);
      this.bgmTimer = window.setTimeout(loopStep, intervalMs);
    };

    loopStep();
  }

  // 3. Podium 1st-3rd Celebration Fanfare BGM
  public startPodiumMusic() {
    this.stopBgm();
    if (this.isMuted) return;
    this.currentBgmMode = 'PODIUM';
    this.stepIndex = 0;

    // Initial brass fanfare burst
    const fanfare = [
      { f: 523.25, d: 0.15, t: 0 },
      { f: 523.25, d: 0.15, t: 0.16 },
      { f: 523.25, d: 0.15, t: 0.32 },
      { f: 659.25, d: 0.38, t: 0.48 },
      { f: 587.33, d: 0.22, t: 0.88 },
      { f: 659.25, d: 0.22, t: 1.12 },
      { f: 783.99, d: 0.65, t: 1.36 },
      { f: 1046.5, d: 0.75, t: 1.36 },
    ];
    fanfare.forEach((n) => {
      this.playTone(n.f, n.d, 'triangle', 0.2, n.t);
      this.playTone(n.f * 0.5, n.d, 'sine', 0.14, n.t);
    });

    const celebrationLoop = [
      523.25, 659.25, 783.99, 1046.5,
      880.0, 1046.5, 783.99, 659.25,
      587.33, 783.99, 987.77, 783.99,
      1046.5, 783.99, 659.25, 523.25,
    ];

    const loopStep = () => {
      if (this.currentBgmMode !== 'PODIUM' || this.isMuted) return;
      const idx = this.stepIndex % celebrationLoop.length;
      const note = celebrationLoop[idx];
      this.playTone(note, 0.18, 'triangle', 0.13, 0);
      if (idx % 4 === 0) {
        this.playTone(note / 2, 0.32, 'sine', 0.15, 0);
      }
      this.stepIndex++;
      this.bgmTimer = window.setTimeout(loopStep, 200);
    };

    this.bgmTimer = window.setTimeout(loopStep, 2100);
  }
}

export const soundEngine = new SoundEngine();
