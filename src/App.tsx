import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  CloudRain,
  Compass,
  FileText,
  Flame,
  LayoutDashboard,
  Maximize,
  Pause,
  Play,
  Radio,
  Save,
  Settings as SettingsIcon,
  ShieldAlert,
  Ship,
  Signal,
  Users,
  Video,
  Waves,
  Wind,
} from 'lucide-react';
import {
  CameraPreset,
  CctvStationId,
  Channel,
  DifficultyLevel,
  GameMode,
  GameSettings,
  IalaSignalState,
  ShiftType,
  SimSpeed,
  SimulationState,
  ViewMode,
  WeatherCondition,
} from './simulation/types';
import {
  DEFAULT_SETTINGS,
  createInitialSimulation,
  formatSimTime,
} from './simulation/portData';
import {
  addLog,
  addRadioMsg,
  appendVesselHistory,
  buildAutoRouteWaypoints,
  computeRouteMetrics,
  executeVesselCommand,
  isBerthCompatible,
  nextId,
  parseLocalVhfInstruction,
  setChannelSignalAndStatus,
  setWeatherCondition,
  stepSimulation,
  validateRouteAgainstState,
} from './simulation/engine';
import {
  loadLastSave,
  loadSettings,
  saveGameToSlot,
  saveSettings,
} from './simulation/saveLoad';
import { maritimeAudio } from './services/radioAudio';
import { MainMenu } from './components/MainMenu';
import { RadarCanvas } from './components/RadarCanvas';
import { Harbour3D } from './components/Harbour3D';
import { VhfRadioConsole } from './components/VhfRadioConsole';
import { InspectorTab, RightInspector } from './components/RightInspector';
import {
  LogbookModal,
  SaveLoadModal,
  ScenarioEditorModal,
  SettingsModal,
  ShiftReportModal,
  TrafficDashboardModal,
} from './components/ControlRoomModals';

type LeftDockTab = 'ARRIVALS' | 'DEPARTURES' | 'PILOTS' | 'TUGS' | 'BERTHS';
type ActiveModal =
  | null
  | 'TRAFFIC'
  | 'LOGBOOK'
  | 'SAVELOAD'
  | 'SETTINGS'
  | 'SCENARIO'
  | 'REPORT'
  | 'CREDITS';

