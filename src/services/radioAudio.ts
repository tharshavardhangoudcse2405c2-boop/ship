import { GameSettings, RadioMessage } from '../simulation/types';

type SubtitleListener = (msg: RadioMessage | null) => void;

class MaritimeAudioEngine {
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStarted = false;
  private audioSettings: GameSettings['audio'] | null = null;
  private radioSettings: GameSettings['radio'] | null = null;

  private spokenIds = new Set<string>();
  private queue: RadioMessage[] = [];
  private speaking = false;
  private fallbackTimer: number | null = null;
  private subtitleListener: SubtitleListener | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setSubtitleListener(listener: SubtitleListener | null) {
    this.subtitleListener = listener;
  }

  public updateSettings(audio: GameSettings['audio'], radio?: GameSettings['radio']) {
    this.audioSettings = audio;
    if (radio) this.radioSettings = radio;
    if (this.ambienceGain && this.ctx) {
      const vol = audio.masterVolume * audio.environmentVolume * 0.12;
      this.ambienceGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.15);
    }
    if (radio && !radio.autoRadioEnabled) {
      this.stopAllRadio();
    }
  }

  public startAmbience(audio: GameSettings['audio'], radio?: GameSettings['radio']) {
    this.audioSettings = audio;
    if (radio) this.radioSettings = radio;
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
      // Autoplay blocked until gesture
    }
  }

  public playVhfSquelch(kind: 'OPEN' | 'CLOSE' = 'CLOSE') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const master = this.audioSettings?.masterVolume ?? 0.75;
    const staticLvl = this.radioSettings?.radioStaticLevel ?? 0.35;
    const vol = master * staticLvl;
    if (vol <= 0.01) return;

    const now = ctx.currentTime;
    const dur = kind === 'OPEN' ? 0.08 : 0.14;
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
    bp.frequency.value = 1750;
    bp.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playShipHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = (this.audioSettings?.masterVolume ?? 0.75) * (this.audioSettings?.shipVolume ?? 0.65);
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
    const vol = (this.audioSettings?.masterVolume ?? 0.75) * 0.22;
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

  public markInitialRead(messages: RadioMessage[]) {
    for (const m of messages) {
      this.spokenIds.add(m.id);
    }
  }

  public enqueueRadioMessages(messages: RadioMessage[], settings: GameSettings) {
    this.audioSettings = settings.audio;
    this.radioSettings = settings.radio;

    // radioHistory is newest-first; speak oldest unseen first
    const unseen = [...messages].reverse().filter((m) => !this.spokenIds.has(m.id));
    if (unseen.length === 0) return;

    for (const msg of unseen) {
      this.spokenIds.add(msg.id);
      if (settings.radio.autoRadioEnabled || settings.radio.subtitlesEnabled) {
        this.queue.push(msg);
      }
    }
    if (!this.speaking) {
      this.processNext();
    }
  }

  public replayMessage(msg: RadioMessage, settings: GameSettings) {
    this.audioSettings = settings.audio;
    this.radioSettings = settings.radio;
    this.stopAllRadio();
    this.queue.push(msg);
    this.processNext();
  }

  public stopAllRadio() {
    this.queue = [];
    this.speaking = false;
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.subtitleListener?.(null);
  }

  private processNext() {
    if (this.queue.length === 0) {
      this.speaking = false;
      this.subtitleListener?.(null);
      return;
    }

    this.speaking = true;
    const msg = this.queue.shift()!;
    const radio = this.radioSettings;
    const audio = this.audioSettings;

    if (radio?.subtitlesEnabled !== false) {
      this.subtitleListener?.(msg);
    }

    const master = audio?.masterVolume ?? 0.75;
    const roleVol =
      msg.role === 'PORT_CONTROL' ? radio?.portControlVolume ?? 0.9 : radio?.shipVoiceVolume ?? 0.85;
    const volume = Math.max(0, Math.min(1, master * roleVol));
    const speed = radio?.conversationSpeed ?? 1.0;

    if (radio?.autoRadioEnabled !== false) {
      this.playVhfSquelch('OPEN');
    }

    const finish = () => {
      if (this.fallbackTimer !== null) {
        window.clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      if (radio?.autoRadioEnabled !== false) {
        this.playVhfSquelch('CLOSE');
      }
      window.setTimeout(() => this.processNext(), 240);
    };

    const estimatedMs = Math.max(2400, Math.min(7500, (msg.text.length * 55) / speed));

    if (
      radio?.autoRadioEnabled !== false &&
      volume > 0.02 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        const utter = new SpeechSynthesisUtterance(msg.text);
        const voices = window.speechSynthesis.getVoices();
        if (radio?.voiceName && radio.voiceName !== 'default') {
          const matched = voices.find((v) => v.name === radio.voiceName);
          if (matched) utter.voice = matched;
        }
        utter.pitch =
          msg.role === 'PORT_CONTROL'
            ? 0.94
            : msg.role === 'EMERGENCY'
            ? 1.12
            : msg.role === 'PILOT'
            ? 1.04
            : 0.88;
        utter.rate = Math.max(0.6, Math.min(1.8, speed));
        utter.volume = volume;

        let settled = false;
        const safeFinish = () => {
          if (settled) return;
          settled = true;
          finish();
        };

        utter.onend = safeFinish;
        utter.onerror = safeFinish;
        this.fallbackTimer = window.setTimeout(safeFinish, estimatedMs + 1500);
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // Fallback to subtitle timer
      }
    }

    this.fallbackTimer = window.setTimeout(finish, estimatedMs);
  }
}

export const maritimeAudio = new MaritimeAudioEngine();
