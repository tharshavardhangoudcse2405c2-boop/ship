import React, { useEffect, useState } from 'react';
import { Award, Download, Save, X } from 'lucide-react';
import { GameSettings, SimulationState } from '../simulation/types';
import { formatSimTime } from '../simulation/portData';
import { listSaveSlots, loadGameFromSlot, saveGameToSlot } from '../simulation/saveLoad';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  onClose,
  children,
  widthClass = 'max-w-3xl',
}) => (
  <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6">
    <div
      className={`w-full ${widthClass} max-h-[86vh] bg-[#091224] border border-slate-700 rounded shadow-2xl flex flex-col overflow-hidden`}
    >
      <div className="flex items-center justify-between px-5 py-3 bg-[#0C1830] border-b border-slate-800">
        <h2 className="text-sm font-bold tracking-wide text-white uppercase">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          title="Close Panel (Esc)"
          className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">{children}</div>
    </div>
  </div>
);

export const SaveLoadModal: React.FC<{
  sim: SimulationState;
  onLoadState: (state: SimulationState) => void;
  onClose: () => void;
}> = ({ sim, onLoadState, onClose }) => {
  const [, setRefresh] = useState(0);
  const existing = listSaveSlots();
  const slotDefs = [
    { id: 'slot1', label: 'Watch Slot 1' },
    { id: 'slot2', label: 'Watch Slot 2' },
    { id: 'slot3', label: 'Watch Slot 3' },
    { id: 'autosave', label: 'Automatic Checkpoint' },
  ];

  return (
    <ModalShell title="Save & Load Port Operations" onClose={onClose} widthClass="max-w-2xl">
      <div className="space-y-3 text-xs">
        {slotDefs.map((slot) => {
          const meta = existing.find((m) => m.slotId === slot.id);
          return (
            <div
              key={slot.id}
              className="p-3.5 bg-[#060D1B] border border-slate-800 rounded flex items-center justify-between gap-4"
            >
              <div>
                <div className="font-semibold text-white text-sm">{slot.label}</div>
                {meta ? (
                  <div className="text-slate-400 mt-0.5 font-mono-tabular">
                    {meta.portName} · {meta.mode} · {formatSimTime(meta.simTimeSec)} · {meta.vesselCount} vessels · Saved{' '}
                    {new Date(meta.savedAtIso).toLocaleTimeString()}
                  </div>
                ) : (
                  <div className="text-slate-500 mt-0.5">Empty save slot</div>
                )}
              </div>
              <div className="flex gap-2">
                {slot.id !== 'autosave' && (
                  <button
                    type="button"
                    onClick={() => {
                      saveGameToSlot(slot.id, slot.label, sim);
                      setRefresh((r) => r + 1);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!meta}
                  onClick={() => {
                    const loaded = loadGameFromSlot(slot.id);
                    if (loaded) {
                      onLoadState(loaded);
                      onClose();
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#15284A] hover:bg-[#1E3868] disabled:opacity-40 border border-slate-700 text-slate-100 rounded font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Load</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}> = ({ settings, onUpdateSettings, onClose }) => {
  const [tab, setTab] = useState<'GRAPHICS' | 'AUDIO' | 'RADIO' | 'CONTROLS' | 'GAMEPLAY'>('GRAPHICS');
  const [draft, setDraft] = useState<GameSettings>(settings);
  const [voices, setVoices] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const list = window.speechSynthesis
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith('en'))
      .map((v) => v.name);
    setVoices(Array.from(new Set(list)));
  }, []);

  const commit = (updated: GameSettings) => {
    setDraft(updated);
    onUpdateSettings(updated);
  };

  return (
    <ModalShell title="Control Room Settings" onClose={onClose} widthClass="max-w-3xl">
      <div className="flex gap-2 border-b border-slate-800 pb-3 mb-4 text-xs">
        {(['GRAPHICS', 'AUDIO', 'RADIO', 'CONTROLS', 'GAMEPLAY'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded font-semibold ${
              tab === t ? 'bg-sky-600 text-white' : 'bg-[#060D1B] text-slate-300 border border-slate-800'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-4 text-xs">
        {tab === 'GRAPHICS' && (
          <div className="grid grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="text-slate-300">Graphics Quality</span>
              <select
                value={draft.graphics.quality}
                onChange={(e) =>
                  commit({
                    ...draft,
                    graphics: { ...draft.graphics, quality: e.target.value as GameSettings['graphics']['quality'] },
                  })
                }
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="ULTRA">Ultra</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Water Quality</span>
              <select
                value={draft.graphics.waterQuality}
                onChange={(e) =>
                  commit({
                    ...draft,
                    graphics: { ...draft.graphics, waterQuality: e.target.value as 'STANDARD' | 'HIGH' },
                  })
                }
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
              >
                <option value="STANDARD">Standard</option>
                <option value="HIGH">High (Wave Shader)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Resolution Scale ({Math.round(draft.graphics.resolutionScale * 100)}%)</span>
              <input
                type="range"
                min={60}
                max={100}
                value={Math.round(draft.graphics.resolutionScale * 100)}
                onChange={(e) =>
                  commit({ ...draft, graphics: { ...draft.graphics, resolutionScale: Number(e.target.value) / 100 } })
                }
                className="w-full accent-sky-500"
              />
            </label>
            <div className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Display Mode</span>
              <button
                type="button"
                onClick={() => {
                  if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  } else {
                    document.exitFullscreen().catch(() => {});
                  }
                }}
                className="px-3 py-1 bg-[#142544] border border-slate-700 rounded text-sky-300 font-semibold"
              >
                Toggle Fullscreen
              </button>
            </div>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Dynamic Shadows</span>
              <input
                type="checkbox"
                checked={draft.graphics.shadows}
                onChange={(e) => commit({ ...draft, graphics: { ...draft.graphics, shadows: e.target.checked } })}
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Anti-Aliasing</span>
              <input
                type="checkbox"
                checked={draft.graphics.antialiasing}
                onChange={(e) => commit({ ...draft, graphics: { ...draft.graphics, antialiasing: e.target.checked } })}
              />
            </label>
          </div>
        )}

        {tab === 'AUDIO' && (
          <div className="space-y-3">
            {(
              [
                ['masterVolume', 'Master Volume'],
                ['environmentVolume', 'Harbour & Weather Ambience'],
                ['shipVolume', 'Ship Horns & Engines'],
              ] as Array<[keyof GameSettings['audio'], string]>
            ).map(([k, label]) => (
              <div
                key={k}
                className="flex items-center justify-between gap-4 p-2.5 bg-[#060D1B] border border-slate-800 rounded"
              >
                <span className="w-56 text-slate-200">{label}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(draft.audio[k] * 100)}
                  onChange={(e) =>
                    commit({ ...draft, audio: { ...draft.audio, [k]: Number(e.target.value) / 100 } })
                  }
                  className="flex-1 accent-sky-500"
                />
                <span className="w-12 text-right font-mono-tabular">{Math.round(draft.audio[k] * 100)}%</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'RADIO' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
                <span>Automatic AI Radio</span>
                <input
                  type="checkbox"
                  checked={draft.radio.autoRadioEnabled}
                  onChange={(e) =>
                    commit({ ...draft, radio: { ...draft.radio, autoRadioEnabled: e.target.checked } })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
                <span>On-Screen Radio Subtitles</span>
                <input
                  type="checkbox"
                  checked={draft.radio.subtitlesEnabled}
                  onChange={(e) =>
                    commit({ ...draft, radio: { ...draft.radio, subtitlesEnabled: e.target.checked } })
                  }
                />
              </label>
            </div>
            {(
              [
                ['portControlVolume', 'Port Control Voice Volume'],
                ['shipVoiceVolume', 'Ship Captain Voice Volume'],
                ['radioStaticLevel', 'VHF Static & Squelch'],
              ] as const
            ).map(([k, label]) => (
              <div
                key={k}
                className="flex items-center justify-between gap-4 p-2.5 bg-[#060D1B] border border-slate-800 rounded"
              >
                <span className="w-56 text-slate-200">{label}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(draft.radio[k] * 100)}
                  onChange={(e) =>
                    commit({ ...draft, radio: { ...draft.radio, [k]: Number(e.target.value) / 100 } })
                  }
                  className="flex-1 accent-sky-500"
                />
                <span className="w-12 text-right font-mono-tabular">{Math.round(draft.radio[k] * 100)}%</span>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-300">Voice Selection</span>
                <select
                  value={draft.radio.voiceName}
                  onChange={(e) => commit({ ...draft, radio: { ...draft.radio, voiceName: e.target.value } })}
                  className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
                >
                  <option value="default">Default Maritime Voice</option>
                  {voices.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-300">Conversation Speed</span>
                <select
                  value={draft.radio.conversationSpeed}
                  onChange={(e) =>
                    commit({ ...draft, radio: { ...draft.radio, conversationSpeed: Number(e.target.value) } })
                  }
                  className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
                >
                  <option value={0.8}>0.80x (Clear)</option>
                  <option value={1.0}>1.00x (Standard)</option>
                  <option value={1.2}>1.20x (Fast)</option>
                  <option value={1.45}>1.45x (Rapid)</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {tab === 'CONTROLS' && (
          <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
            {Object.entries(draft.controls.shortcuts).map(([action, key]) => (
              <div
                key={action}
                className="flex items-center justify-between p-2 bg-[#060D1B] border border-slate-800 rounded"
              >
                <span className="text-slate-300">{action.replace(/_/g, ' ')}</span>
                <input
                  type="text"
                  value={key}
                  onChange={(e) =>
                    commit({
                      ...draft,
                      controls: {
                        ...draft.controls,
                        shortcuts: { ...draft.controls.shortcuts, [action]: e.target.value },
                      },
                    })
                  }
                  className="w-24 text-center bg-[#0B1528] border border-slate-700 rounded px-2 py-1 font-mono-tabular text-sky-300"
                />
              </div>
            ))}
          </div>
        )}

        {tab === 'GAMEPLAY' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300">Traffic Density</span>
              <select
                value={draft.gameplay.trafficDensity}
                onChange={(e) =>
                  commit({
                    ...draft,
                    gameplay: {
                      ...draft.gameplay,
                      trafficDensity: e.target.value as GameSettings['gameplay']['trafficDensity'],
                    },
                  })
                }
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Weather Difficulty</span>
              <select
                value={draft.gameplay.weatherDifficulty}
                onChange={(e) =>
                  commit({
                    ...draft,
                    gameplay: {
                      ...draft.gameplay,
                      weatherDifficulty: e.target.value as GameSettings['gameplay']['weatherDifficulty'],
                    },
                  })
                }
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
              >
                <option value="CALM">Calm</option>
                <option value="DYNAMIC">Dynamic</option>
                <option value="SEVERE">Severe</option>
              </select>
            </label>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>CPA Collision Alerts</span>
              <input
                type="checkbox"
                checked={draft.gameplay.collisionAssistance}
                onChange={(e) =>
                  commit({ ...draft, gameplay: { ...draft.gameplay, collisionAssistance: e.target.checked } })
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Tutorial Checklist</span>
              <input
                type="checkbox"
                checked={draft.gameplay.tutorialAssistance}
                onChange={(e) =>
                  commit({ ...draft, gameplay: { ...draft.gameplay, tutorialAssistance: e.target.checked } })
                }
              />
            </label>
          </div>
        )}
      </div>
    </ModalShell>
  );
};

export const ShiftReportModal: React.FC<{
  sim: SimulationState;
  onClose: () => void;
}> = ({ sim, onClose }) => (
  <ModalShell title="Harbour Officer Watch Report" onClose={onClose} widthClass="max-w-xl">
    <div className="space-y-4 text-xs">
      <div className="p-4 bg-[#060D1B] border border-slate-800 rounded flex items-center justify-between">
        <div>
          <div className="text-slate-400">Officer Rank</div>
          <div className="text-lg font-bold text-amber-300 flex items-center gap-2 mt-0.5">
            <Award className="w-5 h-5" />
            <span>{sim.career.rank}</span>
          </div>
        </div>
        <div className="text-right font-mono-tabular">
          <div className="text-slate-400">Career Score</div>
          <div className="text-2xl font-bold text-sky-400">{sim.career.score} PTS</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 font-mono-tabular">
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Routes Approved</div>
          <div className="text-xl font-bold text-emerald-400">{sim.career.routesApproved}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Routes Rejected</div>
          <div className="text-xl font-bold text-amber-300">{sim.career.routesRejected}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Arrivals Berthed</div>
          <div className="text-xl font-bold text-sky-400">{sim.career.arrivalsCompleted}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Departures Cleared</div>
          <div className="text-xl font-bold text-sky-300">{sim.career.departuresCompleted}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Emergencies Resolved</div>
          <div className="text-xl font-bold text-emerald-300">{sim.career.emergenciesResolved}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Active Ships</div>
          <div className="text-xl font-bold text-white">
            {sim.vessels.filter((v) => v.navStatus !== 'DEPARTED').length}
          </div>
        </div>
      </div>
    </div>
  </ModalShell>
);
