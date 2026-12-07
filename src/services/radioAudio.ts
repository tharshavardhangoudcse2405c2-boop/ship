import { GameSettings } from '../simulation/types';

class MaritimeAudioEngine {
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStarted = false;
  private settings: GameSettings['audio'] | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateSettings(audio: GameSettings['audio']) {
    this.settings = audio;
    if (this.ambienceGain && this.ctx) {
      const vol = audio.masterVolume * audio.environmentVolume * 0.12;
      this.ambienceGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.15);
    }
  }

  public startAmbience(audio: GameSettings['audio']) {
    this.settings = audio;
    const ctx = this.ensureContext();
    if (!ctx || this.ambienceStarted) return;
    this.ambienceStarted = true;

    try {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.015;
        output[i] = b0 * 2.5;
      }

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = ctx.createGain();
      gain.gain.value = audio.masterVolume * audio.environmentVolume * 0.12;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.ambienceGain = gain;
    } catch {
      // Audio autoplay blocked until user gesture
    }
  }

  public playVhfSquelch(kind: 'OPEN' | 'CLOSE' = 'CLOSE') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = (this.settings?.masterVolume ?? 0.75) * (this.settings?.radioVolume ?? 0.85);
    if (vol <= 0.01) return;

    const now = ctx.currentTime;
    const dur = kind === 'OPEN' ? 0.09 : 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playRadioChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = (this.settings?.masterVolume ?? 0.75) * (this.settings?.radioVolume ?? 0.85);
    if (vol <= 0.01) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.setValueAtTime(1180, now + 0.08);
    gain.gain.setValueAtTime(vol * 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playShipHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = (this.settings?.masterVolume ?? 0.75) * (this.settings?.shipVolume ?? 0.65);
    if (vol <= 0.01) return;

    const now = ctx.currentTime;
    [82, 110].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol * 0.16, now + 0.12);
      gain.gain.setValueAtTime(vol * 0.16, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.4);
    });
  }

  public playAlarm(kind: 'CPA' | 'EMERGENCY') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = (this.settings?.masterVolume ?? 0.75) * 0.22;
    if (vol <= 0.005) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'EMERGENCY' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(kind === 'EMERGENCY' ? 620 : 880, now);
    if (kind === 'EMERGENCY') {
      osc.frequency.linearRampToValueAtTime(440, now + 0.35);
    }
    gain.gain.setValueAtTime(vol * 0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public speakVhfResponse(
    text: string,
    opts: { pitch?: number; rate?: number; volume?: number; enabled?: boolean }
  ) {
    this.playVhfSquelch('OPEN');
    if (!opts.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTimeout(() => this.playVhfSquelch('CLOSE'), 400);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch = opts.pitch ?? 0.95;
      utter.rate = opts.rate ?? 1.02;
      utter.volume = Math.max(0, Math.min(1, opts.volume ?? 0.9));
      utter.onend = () => {
        this.playVhfSquelch('CLOSE');
      };
      utter.onerror = () => {
        this.playVhfSquelch('CLOSE');
      };
      window.speechSynthesis.speak(utter);
    } catch {
      this.playVhfSquelch('CLOSE');
    }
  }
}

export const maritimeAudio = new MaritimeAudioEngine();
