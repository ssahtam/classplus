// 📌 หน้าที่: Web Audio Synthesizer Engine สำหรับระบบ Class+ Live Quiz Arena
// สร้างเสียงดนตรีประกอบและเอฟเฟกต์สดด้วย Web Audio API โดยไม่ต้องพึ่งพาไฟล์เสียงภายนอก
// รองรับ: เพลง Lobby, เพลงนับถอยหลังตื่นเต้นเร่งจังหวะ, เสียงปุ่ม 4 สี, เฉลยถูก/ผิด, และดนตรีฉลองโพเดียม

class QuizAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.7;

  // Background loops
  private lobbyLoopTimer: NodeJS.Timeout | null = null;
  private tensionLoopTimer: NodeJS.Timeout | null = null;
  private drumrollTimer: NodeJS.Timeout | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      const storedMute = localStorage.getItem("classplus_quiz_sound_muted");
      if (storedMute === "true") {
        this.isMuted = true;
      }
    }
  }

  private initContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (typeof window !== "undefined") {
      localStorage.setItem("classplus_quiz_sound_muted", String(muted));
    }
    if (muted) {
      this.stopLobbyMusic();
      this.stopCountdownTension();
      this.stopDrumroll();
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
  }

  // ─── 1. เสียงปุ่มกด 4 สีเรขาคณิต (Geometric Choices) ───
  public playChoiceSound(choice: "A" | "B" | "C" | "D" | 0 | 1 | 2 | 3): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    // Frequencies: Red=C4, Blue=E4, Yellow=G4, Green=C5
    const freqs: Record<string, number> = {
      A: 261.63, // Red ▲
      B: 329.63, // Blue ◆
      C: 392.00, // Yellow ●
      D: 523.25, // Green ■
      "0": 261.63,
      "1": 329.63,
      "2": 392.00,
      "3": 523.25,
    };

    const freq = freqs[String(choice)] || 392.0;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.12);

    gain.gain.setValueAtTime(0.25 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // ─── 2. เสียงเมื่อมีนักเรียนส่งคำตอบเข้ามาสดๆ (Pop Pop!) ───
  public playAnswerReceived(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Crisp high bubble pop
    osc.type = "sine";
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.06);

    gain.gain.setValueAtTime(0.2 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  // ─── 3. เสียงเฉลยถูกต้อง (Major Chord Triumph) ───
  public playCorrect(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.3 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  // ─── 4. เสียงตอบผิด (Gentle Disappointment Wobble) ───
  public playWrong(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(146.83, now + 0.28); // A3 to D3

    gain.gain.setValueAtTime(0.2 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  // ─── 5. เสียงหมดเวลาตอบ (Game Show Dramatic Gong) ───
  public playTimesUpGong(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Heavy bass impact
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(130.81, now); // C3
    subOsc.frequency.exponentialRampToValueAtTime(55, now + 0.6);
    subGain.gain.setValueAtTime(0.4 * this.volume, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.65);

    // Metallic gong ring
    const gongOsc = ctx.createOscillator();
    const gongGain = ctx.createGain();
    gongOsc.type = "triangle";
    gongOsc.frequency.setValueAtTime(392, now); // G4
    gongGain.gain.setValueAtTime(0.25 * this.volume, now);
    gongGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    gongOsc.connect(gongGain);
    gongGain.connect(ctx.destination);
    gongOsc.start(now);
    gongOsc.stop(now + 0.8);
  }

  // ─── 6. เสียงเปิดแท่งกราฟเฉลย (Reveal Whoosh) ───
  public playRevealWhoosh(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);

    gain.gain.setValueAtTime(0.18 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.28);
  }

  // ─── 7. เสียงผู้ที่ไต่อันดับคะแนนพุ่งขึ้น (Highest Climber Whoosh) ───
  public playClimberWhoosh(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.15 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  // ─── 8. เสียงคอมโบไฟลุก (Streak Bonus Chime) ───
  public playStreakSound(streak: number): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const base = Math.min(1046.5, 440 + streak * 110);
    const chords = [base, base * 1.25, base * 1.5];

    chords.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now);

      gain.gain.setValueAtTime(0.22 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  // ─── 9. เสียงนักเรียนเข้าร่วมห้อง (Player Joined Ping) ───
  public playPlayerJoined(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    gain.gain.setValueAtTime(0.2 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // ─── 10. เพลง Lobby ชิลๆ สนุกๆ สำหรับ Arena (Upbeat Groove Arpeggiator) ───
  public startLobbyMusic(): void {
    if (this.isMuted || this.lobbyLoopTimer) return;
    const ctx = this.initContext();
    if (!ctx) return;

    // Upbeat C-Am-F-G funky arpeggio sequence
    const bassline = [
      261.63, 329.63, 392.0, 523.25, // C
      220.0, 261.63, 329.63, 440.0,  // Am
      174.61, 220.0, 261.63, 349.23, // F
      196.0, 246.94, 293.66, 392.0   // G
    ];

    let noteIdx = 0;
    this.lobbyLoopTimer = setInterval(() => {
      if (this.isMuted) return;
      const c = this.initContext();
      if (!c) return;

      const freq = bassline[noteIdx % bassline.length];
      const now = c.currentTime;

      // Synth Marimba Note
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.08 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(c.destination);

      osc.start(now);
      osc.stop(now + 0.22);

      // Light percussive hi-hat on every off-beat
      if (noteIdx % 2 === 1) {
        const noiseGain = c.createGain();
        noiseGain.gain.setValueAtTime(0.02 * this.volume, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        const noiseOsc = c.createOscillator();
        noiseOsc.type = "triangle";
        noiseOsc.frequency.setValueAtTime(1200, now);
        noiseOsc.connect(noiseGain);
        noiseGain.connect(c.destination);
        noiseOsc.start(now);
        noiseOsc.stop(now + 0.04);
      }

      noteIdx++;
    }, 240); // ~125 BPM
  }

  public stopLobbyMusic(): void {
    if (this.lobbyLoopTimer) {
      clearInterval(this.lobbyLoopTimer);
      this.lobbyLoopTimer = null;
    }
  }

  // ─── 11. เพลงนับถอยหลังตื่นเต้นเร่งจังหวะ (Tension Countdown Loop) ───
  public startCountdownTension(timeLeftSeconds: number): void {
    this.stopLobbyMusic();
    this.stopCountdownTension();

    // Fast dynamic tempo ramp: <=5s is heart-pumping 150ms!
    const tempoMs = timeLeftSeconds <= 5 ? 150 : timeLeftSeconds <= 10 ? 250 : 380;
    const baseFreq = timeLeftSeconds <= 5 ? 659.25 : timeLeftSeconds <= 10 ? 493.88 : 349.23;

    let toggle = false;
    this.tensionLoopTimer = setInterval(() => {
      if (this.isMuted) return;
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const freq = toggle ? baseFreq * 1.15 : baseFreq;
      toggle = !toggle;

      osc.type = timeLeftSeconds <= 5 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.75, now + 0.08);

      gain.gain.setValueAtTime((timeLeftSeconds <= 5 ? 0.22 : 0.16) * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.1);
    }, tempoMs);
  }

  public stopCountdownTension(): void {
    if (this.tensionLoopTimer) {
      clearInterval(this.tensionLoopTimer);
      this.tensionLoopTimer = null;
    }
  }

  // ─── 12. เสียงรัวกลองลุ้นระทึกก่อนเปิดแชมเปี้ยนที่ 1 (Suspense Drumroll) ───
  public startDrumroll(): void {
    this.stopDrumroll();
    if (this.isMuted) return;

    let drumStep = 0;
    this.drumrollTimer = setInterval(() => {
      if (this.isMuted) return;
      const ctx = this.initContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140 + (drumStep % 3) * 20, now);

      gain.gain.setValueAtTime(0.12 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.05);
      drumStep++;
    }, 65);
  }

  public stopDrumroll(): void {
    if (this.drumrollTimer) {
      clearInterval(this.drumrollTimer);
      this.drumrollTimer = null;
    }
  }

  // ─── 13. เสียงเปิดโพเดียมอันดับ 3 (Bronze Podium Fanfare) ───
  public playPodiumBronze(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const notes = [261.63, 329.63, 392.0];
    notes.forEach((f, i) => {
      const now = ctx.currentTime + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.2 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  // ─── 14. เสียงเปิดโพเดียมอันดับ 2 (Silver Podium Fanfare) ───
  public playPodiumSilver(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const notes = [329.63, 392.0, 523.25, 659.25];
    notes.forEach((f, i) => {
      const now = ctx.currentTime + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.24 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  // ─── 15. ดนตรีฉลองแชมเปี้ยนอันดับ 1 (Gold Champion Victory Fanfare) ───
  public playPodiumFanfare(): void {
    if (this.isMuted) return;
    this.stopLobbyMusic();
    this.stopCountdownTension();
    this.stopDrumroll();

    const ctx = this.initContext();
    if (!ctx) return;

    // Grand Trumpet Fanfare: G4 -> C5 -> E5 -> G5 -> C6!
    const fanfareNotes = [
      { f: 392.0, d: 0.16 },
      { f: 523.25, d: 0.16 },
      { f: 659.25, d: 0.16 },
      { f: 783.99, d: 0.28 },
      { f: 1046.5, d: 0.8 },
    ];

    let delay = 0;
    fanfareNotes.forEach((n) => {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(n.f, now);

      gain.gain.setValueAtTime(0.28 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.d);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + n.d);

      delay += n.d * 0.9;
    });
  }

  // ─── 16. เสียงนับถอยหลัง 3.. 2.. 1.. ก่อนเริ่ม ───
  public playBeep(isHigh = false): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(isHigh ? 880 : 440, now);

    gain.gain.setValueAtTime(0.25 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHigh ? 0.35 : 0.18));

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + (isHigh ? 0.35 : 0.18));
  }
}

export const quizAudio = new QuizAudioEngine();

