import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Lock,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
  Zap,
} from 'lucide-react';
import {
  DifficultyLevel,
  GameMode,
  GameSettings,
  ShiftType,
  WeatherCondition,
} from '../simulation/types';
import { PORTS, createInitialSimulation } from '../simulation/portData';
import { Harbour3D } from './Harbour3D';
import { listSaveSlots } from '../simulation/saveLoad';

interface MainMenuProps {
  settings: GameSettings;
  careerPoints: number;
  onStartNewGame: (opts: {
    portId: string;
    mode: GameMode;
    shift: ShiftType;
    difficulty: DifficultyLevel;
    weatherCondition: WeatherCondition;
  }) => void;
  onContinueGame: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onExitInfo: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  settings,
  careerPoints,
  onStartNewGame,
  onContinueGame,
  onOpenSettings,
  onOpenCredits,
  onExitInfo,
}) => {
  const [portId, setPortId] = useState(PORTS[1].id);
  const [shift, setShift] = useState<ShiftType>('MORNING');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(settings.gameplay.difficulty);
  const [weather, setWeather] = useState<WeatherCondition>('CLEAR');
  const [selectedMode, setSelectedMode] = useState<GameMode>('TUTORIAL');

  const menuSimRef = useRef(
    createInitialSimulation({ portId: 'meridian', mode: 'FREE_PLAY', shift: 'MORNING' })
  );

  const hasSavedGame = useMemo(() => listSaveSlots().length > 0, []);
  const activePort = PORTS.find((p) => p.id === portId) ?? PORTS[1];

  const modeButtons: Array<{ mode: GameMode; label: string; desc: string; icon: React.ReactNode }> = [
    {
      mode: 'TUTORIAL',
      label: 'TUTORIAL MODE',
      desc: 'Step-by-step guided watch: review AI route, approve, assign pilot/tug, and authorize entry',
      icon: <BookOpen className="w-4 h-4 text-emerald-400" />,
    },
    {
      mode: 'FREE_PLAY',
      label: 'FREE PLAY',
      desc: 'Open commercial port operations with full control over all unlocked and sandbox harbours',
      icon: <Compass className="w-4 h-4 text-sky-400" />,
    },
    {
      mode: 'CAREER',
      label: 'CAREER MODE',
      desc: 'Earn Career Points from safe approvals & berthings to unlock Europort Delta Gateway (250 pts)',
      icon: <Award className="w-4 h-4 text-amber-400" />,
    },
    {
      mode: 'CHALLENGE',
      label: 'CHALLENGE MODE',
      desc: 'Dense multi-ship traffic, severe sea conditions, and dynamic harbour emergencies',
      icon: <Zap className="w-4 h-4 text-orange-400" />,
    },
  ];

  const isPortLocked = (p: (typeof PORTS)[number]) =>
    selectedMode === 'CAREER' && careerPoints < p.unlockScore;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040914]">
      {/* Live Animated 3D Harbour Background */}
      <div className="absolute inset-0">
        <Harbour3D
          simRef={menuSimRef}
          selectedShipId={null}
          cameraPreset="OVERVIEW"
          cctvActive={false}
          cctvStation="MAIN_ENTRANCE"
          cctvNightVision={false}
          cctvPtz={{ panDeg: 0, tiltDeg: 0, zoomFov: 42 }}
          cctvFollowShip={false}
          settings={settings}
          isMenuBackdrop={true}
        />
      </div>

      {/* Measured Contrast Scrim */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#040914]/95 via-[#060E1F]/84 to-[#040914]/60" />

      {/* Main Menu Layout */}
      <div className="relative z-10 h-full max-w-[1380px] mx-auto px-8 py-8 flex flex-col justify-between">
        {/* Top Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs font-mono-tabular tracking-[0.2em] text-sky-400 uppercase mb-1">
              Vessel Traffic Service · Harbour Command Simulation
            </div>
            <h1 className="font-display text-5xl font-bold tracking-tight text-white">
              PORT CONTROL SIMULATOR
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Review AI-assigned locked routes, approve or reject movements, manage berths, signals, pilots, tugboats, and listen to autonomous AI maritime VHF radio.
            </p>
          </div>
          <div className="px-3 py-2 bg-[#091224]/90 border border-slate-700/80 rounded text-right font-mono-tabular">
            <div className="text-[10px] text-slate-400 uppercase">Career Score</div>
            <div className="text-lg font-bold text-amber-300">{careerPoints} PTS</div>
          </div>
        </div>

        {/* Center Split: Mode Selection + Port Configuration */}
        <div className="grid grid-cols-12 gap-8 items-stretch my-auto py-4">
          {/* Left Column: Game Modes */}
          <div className="col-span-5 flex flex-col justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isPortLocked(activePort)}
                onClick={() =>
                  onStartNewGame({ portId, mode: selectedMode, shift, difficulty, weatherCondition: weather })
                }
                className="flex-1 flex items-center justify-center gap-2 py-3 px-5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-semibold rounded transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>START WATCH ({selectedMode.replace('_', ' ')})</span>
              </button>
              <button
                type="button"
                disabled={!hasSavedGame}
                onClick={onContinueGame}
                title={hasSavedGame ? 'Resume last saved watch' : 'No saved shift found'}
                className="flex items-center justify-center gap-2 py-3 px-4 bg-[#0E1A30] hover:bg-[#17294A] disabled:opacity-40 border border-slate-700 text-slate-100 font-semibold rounded transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>CONTINUE</span>
              </button>
            </div>

            <div className="space-y-2">
              {modeButtons.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  onClick={() => {
                    setSelectedMode(m.mode);
                    if (m.mode === 'CAREER' && careerPoints < activePort.unlockScore) {
                      setPortId(PORTS[1].id);
                    }
                  }}
                  onDoubleClick={() => {
                    if (!isPortLocked(activePort)) {
                      onStartNewGame({ portId, mode: m.mode, shift, difficulty, weatherCondition: weather });
                    }
                  }}
                  className={`w-full text-left px-4 py-3 rounded border transition-colors flex items-center justify-between ${
                    selectedMode === m.mode
                      ? 'bg-[#122544] border-sky-400 text-white'
                      : 'bg-[#091224]/90 border-slate-800 hover:border-slate-600 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {m.icon}
                    <div>
                      <div className="text-xs font-semibold tracking-wide">{m.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenSettings}
                className="py-2.5 px-3 bg-[#0A1426] hover:bg-[#142544] border border-slate-700/80 rounded text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <SettingsIcon className="w-3.5 h-3.5 text-slate-300" />
                <span>SETTINGS</span>
              </button>
              <button
                type="button"
                onClick={onOpenCredits}
                className="py-2.5 px-3 bg-[#0A1426] hover:bg-[#142544] border border-slate-700/80 rounded text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                CREDITS
              </button>
              <button
                type="button"
                onClick={onExitInfo}
                className="py-2.5 px-3 bg-[#0A1426] hover:bg-red-950/60 border border-slate-700/80 hover:border-red-700/60 rounded text-xs font-medium text-slate-300 whitespace-nowrap"
              >
                EXIT GAME
              </button>
            </div>
          </div>

          {/* Right Column: Port, Shift, Difficulty & Starting Weather */}
          <div className="col-span-7 bg-[#091224]/92 border border-slate-700/70 rounded p-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-2.5">
                  01. Select Commercial Seaport
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  {PORTS.map((p) => {
                    const locked = isPortLocked(p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={locked}
                        onClick={() => setPortId(p.id)}
                        className={`text-left p-3 rounded border transition-colors ${
                          locked
                            ? 'bg-[#050A15] border-slate-800/70 text-slate-500 opacity-65 cursor-not-allowed'
                            : portId === p.id
                            ? 'bg-[#122645] border-sky-400 text-white'
                            : 'bg-[#060D1B] border-slate-800 hover:border-slate-600 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="font-semibold text-sm">{p.name}</div>
                          {locked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-sky-400 mt-0.5">
                          {p.unLocode} · {p.tier} · CH {p.workingChannel}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1.5 line-clamp-2">{p.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    02. Watch Shift
                  </label>
                  <div className="space-y-1.5">
                    {(
                      [
                        ['MORNING', 'Morning (06:30 – 14:30)'],
                        ['EVENING', 'Evening (14:30 – 22:30)'],
                        ['NIGHT', 'Night (22:30 – 06:30)'],
                      ] as Array<[ShiftType, string]>
                    ).map(([s, label]) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setShift(s)}
                        className={`w-full text-left px-3 py-2 rounded border text-xs font-medium ${
                          shift === s
                            ? 'bg-sky-950/70 border-sky-400 text-sky-100'
                            : 'bg-[#060D1B] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    03. Operational Difficulty
                  </label>
                  <div className="space-y-1.5">
                    {(
                      [
                        ['CADET', 'Cadet (Guided Assist)'],
                        ['OFFICER', 'Officer (Standard VTS)'],
                        ['CHIEF_VTS', 'Chief VTS (Strict Rules)'],
                      ] as Array<[DifficultyLevel, string]>
                    ).map(([d, label]) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`w-full text-left px-3 py-2 rounded border text-xs font-medium ${
                          difficulty === d
                            ? 'bg-sky-950/70 border-sky-400 text-sky-100'
                            : 'bg-[#060D1B] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    04. Starting Weather
                  </label>
                  <div className="space-y-1">
                    {(
                      [
                        ['CLEAR', 'Clear · 10 NM Vis'],
                        ['CLOUDY', 'Cloudy · 8 NM Vis'],
                        ['RAIN', 'Rain · 16 kt Wind'],
                        ['FOG', 'Dense Fog · 0.5 NM'],
                        ['STORM', 'Storm · 38 kt Gusts'],
                      ] as Array<[WeatherCondition, string]>
                    ).map(([w, label]) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWeather(w)}
                        className={`w-full text-left px-3 py-1.5 rounded border text-xs font-medium ${
                          weather === w
                            ? 'bg-sky-950/70 border-sky-400 text-sky-100'
                            : 'bg-[#060D1B] border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>
                VTS Call Sign: <strong className="text-slate-200">{activePort.vtsCallSign}</strong> · 12 Berths · 4 Channels · 4 Tugs · 4 Pilots
              </span>
              <span className="font-mono-tabular text-sky-400">
                AI AUTO-ROUTING ENABLED
              </span>
            </div>
          </div>
        </div>

        {/* Quiet Footer */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Shortcuts: F1 3D Harbour · F2 2D Radar · F3 Split View · Space Pause/Resume · F11 Fullscreen</span>
          <span>Simulated VTS Harbour Control Console</span>
        </div>
      </div>
    </div>
  );
};
