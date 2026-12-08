import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  CloudRain,
  Compass,
  FileText,
  Flame,
  LayoutDashboard,
  Navigation,
  Pause,
  Play,
  Radio,
  Route as RouteIcon,
  Save,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  Ship,
  Signal,
  Subtitles,
  Users,
  Video,
  Wind,
  X,
  XCircle,
} from 'lucide-react';
import {
  CameraPreset,
  CctvStationId,
  DifficultyLevel,
  GameMode,
  GameSettings,
  LogCategory,
  NavMenuSection,
  RadioMessage,
  ShiftType,
  SimSpeed,
  SimulationState,
  ViewMode,
  WeatherCondition,
} from './simulation/types';
import { createInitialSimulation, formatSimTime } from './simulation/portData';
import {
  addLog,
  addNotification,
  addRadioMsg,
  approveShipRoute,
  assignPilotToVessel,
  assignTugToVessel,
  authorizeVesselDeparture,
  authorizeVesselEntry,
  confirmShipBerth,
  holdOrResumeVessel,
  rejectShipRoute,
  releasePilotFromDuty,
  releaseTugboat,
  setChannelSignalAndStatus,
  setWeatherCondition,
  stepSimulation,
  toggleBerthMaintenance,
} from './simulation/engine';
import {
  loadLastSave,
  loadSettings,
  saveGameToSlot,
  saveSettings,
} from './simulation/saveLoad';
import { maritimeAudio } from './services/radioAudio';
import { MainMenu } from './components/MainMenu';
import { RadarCanvas, getBerthColorHex, getRouteColorHex } from './components/RadarCanvas';
import { Harbour3D } from './components/Harbour3D';
import { RightInspector } from './components/RightInspector';
import { AutomaticRadioPanel } from './components/AutomaticRadioPanel';
import {
  SaveLoadModal,
  SettingsModal,
  ShiftReportModal,
} from './components/ControlRoomModals';

type ActiveModal = null | 'SAVELOAD' | 'SETTINGS' | 'REPORT' | 'CREDITS';

const CCTV_STATIONS: Array<{ id: CctvStationId; label: string }> = [
  { id: 'MAIN_ENTRANCE', label: 'CAM 01 · Main Entrance' },
  { id: 'CONTAINER_TERMINAL', label: 'CAM 02 · Container Terminal' },
  { id: 'OIL_TERMINAL', label: 'CAM 03 · Oil Terminal' },
  { id: 'BERTHS', label: 'CAM 04 · Terminal Berths' },
  { id: 'NAVIGATION_CHANNELS', label: 'CAM 05 · Navigation Channels' },
  { id: 'ANCHORAGE', label: 'CAM 06 · Anchorage Area' },
  { id: 'TUGBOAT_STATION', label: 'CAM 07 · Tugboat Station' },
];

const NAV_ITEMS: Array<{
  id: NavMenuSection;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'OVERVIEW', label: 'Harbour Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'INCOMING', label: 'Incoming Ships', icon: <ArrowDownLeft className="w-4 h-4" /> },
  { id: 'DEPARTING', label: 'Departing Ships', icon: <ArrowUpRight className="w-4 h-4" /> },
  { id: 'ROUTE_APPROVAL', label: 'Route Approval', icon: <RouteIcon className="w-4 h-4" /> },
  { id: 'BERTHS', label: 'Berth Management', icon: <Anchor className="w-4 h-4" /> },
  { id: 'SIGNALS', label: 'Signal Control', icon: <Signal className="w-4 h-4" /> },
  { id: 'TUGBOATS', label: 'Tugboat Management', icon: <Navigation className="w-4 h-4" /> },
  { id: 'PILOTS', label: 'Pilot Management', icon: <Users className="w-4 h-4" /> },
  { id: 'RADIO', label: 'Automatic AI Radio', icon: <Radio className="w-4 h-4" /> },
  { id: 'EMERGENCIES', label: 'Emergency Management', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'TRAFFIC_LOG', label: 'Traffic Log', icon: <FileText className="w-4 h-4" /> },
  { id: 'SETTINGS', label: 'Settings', icon: <SettingsIcon className="w-4 h-4" /> },
];

