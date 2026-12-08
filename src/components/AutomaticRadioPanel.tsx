import React, { useEffect, useState } from 'react';
import { Power, Radio, RotateCcw, Subtitles, Volume2 } from 'lucide-react';
import { GameSettings, RadioMessage } from '../simulation/types';
import { maritimeAudio } from '../services/radioAudio';

interface AutomaticRadioPanelProps {
  radioHistory: RadioMessage[];
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  activeSubtitle: RadioMessage | null;
}

export const AutomaticRadioPanel: React.FC<AutomaticRadioPanelProps> = ({
  radioHistory,
  settings,
  onUpdateSettings,
  activeSubtitle,
}) => {
  const [voices, setVoices] = useState<string[]>([]);
  const [filterRole, setFilterRole] = useState<'ALL' | RadioMessage['role']>('ALL');

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const list = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .map((v) => v.name);
      setVoices(Array.from(new Set(list)));
    };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load);
    };
  }, []);

  const updateRadio = <K extends keyof GameSettings['radio']>(
    key: K,
    value: GameSettings['radio'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      radio: {
        ...settings.radio,
        [key]: value,
      },
    });
  };

  const updateMaster = (val: number) => {
    onUpdateSettings({
      ...settings,
      audio: {
        ...settings.audio,
        masterVolume: val,
      },
    });
  };

  const filteredMessages = radioHistory.filter((m) =>
    filterRole === 'ALL' ? true : m.role === filterRole
  );

  return (
    <div className="h-full flex flex-col gap-3 text-xs overflow-hidden">
      {/* Header & Radio Power */}
      <div className="p-3 bg-[#0B162C] border border-slate-800 rounded space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-sky-400" />
            <div>
              <div className="text-sm font-bold text-white">Automatic AI Maritime Radio</div>
              <div className="text-[11px] text-slate-400">
                Autonomous AI-to-AI VHF watch (CH 12 / CH 14 / CH 09 / CH 16)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateRadio('subtitlesEnabled', !settings.radio.subtitlesEnabled)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border font-semibold ${
                settings.radio.subtitlesEnabled
                  ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                  : 'bg-[#060D1B] border-slate-700 text-slate-400'
              }`}
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span>Subtitles {settings.radio.subtitlesEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => updateRadio('autoRadioEnabled', !settings.radio.autoRadioEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded border font-semibold ${
                settings.radio.autoRadioEnabled
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                  : 'bg-red-950/40 border-red-700/60 text-red-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>Radio {settings.radio.autoRadioEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Live Transmission Banner */}
        <div className="px-3 py-2 bg-[#050B16] border border-slate-800 rounded">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">
            Live VHF Monitor
          </div>
          {activeSubtitle ? (
            <div className="text-sky-200 font-medium">
              <span className="font-mono-tabular text-sky-400 mr-1.5">
                [CH {activeSubtitle.channel}]
              </span>
              <span className="font-bold">{activeSubtitle.sender}:</span> {activeSubtitle.text}
            </div>
          ) : (
            <div className="text-slate-400">
              Standing by on Port Control working frequencies. Radio broadcasts update automatically with port events.
            </div>
          )}
        </div>
      </div>

      {/* Radio Audio & Voice Controls */}
      <div className="p-3 bg-[#071022] border border-slate-800 rounded grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300 flex items-center gap-1">
              <Volume2 className="w-3 h-3 text-sky-400" /> Master Volume
            </span>
            <span className="font-mono-tabular text-sky-300">
              {Math.round(settings.audio.masterVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.audio.masterVolume * 100)}
            onChange={(e) => updateMaster(Number(e.target.value) / 100)}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">Port Control Volume</span>
            <span className="font-mono-tabular text-sky-300">
              {Math.round(settings.radio.portControlVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.radio.portControlVolume * 100)}
            onChange={(e) => updateRadio('portControlVolume', Number(e.target.value) / 100)}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">Ship Voice Volume</span>
            <span className="font-mono-tabular text-sky-300">
              {Math.round(settings.radio.shipVoiceVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.radio.shipVoiceVolume * 100)}
            onChange={(e) => updateRadio('shipVoiceVolume', Number(e.target.value) / 100)}
            className="w-full accent-sky-500"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">Radio Static Level</span>
            <span className="font-mono-tabular text-sky-300">
              {Math.round(settings.radio.radioStaticLevel * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.radio.radioStaticLevel * 100)}
            onChange={(e) => updateRadio('radioStaticLevel', Number(e.target.value) / 100)}
            className="w-full accent-emerald-400"
          />
        </div>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-300 block">Voice Selection</span>
          <select
            value={settings.radio.voiceName}
            onChange={(e) => updateRadio('voiceName', e.target.value)}
            className="w-full bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
          >
            <option value="default">System Default Maritime Voice</option>
            {voices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-300 block">Conversation Speed</span>
          <select
            value={settings.radio.conversationSpeed}
            onChange={(e) => updateRadio('conversationSpeed', Number(e.target.value))}
            className="w-full bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
          >
            <option value={0.8}>0.80x (Slow / Clear)</option>
            <option value={1.0}>1.00x (Standard VTS)</option>
            <option value={1.2}>1.20x (Busy Harbour)</option>
            <option value={1.45}>1.45x (Fast)</option>
          </select>
        </label>
      </div>

      {/* Communication History Filter & List */}
      <div className="flex-1 flex flex-col bg-[#060D1B] border border-slate-800 rounded overflow-hidden min-h-0">
        <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#091428]">
          <span className="font-semibold text-slate-200">
            Communication History ({filteredMessages.length})
          </span>
          <div className="flex gap-1">
            {(['ALL', 'PORT_CONTROL', 'SHIP_CAPTAIN', 'PILOT', 'TUG', 'EMERGENCY'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setFilterRole(r)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                  filterRole === r ? 'bg-sky-600 text-white' : 'bg-[#050B16] text-slate-400 hover:text-slate-200'
                }`}
              >
                {r === 'ALL' ? 'ALL' : r === 'PORT_CONTROL' ? 'VTS' : r === 'SHIP_CAPTAIN' ? 'SHIPS' : r}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {filteredMessages.map((m) => (
            <div
              key={m.id}
              className={`p-2 rounded border text-[11px] flex items-start justify-between gap-2 ${
                m.role === 'EMERGENCY'
                  ? 'bg-red-950/35 border-red-500/40 text-red-100'
                  : m.role === 'PORT_CONTROL'
                  ? 'bg-sky-950/30 border-sky-700/40 text-sky-100'
                  : 'bg-[#0B1528] border-slate-800 text-slate-200'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 font-mono-tabular text-[10px] text-slate-400">
                  <span>[{m.simTime}]</span>
                  <span className="text-sky-400">CH {String(m.channel).padStart(2, '0')}</span>
                  <span className="font-sans font-semibold text-slate-200">
                    {m.sender} → {m.recipient}
                  </span>
                </div>
                <div className="leading-relaxed break-words">{m.text}</div>
              </div>

              <button
                type="button"
                onClick={() => maritimeAudio.replayMessage(m, settings)}
                title="Replay Transmission"
                className="p-1.5 rounded bg-[#050B16] hover:bg-[#13233F] border border-slate-700/70 text-slate-300 shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
