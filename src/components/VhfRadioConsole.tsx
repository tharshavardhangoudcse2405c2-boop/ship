import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Power,
  Radio,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import { GameSettings, RadioMessage, SimulationState } from '../simulation/types';
import { maritimeAudio } from '../services/radioAudio';

interface VhfRadioConsoleProps {
  simRef: React.MutableRefObject<SimulationState>;
  selectedShipId: string | null;
  radioHistory: RadioMessage[];
  settings: GameSettings;
  onTransmitText: (transcript: string, channel: number) => Promise<void>;
  pttTriggerCount: number;
  pttHeldExternal: boolean;
}

const VHF_CHANNELS: Array<{ ch: number; freq: string; label: string }> = [
  { ch: 16, freq: '156.800', label: 'DISTRESS / CALLING' },
  { ch: 13, freq: '156.650', label: 'BRIDGE-TO-BRIDGE' },
  { ch: 12, freq: '156.600', label: 'PORT CONTROL' },
  { ch: 14, freq: '156.700', label: 'HARBOUR TUGS' },
  { ch: 9, freq: '156.450', label: 'PILOTAGE' },
];

export const VhfRadioConsole: React.FC<VhfRadioConsoleProps> = ({
  simRef,
  selectedShipId,
  radioHistory,
  settings,
  onTransmitText,
  pttHeldExternal,
}) => {
  const [radioPower, setRadioPower] = useState(true);
  const [activeChannel, setActiveChannel] = useState(12);
  const [squelch, setSquelch] = useState(35);
  const [volume, setVolume] = useState(Math.round(settings.audio.radioVolume * 100));
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [lastTxSent, setLastTxSent] = useState<string>('');

  const recognitionRef = useRef<{
    start: () => void;
    stop: () => void;
    abort: () => void;
  } | null>(null);
  const transcriptAccRef = useRef('');
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const meterAnimRef = useRef<number>(0);

  useEffect(() => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceSupported(false);
    }
  }, []);

  useEffect(() => {
    if (radioHistory.length > 0 && radioHistory[0].direction === 'RX') {
      setIsReceiving(true);
      const t = setTimeout(() => setIsReceiving(false), 1800);
      return () => clearTimeout(t);
    }
  }, [radioHistory]);

  const stopMicMeter = () => {
    cancelAnimationFrame(meterAnimRef.current);
    setMicLevel(0);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
  };

  const startPtt = async () => {
    if (!radioPower || isTransmitting) return;
    setIsTransmitting(true);
    setMicError(null);
    transcriptAccRef.current = '';
    setLiveTranscript('');
    maritimeAudio.playVhfSquelch('OPEN');

    // Start live mic visualizer
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const audioCtx = new AudioContext();
        const src = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const pump = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setMicLevel(Math.min(100, Math.round((sum / data.length) * 1.4)));
          meterAnimRef.current = requestAnimationFrame(pump);
        };
        pump();
      } catch {
        setMicError('Microphone unavailable — use quick phrase or text input.');
      }
    }

    // Start Web Speech Recognition
    const SpeechRec = (window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => never }).webkitSpeechRecognition;

    if (SpeechRec && settings.radio.voiceRecognitionEnabled) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (ev) => {
          let full = '';
          for (let i = 0; i < ev.results.length; i++) {
            full += ev.results[i][0].transcript + ' ';
          }
          transcriptAccRef.current = full.trim();
          setLiveTranscript(full.trim());
        };
        rec.onerror = () => {
          setMicError('Speech recognition blocked — type or click quick phrase.');
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        setVoiceSupported(false);
      }
    }
  };

  const stopPtt = async () => {
    if (!isTransmitting) return;
    setIsTransmitting(false);
    stopMicMeter();
    maritimeAudio.playVhfSquelch('CLOSE');

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    setTimeout(async () => {
      const spoken = transcriptAccRef.current.trim();
      if (spoken) {
        setLastTxSent(spoken);
        setLiveTranscript('');
        await onTransmitText(spoken, activeChannel);
      }
    }, 220);
  };

  // Sync external keyboard PTT hold (`T` key)
  useEffect(() => {
    if (pttHeldExternal && !isTransmitting) {
      startPtt();
    } else if (!pttHeldExternal && isTransmitting) {
      stopPtt();
    }
  }, [pttHeldExternal]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!radioPower || !manualInput.trim()) return;
    const msg = manualInput.trim();
    setManualInput('');
    setLastTxSent(msg);
    maritimeAudio.playVhfSquelch('OPEN');
    await onTransmitText(msg, activeChannel);
  };

  const selectedShip = simRef.current.vessels.find((v) => v.id === selectedShipId);
  const shipLabel = selectedShip ? selectedShip.name : 'Ocean Star';
  const chMeta = VHF_CHANNELS.find((c) => c.ch === activeChannel) ?? VHF_CHANNELS[2];

  const quickPhrases = [
    `${shipLabel}, Port Control. Hold your position.`,
    `${shipLabel}, Port Control. Reduce speed to 5 knots.`,
    `${shipLabel}, Port Control. Cleared to enter harbour via Channel Alpha.`,
    `${shipLabel}, Port Control. Proceed to assigned berth.`,
    `${shipLabel}, Port Control. Cleared for departure via Channel Bravo.`,
    `${shipLabel}, Port Control. Report your current status.`,
  ];

  return (
    <div className="h-full bg-[#091224] border-t border-slate-800 flex items-stretch gap-3 px-3 py-2 text-xs">
      {/* Physical Radio Transceiver Deck */}
      <div className="w-[340px] shrink-0 bg-[#0D1930] border border-slate-700/70 rounded p-2.5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-sky-400" />
            <span className="font-semibold tracking-wide text-slate-100">VHF DSC MARINE RADIO</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold ${
                isTransmitting
                  ? 'bg-red-500/20 text-red-300 border border-red-500/50'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              TX
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold ${
                isReceiving
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              RX
            </span>
            <button
              type="button"
              onClick={() => setRadioPower((p) => !p)}
              title="Toggle VHF Radio Power"
              className={`p-1 rounded border transition-colors ${
                radioPower
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-500'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* LCD Frequency & Channel Selector */}
        <div className="my-1.5 bg-[#040B16] border border-slate-700/80 rounded px-2.5 py-1.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-slate-400 font-mono-tabular">
              {radioPower ? chMeta.label : 'RADIO POWER OFF'}
            </div>
            <div className="text-base font-mono-tabular font-semibold text-sky-300">
              {radioPower ? `CH ${String(activeChannel).padStart(2, '0')} · ${chMeta.freq} MHz` : '---.--- MHz'}
            </div>
          </div>
          <div className="flex gap-1">
            {VHF_CHANNELS.map((c) => (
              <button
                key={c.ch}
                type="button"
                disabled={!radioPower}
                onClick={() => setActiveChannel(c.ch)}
                title={`Switch to CH ${c.ch} (${c.label})`}
                className={`px-1.5 py-1 rounded text-[10px] font-mono-tabular font-semibold transition-colors ${
                  activeChannel === c.ch && radioPower
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {c.ch}
              </button>
            ))}
          </div>
        </div>

        {/* Volume, Squelch, Mic Meter & PTT */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!radioPower}
            onPointerDown={startPtt}
            onPointerUp={stopPtt}
            onPointerLeave={() => {
              if (isTransmitting && !pttHeldExternal) stopPtt();
            }}
            title="Press and hold to talk via Microphone (Shortcut: Hold T)"
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded font-semibold transition-colors select-none whitespace-nowrap ${
              !radioPower
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : isTransmitting
                ? 'bg-red-600 text-white border border-red-400'
                : 'bg-sky-600 hover:bg-sky-500 text-white'
            }`}
          >
            {isTransmitting ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span>{isTransmitting ? 'TRANSMITTING...' : 'PUSH TO TALK (T)'}</span>
          </button>

          <div className="w-24 flex flex-col gap-1 text-[10px] text-slate-400">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Volume2 className="w-3 h-3" /> VOL
              </span>
              <span className="font-mono-tabular">{volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full h-1 accent-sky-400"
            />
            <div className="flex items-center justify-between">
              <span>SQL</span>
              <span className="font-mono-tabular">{squelch}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={squelch}
              onChange={(e) => setSquelch(Number(e.target.value))}
              className="w-full h-1 accent-emerald-400"
            />
          </div>
        </div>

        {/* Mic VU Level Bar */}
        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[10px] font-mono-tabular text-slate-400 w-8">MIC</span>
          <div className="flex-1 h-1.5 bg-slate-900 rounded overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${micLevel}%` }}
            />
          </div>
        </div>
      </div>

      {/* Middle: Selectable Maritime Dialogue + Text Radio Fallback + Live Transcript */}
      <div className="w-[370px] shrink-0 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Target: <strong className="text-sky-300">{shipLabel}</strong>
          </span>
          {(!voiceSupported || micError) && (
            <span className="text-amber-300 truncate max-w-[200px]" title={micError ?? 'Voice input fallback active'}>
              {micError ?? 'Voice fallback active'}
            </span>
          )}
        </div>

        {liveTranscript ? (
          <div className="px-2.5 py-1.5 bg-red-950/40 border border-red-500/40 rounded text-red-100 text-xs truncate">
            Live Voice: "{liveTranscript}"
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1 overflow-y-auto max-h-[68px] pr-1">
            {quickPhrases.map((phrase, idx) => (
              <button
                key={idx}
                type="button"
                disabled={!radioPower}
                onClick={() => {
                  setLastTxSent(phrase);
                  onTransmitText(phrase, activeChannel);
                }}
                title={phrase}
                className="text-left px-2 py-1 bg-[#111E36] hover:bg-[#1A2D4F] border border-slate-700/60 rounded text-[10px] text-slate-200 truncate transition-colors"
              >
                {phrase.replace(`${shipLabel}, Port Control. `, '')}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={manualInput}
            disabled={!radioPower}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder={`Transmit VHF order to ${shipLabel}...`}
            className="flex-1 bg-[#060D1C] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!radioPower || !manualInput.trim()}
            title="Transmit VHF Message"
            className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded flex items-center gap-1 font-medium transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!radioPower || !lastTxSent}
            onClick={() => lastTxSent && onTransmitText(lastTxSent, activeChannel)}
            title="Repeat Last Instruction"
            className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Right: Live Radio Communication Log */}
      <div className="flex-1 bg-[#060D1C] border border-slate-800 rounded p-2 flex flex-col min-w-0">
        <div className="flex items-center justify-between pb-1 mb-1 border-b border-slate-800/80 text-[10px] text-slate-400">
          <span className="font-semibold text-slate-300">VHF COMMUNICATION LOG</span>
          <button
            type="button"
            onClick={() => onTransmitText(`${shipLabel}, Port Control. Say again, request clarification.`, activeChannel)}
            title="Request Clarification on Current Channel"
            className="text-sky-400 hover:text-sky-300 underline"
          >
            Request Clarification
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          {radioHistory.map((m) => (
            <div
              key={m.id}
              className={`px-2 py-1 rounded text-[11px] flex items-start gap-2 ${
                m.direction === 'TX'
                  ? 'bg-sky-950/40 text-sky-100'
                  : m.direction === 'SYSTEM'
                  ? 'bg-amber-950/30 text-amber-200'
                  : 'bg-[#0E1B30] text-slate-200'
              }`}
            >
              <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                [{m.simTime}] CH{m.channel}
              </span>
              <span className="font-semibold shrink-0 text-sky-300">
                {m.sender} → {m.recipient}:
              </span>
              <span className="break-words">{m.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