const CAREER_SCORE_KEY = 'pcs_v2_career_score';

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [careerPoints, setCareerPoints] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(CAREER_SCORE_KEY) || '100');
    } catch {
      return 100;
    }
  });
  const [inMenu, setInMenu] = useState(true);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulation({ portId: 'meridian', mode: 'FREE_PLAY', shift: 'MORNING' })
  );
  const simRef = useRef<SimulationState>(simState);

  const [viewMode, setViewMode] = useState<ViewMode>('SPLIT');
  const [activeNav, setActiveNav] = useState<NavMenuSection>('ROUTE_APPROVAL');
  const [drawerOpen, setDrawerOpen] = useState(true);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('OVERVIEW');
  const [cctvActive, setCctvActive] = useState(false);
  const [cctvStation, setCctvStation] = useState<CctvStationId>('MAIN_ENTRANCE');
  const [cctvNightVision, setCctvNightVision] = useState(false);
  const [cctvFollowShip, setCctvFollowShip] = useState(false);
  const [cctvPtz, setCctvPtz] = useState({ panDeg: 0, tiltDeg: 0, zoomFov: 42 });
  const cctvPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [showWeatherMenu, setShowWeatherMenu] = useState(false);
  const [activeSubtitle, setActiveSubtitle] = useState<RadioMessage | null>(null);
  const [dismissedNotifIds, setDismissedNotifIds] = useState<Set<string>>(new Set());
  const [logSearch, setLogSearch] = useState('');
  const [logCategory, setLogCategory] = useState<'ALL' | LogCategory>('ALL');
  const [aiAvailable, setAiAvailable] = useState(false);

  const commitSim = useCallback((updater: (prev: SimulationState) => SimulationState) => {
    const next = updater(simRef.current);
    simRef.current = next;
    setSimState(next);
  }, []);

  // Check if Gemini AI server endpoint is available
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.aiAvailable) setAiAvailable(true);
      })
      .catch(() => {});
  }, []);

  // Connect live subtitle listener
  useEffect(() => {
    maritimeAudio.setSubtitleListener((msg) => setActiveSubtitle(msg));
    return () => maritimeAudio.setSubtitleListener(null);
  }, []);

  // Persist career score peak
  useEffect(() => {
    if (simState.career.score > careerPoints) {
      setCareerPoints(simState.career.score);
      try {
        localStorage.setItem(CAREER_SCORE_KEY, String(simState.career.score));
      } catch {
        // ignore storage error
      }
    }
  }, [simState.career.score, careerPoints]);

  // Main 10 Hz simulation loop
  useEffect(() => {
    if (inMenu) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (simRef.current.simSpeed === 0) return;
      const next = stepSimulation(simRef.current, dt);
      simRef.current = next;
      setSimState(next);
    }, 100);
    return () => window.clearInterval(id);
  }, [inMenu]);

  // Autosave every 45s
  useEffect(() => {
    if (inMenu) return;
    const id = window.setInterval(() => {
      saveGameToSlot('autosave', 'Automatic Checkpoint', simRef.current);
    }, 45000);
    return () => window.clearInterval(id);
  }, [inMenu]);

  // Enqueue any new AI-to-AI radio transmissions automatically
  useEffect(() => {
    if (inMenu) return;
    maritimeAudio.enqueueRadioMessages(simState.radioHistory, settings);
  }, [simState.radioHistory, inMenu, settings]);

  // Audio alarms for new emergencies / critical CPA
  const prevCpaCountRef = useRef(0);
  const prevEmgCountRef = useRef(0);
  useEffect(() => {
    if (inMenu) return;
    const activeEmg = simState.emergencies.filter((e) => e.active).length;
    if (activeEmg > prevEmgCountRef.current) {
      maritimeAudio.playAlarm('EMERGENCY');
    }
    prevEmgCountRef.current = activeEmg;

    const critCpa = simState.cpaAlerts.filter((a) => a.severity === 'CRITICAL').length;
    if (critCpa > prevCpaCountRef.current && settings.gameplay.collisionAssistance) {
      maritimeAudio.playAlarm('CPA');
    }
    prevCpaCountRef.current = critCpa;
  }, [simState.emergencies, simState.cpaAlerts, inMenu, settings.gameplay.collisionAssistance]);

  // Keyboard shortcuts
  useEffect(() => {
    if (inMenu) return;
    const sc = settings.controls.shortcuts;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space' || e.key === sc.PAUSE_SIM) {
        e.preventDefault();
        commitSim((s) => ({ ...s, simSpeed: s.simSpeed === 0 ? 1 : 0 }));
      } else if (e.key === (sc.VIEW_3D || 'F1')) {
        e.preventDefault();
        setViewMode('3D');
      } else if (e.key === (sc.VIEW_RADAR || 'F2')) {
        e.preventDefault();
        setViewMode('RADAR');
      } else if (e.key === (sc.VIEW_SPLIT || 'F3')) {
        e.preventDefault();
        setViewMode('SPLIT');
      } else if (e.key === (sc.FULLSCREEN || 'F11')) {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } else if (e.key === 'Escape') {
        setActiveModal(null);
        setShowWeatherMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inMenu, settings.controls.shortcuts, commitSim]);

  // Optional Gemini AI Radio Dialogue Enrichment (only runs if server reports GEMINI_API_KEY active)
  const triggerAiDialogueEnrichment = useCallback(
    async (
      eventType:
        | 'ROUTE_APPROVED'
        | 'ROUTE_REJECTED'
        | 'ENTRY_AUTHORIZED'
        | 'DEPARTURE_AUTHORIZED'
        | 'CHANNEL_CLOSED',
      vesselId: string
    ) => {
      if (!aiAvailable) return;
      const cur = simRef.current;
      const ship = cur.vessels.find((v) => v.id === vesselId);
      if (!ship) return;
      try {
        const resp = await fetch('/api/radio/auto-dialogue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType,
            portCallSign: cur.vtsCallSign,
            shipName: ship.name,
            berthCode: ship.assignedBerthId,
            channelName: ship.route?.channelId ?? ship.assignedChannelId,
            weatherCondition: cur.weather.condition,
            emergencyType: ship.emergency,
          }),
        });
        if (!resp.ok) return;
        const data = await resp.json();
        const lines = Array.isArray(data?.lines) ? data.lines : [];
        const captainLine = lines.find(
          (l: { role?: string; text?: string }) => l.role === 'SHIP_CAPTAIN' && l.text
        );
        if (captainLine?.text) {
          commitSim((prev) => ({
            ...prev,
            radioHistory: addRadioMsg(prev, {
              channel: 12,
              sender: ship.name,
              recipient: prev.vtsCallSign,
              role: 'SHIP_CAPTAIN',
              text: String(captainLine.text),
            }),
          }));
        }
      } catch {
        // Silent fallback: deterministic engine lines already cover state accurately
      }
    },
    [aiAvailable, commitSim]
  );

  // Start / Continue Game
  const handleStartNewGame = (opts: {
    portId: string;
    mode: GameMode;
    shift: ShiftType;
    difficulty: DifficultyLevel;
    weatherCondition: WeatherCondition;
  }) => {
    const fresh = createInitialSimulation(opts);
    simRef.current = fresh;
    setSimState(fresh);
    setDismissedNotifIds(new Set());
    maritimeAudio.stopAllRadio();
    maritimeAudio.markInitialRead(fresh.radioHistory.slice(1));
    setInMenu(false);
    maritimeAudio.startAmbience(settings.audio, settings.radio);
  };

  const handleContinueGame = () => {
    const saved = loadLastSave();
    if (saved) {
      simRef.current = saved;
      setSimState(saved);
      setDismissedNotifIds(new Set());
      maritimeAudio.stopAllRadio();
      maritimeAudio.markInitialRead(saved.radioHistory);
      setInMenu(false);
      maritimeAudio.startAmbience(settings.audio, settings.radio);
    }
  };

  // Operational Handlers
  const handleSelectShip = useCallback(
    (id: string) => {
      commitSim((s) => ({ ...s, selectedShipId: id }));
    },
    [commitSim]
  );

  const handleApproveRoute = (vesselId: string) => {
    commitSim((s) => approveShipRoute(s, vesselId));
    triggerAiDialogueEnrichment('ROUTE_APPROVED', vesselId);
  };

  const handleRejectRoute = (vesselId: string, reason?: string) => {
    commitSim((s) => rejectShipRoute(s, vesselId, reason));
    triggerAiDialogueEnrichment('ROUTE_REJECTED', vesselId);
  };

  const handleConfirmBerth = (vesselId: string, berthId?: string) => {
    const res = confirmShipBerth(simRef.current, vesselId, berthId);
    if (!res.ok) {
      commitSim((s) => ({
        ...s,
        notifications: addNotification(s, {
          code: 'ACTION BLOCKED',
          message: res.reason ?? 'Blocked: Cannot confirm berth.',
          severity: 'WARN',
          vesselId,
        }),
      }));
      return;
    }
    simRef.current = res.nextState;
    setSimState(res.nextState);
  };

  const handleAssignPilot = (vesselId: string, pilotId: string) => {
    const res = assignPilotToVessel(simRef.current, vesselId, pilotId);
    if (!res.ok) {
      commitSim((s) => ({
        ...s,
        notifications: addNotification(s, {
          code: 'ACTION BLOCKED',
          message: res.reason ?? 'Blocked: Pilot unavailable.',
          severity: 'WARN',
          vesselId,
        }),
      }));
      return;
    }
    simRef.current = res.nextState;
    setSimState(res.nextState);
  };

  const handleAssignTug = (vesselId: string, tugId: string) => {
    const res = assignTugToVessel(simRef.current, vesselId, tugId);
    if (!res.ok) {
      commitSim((s) => ({
        ...s,
        notifications: addNotification(s, {
          code: 'ACTION BLOCKED',
          message: res.reason ?? 'Blocked: Tugboat unavailable.',
          severity: 'WARN',
          vesselId,
        }),
      }));
      return;
    }
    simRef.current = res.nextState;
    setSimState(res.nextState);
  };

  const handleAuthorizeEntry = (vesselId: string) => {
    const res = authorizeVesselEntry(simRef.current, vesselId);
    if (!res.ok) {
      commitSim((s) => ({
        ...s,
        notifications: addNotification(s, {
          code: 'ACTION BLOCKED',
          message: res.reason ?? 'Blocked: Entry cannot be authorized yet.',
          severity: 'WARN',
          vesselId,
        }),
      }));
      return;
    }
    simRef.current = res.nextState;
    setSimState(res.nextState);
    maritimeAudio.playShipHorn();
    triggerAiDialogueEnrichment('ENTRY_AUTHORIZED', vesselId);
  };

  const handleAuthorizeDeparture = (vesselId: string) => {
    const res = authorizeVesselDeparture(simRef.current, vesselId);
    if (!res.ok) {
      commitSim((s) => ({
        ...s,
        notifications: addNotification(s, {
          code: 'ACTION BLOCKED',
          message: res.reason ?? 'Blocked: Departure cannot be authorized yet.',
          severity: 'WARN',
          vesselId,
        }),
      }));
      return;
    }
    simRef.current = res.nextState;
    setSimState(res.nextState);
    maritimeAudio.playShipHorn();
    triggerAiDialogueEnrichment('DEPARTURE_AUTHORIZED', vesselId);
  };

  const handleEmergencyAction = (
    action:
      | 'GENERAL_ALARM'
      | 'STOP_ALL'
      | 'RESUME_ALL'
      | 'DISPATCH_RESCUE'
      | 'DISPATCH_FIRE'
      | 'NOTIFY_SERVICES'
  ) => {
    commitSim((s) => {
      const activeEmg = s.emergencies.find((e) => e.active);
      if (action === 'GENERAL_ALARM') {
        const nextAlarm = !s.generalAlarmActive;
        if (nextAlarm) maritimeAudio.playAlarm('EMERGENCY');
        return {
          ...s,
          generalAlarmActive: nextAlarm,
          logbook: addLog(
            s,
            'PORT',
            'EMERGENCY',
            nextAlarm ? 'General Alarm Sounded' : 'General Alarm Silenced',
            nextAlarm ? 'ACTIVE' : 'CLEARED',
            'Control tower emergency alarm toggled',
            'ALERT'
          ),
        };
      }
      if (action === 'STOP_ALL') {
        return {
          ...s,
          allTrafficStopped: true,
          logbook: addLog(
            s,
            'ALL SHIPS',
            'EMERGENCY',
            'All Traffic Stopped',
            'HALTED',
            'Emergency harbour traffic suspension ordered',
            'ALERT'
          ),
        };
      }
      if (action === 'RESUME_ALL') {
        return {
          ...s,
          allTrafficStopped: false,
          logbook: addLog(
            s,
            'ALL SHIPS',
            'SYSTEM',
            'Harbour Traffic Resumed',
            'ACTIVE',
            'Traffic suspension lifted by Port Control'
          ),
        };
      }
      if (action === 'DISPATCH_RESCUE' && activeEmg) {
        const serviceBoats = s.serviceBoats.map((sb) =>
          sb.kind === 'RESCUE'
            ? { ...sb, status: 'DISPATCHED' as const, targetEmergencyId: activeEmg.id }
            : sb
        );
        const emergencies = s.emergencies.map((e) =>
          e.id === activeEmg.id ? { ...e, rescueDispatched: true } : e
        );
        return {
          ...s,
          serviceBoats,
          emergencies,
          logbook: addLog(
            s,
            'SAR-01',
            'EMERGENCY',
            'Rescue Boat Dispatched',
            'EN ROUTE',
            activeEmg.title,
            'WARN'
          ),
        };
      }
      if (action === 'DISPATCH_FIRE' && activeEmg) {
        const serviceBoats = s.serviceBoats.map((sb) =>
          sb.kind === 'FIRE'
            ? { ...sb, status: 'DISPATCHED' as const, targetEmergencyId: activeEmg.id }
            : sb
        );
        const emergencies = s.emergencies.map((e) =>
          e.id === activeEmg.id ? { ...e, fireDispatched: true } : e
        );
        return {
          ...s,
          serviceBoats,
          emergencies,
          logbook: addLog(
            s,
            'FIRE-01',
            'EMERGENCY',
            'Fireboat Dispatched',
            'EN ROUTE',
            activeEmg.title,
            'WARN'
          ),
        };
      }
      if (action === 'NOTIFY_SERVICES' && activeEmg) {
        const emergencies = s.emergencies.map((e) =>
          e.id === activeEmg.id ? { ...e, servicesNotified: true } : e
        );
        return {
          ...s,
          emergencies,
          logbook: addLog(
            s,
            'SHORE SAR',
            'EMERGENCY',
            'Emergency Services Notified',
            'ALERTED',
            'Coast Guard, Port Fire Brigade & Medical alerted'
          ),
        };
      }
      return s;
    });
  };

  if (inMenu) {
    return (
      <>
        <MainMenu
          settings={settings}
          careerPoints={careerPoints}
          onStartNewGame={handleStartNewGame}
          onContinueGame={handleContinueGame}
          onOpenSettings={() => setActiveModal('SETTINGS')}
          onOpenCredits={() => setActiveModal('CREDITS')}
          onExitInfo={() =>
            window.dispatchEvent(new CustomEvent('pcs-exit-info'))
          }
        />
        {activeModal === 'SETTINGS' && (
          <SettingsModal
            settings={settings}
            onUpdateSettings={(next) => {
              setSettings(next);
              saveSettings(next);
              maritimeAudio.updateSettings(next.audio, next.radio);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'CREDITS' && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-[#091224] border border-slate-700 rounded p-6 text-xs space-y-3">
              <h2 className="text-base font-bold text-white">PORT CONTROL SIMULATOR</h2>
              <p className="text-slate-300 leading-relaxed">
                Desktop-grade Maritime Vessel Traffic Service (VTS) command simulation featuring automated AI route planning & locking, harbour master route approval and movement authorization, synchronized 2D ARPA Radar and 3D Harbour scenes, and autonomous AI-to-AI VHF radio communications.
              </p>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Computed Top-Bar Telemetry
  const incomingShips = simState.vessels.filter(
    (v) =>
      v.navStatus === 'APPROACHING' ||
      v.navStatus === 'WAITING_AUTH' ||
      v.navStatus === 'HOLDING' ||
      v.navStatus === 'ANCHORED' ||
      v.navStatus === 'ENTERING' ||
      v.navStatus === 'BERTHING'
  );
  const departingShips = simState.vessels.filter(
    (v) =>
      v.navStatus === 'CARGO_OPS' ||
      v.navStatus === 'BERTHED' ||
      v.navStatus === 'READY_DEPART' ||
      v.navStatus === 'DEPARTING'
  );
  const insideHarbourCount = simState.vessels.filter(
    (v) =>
      v.navStatus === 'ENTERING' ||
      v.navStatus === 'BERTHING' ||
      v.navStatus === 'BERTHED' ||
      v.navStatus === 'CARGO_OPS' ||
      v.navStatus === 'READY_DEPART' ||
      v.navStatus === 'DEPARTING'
  ).length;
  const occupiedBerthsCount = simState.berths.filter((b) => b.status === 'OCCUPIED').length;
  const availableBerthsCount = simState.berths.filter((b) => b.status === 'AVAILABLE').length;
  const standbyTugsCount = simState.tugboats.filter((t) => t.status === 'STANDBY').length;
  const activeEmergencies = simState.emergencies.filter((e) => e.active);
  const routesAwaitingApproval = simState.vessels.filter(
    (v) =>
      v.navStatus !== 'DEPARTED' &&
      v.route &&
      (v.route.status === 'AWAITING_APPROVAL' || v.route.status === 'WARNING_REVIEW')
  );

  const selectedVessel = simState.vessels.find((v) => v.id === simState.selectedShipId) ?? null;

  const visibleNotifications = simState.notifications
    .filter((n) => !dismissedNotifIds.has(n.id))
    .slice(0, 3);

  const tutorialChecklist = [
    {
      label: 'Review MV Ocean Star AI-locked blue route & click APPROVE ROUTE',
      done: simState.vessels.some(
        (v) =>
          v.id === 'v-ocean-star' &&
          (v.route?.status === 'APPROVED' || v.route?.status === 'CANCELLED')
      ),
    },
    {
      label: 'Assign Pilot & Tugboat for safe harbour transit',
      done: simState.vessels.some((v) => v.id === 'v-ocean-star' && Boolean(v.pilotId)),
    },
    {
      label: 'Click AUTHORIZE ENTRY to start vessel movement',
      done: simState.vessels.some((v) => v.id === 'v-ocean-star' && v.entryAuthorized),
    },
    {
      label: 'Approve MV Nordic Horizon outbound route & AUTHORIZE DEPARTURE',
      done: simState.vessels.some((v) => v.id === 'v-nordic-horizon' && v.departureAuthorized),
    },
  ];

  const handleNavClick = (id: NavMenuSection) => {
    if (id === 'SETTINGS') {
      setActiveModal('SETTINGS');
      return;
    }
    if (activeNav === id && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setActiveNav(id);
      setDrawerOpen(true);
    }
  };

  const drawerWidth =
    activeNav === 'RADIO' || activeNav === 'TRAFFIC_LOG' ? 'w-[430px]' : 'w-[300px]';

  return (
    <div className="w-full h-full flex flex-col bg-[#060B16] text-slate-100 overflow-hidden select-none">
      {/* ==================== TOP STATUS BAR ==================== */}
      <header className="h-12 shrink-0 bg-[#0A1324] border-b border-slate-800 px-3 flex items-center justify-between gap-2 text-xs overflow-x-auto">
        {/* Left: Sim Time, Speed & Weather/Wind/Visibility */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="font-display text-sm font-bold tracking-wide text-white whitespace-nowrap">
            {simState.portName}
          </div>
          <span className="text-slate-700">|</span>
          <div className="font-mono-tabular flex items-center gap-1.5 text-sky-300 font-semibold whitespace-nowrap">
            <span>{formatSimTime(simState.simTimeSec)}</span>
            <span className="text-[10px] text-slate-400 font-normal">
              ({simState.timeOfDayHours >= 6 && simState.timeOfDayHours < 19 ? 'DAY' : 'NIGHT'})
            </span>
          </div>

          <div className="flex items-center bg-[#050B16] border border-slate-800 rounded p-0.5">
            {([0, 1, 2, 4] as SimSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => commitSim((s) => ({ ...s, simSpeed: spd }))}
                title={spd === 0 ? 'Pause (Space)' : `Speed ${spd}X`}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold ${
                  simState.simSpeed === spd
                    ? spd === 0
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {spd === 0 ? 'PAUSE' : `${spd}X`}
              </button>
            ))}
          </div>

          {/* Weather, Wind & Visibility */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowWeatherMenu((w) => !w)}
              className="flex items-center gap-2 px-2 py-1 bg-[#050B16] hover:bg-[#101E38] border border-slate-800 rounded font-mono-tabular text-[11px] whitespace-nowrap"
            >
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
              <span>{simState.weather.condition.replace(/_/g, ' ')}</span>
              <span className="text-slate-600">·</span>
              <Wind className="w-3 h-3 text-slate-400" />
              <span>{simState.weather.windSpeedKnots}kt</span>
              <span className="text-slate-600">·</span>
              <span>VIS {simState.weather.visibilityNm}NM</span>
            </button>
            {showWeatherMenu && (
              <div className="absolute left-0 mt-1.5 w-60 bg-[#0B1528] border border-slate-700 rounded shadow-2xl p-2.5 z-50 space-y-1.5">
                <div className="text-[11px] font-semibold text-white">Change Weather Condition</div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    ['CLEAR', 'CLOUDY', 'RAIN', 'HEAVY_RAIN', 'FOG', 'STORM', 'STRONG_WINDS'] as WeatherCondition[]
                  ).map((wc) => (
                    <button
                      key={wc}
                      type="button"
                      onClick={() => {
                        commitSim((s) => setWeatherCondition(s, wc));
                        setShowWeatherMenu(false);
                      }}
                      className={`px-2 py-1 rounded text-[10px] font-medium ${
                        simState.weather.condition === wc
                          ? 'bg-sky-600 text-white'
                          : 'bg-[#050B16] hover:bg-[#142544] text-slate-300 border border-slate-800'
                      }`}
                    >
                      {wc.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center: Live Harbour Metrics Strip */}
        <div className="flex items-center gap-2 font-mono-tabular text-[10px] shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveNav('INCOMING');
              setDrawerOpen(true);
            }}
            className="px-2 py-1 bg-[#050B16] border border-slate-800 rounded text-slate-300 hover:border-sky-500/60"
          >
            IN: <strong className="text-sky-300">{incomingShips.length}</strong>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveNav('DEPARTING');
              setDrawerOpen(true);
            }}
            className="px-2 py-1 bg-[#050B16] border border-slate-800 rounded text-slate-300 hover:border-sky-500/60"
          >
            DEP: <strong className="text-cyan-300">{departingShips.length}</strong>
          </button>
          <div className="px-2 py-1 bg-[#050B16] border border-slate-800 rounded text-slate-300">
            HARBOUR: <strong className="text-white">{insideHarbourCount}</strong>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveNav('BERTHS');
              setDrawerOpen(true);
            }}
            className="px-2 py-1 bg-[#050B16] border border-slate-800 rounded text-slate-300 hover:border-sky-500/60"
          >
            BERTHS OCC <strong className="text-red-300">{occupiedBerthsCount}</strong> / AVL{' '}
            <strong className="text-emerald-300">{availableBerthsCount}</strong>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveNav('TUGBOATS');
              setDrawerOpen(true);
            }}
            className="px-2 py-1 bg-[#050B16] border border-slate-800 rounded text-slate-300 hover:border-sky-500/60"
          >
            TUGS:{' '}
            <strong className="text-amber-300">
              {standbyTugsCount}/{simState.tugboats.length}
            </strong>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveNav('EMERGENCIES');
              setDrawerOpen(true);
            }}
            className={`px-2 py-1 border rounded ${
              activeEmergencies.length > 0 || simState.cpaAlerts.length > 0
                ? 'bg-red-950/60 border-red-500 text-red-200 font-bold'
                : 'bg-[#050B16] border-slate-800 text-slate-300'
            }`}
          >
            EMG: <strong>{activeEmergencies.length}</strong>
          </button>
        </div>

        {/* Right: View Mode Switcher & System Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex bg-[#050B16] border border-slate-800 rounded p-0.5">
            {(
              [
                ['3D', '3D Harbour'],
                ['RADAR', '2D Radar'],
                ['SPLIT', 'Split View'],
              ] as Array<[ViewMode, string]>
            ).map(([vm, label]) => (
              <button
                key={vm}
                type="button"
                onClick={() => setViewMode(vm)}
                className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                  viewMode === vm ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCctvActive((c) => !c)}
            title="Toggle Port CCTV Surveillance"
            className={`p-1.5 border rounded ${
              cctvActive
                ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                : 'bg-[#050B16] hover:bg-[#101E38] border-slate-800 text-slate-300'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('SAVELOAD')}
            title="Save / Load Watch"
            className="p-1.5 bg-[#050B16] hover:bg-[#101E38] border border-slate-800 rounded text-slate-300"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('REPORT')}
            title="Officer Performance Report"
            className="p-1.5 bg-[#050B16] hover:bg-[#101E38] border border-slate-800 rounded text-amber-300"
          >
            <Compass className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setInMenu(true)}
            className="px-2 py-1 bg-[#12203A] hover:bg-[#1A2D50] border border-slate-700 rounded text-[11px] font-medium text-slate-200 whitespace-nowrap"
          >
            Menu
          </button>
        </div>
      </header>

      {/* ==================== MAIN WORKSPACE ==================== */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 12-Item Left Navigation Rail */}
        <nav className="w-[178px] shrink-0 bg-[#081020] border-r border-slate-800 flex flex-col py-2 px-1.5 gap-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id && drawerOpen && item.id !== 'SETTINGS';
            const badgeCount =
              item.id === 'ROUTE_APPROVAL'
                ? routesAwaitingApproval.length
                : item.id === 'INCOMING'
                ? incomingShips.length
                : item.id === 'DEPARTING'
                ? departingShips.length
                : item.id === 'EMERGENCIES'
                ? activeEmergencies.length
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-600/20 border border-sky-500/60 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-[#0E1A32] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className={isActive ? 'text-sky-400' : 'text-slate-400'}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold shrink-0 ${
                      item.id === 'EMERGENCIES'
                        ? 'bg-red-500/25 text-red-300'
                        : item.id === 'ROUTE_APPROVAL'
                        ? 'bg-blue-500/25 text-blue-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Contextual Operational Drawer (Collapsible so viewport stays dominant) */}
        {drawerOpen && (
          <aside className={`${drawerWidth} shrink-0 bg-[#091224] border-r border-slate-800 flex flex-col overflow-hidden`}>
            <div className="px-3 py-2 border-b border-slate-800 bg-[#0C1830] flex items-center justify-between">
              <span className="text-xs font-bold tracking-wide text-white uppercase">
                {NAV_ITEMS.find((n) => n.id === activeNav)?.label}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                title="Collapse Panel"
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 text-xs space-y-2.5">
              {/* 1. HARBOUR OVERVIEW */}
              {activeNav === 'OVERVIEW' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                    <div className="p-2.5 bg-[#060D1B] border border-slate-800 rounded">
                      <div className="text-[10px] text-slate-400">Pending Routes</div>
                      <div className="text-lg font-bold text-blue-400">{routesAwaitingApproval.length}</div>
                    </div>
                    <div className="p-2.5 bg-[#060D1B] border border-slate-800 rounded">
                      <div className="text-[10px] text-slate-400">Career Score</div>
                      <div className="text-lg font-bold text-amber-300">{simState.career.score}</div>
                    </div>
                    <div className="p-2.5 bg-[#060D1B] border border-slate-800 rounded">
                      <div className="text-[10px] text-slate-400">Arrivals Done</div>
                      <div className="text-lg font-bold text-emerald-400">{simState.career.arrivalsCompleted}</div>
                    </div>
                    <div className="p-2.5 bg-[#060D1B] border border-slate-800 rounded">
                      <div className="text-[10px] text-slate-400">Departures Done</div>
                      <div className="text-lg font-bold text-sky-400">{simState.career.departuresCompleted}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-300">Active Vessel Traffic</div>
                    {simState.vessels
                      .filter((v) => v.navStatus !== 'DEPARTED')
                      .map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleSelectShip(v.id)}
                          className={`w-full text-left p-2 rounded border transition-colors ${
                            simState.selectedShipId === v.id
                              ? 'bg-[#122645] border-sky-400'
                              : 'bg-[#060D1B] border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex justify-between font-semibold text-white">
                            <span>{v.name}</span>
                            <span className="font-mono-tabular text-sky-300">{v.speed.toFixed(1)}kt</span>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                            <span>{v.navStatus.replace(/_/g, ' ')}</span>
                            <span>{v.assignedBerthId ?? 'Pending Berth'}</span>
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* 2. INCOMING SHIPS */}
              {activeNav === 'INCOMING' && (
                <div className="space-y-2">
                  {incomingShips.length === 0 && (
                    <div className="text-slate-500 text-center py-6">No incoming ships at present.</div>
                  )}
                  {incomingShips.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectShip(v.id)}
                      className={`w-full text-left p-2.5 rounded border space-y-1 ${
                        simState.selectedShipId === v.id
                          ? 'bg-[#122645] border-sky-400'
                          : 'bg-[#060D1B] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-white">{v.name}</span>
                        <span className="font-mono-tabular text-[10px] text-sky-300">
                          {v.route?.status.replace(/_/g, ' ') ?? 'ROUTING'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex justify-between">
                        <span>{v.type.replace(/_/g, ' ')}</span>
                        <span>Berth {v.assignedBerthId ?? 'TBD'}</span>
                      </div>
                      <div className="text-[10px] font-mono-tabular text-slate-400 flex justify-between">
                        <span>SOG {v.speed.toFixed(1)} kt</span>
                        <span>{v.entryAuthorized ? 'ENTRY AUTHORIZED' : 'AWAITING CLEARANCE'}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* 3. DEPARTING SHIPS */}
              {activeNav === 'DEPARTING' && (
                <div className="space-y-2">
                  {departingShips.length === 0 && (
                    <div className="text-slate-500 text-center py-6">No vessels berthed or departing.</div>
                  )}
                  {departingShips.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectShip(v.id)}
                      className={`w-full text-left p-2.5 rounded border space-y-1 ${
                        simState.selectedShipId === v.id
                          ? 'bg-[#122645] border-sky-400'
                          : 'bg-[#060D1B] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-white">{v.name}</span>
                        <span className="font-mono-tabular text-[10px] text-cyan-300">
                          {Math.round(v.cargoProgress)}% CARGO
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex justify-between">
                        <span>Berth {v.assignedBerthId ?? '--'}</span>
                        <span>{v.navStatus.replace(/_/g, ' ')}</span>
                      </div>
                      {v.route?.direction === 'OUTBOUND' && (
                        <div className="text-[10px] font-mono-tabular text-blue-300">
                          Exit Route: {v.route.status.replace(/_/g, ' ')}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* 4. ROUTE APPROVAL */}
              {activeNav === 'ROUTE_APPROVAL' && (
                <div className="space-y-2.5">
                  <div className="text-[11px] text-slate-400">
                    AI automatically generates and locks safe routes. Review and approve or reject below:
                  </div>
                  {routesAwaitingApproval.length === 0 && (
                    <div className="p-4 text-center bg-[#060D1B] border border-slate-800 rounded text-slate-400">
                      All active AI routes reviewed.
                    </div>
                  )}
                  {routesAwaitingApproval.map((v) => {
                    const rt = v.route!;
                    const colorHex = getRouteColorHex(rt.status);
                    return (
                      <div
                        key={v.id}
                        className="p-2.5 bg-[#060D1B] border border-slate-700/80 rounded space-y-2"
                        style={{ borderLeftWidth: 4, borderLeftColor: colorHex }}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => handleSelectShip(v.id)}
                            className="text-left font-bold text-white hover:text-sky-300"
                          >
                            {v.name}
                          </button>
                          <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                            {rt.direction}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          To: <span className="text-white">{rt.destinationLabel}</span>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-400 flex justify-between">
                          <span>{rt.channelId} · LOCKED</span>
                          <span>
                            {rt.totalDistanceNm} NM · ~{rt.estimatedMinutes}m
                          </span>
                        </div>
                        {rt.safetyWarnings.length > 0 && (
                          <div className="text-[10px] text-yellow-300 bg-yellow-950/30 border border-yellow-600/30 rounded px-2 py-1">
                            {rt.safetyWarnings[0]}
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={rt.conflicts.length > 0}
                            onClick={() => {
                              handleSelectShip(v.id);
                              handleApproveRoute(v.id);
                            }}
                            className="py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded font-semibold text-[11px] flex items-center justify-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>APPROVE ROUTE</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectShip(v.id);
                              handleRejectRoute(v.id);
                            }}
                            className="py-1.5 px-2 bg-red-600/25 hover:bg-red-600/40 border border-red-500/60 text-red-200 rounded font-semibold text-[11px] flex items-center justify-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>REJECT ROUTE</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 5. BERTH MANAGEMENT */}
              {activeNav === 'BERTHS' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono-tabular pb-1 border-b border-slate-800">
                    <span className="text-emerald-400">● GREEN: Available</span>
                    <span className="text-red-400">● RED: Occupied</span>
                    <span className="text-yellow-300">● YELLOW: Reserved</span>
                    <span className="text-slate-400">● GREY: Maint</span>
                  </div>
                  {simState.berths.map((b) => {
                    const ship = b.currentVesselId
                      ? simState.vessels.find((v) => v.id === b.currentVesselId)
                      : null;
                    const hex = getBerthColorHex(b.status);
                    return (
                      <div
                        key={b.id}
                        className="p-2 bg-[#060D1B] border border-slate-800 rounded space-y-1"
                        style={{ borderLeftWidth: 4, borderLeftColor: hex }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">{b.code}</span>
                          <span
                            className="font-mono-tabular text-[10px] font-bold"
                            style={{ color: hex }}
                          >
                            {b.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{b.terminalName}</div>
                        <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
                          <span>Max {b.maxLength}m × {b.maxWidth}m · {b.maxDraft}m</span>
                          <span>{ship ? ship.name : b.expectedAvailableTime}</span>
                        </div>
                        {b.status !== 'OCCUPIED' && (
                          <button
                            type="button"
                            onClick={() => commitSim((s) => toggleBerthMaintenance(s, b.id))}
                            className="w-full py-1 px-2 bg-[#0E1A30] hover:bg-[#17294A] border border-slate-700 rounded text-[10px] text-slate-300"
                          >
                            {b.status === 'MAINTENANCE' ? 'END MAINTENANCE' : 'SET MAINTENANCE'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 6. SIGNAL CONTROL */}
              {activeNav === 'SIGNALS' && (
                <div className="space-y-2.5">
                  {simState.channels.map((ch) => {
                    const isOpen = ch.status === 'OPEN';
                    const isRestricted = ch.status === 'RESTRICTED';
                    return (
                      <div
                        key={ch.id}
                        className="p-2.5 bg-[#060D1B] border border-slate-800 rounded space-y-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-white">{ch.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-bold ${
                              isOpen
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isRestricted
                                ? 'bg-yellow-500/20 text-yellow-200'
                                : 'bg-red-500/20 text-red-300'
                            }`}
                          >
                            {isOpen
                              ? 'GREEN: CHANNEL OPEN'
                              : isRestricted
                              ? 'YELLOW: RESTRICTED'
                              : 'RED: CHANNEL CLOSED'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() =>
                              commitSim((s) =>
                                setChannelSignalAndStatus(s, ch.id, 'OPEN', 'PROCEED_CLEAR')
                              )
                            }
                            className="py-1.5 px-2 bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 rounded font-semibold"
                          >
                            {ch.direction === 'OUTBOUND'
                              ? 'OPEN EXIT CHANNEL'
                              : ch.direction === 'INBOUND'
                              ? 'OPEN ENTRY CHANNEL'
                              : 'CLEAR CHANNEL'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              commitSim((s) =>
                                setChannelSignalAndStatus(s, ch.id, 'CLOSED', 'PROHIBITED')
                              );
                            }}
                            className="py-1.5 px-2 bg-red-600/25 hover:bg-red-600/40 border border-red-500/50 text-red-200 rounded font-semibold"
                          >
                            {ch.direction === 'OUTBOUND'
                              ? 'CLOSE EXIT CHANNEL'
                              : ch.direction === 'INBOUND'
                              ? 'CLOSE ENTRY CHANNEL'
                              : 'CLOSE CHANNEL'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              commitSim((s) =>
                                setChannelSignalAndStatus(
                                  s,
                                  ch.id,
                                  'RESTRICTED',
                                  'ONE_WAY_RESTRICTION'
                                )
                              )
                            }
                            className="col-span-2 py-1.5 px-2 bg-yellow-600/20 hover:bg-yellow-600/35 border border-yellow-500/50 text-yellow-200 rounded font-semibold"
                          >
                            RESTRICT CHANNEL (REDUCED SPEED / ONE-WAY)
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 7. TUGBOAT MANAGEMENT */}
              {activeNav === 'TUGBOATS' && (
                <div className="space-y-2">
                  {simState.tugboats.map((tug) => {
                    const ship = tug.assignedVesselId
                      ? simState.vessels.find((v) => v.id === tug.assignedVesselId)
                      : null;
                    return (
                      <div
                        key={tug.id}
                        className="p-2.5 bg-[#060D1B] border border-slate-800 rounded space-y-1.5"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-white">{tug.name}</span>
                          <span className="font-mono-tabular text-[10px] text-amber-300">
                            {tug.bollardPullTons}t BP · {tug.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ship ? `Assisting ${ship.name} (${tug.operation})` : 'At Tugboat Station'}
                        </div>
                        {tug.status === 'STANDBY' && selectedVessel && (
                          <button
                            type="button"
                            onClick={() => handleAssignTug(selectedVessel.id, tug.id)}
                            className="w-full py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold text-[11px]"
                          >
                            ASSIGN TO {selectedVessel.name.toUpperCase()}
                          </button>
                        )}
                        {tug.status !== 'STANDBY' && tug.status !== 'RETURNING' && (
                          <button
                            type="button"
                            onClick={() => commitSim((s) => releaseTugboat(s, tug.id))}
                            className="w-full py-1.5 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 text-slate-200 rounded font-semibold text-[11px]"
                          >
                            RELEASE TUGBOAT
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 8. PILOT MANAGEMENT */}
              {activeNav === 'PILOTS' && (
                <div className="space-y-2">
                  {simState.pilots.map((pil) => {
                    const ship = pil.assignedVesselId
                      ? simState.vessels.find((v) => v.id === pil.assignedVesselId)
                      : null;
                    return (
                      <div
                        key={pil.id}
                        className="p-2.5 bg-[#060D1B] border border-slate-800 rounded space-y-1.5"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-white">{pil.name}</span>
                          <span className="font-mono-tabular text-[10px] text-sky-300">
                            {pil.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{pil.licenseGrade}</div>
                        <div className="text-[10px] text-slate-400">
                          {ship ? `Vessel: ${ship.name} (${pil.pilotBoatId})` : pil.locationLabel}
                        </div>
                        {pil.status === 'AVAILABLE' && selectedVessel && (
                          <button
                            type="button"
                            onClick={() => handleAssignPilot(selectedVessel.id, pil.id)}
                            className="w-full py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold text-[11px]"
                          >
                            ASSIGN TO {selectedVessel.name.toUpperCase()}
                          </button>
                        )}
                        {pil.status !== 'AVAILABLE' && (
                          <button
                            type="button"
                            onClick={() => commitSim((s) => releasePilotFromDuty(s, pil.id))}
                            className="w-full py-1.5 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 text-slate-200 rounded font-semibold text-[11px]"
                          >
                            RELEASE PILOT
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 9. AUTOMATIC AI RADIO */}
              {activeNav === 'RADIO' && (
                <AutomaticRadioPanel
                  radioHistory={simState.radioHistory}
                  settings={settings}
                  onUpdateSettings={(next) => {
                    setSettings(next);
                    saveSettings(next);
                    maritimeAudio.updateSettings(next.audio, next.radio);
                  }}
                  activeSubtitle={activeSubtitle}
                />
              )}

              {/* 10. EMERGENCY MANAGEMENT */}
              {activeNav === 'EMERGENCIES' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEmergencyAction('GENERAL_ALARM')}
                      className={`py-2 px-3 rounded font-bold border ${
                        simState.generalAlarmActive
                          ? 'bg-red-600 border-red-400 text-white'
                          : 'bg-red-950/50 hover:bg-red-900/60 border-red-600/60 text-red-200'
                      }`}
                    >
                      {simState.generalAlarmActive ? 'SILENCE GENERAL ALARM' : 'SOUND GENERAL PORT ALARM'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleEmergencyAction(simState.allTrafficStopped ? 'RESUME_ALL' : 'STOP_ALL')
                      }
                      className={`py-2 px-3 rounded font-bold border ${
                        simState.allTrafficStopped
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-amber-600/25 hover:bg-amber-600/40 border-amber-500 text-amber-200'
                      }`}
                    >
                      {simState.allTrafficStopped
                        ? 'RESUME HARBOUR TRAFFIC'
                        : 'STOP ALL HARBOUR TRAFFIC'}
                    </button>
                    <button
                      type="button"
                      disabled={activeEmergencies.length === 0}
                      onClick={() => handleEmergencyAction('DISPATCH_RESCUE')}
                      className="py-2 px-3 bg-[#122645] hover:bg-[#193560] disabled:opacity-40 border border-slate-700 rounded font-semibold text-orange-200"
                    >
                      DISPATCH RESCUE BOAT
                    </button>
                    <button
                      type="button"
                      disabled={activeEmergencies.length === 0}
                      onClick={() => handleEmergencyAction('DISPATCH_FIRE')}
                      className="py-2 px-3 bg-[#122645] hover:bg-[#193560] disabled:opacity-40 border border-slate-700 rounded font-semibold text-red-200 flex items-center justify-center gap-1.5"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>DISPATCH FIREBOAT</span>
                    </button>
                    <button
                      type="button"
                      disabled={activeEmergencies.length === 0}
                      onClick={() => handleEmergencyAction('NOTIFY_SERVICES')}
                      className="py-2 px-3 bg-[#122645] hover:bg-[#193560] disabled:opacity-40 border border-slate-700 rounded font-semibold text-sky-200"
                    >
                      NOTIFY SHORE EMERGENCY SERVICES
                    </button>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-800">
                    <div className="font-semibold text-slate-300">
                      Active Incidents ({activeEmergencies.length})
                    </div>
                    {activeEmergencies.length === 0 ? (
                      <div className="p-3 bg-[#060D1B] border border-slate-800 rounded text-slate-400 text-center">
                        No active harbour emergencies.
                      </div>
                    ) : (
                      activeEmergencies.map((emg) => (
                        <div
                          key={emg.id}
                          className="p-2.5 bg-red-950/40 border border-red-500/60 rounded space-y-1"
                        >
                          <div className="font-bold text-red-200">{emg.title}</div>
                          <div className="text-[11px] text-slate-300">{emg.description}</div>
                          <div className="text-[10px] font-mono-tabular text-red-300">
                            Started {emg.startedAtSimTime} · Rescue: {emg.rescueDispatched ? 'YES' : 'NO'} · Fire:{' '}
                            {emg.fireDispatched ? 'YES' : 'NO'}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 11. TRAFFIC LOG */}
              {activeNav === 'TRAFFIC_LOG' && (
                <div className="h-full flex flex-col gap-2">
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Search ship, action, result..."
                        className="w-full bg-[#050B16] border border-slate-700 rounded pl-8 pr-2 py-1.5 text-xs text-slate-100"
                      />
                    </div>
                    <select
                      value={logCategory}
                      onChange={(e) => setLogCategory(e.target.value as 'ALL' | LogCategory)}
                      className="bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="ALL">All</option>
                      {(
                        [
                          'ARRIVAL',
                          'DEPARTURE',
                          'ROUTE',
                          'BERTH',
                          'SIGNAL',
                          'TUG',
                          'PILOT',
                          'RADIO',
                          'EMERGENCY',
                          'COLLISION',
                          'SYSTEM',
                        ] as LogCategory[]
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1">
                    {simState.logbook
                      .filter((entry) => {
                        if (logCategory !== 'ALL' && entry.category !== logCategory) return false;
                        if (!logSearch.trim()) return true;
                        const q = logSearch.toLowerCase();
                        return (
                          entry.shipName.toLowerCase().includes(q) ||
                          entry.action.toLowerCase().includes(q) ||
                          entry.result.toLowerCase().includes(q)
                        );
                      })
                      .map((item) => (
                        <div
                          key={item.id}
                          className={`p-2 rounded border text-[11px] ${
                            item.severity === 'ALERT'
                              ? 'bg-red-950/30 border-red-500/40'
                              : item.severity === 'WARN'
                              ? 'bg-amber-950/30 border-amber-500/40'
                              : 'bg-[#060D1B] border-slate-800'
                          }`}
                        >
                          <div className="flex justify-between font-mono-tabular text-[10px] text-sky-400">
                            <span>
                              {item.simTime} · {item.category}
                            </span>
                            <span>{item.status}</span>
                          </div>
                          <div className="font-semibold text-white mt-0.5">
                            {item.shipName} — {item.action}
                          </div>
                          <div className="text-slate-300">{item.result}</div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Center Viewport: 3D Harbour / 2D Radar / Split View */}
        <main className="flex-1 relative min-w-0 flex overflow-hidden">
          {(viewMode === 'RADAR' || viewMode === 'SPLIT') && (
            <div className={`${viewMode === 'SPLIT' ? 'w-1/2 border-r border-slate-800' : 'w-full'} h-full relative`}>
              <RadarCanvas
                simRef={simRef}
                selectedShipId={simState.selectedShipId}
                onSelectShip={handleSelectShip}
              />
            </div>
          )}

          {(viewMode === '3D' || viewMode === 'SPLIT') && (
            <div className={`${viewMode === 'SPLIT' ? 'w-1/2' : 'w-full'} h-full relative`}>
              <Harbour3D
                simRef={simRef}
                selectedShipId={simState.selectedShipId}
                onSelectShip={handleSelectShip}
                cameraPreset={cameraPreset}
                cctvActive={cctvActive}
                cctvStation={cctvStation}
                cctvNightVision={cctvNightVision}
                cctvPtz={cctvPtz}
                cctvFollowShip={cctvFollowShip}
                cctvPreviewCanvasRef={cctvPreviewCanvasRef}
                settings={settings}
              />

              {/* 3D Camera Preset Strip */}
              <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1">
                {(
                  [
                    ['OVERVIEW', 'Overview'],
                    ['TOWER', 'Control Tower'],
                    ['SHIP_FOLLOW', 'Follow Ship'],
                    ['CONTAINER_TERMINAL', 'Containers'],
                    ['TANKER_TERMINAL', 'Oil/LNG'],
                    ['BERTH_CLOSEUP', 'Berths'],
                  ] as Array<[CameraPreset, string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCctvActive(false);
                      setCameraPreset(preset);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      !cctvActive && cameraPreset === preset
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-[#091224]/90 hover:bg-[#13233F] border-slate-700/70 text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live CCTV Surveillance Overlay */}
          {cctvActive && (
            <div className="absolute top-14 left-3 z-20 w-72 bg-[#071022]/95 border border-slate-700 rounded shadow-2xl p-2.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" /> HARBOUR CCTV
                </span>
                <button
                  type="button"
                  onClick={() => setCctvActive(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <select
                value={cctvStation}
                onChange={(e) => setCctvStation(e.target.value as CctvStationId)}
                className="w-full bg-[#050B16] border border-slate-700 rounded px-2 py-1 text-[11px]"
              >
                {CCTV_STATIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              {viewMode === 'RADAR' && (
                <canvas
                  ref={cctvPreviewCanvasRef}
                  width={260}
                  height={146}
                  className="w-full rounded border border-slate-800 bg-black"
                />
              )}
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setCctvNightVision((n) => !n)}
                  className={`py-1 rounded border font-semibold ${
                    cctvNightVision
                      ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                      : 'bg-[#050B16] border-slate-700 text-slate-300'
                  }`}
                >
                  Night Vision {cctvNightVision ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setCctvFollowShip((f) => !f)}
                  className={`py-1 rounded border font-semibold ${
                    cctvFollowShip
                      ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                      : 'bg-[#050B16] border-slate-700 text-slate-300'
                  }`}
                >
                  Track Ship {cctvFollowShip ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="space-y-1 text-[10px] text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Zoom FOV ({cctvPtz.zoomFov}°)</span>
                  <input
                    type="range"
                    min={16}
                    max={65}
                    value={cctvPtz.zoomFov}
                    onChange={(e) =>
                      setCctvPtz((p) => ({ ...p, zoomFov: Number(e.target.value) }))
                    }
                    className="w-32 accent-sky-400"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Pan ({cctvPtz.panDeg}°)</span>
                  <input
                    type="range"
                    min={-70}
                    max={70}
                    value={cctvPtz.panDeg}
                    onChange={(e) =>
                      setCctvPtz((p) => ({ ...p, panDeg: Number(e.target.value) }))
                    }
                    className="w-32 accent-sky-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tutorial Guided Checklist */}
          {simState.mode === 'TUTORIAL' && settings.gameplay.tutorialAssistance && (
            <div className="absolute bottom-14 left-3 z-20 w-80 bg-[#081226]/95 border border-emerald-500/40 rounded shadow-xl p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                <BookOpen className="w-3.5 h-3.5" />
                <span>VTS Officer Training Guide</span>
              </div>
              {tutorialChecklist.map((step, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 text-[11px] ${
                    step.done ? 'text-emerald-300 line-through opacity-75' : 'text-slate-200'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      step.done ? 'text-emerald-400' : 'text-slate-600'
                    }`}
                  />
                  <span>{step.label}</span>
                </div>
              ))}
            </div>
          )}

          {/* Notification Banners Stack */}
          {visibleNotifications.length > 0 && (
            <div className="absolute top-3 right-3 z-20 w-80 space-y-1.5 pointer-events-auto">
              {visibleNotifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => n.vesselId && handleSelectShip(n.vesselId)}
                  className={`p-2.5 rounded border shadow-lg text-xs flex items-start justify-between gap-2 cursor-pointer ${
                    n.severity === 'ALERT'
                      ? 'bg-red-950/95 border-red-500 text-red-100'
                      : n.severity === 'WARN'
                      ? 'bg-amber-950/95 border-amber-500 text-amber-100'
                      : n.severity === 'SUCCESS'
                      ? 'bg-emerald-950/95 border-emerald-500 text-emerald-100'
                      : 'bg-[#0B1730]/95 border-sky-500/70 text-sky-100'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono-tabular text-[10px] font-bold flex items-center gap-1">
                      <Bell className="w-3 h-3 shrink-0" />
                      <span>{n.code}</span>
                    </div>
                    <div className="text-[11px] leading-snug">{n.message}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDismissedNotifIds((prev) => new Set(prev).add(n.id));
                    }}
                    className="p-0.5 text-slate-300 hover:text-white shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Live Automatic AI Radio Subtitle Bar */}
          {settings.radio.subtitlesEnabled && activeSubtitle && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-2xl w-[90%] bg-[#040914]/92 border border-sky-500/50 rounded px-4 py-2 text-xs shadow-2xl flex items-center gap-2.5">
              <Subtitles className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-mono-tabular text-[10px] text-sky-400 mr-1.5">
                  [CH {String(activeSubtitle.channel).padStart(2, '0')}]
                </span>
                <span className="font-bold text-white mr-1">{activeSubtitle.sender}:</span>
                <span className="text-slate-100">{activeSubtitle.text}</span>
              </div>
            </div>
          )}
        </main>

        {/* Right Vessel Operational Inspector */}
        <div className="w-[325px] shrink-0 overflow-hidden">
          <RightInspector
            sim={simState}
            vessel={selectedVessel}
            onApproveRoute={handleApproveRoute}
            onRejectRoute={handleRejectRoute}
            onConfirmBerth={handleConfirmBerth}
            onAssignPilot={handleAssignPilot}
            onAssignTug={handleAssignTug}
            onAuthorizeEntry={handleAuthorizeEntry}
            onAuthorizeDeparture={handleAuthorizeDeparture}
            onHoldOrResume={(vid, hold) => commitSim((s) => holdOrResumeVessel(s, vid, hold))}
          />
        </div>
      </div>

      {/* Modals */}
      {activeModal === 'SAVELOAD' && (
        <SaveLoadModal
          sim={simState}
          onLoadState={(loaded) => {
            simRef.current = loaded;
            setSimState(loaded);
            maritimeAudio.stopAllRadio();
            maritimeAudio.markInitialRead(loaded.radioHistory);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'SETTINGS' && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={(next) => {
            setSettings(next);
            saveSettings(next);
            maritimeAudio.updateSettings(next.audio, next.radio);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'REPORT' && (
        <ShiftReportModal sim={simState} onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
}
