const MUTE_STORAGE_KEY = 'multiverse_schemer_sfx_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    this.muted = this.loadMutePref();
  }

  private loadMutePref(): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private saveMutePref(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
      }
    } catch {
      // ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.saveMutePref();
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 0.07, 'triangle', 0.055, 0, 680);
  }

  public playGachaRoll(): void {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.13, 'triangle', 0.06, idx * 0.055);
    });
  }

  public playGoldTalent(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'sine', 0.07, idx * 0.07);
    });
  }

  public playLoot(): void {
    this.playTone(880, 0.12, 'sine', 0.075, 0, 1174.66);
    this.playTone(1318.5, 0.18, 'triangle', 0.065, 0.08);
  }

  public playScheme(): void {
    this.playTone(220, 0.14, 'sawtooth', 0.04, 0, 310);
    this.playTone(330, 0.14, 'triangle', 0.05, 0.09, 294);
  }

  public playCrossWorld(): void {
    this.playTone(329.63, 0.26, 'sine', 0.06, 0, 659.25);
    this.playTone(493.88, 0.28, 'triangle', 0.055, 0.06, 987.77);
    this.playTone(739.99, 0.24, 'sine', 0.05, 0.14);
  }

  public playRankUp(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.2, 'triangle', 0.065, idx * 0.065);
    });
  }

  public playWarning(): void {
    this.playTone(260, 0.12, 'sawtooth', 0.05, 0, 190);
    this.playTone(220, 0.14, 'sawtooth', 0.05, 0.13, 150);
  }

  public playEnding(): void {
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((n, idx) => {
      this.playTone(n, 0.55, 'sine', 0.05, idx * 0.05);
    });
  }
}

export const sfx = new SoundEngine();
