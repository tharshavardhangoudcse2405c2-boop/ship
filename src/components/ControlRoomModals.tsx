import React, { useState } from 'react';
import {
  Award,
  Download,
  Plus,
  Save,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import {
  EmergencyType,
  GameSettings,
  LogCategory,
  SimulationState,
  Vessel,
  WeatherCondition,
} from '../simulation/types';
import { VESSEL_TEMPLATES, formatSimTime } from '../simulation/portData';
import { listSaveSlots, loadGameFromSlot, saveGameToSlot } from '../simulation/saveLoad';
import { nextId, setWeatherCondition } from '../simulation/engine';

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
  widthClass = 'max-w-5xl',
}) => (
  <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6">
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

export const TrafficDashboardModal: React.FC<{
  sim: SimulationState;
  onSelectShip: (id: string) => void;
  onClose: () => void;
}> = ({ sim, onSelectShip, onClose }) => {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'SPEED' | 'DRAFT'>('NAME');

  const activeShips = sim.vessels
    .filter((v) => v.navStatus !== 'DEPARTED')
    .filter((v) => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'APPROACHING') return v.navStatus === 'APPROACHING' || v.navStatus === 'WAITING_AUTH';
      if (statusFilter === 'ENTERING') return v.navStatus === 'ENTERING' || v.navStatus === 'BERTHING';
      if (statusFilter === 'IN_PORT') return v.navStatus === 'BERTHED' || v.navStatus === 'CARGO_OPS' || v.navStatus === 'READY_DEPART';
      if (statusFilter === 'DEPARTING') return v.navStatus === 'DEPARTING';
      if (statusFilter === 'ANCHORED') return v.navStatus === 'ANCHORED' || v.navStatus === 'HOLDING';
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'SPEED') return b.speed - a.speed;
      if (sortBy === 'DRAFT') return b.draft - a.draft;
      return a.name.localeCompare(b.name);
    });

  const count = (fn: (v: Vessel) => boolean) => sim.vessels.filter(fn).length;

  return (
    <ModalShell title="VTS Traffic Management Dashboard" onClose={onClose}>
      <div className="grid grid-cols-6 gap-3 mb-4 font-mono-tabular text-xs">
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Approaching</div>
          <div className="text-lg font-bold text-amber-300">
            {count((v) => v.navStatus === 'APPROACHING' || v.navStatus === 'WAITING_AUTH')}
          </div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Entering / Departing</div>
          <div className="text-lg font-bold text-emerald-300">
            {count((v) => v.navStatus === 'ENTERING' || v.navStatus === 'BERTHING' || v.navStatus === 'DEPARTING')}
          </div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Berths Occupied</div>
          <div className="text-lg font-bold text-sky-300">
            {sim.berths.filter((b) => b.status === 'OCCUPIED').length} / {sim.berths.length}
          </div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Available Pilots</div>
          <div className="text-lg font-bold text-slate-100">
            {sim.pilots.filter((p) => p.status === 'AVAILABLE').length} / {sim.pilots.length}
          </div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Standby Tugs</div>
          <div className="text-lg font-bold text-slate-100">
            {sim.tugboats.filter((t) => t.status === 'STANDBY').length} / {sim.tugboats.length}
          </div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400 text-[11px]">Active Emergencies</div>
          <div className="text-lg font-bold text-red-400">
            {sim.emergencies.filter((e) => e.active).length}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3 gap-3 text-xs">
        <div className="flex gap-1.5">
          {['ALL', 'APPROACHING', 'ENTERING', 'IN_PORT', 'DEPARTING', 'ANCHORED'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded font-medium ${
                statusFilter === f ? 'bg-sky-600 text-white' : 'bg-[#060D1B] text-slate-300 border border-slate-800'
              }`}
            >
              {f.replace('_', ' ')}
            </button>
          ))}
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'NAME' | 'SPEED' | 'DRAFT')}
          className="bg-[#060D1B] border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
        >
          <option value="NAME">Sort: Name</option>
          <option value="SPEED">Sort: Speed</option>
          <option value="DRAFT">Sort: Draft</option>
        </select>
      </div>

      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400 font-mono-tabular">
            <th className="py-2 px-2">Vessel</th>
            <th className="py-2 px-2">Type</th>
            <th className="py-2 px-2">Status</th>
            <th className="py-2 px-2">SOG / HDG</th>
            <th className="py-2 px-2">LOA / Draft</th>
            <th className="py-2 px-2">Berth</th>
            <th className="py-2 px-2">Route</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70 font-mono-tabular">
          {activeShips.map((v) => (
            <tr
              key={v.id}
              onClick={() => {
                onSelectShip(v.id);
                onClose();
              }}
              className="hover:bg-[#11203B] cursor-pointer"
            >
              <td className="py-2 px-2 font-sans font-semibold text-white">{v.name}</td>
              <td className="py-2 px-2 text-slate-300">{v.type}</td>
              <td className="py-2 px-2 text-sky-300">{v.navStatus}</td>
              <td className="py-2 px-2">
                {v.speed.toFixed(1)} kt / {Math.round(v.heading)}°
              </td>
              <td className="py-2 px-2">
                {v.length}m / {v.draft.toFixed(1)}m
              </td>
              <td className="py-2 px-2">{v.assignedBerthId ?? '--'}</td>
              <td className="py-2 px-2">{v.route?.status ?? 'NONE'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ModalShell>
  );
};

export const LogbookModal: React.FC<{
  sim: SimulationState;
  onClose: () => void;
}> = ({ sim, onClose }) => {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'ALL' | LogCategory>('ALL');

  const filtered = sim.logbook.filter((entry) => {
    if (cat !== 'ALL' && entry.category !== cat) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return entry.title.toLowerCase().includes(q) || entry.details.toLowerCase().includes(q);
  });

  return (
    <ModalShell title="Operational VTS Logbook" onClose={onClose}>
      <div className="flex items-center gap-3 mb-4 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search operational records, ship names, radio transmissions..."
            className="w-full bg-[#060D1B] border border-slate-700 rounded pl-9 pr-3 py-1.5 text-slate-100"
          />
        </div>
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as 'ALL' | LogCategory)}
          className="bg-[#060D1B] border border-slate-700 rounded px-3 py-1.5 text-slate-200"
        >
          <option value="ALL">All Categories</option>
          {['ARRIVAL', 'DEPARTURE', 'RADIO', 'ROUTE', 'PILOT', 'TUG', 'BERTH', 'EMERGENCY', 'TRAFFIC', 'SYSTEM'].map(
            (c) => (
              <option key={c} value={c}>
                {c}
              </option>
            )
          )}
        </select>
      </div>

      <div className="space-y-1.5 max-h-[58vh] overflow-y-auto">
        {filtered.map((item) => (
          <div
            key={item.id}
            className={`p-2.5 rounded border text-xs ${
              item.severity === 'ALERT'
                ? 'bg-red-950/30 border-red-500/40'
                : item.severity === 'WARN'
                ? 'bg-amber-950/30 border-amber-500/40'
                : 'bg-[#060D1B] border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-semibold text-white">{item.title}</span>
              <span className="font-mono-tabular text-[11px] text-sky-400">
                {item.category} · {item.simTime}
              </span>
            </div>
            <div className="text-slate-300">{item.details}</div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
};

export const SaveLoadModal: React.FC<{
  sim: SimulationState;
  onLoadState: (state: SimulationState) => void;
  onClose: () => void;
}> = ({ sim, onLoadState, onClose }) => {
  const [, setRefresh] = useState(0);
  const existing = listSaveSlots();
  const slotDefs = [
    { id: 'slot1', label: 'Operations Watch Slot 1' },
    { id: 'slot2', label: 'Operations Watch Slot 2' },
    { id: 'slot3', label: 'Operations Watch Slot 3' },
    { id: 'autosave', label: 'Automatic Checkpoint' },
  ];

  return (
    <ModalShell title="Save & Restore Port Operations" onClose={onClose} widthClass="max-w-2xl">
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
  const [tab, setTab] = useState<'GRAPHICS' | 'AUDIO' | 'CONTROLS' | 'RADIO' | 'GAMEPLAY'>('GRAPHICS');
  const [draft, setDraft] = useState<GameSettings>(settings);

  const commit = (updated: GameSettings) => {
    setDraft(updated);
    onUpdateSettings(updated);
  };

  return (
    <ModalShell title="Simulator Configuration & Preferences" onClose={onClose} widthClass="max-w-3xl">
      <div className="flex gap-2 border-b border-slate-800 pb-3 mb-4 text-xs">
        {(['GRAPHICS', 'AUDIO', 'CONTROLS', 'RADIO', 'GAMEPLAY'] as const).map((t) => (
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
              <span className="text-slate-300">Render Quality</span>
              <select
                value={draft.graphics.quality}
                onChange={(e) =>
                  commit({ ...draft, graphics: { ...draft.graphics, quality: e.target.value as GameSettings['graphics']['quality'] } })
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
              <span className="text-slate-300">Water Simulation</span>
              <select
                value={draft.graphics.waterQuality}
                onChange={(e) =>
                  commit({ ...draft, graphics: { ...draft.graphics, waterQuality: e.target.value as 'STANDARD' | 'HIGH' } })
                }
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
              >
                <option value="STANDARD">Standard</option>
                <option value="HIGH">High (Shader Waves)</option>
              </select>
            </label>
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
                ['radioVolume', 'VHF Radio Volume'],
                ['environmentVolume', 'Harbour & Weather Ambience'],
                ['shipVolume', 'Ship Horns & Engines'],
                ['musicVolume', 'Atmospheric Bed'],
              ] as Array<[keyof GameSettings['audio'], string]>
            ).map(([k, label]) => (
              <div key={k} className="flex items-center justify-between gap-4 p-2.5 bg-[#060D1B] border border-slate-800 rounded">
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

        {tab === 'CONTROLS' && (
          <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
            {Object.entries(draft.controls.shortcuts).map(([action, key]) => (
              <div key={action} className="flex items-center justify-between p-2 bg-[#060D1B] border border-slate-800 rounded">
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

        {tab === 'RADIO' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Enable Microphone Speech Recognition (Web Speech API)</span>
              <input
                type="checkbox"
                checked={draft.radio.voiceRecognitionEnabled}
                onChange={(e) =>
                  commit({ ...draft, radio: { ...draft.radio, voiceRecognitionEnabled: e.target.checked } })
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Enable Spoken AI Ship Voices (Text-to-Speech)</span>
              <input
                type="checkbox"
                checked={draft.radio.ttsEnabled}
                onChange={(e) =>
                  commit({ ...draft, radio: { ...draft.radio, ttsEnabled: e.target.checked } })
                }
              />
            </label>
          </div>
        )}

        {tab === 'GAMEPLAY' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>CPA Collision Assistance Alerts</span>
              <input
                type="checkbox"
                checked={draft.gameplay.collisionAssistance}
                onChange={(e) =>
                  commit({ ...draft, gameplay: { ...draft.gameplay, collisionAssistance: e.target.checked } })
                }
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#060D1B] border border-slate-800 rounded">
              <span>Guided Training Checklist</span>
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

export const ScenarioEditorModal: React.FC<{
  sim: SimulationState;
  onApplyScenario: (updated: SimulationState) => void;
  onClose: () => void;
}> = ({ sim, onApplyScenario, onClose }) => {
  const [templateIdx, setTemplateIdx] = useState(0);
  const [shipName, setShipName] = useState('MV Meridian Pioneer');
  const [spawnX, setSpawnX] = useState(1750);
  const [spawnZ, setSpawnZ] = useState(-140);
  const [weatherCond, setWeatherCond] = useState<WeatherCondition>(sim.weather.condition);
  const [emgType, setEmgType] = useState<EmergencyType>('NONE');

  const handleAddShip = () => {
    const tpl = VESSEL_TEMPLATES[templateIdx];
    const newShip: Vessel = {
      ...tpl,
      id: nextId('v'),
      name: shipName.trim() || tpl.name,
      callSign: `SC${Math.floor(100 + Math.random() * 899)}`,
      mmsi: String(245000000 + Math.floor(Math.random() * 999999)),
      x: spawnX,
      z: spawnZ,
      heading: 270,
      cog: 270,
      speed: 7,
      targetSpeed: 4,
      targetCourse: null,
      navStatus: 'APPROACHING',
      etaStr: formatSimTime(sim.simTimeSec + 300),
      requestedDepartureTime: '--:--',
      arrivalAccepted: false,
      arrivalRejected: false,
      entryAuthorized: false,
      departureRequested: false,
      departureApproved: false,
      departureAuthorized: false,
      cargoProgress: 0,
      assignedBerthId: null,
      assignedChannelId: null,
      pilotId: null,
      pilotBoarded: false,
      tugboatIds: [],
      route: null,
      currentWaypointIdx: 0,
      followingRoute: false,
      holdingPosition: false,
      emergency: emgType,
      trail: [],
      actionHistory: [{ simTime: formatSimTime(sim.simTimeSec), text: 'Spawned via Custom Scenario Editor.' }],
    };

    let updated = setWeatherCondition({ ...sim, vessels: [...sim.vessels, newShip] }, weatherCond);
    if (emgType !== 'NONE') {
      updated = {
        ...updated,
        emergencies: [
          {
            id: nextId('emg'),
            type: emgType,
            severity: 'CRITICAL',
            vesselId: newShip.id,
            x: newShip.x,
            z: newShip.z,
            title: `${emgType.replace(/_/g, ' ')} — ${newShip.name}`,
            description: 'Custom emergency scenario injected by operator.',
            active: true,
            resolved: false,
            rescueDispatched: false,
            fireDispatched: false,
            servicesNotified: false,
            startedAtSimTime: formatSimTime(sim.simTimeSec),
            elapsedActiveSec: 0,
          },
          ...updated.emergencies,
        ],
      };
    }
    onApplyScenario(updated);
  };

  return (
    <ModalShell title="Custom Scenario Editor" onClose={onClose} widthClass="max-w-2xl">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-slate-300">Vessel Class Template</span>
            <select
              value={templateIdx}
              onChange={(e) => setTemplateIdx(Number(e.target.value))}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
            >
              {VESSEL_TEMPLATES.map((t, i) => (
                <option key={i} value={i}>
                  {t.type.replace(/_/g, ' ')} ({t.length}m · Draft {t.draft}m)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Vessel Name</span>
            <input
              type="text"
              value={shipName}
              onChange={(e) => setShipName(e.target.value)}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Spawn X (m, East = +)</span>
            <input
              type="number"
              value={spawnX}
              onChange={(e) => setSpawnX(Number(e.target.value))}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2 font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Spawn Z (m, South = +)</span>
            <input
              type="number"
              value={spawnZ}
              onChange={(e) => setSpawnZ(Number(e.target.value))}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2 font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Environment Weather</span>
            <select
              value={weatherCond}
              onChange={(e) => setWeatherCond(e.target.value as WeatherCondition)}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
            >
              {['CLEAR', 'RAIN', 'HEAVY_RAIN', 'FOG', 'STRONG_WINDS', 'THUNDERSTORM'].map((w) => (
                <option key={w} value={w}>
                  {w.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Inject Emergency</span>
            <select
              value={emgType}
              onChange={(e) => setEmgType(e.target.value as EmergencyType)}
              className="w-full bg-[#060D1B] border border-slate-700 rounded px-2.5 py-2"
            >
              <option value="NONE">None (Normal Traffic)</option>
              <option value="ENGINE_FAILURE">Engine Failure</option>
              <option value="STEERING_FAILURE">Steering Failure</option>
              <option value="FIRE_ONBOARD">Fire Onboard</option>
              <option value="OIL_SPILL">Oil Spill</option>
              <option value="MEDICAL_EMERGENCY">Medical Emergency</option>
            </select>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleAddShip}
            className="flex items-center gap-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Inject Vessel & Apply Scenario</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyScenario(setWeatherCondition(sim, weatherCond));
              onClose();
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-semibold"
          >
            Launch Control Room
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const ShiftReportModal: React.FC<{
  sim: SimulationState;
  onClose: () => void;
}> = ({ sim, onClose }) => (
  <ModalShell title="Shift Handover & Officer Performance Report" onClose={onClose} widthClass="max-w-xl">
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
          <div className="text-slate-400">Performance Index</div>
          <div className="text-2xl font-bold text-sky-400">{sim.career.score} PTS</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 font-mono-tabular">
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Safe Arrivals Berthed</div>
          <div className="text-xl font-bold text-emerald-400">{sim.career.arrivalsCompleted}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Departures Cleared</div>
          <div className="text-xl font-bold text-sky-400">{sim.career.departuresCompleted}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Emergencies Resolved</div>
          <div className="text-xl font-bold text-amber-300">{sim.career.emergenciesResolved}</div>
        </div>
        <div className="p-3 bg-[#060D1B] border border-slate-800 rounded">
          <div className="text-slate-400">Active Vessels Under Watch</div>
          <div className="text-xl font-bold text-white">
            {sim.vessels.filter((v) => v.navStatus !== 'DEPARTED').length}
          </div>
        </div>
      </div>
    </div>
  </ModalShell>
);