const CCTV_STATIONS: Array<{ id: CctvStationId; label: string }> = [
  { id: 'MAIN_ENTRANCE', label: 'CAM 01 · Main Entrance' },
  { id: 'OUTER_HARBOUR', label: 'CAM 02 · Outer Harbour' },
  { id: 'CONTAINER_TERMINAL', label: 'CAM 03 · Container Terminal' },
  { id: 'TANKER_TERMINAL', label: 'CAM 04 · Tanker & LNG' },
  { id: 'PASSENGER_TERMINAL', label: 'CAM 05 · Cruise Terminal' },
  { id: 'BERTH_AREA', label: 'CAM 06 · Bulk & Cargo Quay' },
  { id: 'ANCHORAGE', label: 'CAM 07 · Outer Anchorage' },
  { id: 'TUGBOAT_STATION', label: 'CAM 08 · Tugboat Station' },
];

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [inMenu, setInMenu] = useState(true);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulation({ portId: 'meridian', mode: 'FREE', shift: 'MORNING' })
  );
  const simRef = useRef<SimulationState>(simState);

  const [viewMode, setViewMode] = useState<ViewMode>('SPLIT');
  const [leftTab, setLeftTab] = useState<LeftDockTab>('ARRIVALS');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('ARRIVAL');
  const [routeEditMode, setRouteEditMode] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('OVERVIEW');
  const [cctvActive, setCctvActive] = useState(false);
  const [cctvStation, setCctvStation] = useState<CctvStationId>('MAIN_ENTRANCE');
  const [cctvNightVision, setCctvNightVision] = useState(false);
  const [cctvFollowShip, setCctvFollowShip] = useState(false);
  const [cctvPtz, setCctvPtz] = useState({ panDeg: 0, tiltDeg: 0, zoomFov: 42 });
  const cctvPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [showWeatherPopover, setShowWeatherPopover] = useState(false);
  const [showSignalsPopover, setShowSignalsPopover] = useState(false);
  const [showEmergencyBar, setShowEmergencyBar] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'INFO' | 'WARN' | 'ALERT' } | null>(null);
  const [pttHeld, setPttHeld] = useState(false);

  const notify = useCallback((text: string, tone: 'INFO' | 'WARN' | 'ALERT' = 'INFO') => {
    setToastMsg({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const commitSim = useCallback((updater: (prev: SimulationState) => SimulationState) => {
    const next = updater(simRef.current);
    simRef.current = next;
    setSimState(next);
  }, []);

  // Main Simulation Loop (10 Hz UI sync + smooth 100ms physics step)
  useEffect(() => {
    if (inMenu) return;
    let last = performance.now();
    const interval = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (simRef.current.simSpeed === 0) return;
      const next = stepSimulation(simRef.current, dt);
      simRef.current = next;
      setSimState(next);
    }, 100);
    return () => clearInterval(interval);
  }, [inMenu]);

  // Auto-save every 45 seconds
  useEffect(() => {
    if (inMenu) return;
    const id = setInterval(() => {
      saveGameToSlot('autosave', 'Automatic Checkpoint', simRef.current);
    }, 45000);
    return () => clearInterval(id);
  }, [inMenu]);

  // Audio feedback for new CPA alerts or emergencies
  const prevCpaCountRef = useRef(0);
  const prevEmgCountRef = useRef(0);
  useEffect(() => {
    if (inMenu) return;
    const activeEmg = simState.emergencies.filter((e) => e.active).length;
    if (activeEmg > prevEmgCountRef.current) {
      maritimeAudio.playAlarm('EMERGENCY');
      setShowEmergencyBar(true);
    }
    prevEmgCountRef.current = activeEmg;

    if (simState.cpaAlerts.length > prevCpaCountRef.current && settings.gameplay.collisionAssistance) {
      maritimeAudio.playAlarm('CPA');
    }
    prevCpaCountRef.current = simState.cpaAlerts.length;
  }, [simState.emergencies, simState.cpaAlerts, inMenu, settings.gameplay.collisionAssistance]);

  // Keyboard Shortcuts (F1-F11, Space, Esc, T)
  useEffect(() => {
    if (inMenu) return;
    const sc = settings.controls.shortcuts;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === (sc.PTT_KEY || 'KeyT')) {
        e.preventDefault();
        setPttHeld(true);
        return;
      }
      if (e.code === 'Space' || e.key === sc.PAUSE_SIM) {
        e.preventDefault();
        commitSim((s) => ({ ...s, simSpeed: s.simSpeed === 0 ? 1 : 0 }));
      } else if (e.key === sc.RADAR_VIEW) {
        e.preventDefault();
        setViewMode('RADAR');
      } else if (e.key === sc.HARBOUR_3D_VIEW) {
        e.preventDefault();
        setViewMode('3D');
      } else if (e.key === sc.SPLIT_VIEW) {
        e.preventDefault();
        setViewMode('SPLIT');
      } else if (e.key === sc.SHIP_INFO || e.key === sc.ARRIVAL_PANEL) {
        e.preventDefault();
        setLeftTab('ARRIVALS');
        setInspectorTab('ARRIVAL');
      } else if (e.key === sc.DEPARTURE_PANEL) {
        e.preventDefault();
        setLeftTab('DEPARTURES');
        setInspectorTab('DEPARTURE');
      } else if (e.key === sc.ROUTE_PANEL) {
        e.preventDefault();
        setInspectorTab('ROUTE');
      } else if (e.key === sc.TUG_PANEL) {
        e.preventDefault();
        setLeftTab('TUGS');
      } else if (e.key === sc.PILOT_PANEL) {
        e.preventDefault();
        setLeftTab('PILOTS');
      } else if (e.key === sc.WEATHER_PANEL) {
        e.preventDefault();
        setShowWeatherPopover((w) => !w);
      } else if (e.key === sc.FULLSCREEN) {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } else if (e.key === 'Escape') {
        setActiveModal(null);
        setShowWeatherPopover(false);
        setShowSignalsPopover(false);
        setRouteEditMode(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === (sc.PTT_KEY || 'KeyT')) {
        setPttHeld(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [inMenu, settings.controls.shortcuts, commitSim]);

  // Start / Continue Game Handlers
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
    setInMenu(false);
    setShowEmergencyBar(opts.mode === 'EMERGENCY');
    maritimeAudio.startAmbience(settings.audio);
  };

  const handleContinueGame = () => {
    const saved = loadLastSave();
    if (saved) {
      simRef.current = saved;
      setSimState(saved);
      setInMenu(false);
      maritimeAudio.startAmbience(settings.audio);
    }
  };

  // ==================== OPERATIONAL ACTION HANDLERS ====================

  const handleSelectShip = useCallback(
    (id: string) => {
      commitSim((s) => ({ ...s, selectedShipId: id }));
    },
    [commitSim]
  );

  const handleAcceptArrival = (vesselId: string) => {
    commitSim((s) => {
      const target = s.vessels.find((v) => v.id === vesselId);
      if (!target) return s;
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory(
              { ...v, arrivalAccepted: true, arrivalRejected: false, navStatus: 'WAITING_AUTH' },
              s.simTimeSec,
              'Arrival request accepted. Waiting for berth, pilot, route lock & entry authorization.'
            )
          : v
      );
      const logbook = addLog(
        s,
        'ARRIVAL',
        `Arrival Accepted: ${target.name}`,
        'Request accepted. Ship holding pending berth assignment, route lock, and entry clearance.'
      );
      return { ...s, vessels, logbook };
    });
    notify('Arrival accepted. Assign berth, pilot, route & authorize entry when ready.', 'INFO');
  };

  const handleHoldArrival = (vesselId: string) => {
    commitSim((s) => executeVesselCommand(s, vesselId, 'HOLD_POSITION').nextState);
    notify('Hold arrival instruction issued.', 'WARN');
  };

  const handleRejectArrival = (vesselId: string) => {
    commitSim((s) => {
      const target = s.vessels.find((v) => v.id === vesselId);
      if (!target) return s;
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory(
              { ...v, arrivalAccepted: false, arrivalRejected: true, entryAuthorized: false, holdingPosition: true, targetSpeed: 0 },
              s.simTimeSec,
              'Arrival request REJECTED by Port Control.'
            )
          : v
      );
      const logbook = addLog(s, 'ARRIVAL', `Arrival Rejected: ${target.name}`, 'Port Control denied harbour entry.', 'WARN');
      return { ...s, vessels, logbook };
    });
    notify('Arrival request rejected.', 'WARN');
  };

  const handleAssignBerth = (vesselId: string, berthId: string) => {
    const s = simRef.current;
    const ship = s.vessels.find((v) => v.id === vesselId);
    const berth = s.berths.find((b) => b.id === berthId);
    if (!ship || !berth) return;
    const compat = isBerthCompatible(berth, ship);
    if (!compat.ok) {
      notify(compat.reason ?? 'Incompatible berth.', 'ALERT');
      return;
    }
    commitSim((prev) => {
      const berths = prev.berths.map((b) => {
        if (b.currentVesselId === vesselId && b.id !== berthId && b.status === 'RESERVED') {
          return { ...b, status: 'AVAILABLE' as const, currentVesselId: null };
        }
        if (b.id === berthId) {
          return { ...b, status: 'RESERVED' as const, currentVesselId: vesselId };
        }
        return b;
      });
      const vessels = prev.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, assignedBerthId: berthId }, prev.simTimeSec, `Allocated berth ${berth.code} (${berth.terminalName}).`)
          : v
      );
      const logbook = addLog(prev, 'BERTH', `Berth Reserved: ${berth.code} → ${ship.name}`, `Max LOA ${berth.maxLength}m, Max Draft ${berth.maxDraft}m.`);
      return { ...prev, berths, vessels, logbook };
    });
    notify(`Assigned berth ${berth.code} to ${ship.name}.`);
  };

  const handleSelectChannel = (vesselId: string, channelId: string) => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, assignedChannelId: channelId }, s.simTimeSec, `Assigned navigation channel ${channelId}.`)
          : v
      );
      const logbook = addLog(s, 'TRAFFIC', `Channel Assigned: ${channelId} → ${ship?.name ?? ''}`, 'Channel assigned to vessel operational plan.');
      return { ...s, vessels, logbook };
    });
  };

  const handleAssignPilot = (vesselId: string, pilotId: string) => {
    commitSim((s) => {
      const pilot = s.pilots.find((p) => p.id === pilotId);
      const ship = s.vessels.find((v) => v.id === vesselId);
      if (!pilot || !ship || pilot.status !== 'AVAILABLE') return s;

      const pilots = s.pilots.map((p) =>
        p.id === pilotId ? { ...p, status: 'DISPATCHED' as const, assignedVesselId: vesselId, locationLabel: `En route to ${ship.name}` } : p
      );
      const pilotBoats = s.pilotBoats.map((pb) =>
        pb.id === pilot.pilotBoatId
          ? { ...pb, assignedPilotId: pilotId, targetVesselId: vesselId, mission: 'GOING_TO_SHIP' as const }
          : pb
      );
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, pilotId }, s.simTimeSec, `Pilot ${pilot.name} dispatched via ${pilot.pilotBoatId}.`)
          : v
      );
      const logbook = addLog(s, 'PILOT', `Pilot Dispatched: ${pilot.name}`, `Boarding ${ship.name} via ${pilot.pilotBoatId}.`);
      return { ...s, pilots, pilotBoats, vessels, logbook };
    });
    notify('Pilot boat launched to board vessel.');
  };

  const handleAssignTug = (vesselId: string, tugId: string) => {
    commitSim((s) => {
      const tug = s.tugboats.find((t) => t.id === tugId);
      const ship = s.vessels.find((v) => v.id === vesselId);
      if (!tug || !ship || tug.status !== 'STANDBY') return s;

      const tugboats = s.tugboats.map((t) =>
        t.id === tugId ? { ...t, status: 'DISPATCHED' as const, operation: 'ESCORT' as const, assignedVesselId: vesselId } : t
      );
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory(
              { ...v, tugboatIds: v.tugboatIds.includes(tugId) ? v.tugboatIds : [...v.tugboatIds, tugId] },
              s.simTimeSec,
              `Tugboat ${tug.name} (${tug.bollardPullTons}t) dispatched.`
            )
          : v
      );
      const logbook = addLog(s, 'TUG', `Tugboat Dispatched: ${tug.name} → ${ship.name}`, `Bollard pull ${tug.bollardPullTons} tons.`);
      return { ...s, tugboats, vessels, logbook };
    });
    notify('Tugboat dispatched to vessel.');
  };

  const handleCreateRoute = (vesselId: string, direction: 'INBOUND' | 'OUTBOUND') => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      if (!ship) return s;
      const built = buildAutoRouteWaypoints(s, ship, direction);
      const metrics = computeRouteMetrics(built.waypoints, 8);
      const route = {
        id: nextId('rt'),
        vesselId,
        destinationLabel: built.destinationLabel,
        channelId: built.channelId,
        waypoints: built.waypoints,
        status: 'DRAFT' as const,
        totalDistanceNm: metrics.totalDistanceNm,
        estimatedMinutes: metrics.estimatedMinutes,
        conflicts: [],
        safetyWarnings: [],
        reservedChannelIds: [built.channelId],
      };
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, route, assignedChannelId: built.channelId, currentWaypointIdx: 0 }, s.simTimeSec, `Created ${direction} route (${route.totalDistanceNm} NM).`)
          : v
      );
      const logbook = addLog(s, 'ROUTE', `Route Created: ${ship.name}`, `${built.destinationLabel} · ${route.totalDistanceNm} NM.`);
      return { ...s, vessels, logbook };
    });
    setInspectorTab('ROUTE');
    notify('Draft navigation route created. Validate and Lock route before entry.');
  };

  const handleAddWaypoint = (x: number, z: number) => {
    const selId = simRef.current.selectedShipId;
    if (!selId) return;
    commitSim((s) => {
      const vessels = s.vessels.map((v) => {
        if (v.id !== selId) return v;
        const baseRoute = v.route ?? {
          id: nextId('rt'),
          vesselId: v.id,
          destinationLabel: 'Custom VTS Route',
          channelId: v.assignedChannelId ?? 'CH-ALPHA',
          waypoints: [],
          status: 'DRAFT' as const,
          totalDistanceNm: 0,
          estimatedMinutes: 0,
          conflicts: [],
          safetyWarnings: [],
          reservedChannelIds: [],
        };
        const wps = [...baseRoute.waypoints, { id: nextId('wp'), x, z, label: `WP${baseRoute.waypoints.length + 1}`, speedLimit: 8 }];
        const metrics = computeRouteMetrics(wps, 8);
        return {
          ...v,
          route: { ...baseRoute, waypoints: wps, status: 'DRAFT' as const, ...metrics },
        };
      });
      return { ...s, vessels };
    });
  };

  const handleMoveWaypoint = (wpId: string, x: number, z: number) => {
    const selId = simRef.current.selectedShipId;
    if (!selId) return;
    commitSim((s) => {
      const vessels = s.vessels.map((v) => {
        if (v.id !== selId || !v.route) return v;
        const wps = v.route.waypoints.map((wp) => (wp.id === wpId ? { ...wp, x, z } : wp));
        const metrics = computeRouteMetrics(wps, 8);
        return { ...v, route: { ...v.route, waypoints: wps, status: 'DRAFT' as const, ...metrics } };
      });
      return { ...s, vessels };
    });
  };

  const handleDeleteWaypoint = (wpId: string) => {
    const selId = simRef.current.selectedShipId;
    if (!selId) return;
    commitSim((s) => {
      const vessels = s.vessels.map((v) => {
        if (v.id !== selId || !v.route) return v;
        const wps = v.route.waypoints.filter((wp) => wp.id !== wpId);
        const metrics = computeRouteMetrics(wps, 8);
        return { ...v, route: { ...v.route, waypoints: wps, status: 'DRAFT' as const, ...metrics } };
      });
      return { ...s, vessels };
    });
  };

  const handleValidateRoute = (vesselId: string) => {
    const s = simRef.current;
    const ship = s.vessels.find((v) => v.id === vesselId);
    if (!ship?.route) {
      notify('Create a route first before validating.', 'WARN');
      return;
    }
    const check = validateRouteAgainstState(s, ship, ship.route);
    commitSim((prev) => {
      const vessels = prev.vessels.map((v) =>
        v.id === vesselId && v.route
          ? {
              ...v,
              route: {
                ...v.route,
                status: check.valid ? ('VALIDATED' as const) : ('DRAFT' as const),
                conflicts: check.conflicts,
                safetyWarnings: check.safetyWarnings,
                reservedChannelIds: check.reservedChannelIds,
              },
            }
          : v
      );
      return { ...prev, vessels };
    });
    if (check.valid) notify('Route validated cleanly — ready for Approval & Locking.');
    else notify(`Route validation failed: ${check.conflicts[0]}`, 'ALERT');
  };

  const handleApproveRoute = (vesselId: string) => {
    commitSim((s) => {
      const vessels = s.vessels.map((v) =>
        v.id === vesselId && v.route && (v.route.status === 'VALIDATED' || v.route.conflicts.length === 0)
          ? { ...v, route: { ...v.route, status: 'APPROVED' as const } }
          : v
      );
      return { ...s, vessels };
    });
    notify('Route approved. Lock route to reserve navigation channel.');
  };

  const handleLockRoute = (vesselId: string) => {
    const s = simRef.current;
    const ship = s.vessels.find((v) => v.id === vesselId);
    if (!ship?.route) {
      notify('Create and validate a route first.', 'WARN');
      return;
    }
    const check = validateRouteAgainstState(s, ship, ship.route);
    if (!check.valid) {
      notify(`Cannot lock route: ${check.conflicts[0]}`, 'ALERT');
      return;
    }
    commitSim((prev) => {
      const channels = prev.channels.map((c) =>
        check.reservedChannelIds.includes(c.id) ? { ...c, lockedByRouteId: ship.route!.id } : c
      );
      const vessels = prev.vessels.map((v) =>
        v.id === vesselId && v.route
          ? appendVesselHistory(
              {
                ...v,
                route: {
                  ...v.route,
                  status: 'LOCKED' as const,
                  conflicts: [],
                  safetyWarnings: check.safetyWarnings,
                  reservedChannelIds: check.reservedChannelIds,
                },
              },
              prev.simTimeSec,
              `Navigation route LOCKED (${v.route.channelId ?? 'Custom'}).`
            )
          : v
      );
      const logbook = addLog(prev, 'ROUTE', `Route Locked: ${ship.name}`, `Reserved resources: ${check.reservedChannelIds.join(', ')}.`);
      return { ...prev, channels, vessels, logbook };
    });
    setRouteEditMode(false);
    notify('Route LOCKED and channel resources reserved.');
  };

  const handleUnlockRoute = (vesselId: string) => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      const routeId = ship?.route?.id;
      const channels = s.channels.map((c) => (c.lockedByRouteId === routeId ? { ...c, lockedByRouteId: null } : c));
      const vessels = s.vessels.map((v) =>
        v.id === vesselId && v.route
          ? appendVesselHistory(
              { ...v, followingRoute: false, route: { ...v.route, status: 'DRAFT' as const } },
              s.simTimeSec,
              'Navigation route UNLOCKED.'
            )
          : v
      );
      const logbook = addLog(s, 'ROUTE', `Route Unlocked: ${ship?.name ?? ''}`, 'Channel reservation released.');
      return { ...s, channels, vessels, logbook };
    });
    notify('Route unlocked and channel released.', 'WARN');
  };

  const handleCancelRoute = (vesselId: string) => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      const routeId = ship?.route?.id;
      const channels = s.channels.map((c) => (c.lockedByRouteId === routeId ? { ...c, lockedByRouteId: null } : c));
      const vessels = s.vessels.map((v) =>
        v.id === vesselId ? { ...v, followingRoute: false, route: null, currentWaypointIdx: 0 } : v
      );
      return { ...s, channels, vessels };
    });
    notify('Route cancelled.');
  };

  const handleAuthorizeEntry = (vesselId: string) => {
    const s = simRef.current;
    const ship = s.vessels.find((v) => v.id === vesselId);
    if (!ship) return;
    if (!ship.arrivalAccepted) {
      notify('Accept arrival request before authorizing entry.', 'WARN');
      return;
    }
    if (!ship.assignedBerthId) {
      notify('Assign an available compatible berth before authorizing entry.', 'WARN');
      return;
    }
    if (!ship.route || ship.route.status !== 'LOCKED') {
      notify('Create, validate, and LOCK the inbound route first.', 'WARN');
      return;
    }
    const ch = s.channels.find((c) => c.id === (ship.route?.channelId ?? ship.assignedChannelId));
    if (ch && ch.status === 'CLOSED') {
      notify(`Cannot authorize entry: ${ch.name} is CLOSED.`, 'ALERT');
      return;
    }

    commitSim((prev) => {
      const vessels = prev.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory(
              {
                ...v,
                entryAuthorized: true,
                holdingPosition: false,
                followingRoute: true,
                navStatus: 'ENTERING',
                targetSpeed: 7,
              },
              prev.simTimeSec,
              `AUTHORIZED TO ENTER HARBOUR via ${ch?.name ?? 'assigned channel'} to ${v.assignedBerthId}.`
            )
          : v
      );
      const radioHistory = addRadioMsg(prev, {
        channel: 12,
        sender: prev.vtsCallSign,
        recipient: ship.name,
        text: `${ship.name}, ${prev.vtsCallSign}. Entry authorized via ${ch?.name ?? 'Channel Alpha'} to berth ${ship.assignedBerthId}. Proceed on locked route.`,
        direction: 'TX',
      });
      const logbook = addLog(prev, 'ARRIVAL', `Entry Authorized: ${ship.name}`, `Proceeding inbound on locked route to ${ship.assignedBerthId}.`);
      return { ...prev, vessels, radioHistory, logbook };
    });
    maritimeAudio.playShipHorn();
    notify(`${ship.name} authorized to enter harbour!`);
  };

  // Departure Controls
  const handleRequestDeparture = (vesselId: string) => {
    commitSim((s) => ({
      ...s,
      vessels: s.vessels.map((v) =>
        v.id === vesselId ? { ...v, departureRequested: true, navStatus: 'READY_DEPART' } : v
      ),
    }));
  };

  const handleApproveDeparture = (vesselId: string) => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      const vessels = s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, departureApproved: true }, s.simTimeSec, 'Departure request approved. Ready for berth clearance & exit route lock.')
          : v
      );
      const logbook = addLog(s, 'DEPARTURE', `Departure Approved: ${ship?.name ?? ''}`, 'Awaiting exit route lock and final departure authorization.');
      return { ...s, vessels, logbook };
    });
    notify('Departure approved. Build/Lock exit route & Clear Berth, then Authorize Departure.');
  };

  const handleHoldDeparture = (vesselId: string) => {
    commitSim((s) => ({
      ...s,
      vessels: s.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory({ ...v, departureApproved: false, departureAuthorized: false, holdingPosition: true }, s.simTimeSec, 'Departure held at berth by Port Control.')
          : v
      ),
    }));
    notify('Departure held at berth.', 'WARN');
  };

  const handleClearBerth = (vesselId: string) => {
    commitSim((s) => {
      const ship = s.vessels.find((v) => v.id === vesselId);
      if (!ship?.assignedBerthId) return s;
      const berths = s.berths.map((b) =>
        b.id === ship.assignedBerthId ? { ...b, status: 'AVAILABLE' as const, currentVesselId: null, expectedAvailableTime: 'NOW' } : b
      );
      const logbook = addLog(s, 'BERTH', `Berth Cleared: ${ship.assignedBerthId}`, `${ship.name} unmoored / cleared for departure.`);
      return { ...s, berths, logbook };
    });
    notify('Berth cleared and marked AVAILABLE.');
  };

  const handleAuthorizeDeparture = (vesselId: string) => {
    const s = simRef.current;
    const ship = s.vessels.find((v) => v.id === vesselId);
    if (!ship) return;
    if (!ship.departureApproved) {
      notify('Approve departure before authorizing.', 'WARN');
      return;
    }
    if (!ship.route || ship.route.status !== 'LOCKED') {
      notify('Build and LOCK exit route via Channel Bravo first.', 'WARN');
      return;
    }
    const ch = s.channels.find((c) => c.id === (ship.route?.channelId ?? 'CH-BRAVO'));
    if (ch && ch.status === 'CLOSED') {
      notify(`Cannot depart: ${ch.name} is CLOSED.`, 'ALERT');
      return;
    }

    commitSim((prev) => {
      const berths = prev.berths.map((b) =>
        b.id === ship.assignedBerthId ? { ...b, status: 'AVAILABLE' as const, currentVesselId: null, expectedAvailableTime: 'NOW' } : b
      );
      const vessels = prev.vessels.map((v) =>
        v.id === vesselId
          ? appendVesselHistory(
              {
                ...v,
                departureAuthorized: true,
                holdingPosition: false,
                followingRoute: true,
                navStatus: 'DEPARTING',
                targetSpeed: 6,
                currentWaypointIdx: 0,
              },
              prev.simTimeSec,
              `DEPARTURE AUTHORIZED via ${ch?.name ?? 'Channel Bravo'}.`
            )
          : v
      );
      const radioHistory = addRadioMsg(prev, {
        channel: 12,
        sender: prev.vtsCallSign,
        recipient: ship.name,
        text: `${ship.name}, ${prev.vtsCallSign}. Cleared for departure via ${ch?.name ?? 'Channel Bravo'}. Proceed outbound on locked route.`,
        direction: 'TX',
      });
      const logbook = addLog(prev, 'DEPARTURE', `Departure Authorized: ${ship.name}`, 'Vessel proceeding outbound.');
      return { ...prev, berths, vessels, radioHistory, logbook };
    });
    maritimeAudio.playShipHorn();
    notify(`${ship.name} authorized for departure!`);
  };

  const handleCancelDeparture = (vesselId: string) => {
    commitSim((s) => ({
      ...s,
      vessels: s.vessels.map((v) =>
        v.id === vesselId ? { ...v, departureRequested: false, departureApproved: false, departureAuthorized: false } : v
      ),
    }));
    notify('Departure cancelled.', 'WARN');
  };

  // Pilot & Tugboat Dedicated Controls
  const handleConfirmBoarding = (pilotId: string) => {
    commitSim((s) => {
      const pil = s.pilots.find((p) => p.id === pilotId);
      if (!pil?.assignedVesselId) return s;
      const pilots = s.pilots.map((p) => (p.id === pilotId ? { ...p, status: 'ONBOARD' as const } : p));
      const vessels = s.vessels.map((v) =>
        v.id === pil.assignedVesselId ? { ...v, pilotBoarded: true } : v
      );
      return { ...s, pilots, vessels };
    });
  };

  const handleReleasePilot = (pilotId: string) => {
    commitSim((s) => {
      const pil = s.pilots.find((p) => p.id === pilotId);
      const pilots = s.pilots.map((p) =>
        p.id === pilotId ? { ...p, status: 'AVAILABLE' as const, assignedVesselId: null, locationLabel: 'Pilot Station' } : p
      );
      const vessels = s.vessels.map((v) =>
        v.id === pil?.assignedVesselId ? { ...v, pilotId: null, pilotBoarded: false } : v
      );
      return { ...s, pilots, vessels };
    });
  };

  const handleTugAction = (tugId: string, action: 'ASSIST' | 'STOP' | 'RELEASE') => {
    commitSim((s) => {
      const tug = s.tugboats.find((t) => t.id === tugId);
      if (!tug) return s;
      if (action === 'ASSIST') {
        return {
          ...s,
          tugboats: s.tugboats.map((t) => (t.id === tugId ? { ...t, status: 'ASSISTING', operation: 'BOW_PUSH' } : t)),
        };
      }
      if (action === 'STOP') {
        return {
          ...s,
          tugboats: s.tugboats.map((t) => (t.id === tugId ? { ...t, operation: 'NONE' } : t)),
        };
      }
      return {
        ...s,
        tugboats: s.tugboats.map((t) =>
          t.id === tugId ? { ...t, status: 'RETURNING', operation: 'NONE', assignedVesselId: null } : t
        ),
        vessels: s.vessels.map((v) =>
          v.id === tug.assignedVesselId ? { ...v, tugboatIds: v.tugboatIds.filter((id) => id !== tugId) } : v
        ),
      };
    });
  };

  // Emergency Controls
  const handleEmergencyAction = (
    action: 'GENERAL_ALARM' | 'STOP_ALL' | 'RESUME_ALL' | 'DISPATCH_RESCUE' | 'DISPATCH_FIRE' | 'NOTIFY_SERVICES'
  ) => {
    commitSim((s) => {
      const activeEmg = s.emergencies.find((e) => e.active);
      if (action === 'GENERAL_ALARM') {
        const nextAlarm = !s.generalAlarmActive;
        if (nextAlarm) maritimeAudio.playAlarm('EMERGENCY');
        return {
          ...s,
          generalAlarmActive: nextAlarm,
          logbook: addLog(s, 'EMERGENCY', nextAlarm ? 'GENERAL PORT ALARM SOUNDED' : 'General Alarm Silenced', 'Control tower alarm status toggled.', 'ALERT'),
        };
      }
      if (action === 'STOP_ALL') {
        return {
          ...s,
          allTrafficStopped: true,
          logbook: addLog(s, 'EMERGENCY', 'ALL HARBOUR TRAFFIC STOPPED', 'Port Control ordered immediate suspension of vessel movements.', 'ALERT'),
        };
      }
      if (action === 'RESUME_ALL') {
        return {
          ...s,
          allTrafficStopped: false,
          logbook: addLog(s, 'TRAFFIC', 'Harbour Traffic Resumed', 'Port Control lifted traffic suspension.'),
        };
      }
      if (action === 'DISPATCH_RESCUE' && activeEmg) {
        const serviceBoats = s.serviceBoats.map((sb) =>
          sb.kind === 'RESCUE' ? { ...sb, status: 'DISPATCHED' as const, targetEmergencyId: activeEmg.id } : sb
        );
        const emergencies = s.emergencies.map((e) => (e.id === activeEmg.id ? { ...e, rescueDispatched: true } : e));
        return {
          ...s,
          serviceBoats,
          emergencies,
          logbook: addLog(s, 'EMERGENCY', 'Rescue Boat Dispatched', `Lifeboat Guardian proceeding to ${activeEmg.title}.`, 'WARN'),
        };
      }
      if (action === 'DISPATCH_FIRE' && activeEmg) {
        const serviceBoats = s.serviceBoats.map((sb) =>
          sb.kind === 'FIRE' ? { ...sb, status: 'DISPATCHED' as const, targetEmergencyId: activeEmg.id } : sb
        );
        const emergencies = s.emergencies.map((e) => (e.id === activeEmg.id ? { ...e, fireDispatched: true } : e));
        return {
          ...s,
          serviceBoats,
          emergencies,
          logbook: addLog(s, 'EMERGENCY', 'Fireboat Dispatched', `Fireboat Poseidon proceeding to ${activeEmg.title}.`, 'WARN'),
        };
      }
      if (action === 'NOTIFY_SERVICES' && activeEmg) {
        const emergencies = s.emergencies.map((e) => (e.id === activeEmg.id ? { ...e, servicesNotified: true } : e));
        return {
          ...s,
          emergencies,
          logbook: addLog(s, 'EMERGENCY', 'Shore Emergency Services Notified', 'Coast Guard, Port Fire Brigade & Medical Ambulance alerted.'),
        };
      }
      return s;
    });
  };

  // Real VHF Voice / Gemini AI Communication Handler
  const handleVhfTransmit = async (transcript: string, channel: number) => {
    const s = simRef.current;
    const selectedShip = s.vessels.find((v) => v.id === s.selectedShipId);

    commitSim((prev) => ({
      ...prev,
      radioHistory: addRadioMsg(prev, {
        channel,
        sender: prev.vtsCallSign,
        recipient: selectedShip ? selectedShip.name : 'All Stations',
        text: transcript,
        direction: 'TX',
      }),
      logbook: addLog(prev, 'RADIO', `VHF TX (CH ${channel})`, transcript),
    }));

    // Build compact simulation truth snapshot for Gemini AI
    const snapshot = {
      portName: s.portName,
      simTimeStr: formatSimTime(s.simTimeSec),
      weather: s.weather,
      channels: s.channels.map((c) => ({ id: c.id, name: c.name, status: c.status })),
      ships: s.vessels
        .filter((v) => v.navStatus !== 'DEPARTED')
        .map((v) => ({
          id: v.id,
          name: v.name,
          callSign: v.callSign,
          type: v.type,
          speed: Number(v.speed.toFixed(1)),
          targetSpeed: v.targetSpeed,
          heading: Math.round(v.heading),
          navStatus: v.navStatus,
          arrivalAccepted: v.arrivalAccepted,
          entryAuthorized: v.entryAuthorized,
          departureRequested: v.departureRequested,
          departureApproved: v.departureApproved,
          departureAuthorized: v.departureAuthorized,
          assignedBerthId: v.assignedBerthId,
          assignedChannelId: v.assignedChannelId,
          pilotStatus: v.pilotBoarded ? 'ONBOARD' : v.pilotId ? 'ASSIGNED' : 'NONE',
          tugCount: v.tugboatIds.length,
          routeStatus: v.route?.status ?? 'NONE',
          emergency: v.emergency,
        })),
      berths: s.berths.map((b) => ({ id: b.id, code: b.code, status: b.status, currentVesselId: b.currentVesselId })),
    };

    let aiResult: {
      targetShipId: string;
      senderName: string;
      replyText: string;
      command: string;
      numericValue: number;
      proceduralRefusal: boolean;
    } | null = null;

    try {
      const resp = await fetch('/api/vhf/communicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          channel,
          selectedShipId: s.selectedShipId,
          simulationSnapshot: snapshot,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.ok && data.result) {
          aiResult = data.result;
        }
      }
    } catch {
      // Fall back to deterministic maritime VHF parser
    }

    if (!aiResult) {
      aiResult = parseLocalVhfInstruction(simRef.current, transcript, channel, s.selectedShipId);
    }

    const res = aiResult;
    const shipObj = simRef.current.vessels.find((v) => v.id === res.targetShipId);

    if (res.targetShipId && res.command && res.command !== 'NONE' && !res.proceduralRefusal) {
      commitSim((prev) => executeVesselCommand(prev, res.targetShipId, res.command, res.numericValue).nextState);
    }

    commitSim((prev) => ({
      ...prev,
      radioHistory: addRadioMsg(prev, {
        channel,
        sender: res.senderName || shipObj?.name || 'Vessel',
        recipient: prev.vtsCallSign,
        text: res.replyText,
        direction: 'RX',
      }),
      logbook: addLog(prev, 'RADIO', `VHF RX (CH ${channel}) — ${res.senderName}`, res.replyText),
    }));

    maritimeAudio.speakVhfResponse(res.replyText, {
      pitch: shipObj?.voicePitch ?? 0.95,
      rate: shipObj?.voiceRate ?? 1.0,
      volume: settings.audio.masterVolume * settings.radio.speechVolume,
      enabled: settings.radio.ttsEnabled,
    });
  };

  if (inMenu) {
    return (
      <>
        <MainMenu
          settings={settings}
          onStartNewGame={handleStartNewGame}
          onContinueGame={handleContinueGame}
          onOpenSettings={() => setActiveModal('SETTINGS')}
          onOpenScenarioEditor={() => {
            const fresh = createInitialSimulation({ portId: 'meridian', mode: 'SCENARIO_EDITOR' });
            simRef.current = fresh;
            setSimState(fresh);
            setActiveModal('SCENARIO');
          }}
          onOpenCredits={() => setActiveModal('CREDITS')}
          onExitInfo={() => notify('Session remains open in browser tab. Close tab or select a mode to begin.', 'INFO')}
        />
        {activeModal === 'SETTINGS' && (
          <SettingsModal
            settings={settings}
            onUpdateSettings={(next) => {
              setSettings(next);
              saveSettings(next);
              maritimeAudio.updateSettings(next.audio);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'SCENARIO' && (
          <ScenarioEditorModal
            sim={simState}
            onApplyScenario={(updated) => {
              simRef.current = updated;
              setSimState(updated);
              setInMenu(false);
              setActiveModal(null);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}
        {activeModal === 'CREDITS' && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-[#091224] border border-slate-700 rounded p-6 text-xs space-y-3">
              <h2 className="text-base font-bold text-white">PORT CONTROL SIMULATOR</h2>
              <p className="text-slate-300">
                Built as a full-featured maritime Vessel Traffic Service (VTS) command simulation featuring synchronized 2D ARPA Radar, Three.js 3D Harbour visualization, route locking, pilot & tugboat operations, and live voice VHF communications.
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

  const selectedVessel = simState.vessels.find((v) => v.id === simState.selectedShipId) ?? null;
  const activeEmergencies = simState.emergencies.filter((e) => e.active);
  const arrivalsList = simState.vessels.filter(
    (v) => v.navStatus === 'APPROACHING' || v.navStatus === 'WAITING_AUTH' || v.navStatus === 'HOLDING' || v.navStatus === 'ANCHORED' || v.navStatus === 'ENTERING' || v.navStatus === 'BERTHING'
  );
  const departuresList = simState.vessels.filter(
    (v) => v.navStatus === 'CARGO_OPS' || v.navStatus === 'BERTHED' || v.navStatus === 'READY_DEPART' || v.navStatus === 'DEPARTING'
  );

  // Training Checklist Progress
  const trainingChecks = [
    { label: 'Accept arrival for MV Ocean Star', done: simState.vessels.some((v) => v.arrivalAccepted) },
    { label: 'Assign compatible Berth (CT-01 / CT-03)', done: simState.vessels.some((v) => v.id === 'v-ocean-star' && Boolean(v.assignedBerthId)) },
    { label: 'Assign Harbour Pilot & Launch Pilot Boat', done: simState.vessels.some((v) => v.id === 'v-ocean-star' && Boolean(v.pilotId)) },
    { label: 'Create, Validate & Lock Inbound Route', done: simState.vessels.some((v) => v.id === 'v-ocean-star' && v.route?.status === 'LOCKED') },
    { label: 'Authorize Harbour Entry & Monitor 3D/Radar', done: simState.vessels.some((v) => v.id === 'v-ocean-star' && v.entryAuthorized) },
    { label: 'Transmit a VHF Radio Order', done: simState.radioHistory.some((r) => r.direction === 'TX') },
  ];

  return (
    <div className="w-full h-full flex flex-col bg-[#060B16] text-slate-100 overflow-hidden select-none">
      {/* ==================== TOP BAR ==================== */}
      <header className="h-12 shrink-0 bg-[#0A1324] border-b border-slate-800 px-3 flex items-center justify-between gap-3 text-xs">
        {/* Zone 1: Port & Shift Clock */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="font-display text-base font-bold tracking-wide text-white whitespace-nowrap">
            {simState.portName}
          </div>
          <span className="text-slate-600">|</span>
          <div className="font-mono-tabular flex items-center gap-2 text-sky-300 font-semibold">
            <span>DAY {simState.dayNumber}</span>
            <span>{formatSimTime(simState.simTimeSec)}</span>
            <span className="text-slate-400 font-normal">
              ({simState.shift} · {simState.timeOfDayHours >= 6 && simState.timeOfDayHours < 19 ? 'DAY' : 'NIGHT'})
            </span>
          </div>

          {/* Sim Speed Controls */}
          <div className="flex items-center bg-[#060D1B] border border-slate-800 rounded p-0.5">
            {([0, 1, 2, 4] as SimSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => commitSim((s) => ({ ...s, simSpeed: spd }))}
                title={spd === 0 ? 'Pause Simulation (Space)' : `Simulation Speed ${spd}X`}
                className={`px-2 py-1 rounded text-[11px] font-mono-tabular font-semibold transition-colors ${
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
        </div>

        {/* Zone 2: Weather, Signals, Emergency & View Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowWeatherPopover((w) => !w)}
              title="Weather & Sea Conditions (F10)"
              className="flex items-center gap-2 px-2.5 py-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded font-mono-tabular text-[11px]"
            >
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
              <span>{simState.weather.condition.replace(/_/g, ' ')}</span>
              <span className="text-slate-500">·</span>
              <span>{simState.weather.windSpeedKnots}kt</span>
              <span className="text-slate-500">·</span>
              <span>VIS {simState.weather.visibilityNm}NM</span>
            </button>
            {showWeatherPopover && (
              <div className="absolute right-0 mt-1.5 w-72 bg-[#0B1528] border border-slate-700 rounded shadow-2xl p-3 z-40 space-y-2">
                <div className="font-semibold text-white">Weather & Sea State Telemetry</div>
                <div className="grid grid-cols-2 gap-1.5 font-mono-tabular text-[11px] bg-[#060D1B] p-2 rounded border border-slate-800">
                  <div>Wind: {simState.weather.windSpeedKnots}kt @ {simState.weather.windDirDeg}°</div>
                  <div>Vis: {simState.weather.visibilityNm} NM</div>
                  <div>Tide: +{simState.weather.tideMeters}m ({simState.weather.tideTrend})</div>
                  <div>Current: {simState.weather.currentSpeedKnots}kt · Sea {simState.weather.seaState}</div>
                </div>
                <div className="text-[11px] text-slate-400">Override Weather Condition:</div>
                <div className="grid grid-cols-2 gap-1">
                  {(['CLEAR', 'RAIN', 'HEAVY_RAIN', 'FOG', 'STRONG_WINDS', 'THUNDERSTORM'] as WeatherCondition[]).map((wc) => (
                    <button
                      key={wc}
                      type="button"
                      onClick={() => commitSim((s) => setWeatherCondition(s, wc))}
                      className={`px-2 py-1 rounded text-[10px] font-medium border ${
                        simState.weather.condition === wc
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-[#060D1B] border-slate-800 text-slate-300'
                      }`}
                    >
                      {wc.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSignalsPopover((s) => !s)}
              title="Manage IALA Port Signals & Channel Access"
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-[11px] font-medium"
            >
              <Signal className="w-3.5 h-3.5 text-emerald-400" />
              <span>SIGNALS</span>
            </button>
            {showSignalsPopover && (
              <div className="absolute right-0 mt-1.5 w-96 bg-[#0B1528] border border-slate-700 rounded shadow-2xl p-3 z-40 space-y-2.5">
                <div className="font-semibold text-white">IALA Port Traffic Signals & Channels</div>
                {simState.channels.map((ch) => (
                  <div key={ch.id} className="p-2 bg-[#060D1B] border border-slate-800 rounded space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200">{ch.name}</span>
                      <span
                        className={`font-mono-tabular text-[10px] font-bold ${
                          ch.status === 'OPEN'
                            ? 'text-emerald-400'
                            : ch.status === 'RESTRICTED'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {ch.status} · {ch.signalState.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => commitSim((s) => setChannelSignalAndStatus(s, ch.id, 'OPEN', 'PROCEED_CLEAR'))}
                        className="py-1 px-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 rounded text-[10px] text-emerald-200"
                      >
                        OPEN CHANNEL
                      </button>
                      <button
                        type="button"
                        onClick={() => commitSim((s) => setChannelSignalAndStatus(s, ch.id, 'RESTRICTED', 'ONE_WAY_RESTRICTION'))}
                        className="py-1 px-1.5 bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 rounded text-[10px] text-amber-200"
                      >
                        RESTRICT
                      </button>
                      <button
                        type="button"
                        onClick={() => commitSim((s) => setChannelSignalAndStatus(s, ch.id, 'CLOSED', 'PROHIBITED'))}
                        className="py-1 px-1.5 bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 rounded text-[10px] text-red-200"
                      >
                        CLOSE CHANNEL
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowEmergencyBar((e) => !e)}
            title="Toggle Emergency Command Bar"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-semibold ${
              activeEmergencies.length > 0 || simState.generalAlarmActive
                ? 'bg-red-600 border-red-400 text-white'
                : 'bg-[#060D1B] hover:bg-[#101E38] border-slate-800 text-slate-300'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>EMERGENCIES ({activeEmergencies.length})</span>
          </button>

          {/* View Switcher */}
          <div className="flex items-center bg-[#060D1B] border border-slate-700 rounded p-0.5">
            {(
              [
                ['RADAR', 'RADAR VIEW'],
                ['3D', '3D HARBOUR VIEW'],
                ['SPLIT', 'SPLIT VIEW'],
              ] as Array<[ViewMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  viewMode === m ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Zone 3: Operational Tools & System Modals */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModal('TRAFFIC')}
            title="Traffic Management Dashboard"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <LayoutDashboard className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('LOGBOOK')}
            title="Operational Logbook"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('SAVELOAD')}
            title="Save / Load Watch"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <Save className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('REPORT')}
            title="Shift Performance Report"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <FileText className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('SETTINGS')}
            title="Simulator Settings"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <SettingsIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
              else document.exitFullscreen().catch(() => {});
            }}
            title="Toggle Fullscreen (F11)"
            className="p-1.5 bg-[#060D1B] hover:bg-[#101E38] border border-slate-800 rounded text-slate-200"
          >
            <Maximize className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setInMenu(true)}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-semibold text-slate-200"
          >
            MENU
          </button>
        </div>
      </header>

      {/* Emergency Command Drawer (if active or toggled) */}
      {showEmergencyBar && (
        <div className="shrink-0 bg-red-950/75 border-b border-red-500/50 px-4 py-2 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            <span className="font-bold text-red-200">
              {activeEmergencies.length > 0 ? activeEmergencies[0].title : 'EMERGENCY RESPONSE STANDBY'}
            </span>
            {activeEmergencies.length > 0 && (
              <span className="text-red-300 text-[11px]">{activeEmergencies[0].description}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleEmergencyAction('GENERAL_ALARM')}
              className={`px-2.5 py-1 rounded font-semibold text-[11px] ${
                simState.generalAlarmActive ? 'bg-red-600 text-white' : 'bg-red-900/60 border border-red-500/50 text-red-100'
              }`}
            >
              GENERAL ALARM
            </button>
            <button
              type="button"
              onClick={() => handleEmergencyAction(simState.allTrafficStopped ? 'RESUME_ALL' : 'STOP_ALL')}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-semibold text-[11px]"
            >
              {simState.allTrafficStopped ? 'REOPEN TRAFFIC' : 'STOP HARBOUR TRAFFIC'}
            </button>
            <button
              type="button"
              onClick={() => handleEmergencyAction('DISPATCH_RESCUE')}
              className="px-2.5 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded font-semibold text-[11px]"
            >
              DISPATCH RESCUE BOAT
            </button>
            <button
              type="button"
              onClick={() => handleEmergencyAction('DISPATCH_FIRE')}
              className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white rounded font-semibold text-[11px]"
            >
              DISPATCH FIRE BOAT
            </button>
            <button
              type="button"
              onClick={() => handleEmergencyAction('NOTIFY_SERVICES')}
              className="px-2.5 py-1 bg-[#14233F] hover:bg-[#1E335C] border border-slate-600 text-white rounded font-semibold text-[11px]"
            >
              NOTIFY SERVICES
            </button>
          </div>
        </div>
      )}

      {/* ==================== MAIN WORKSPACE (LEFT + CENTER + RIGHT) ==================== */}
      <div className="flex-1 min-h-0 flex">
        {/* LEFT DOCK: Operational Queues */}
        <aside className="w-[295px] shrink-0 bg-[#091224] border-r border-slate-800 flex flex-col text-xs overflow-hidden">
          <div className="grid grid-cols-5 border-b border-slate-800 bg-[#070E1D] text-[10px]">
            {(
              [
                ['ARRIVALS', `Arr (${arrivalsList.length})`],
                ['DEPARTURES', `Dep (${departuresList.length})`],
                ['PILOTS', 'Pilots'],
                ['TUGS', 'Tugs'],
                ['BERTHS', 'Berths'],
              ] as Array<[LeftDockTab, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setLeftTab(t)}
                className={`py-2 font-semibold border-b-2 transition-colors ${
                  leftTab === t
                    ? 'border-sky-400 text-sky-300 bg-[#0E1B33]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {leftTab === 'ARRIVALS' &&
              arrivalsList.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    handleSelectShip(v.id);
                    setInspectorTab('ARRIVAL');
                  }}
                  className={`w-full text-left p-2.5 rounded border transition-colors ${
                    v.id === simState.selectedShipId
                      ? 'bg-[#122645] border-sky-400'
                      : 'bg-[#060D1B] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{v.name}</span>
                    <span className="font-mono-tabular text-[10px] text-amber-300">{v.navStatus}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                    {v.type.replace(/_/g, ' ')} · {v.length}m · {v.draft}m · {v.speed.toFixed(1)}kt
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 flex justify-between">
                    <span>Berth: {v.assignedBerthId ?? 'Unassigned'}</span>
                    <span>Route: {v.route?.status ?? 'NONE'}</span>
                  </div>
                </button>
              ))}

            {leftTab === 'DEPARTURES' &&
              departuresList.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    handleSelectShip(v.id);
                    setInspectorTab('DEPARTURE');
                  }}
                  className={`w-full text-left p-2.5 rounded border transition-colors ${
                    v.id === simState.selectedShipId
                      ? 'bg-[#122645] border-sky-400'
                      : 'bg-[#060D1B] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{v.name}</span>
                    <span className="font-mono-tabular text-[10px] text-sky-300">{v.navStatus}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                    Berth {v.assignedBerthId ?? '--'} · Cargo {Math.round(v.cargoProgress)}%
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {v.departureRequested ? 'Departure Requested' : 'Cargo Ops Active'}
                  </div>
                </button>
              ))}

            {leftTab === 'PILOTS' && (
              <div className="space-y-2">
                {simState.pilots.map((p) => {
                  const ship = simState.vessels.find((v) => v.id === p.assignedVesselId);
                  return (
                    <div key={p.id} className="p-2.5 bg-[#060D1B] border border-slate-800 rounded space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{p.name}</span>
                        <span className="font-mono-tabular text-[10px] text-sky-300">{p.status}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">{p.licenseGrade} · {p.locationLabel}</div>
                      {ship && <div className="text-[11px] text-emerald-300">Vessel: {ship.name}</div>}
                      <div className="flex gap-1 pt-1">
                        {p.status === 'AVAILABLE' && selectedVessel && (
                          <button
                            type="button"
                            onClick={() => handleAssignPilot(selectedVessel.id, p.id)}
                            className="flex-1 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-[10px] font-semibold"
                          >
                            DISPATCH TO {selectedVessel.callSign}
                          </button>
                        )}
                        {p.status === 'DISPATCHED' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmBoarding(p.id)}
                            className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-semibold"
                          >
                            CONFIRM BOARDING
                          </button>
                        )}
                        {p.status === 'ONBOARD' && (
                          <button
                            type="button"
                            onClick={() => handleReleasePilot(p.id)}
                            className="flex-1 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-semibold"
                          >
                            DISEMBARK / RELEASE
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === 'TUGS' && (
              <div className="space-y-2">
                {simState.tugboats.map((t) => {
                  const ship = simState.vessels.find((v) => v.id === t.assignedVesselId);
                  return (
                    <div key={t.id} className="p-2.5 bg-[#060D1B] border border-slate-800 rounded space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{t.name}</span>
                        <span className="font-mono-tabular text-[10px] text-amber-300">{t.status}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular">
                        {t.bollardPullTons}t BP · Op: {t.operation}
                      </div>
                      {ship && <div className="text-[11px] text-sky-300">Assisting: {ship.name}</div>}
                      <div className="flex gap-1 pt-1">
                        {t.status === 'STANDBY' && selectedVessel && (
                          <button
                            type="button"
                            onClick={() => handleAssignTug(selectedVessel.id, t.id)}
                            className="flex-1 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-[10px] font-semibold"
                          >
                            DISPATCH TO {selectedVessel.callSign}
                          </button>
                        )}
                        {t.status === 'DISPATCHED' && (
                          <button
                            type="button"
                            onClick={() => handleTugAction(t.id, 'ASSIST')}
                            className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-semibold"
                          >
                            START ASSIST
                          </button>
                        )}
                        {t.status === 'ASSISTING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleTugAction(t.id, 'STOP')}
                              className="flex-1 py-1 bg-slate-700 text-white rounded text-[10px] font-semibold"
                            >
                              STOP ASSIST
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTugAction(t.id, 'RELEASE')}
                              className="flex-1 py-1 bg-red-600/30 border border-red-500/40 text-red-200 rounded text-[10px] font-semibold"
                            >
                              RELEASE
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === 'BERTHS' && (
              <div className="space-y-1.5">
                {simState.berths.map((b) => {
                  const occ = simState.vessels.find((v) => v.id === b.currentVesselId);
                  return (
                    <div key={b.id} className="p-2 bg-[#060D1B] border border-slate-800 rounded space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tabular font-bold text-white">{b.code}</span>
                        <span
                          className={`font-mono-tabular text-[10px] font-semibold ${
                            b.status === 'AVAILABLE'
                              ? 'text-emerald-400'
                              : b.status === 'OCCUPIED'
                              ? 'text-sky-400'
                              : b.status === 'RESERVED'
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {b.terminalType} · Max {b.maxLength}m / {b.maxDraft}m
                      </div>
                      {occ && <div className="text-[11px] text-sky-300">Vessel: {occ.name}</div>}
                      {b.status === 'AVAILABLE' && selectedVessel && (
                        <button
                          type="button"
                          onClick={() => handleAssignBerth(selectedVessel.id, b.id)}
                          className="w-full py-1 bg-[#142646] hover:bg-[#1B3460] border border-slate-700 rounded text-[10px] text-sky-200 font-semibold"
                        >
                          ALLOCATE TO {selectedVessel.callSign}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER STAGE: Synchronized 2D Radar + 3D Harbour + CCTV */}
        <main className="flex-1 min-w-0 relative flex">
          {/* 2D Radar Pane */}
          <div
            className={`relative h-full ${
              viewMode === 'RADAR' ? 'w-full' : viewMode === 'SPLIT' ? 'w-1/2 border-r border-slate-800' : 'hidden'
            }`}
          >
            <RadarCanvas
              simRef={simRef}
              selectedShipId={simState.selectedShipId}
              onSelectShip={handleSelectShip}
              routeEditMode={routeEditMode}
              onAddWaypoint={handleAddWaypoint}
              onMoveWaypoint={handleMoveWaypoint}
              onDeleteWaypoint={handleDeleteWaypoint}
            />

            {/* Training Guided Checklist Overlay */}
            {simState.mode === 'TRAINING' && settings.gameplay.tutorialAssistance && (
              <div className="absolute bottom-3 right-3 w-72 bg-[#091224]/95 border border-sky-500/50 rounded p-3 text-xs shadow-xl">
                <div className="font-semibold text-sky-300 mb-1.5">VTS Officer Training Checklist</div>
                <div className="space-y-1">
                  {trainingChecks.map((step, i) => (
                    <div key={i} className="flex items-center gap-2 text-[11px]">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${step.done ? 'text-emerald-400' : 'text-slate-600'}`}
                      />
                      <span className={step.done ? 'text-slate-400 line-through' : 'text-slate-100'}>
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3D Harbour & CCTV Pane (Always mounted for instant switch + Live CCTV feed!) */}
          <div
            className={`relative h-full ${
              viewMode === '3D'
                ? 'w-full'
                : viewMode === 'SPLIT'
                ? 'w-1/2'
                : 'absolute bottom-3 right-3 w-64 h-40 z-20 border border-slate-700 rounded overflow-hidden shadow-2xl'
            }`}
          >
            <Harbour3D
              simRef={simRef}
              selectedShipId={simState.selectedShipId}
              onSelectShip={handleSelectShip}
              cameraPreset={cameraPreset}
              cctvActive={cctvActive || viewMode === 'RADAR'}
              cctvStation={cctvStation}
              cctvNightVision={cctvNightVision}
              cctvPtz={cctvPtz}
              cctvFollowShip={cctvFollowShip}
              cctvPreviewCanvasRef={cctvPreviewCanvasRef}
              settings={settings}
            />

            {/* 3D Camera & CCTV Overlay Controls */}
            {viewMode === 'RADAR' ? (
              <div
                onClick={() => {
                  setViewMode('SPLIT');
                  setCctvActive(true);
                }}
                title="Click to Expand Live 3D Harbour CCTV Monitor"
                className="absolute inset-x-0 top-0 px-2 py-1 bg-black/65 flex items-center justify-between text-[10px] font-mono-tabular cursor-pointer hover:bg-black/80"
              >
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <Video className="w-3 h-3" /> LIVE CCTV · {cctvStation.replace(/_/g, ' ')}
                </span>
                <span className="text-sky-300">EXPAND</span>
              </div>
            ) : (
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                {/* Camera Presets */}
                <div className="flex flex-wrap items-center gap-1 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => setCctvActive((c) => !c)}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-semibold border ${
                      cctvActive
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-[#091224]/90 border-slate-700 text-slate-200 hover:bg-[#132444]'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{cctvActive ? 'CCTV ACTIVE' : 'CCTV SYSTEM'}</span>
                  </button>

                  {!cctvActive &&
                    (
                      [
                        ['OVERVIEW', 'Overview'],
                        ['TOWER', 'Tower'],
                        ['SHIP_FOLLOW', 'Follow Ship'],
                        ['CONTAINER_TERMINAL', 'Container'],
                        ['TANKER_TERMINAL', 'Tanker/LNG'],
                        ['BERTH_CLOSEUP', 'Berths'],
                        ['FREE', 'Free Orbit'],
                      ] as Array<[CameraPreset, string]>
                    ).map(([preset, label]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCameraPreset(preset)}
                        className={`px-2 py-1.5 rounded text-[11px] font-medium border ${
                          cameraPreset === preset
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-[#091224]/90 border-slate-700/80 text-slate-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                </div>

                {/* CCTV PTZ Controls when CCTV Active */}
                {cctvActive && (
                  <div className="flex items-center gap-1.5 bg-[#091224]/95 border border-slate-700 rounded p-1.5 pointer-events-auto text-[11px]">
                    <select
                      value={cctvStation}
                      onChange={(e) => setCctvStation(e.target.value as CctvStationId)}
                      className="bg-[#060D1B] border border-slate-700 rounded px-2 py-1 text-slate-100"
                    >
                      {CCTV_STATIONS.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setCctvPtz((p) => ({ ...p, panDeg: p.panDeg - 15 }))}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded"
                    >
                      PAN ◀
                    </button>
                    <button
                      type="button"
                      onClick={() => setCctvPtz((p) => ({ ...p, panDeg: p.panDeg + 15 }))}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded"
                    >
                      ▶
                    </button>
                    <button
                      type="button"
                      onClick={() => setCctvPtz((p) => ({ ...p, zoomFov: Math.max(16, p.zoomFov - 8) }))}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded"
                    >
                      Z+
                    </button>
                    <button
                      type="button"
                      onClick={() => setCctvPtz((p) => ({ ...p, zoomFov: Math.min(62, p.zoomFov + 8) }))}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded"
                    >
                      Z-
                    </button>
                    <button
                      type="button"
                      onClick={() => setCctvNightVision((n) => !n)}
                      className={`px-2 py-1 rounded font-semibold ${
                        cctvNightVision ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      NV
                    </button>
                    <button
                      type="button"
                      onClick={() => setCctvFollowShip((f) => !f)}
                      className={`px-2 py-1 rounded font-semibold ${
                        cctvFollowShip ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      TRACK
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* CPA Collision Warning Banner */}
          {simState.cpaAlerts.length > 0 && settings.gameplay.collisionAssistance && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 bg-red-950/95 border border-red-500 rounded shadow-xl flex items-center gap-2 text-xs text-red-100">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>
                CPA ALERT: {simState.cpaAlerts[0].vesselAName} / {simState.cpaAlerts[0].vesselBName} · CPA{' '}
                {simState.cpaAlerts[0].cpaNm} NM in {simState.cpaAlerts[0].tcpaMin} min
              </span>
            </div>
          )}

          {/* Feedback Toast */}
          {toastMsg && (
            <div
              className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded border shadow-xl text-xs font-medium ${
                toastMsg.tone === 'ALERT'
                  ? 'bg-red-950/95 border-red-500 text-red-100'
                  : toastMsg.tone === 'WARN'
                  ? 'bg-amber-950/95 border-amber-500 text-amber-100'
                  : 'bg-[#0C1C38]/95 border-sky-500 text-sky-100'
              }`}
            >
              {toastMsg.text}
            </div>
          )}
        </main>

        {/* RIGHT INSPECTOR */}
        <aside className="w-[335px] shrink-0 overflow-hidden">
          <RightInspector
            sim={simState}
            vessel={selectedVessel}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            routeEditMode={routeEditMode}
            onToggleRouteEditMode={() => setRouteEditMode((m) => !m)}
            onAcceptArrival={handleAcceptArrival}
            onHoldArrival={handleHoldArrival}
            onRejectArrival={handleRejectArrival}
            onAssignPilot={handleAssignPilot}
            onAssignTug={handleAssignTug}
            onAssignBerth={handleAssignBerth}
            onSelectChannel={handleSelectChannel}
            onAuthorizeEntry={handleAuthorizeEntry}
            onRequestDeparture={handleRequestDeparture}
            onApproveDeparture={handleApproveDeparture}
            onHoldDeparture={handleHoldDeparture}
            onClearBerth={handleClearBerth}
            onAuthorizeDeparture={handleAuthorizeDeparture}
            onCancelDeparture={handleCancelDeparture}
            onCreateRoute={handleCreateRoute}
            onValidateRoute={handleValidateRoute}
            onApproveRoute={handleApproveRoute}
            onLockRoute={handleLockRoute}
            onUnlockRoute={handleUnlockRoute}
            onCancelRoute={handleCancelRoute}
            onDeleteWaypoint={handleDeleteWaypoint}
            onVesselCommand={(vid, cmd, val) => {
              const res = executeVesselCommand(simRef.current, vid, cmd, val);
              simRef.current = res.nextState;
              setSimState(res.nextState);
              notify(res.feedback, res.executed ? 'INFO' : 'WARN');
            }}
          />
        </aside>
      </div>

      {/* ==================== BOTTOM VHF RADIO & EVENT FEED ==================== */}
      <footer className="h-[172px] shrink-0">
        <VhfRadioConsole
          simRef={simRef}
          selectedShipId={simState.selectedShipId}
          radioHistory={simState.radioHistory}
          settings={settings}
          onTransmitText={handleVhfTransmit}
          pttTriggerCount={0}
          pttHeldExternal={pttHeld}
        />
      </footer>

      {/* ==================== MODALS ==================== */}
      {activeModal === 'TRAFFIC' && (
        <TrafficDashboardModal
          sim={simState}
          onSelectShip={handleSelectShip}
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === 'LOGBOOK' && (
        <LogbookModal sim={simState} onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'SAVELOAD' && (
        <SaveLoadModal
          sim={simState}
          onLoadState={(loaded) => {
            simRef.current = loaded;
            setSimState(loaded);
            notify('Watch state restored from save slot.');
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
            maritimeAudio.updateSettings(next.audio);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === 'SCENARIO' && (
        <ScenarioEditorModal
          sim={simState}
          onApplyScenario={(updated) => {
            simRef.current = updated;
            setSimState(updated);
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
