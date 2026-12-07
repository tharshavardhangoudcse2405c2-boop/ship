import {
  Berth,
  Channel,
  CpaAlert,
  EmergencyEvent,
  EmergencyType,
  IalaSignalState,
  LogCategory,
  LogEntry,
  RadioMessage,
  ShipRoute,
  SimulationState,
  Vessel,
  Waypoint,
  WeatherCondition,
} from './types';
import { VESSEL_TEMPLATES, createWeatherForPreset, formatSimTime } from './portData';

const KNOT_TO_WORLD_PER_SEC = 1.05; // Tuned for responsive yet realistic VTS harbour maneuvering
const METERS_PER_NM = 1852;

let idCounter = 100;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

export function shortestAngleDiff(fromDeg: number, toDeg: number): number {
  let diff = normalizeDeg(toDeg) - normalizeDeg(fromDeg);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}

export function bearingDeg(x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const rad = Math.atan2(dx, -dz);
  return normalizeDeg((rad * 180) / Math.PI);
}

export function distanceMeters(x1: number, z1: number, x2: number, z2: number): number {
  return Math.hypot(x2 - x1, z2 - z1);
}

export function addLog(
  state: SimulationState,
  category: LogCategory,
  title: string,
  details: string,
  severity: 'INFO' | 'WARN' | 'ALERT' = 'INFO'
): LogEntry[] {
  const entry: LogEntry = {
    id: nextId('log'),
    simTime: formatSimTime(state.simTimeSec),
    category,
    title,
    details,
    severity,
  };
  return [entry, ...state.logbook].slice(0, 250);
}

export function addRadioMsg(
  state: SimulationState,
  msg: Omit<RadioMessage, 'id' | 'simTime'>
): RadioMessage[] {
  const entry: RadioMessage = {
    ...msg,
    id: nextId('rad'),
    simTime: formatSimTime(state.simTimeSec),
  };
  return [entry, ...state.radioHistory].slice(0, 120);
}

export function appendVesselHistory(vessel: Vessel, simTimeSec: number, text: string): Vessel {
  const entry = { simTime: formatSimTime(simTimeSec), text };
  return {
    ...vessel,
    actionHistory: [entry, ...vessel.actionHistory].slice(0, 40),
  };
}

export function isBerthCompatible(berth: Berth, vessel: Vessel): { ok: boolean; reason?: string } {
  if (berth.status === 'MAINTENANCE') return { ok: false, reason: `Berth ${berth.code} is under maintenance.` };
  if (berth.status === 'RESTRICTED') return { ok: false, reason: `Berth ${berth.code} is restricted.` };
  if (berth.status === 'OCCUPIED' && berth.currentVesselId !== vessel.id) {
    return { ok: false, reason: `Berth ${berth.code} is currently occupied.` };
  }
  if (berth.status === 'RESERVED' && berth.currentVesselId && berth.currentVesselId !== vessel.id) {
    return { ok: false, reason: `Berth ${berth.code} is reserved for another vessel.` };
  }
  if (vessel.length > berth.maxLength) {
    return { ok: false, reason: `Vessel LOA (${vessel.length}m) exceeds berth max (${berth.maxLength}m).` };
  }
  if (vessel.draft > berth.maxDraft) {
    return { ok: false, reason: `Vessel draft (${vessel.draft}m) exceeds berth depth (${berth.maxDraft}m).` };
  }
  if (vessel.type === 'LNG_CARRIER' && berth.terminalType !== 'LNG') {
    return { ok: false, reason: `LNG carriers require an LNG cryogenic terminal berth.` };
  }
  if (vessel.type === 'OIL_TANKER' && berth.terminalType !== 'OIL' && berth.terminalType !== 'SHIPYARD') {
    return { ok: false, reason: `Oil tankers must berth at Oil Terminal or Shipyard.` };
  }
  if (vessel.type === 'PASSENGER' && berth.terminalType !== 'PASSENGER') {
    return { ok: false, reason: `Passenger cruise vessels require Passenger Terminal.` };
  }
  return { ok: true };
}

export function computeRouteMetrics(
  waypoints: Waypoint[],
  speedKnots: number
): { totalDistanceNm: number; estimatedMinutes: number } {
  let distM = 0;
  for (let i = 1; i < waypoints.length; i++) {
    distM += distanceMeters(waypoints[i - 1].x, waypoints[i - 1].z, waypoints[i].x, waypoints[i].z);
  }
  const totalDistanceNm = Number((distM / METERS_PER_NM).toFixed(2));
  const avgSpeed = Math.max(speedKnots, 5);
  const estimatedMinutes = Math.max(1, Math.round((totalDistanceNm / avgSpeed) * 60));
  return { totalDistanceNm, estimatedMinutes };
}

export function buildAutoRouteWaypoints(
  state: SimulationState,
  vessel: Vessel,
  mode: 'INBOUND' | 'OUTBOUND'
): { waypoints: Waypoint[]; channelId: string; destinationLabel: string } {
  if (mode === 'INBOUND') {
    const channelId = vessel.assignedChannelId ?? 'CH-ALPHA';
    const berth = state.berths.find((b) => b.id === vessel.assignedBerthId);
    const wps: Waypoint[] = [
      { id: nextId('wp'), x: Math.max(vessel.x - 80, 1520), z: -110, label: 'PBS-1 Pilot', speedLimit: 10 },
      { id: nextId('wp'), x: 960, z: -85, label: 'Alpha Approach', speedLimit: 9 },
      { id: nextId('wp'), x: 420, z: -65, label: 'Breakwater Gate', speedLimit: 7 },
      { id: nextId('wp'), x: -320, z: -60, label: 'Turning Basin', speedLimit: 5 },
    ];
    if (berth) {
      if (berth.terminalType === 'OIL' || berth.terminalType === 'LNG') {
        wps.push({ id: nextId('wp'), x: -160, z: -340, label: 'Energy Spur', speedLimit: 4.5 });
      } else if (berth.terminalType === 'PASSENGER' || berth.terminalType === 'RORO' || berth.terminalType === 'SHIPYARD') {
        wps.push({ id: nextId('wp'), x: -480, z: 260, label: 'South Basin', speedLimit: 4.5 });
      }
      wps.push({ id: nextId('wp'), x: berth.approachX, z: berth.approachZ, label: `${berth.code} App`, speedLimit: 3.5 });
      wps.push({ id: nextId('wp'), x: berth.x, z: berth.z, label: berth.code, speedLimit: 2.0 });
    }
    return {
      waypoints: wps,
      channelId,
      destinationLabel: berth ? `${berth.code} (${berth.terminalName})` : 'Inner Turning Basin',
    };
  } else {
    const channelId = vessel.assignedChannelId ?? 'CH-BRAVO';
    const berth = state.berths.find((b) => b.id === vessel.assignedBerthId);
    const wps: Waypoint[] = [];
    if (berth) {
      wps.push({ id: nextId('wp'), x: berth.approachX, z: berth.approachZ, label: `Clear ${berth.code}`, speedLimit: 3.5 });
    }
    wps.push(
      { id: nextId('wp'), x: -360, z: 75, label: 'Basin Outbound', speedLimit: 6 },
      { id: nextId('wp'), x: 420, z: 75, label: 'Exit Gate', speedLimit: 8 },
      { id: nextId('wp'), x: 1200, z: 85, label: 'Bravo Outer', speedLimit: 11 },
      { id: nextId('wp'), x: 2250, z: 95, label: 'Open Sea', speedLimit: 14 }
    );
    return {
      waypoints: wps,
      channelId,
      destinationLabel: 'Open Sea Departure Corridor',
    };
  }
}

export function validateRouteAgainstState(
  state: SimulationState,
  vessel: Vessel,
  route: ShipRoute
): { valid: boolean; conflicts: string[]; safetyWarnings: string[]; reservedChannelIds: string[] } {
  const conflicts: string[] = [];
  const safetyWarnings: string[] = [];
  const reservedChannelIds: string[] = [];

  if (route.waypoints.length < 2) {
    conflicts.push('Route must contain at least 2 waypoints.');
  }

  // Check channel status and lock conflicts
  const primaryChannelId = route.channelId ?? vessel.assignedChannelId;
  if (primaryChannelId) {
    reservedChannelIds.push(primaryChannelId);
    const ch = state.channels.find((c) => c.id === primaryChannelId);
    if (ch) {
      if (ch.status === 'CLOSED') {
        conflicts.push(`${ch.name} is CLOSED.`);
      } else if (ch.status === 'RESTRICTED') {
        safetyWarnings.push(`${ch.name} has active navigation restrictions.`);
      }
      if (vessel.draft > ch.maxDraft) {
        conflicts.push(`Vessel draft (${vessel.draft}m) exceeds ${ch.name} max draft (${ch.maxDraft}m).`);
      }
      if (ch.lockedByRouteId && ch.lockedByRouteId !== route.id) {
        const lockingShip = state.vessels.find((v) => v.route?.id === ch.lockedByRouteId);
        conflicts.push(
          `${ch.name} is currently LOCKED by ${lockingShip ? lockingShip.name : 'another vessel'}.`
        );
      }
    }
  }

  // Check if any other locked route shares overlapping corridor/turning basin for opposite traffic
  for (const other of state.vessels) {
    if (other.id === vessel.id || !other.route || other.route.status !== 'LOCKED') continue;
    if (primaryChannelId && other.route.reservedChannelIds.includes(primaryChannelId)) {
      conflicts.push(`Channel reservation conflict with ${other.name} (${primaryChannelId}).`);
    }
  }

  // Check waypoints against restricted zones & breakwaters
  for (const wp of route.waypoints) {
    for (const rz of state.restrictedZones) {
      const halfW = rz.width / 2;
      const halfH = rz.height / 2;
      if (wp.x >= rz.x - halfW && wp.x <= rz.x + halfW && wp.z >= rz.z - halfH && wp.z <= rz.z + halfH) {
        if (vessel.draft > rz.minDepthMeters) {
          conflicts.push(`Waypoint "${wp.label ?? 'WP'}" enters ${rz.name} (Depth ${rz.minDepthMeters}m < Draft ${vessel.draft}m).`);
        } else {
          safetyWarnings.push(`Waypoint "${wp.label ?? 'WP'}" passes through ${rz.name}.`);
        }
      }
    }
    // Breakwater collision guard (North & South breakwaters around x: -50..420, |z| > 185)
    if (wp.x > -80 && wp.x < 440 && Math.abs(wp.z) > 195 && Math.abs(wp.z) < 420) {
      conflicts.push(`Waypoint "${wp.label ?? 'WP'}" intersects harbour breakwater structure.`);
    }
  }

  // Check berth compatibility if inbound
  if (vessel.navStatus !== 'READY_DEPART' && vessel.navStatus !== 'DEPARTING' && vessel.assignedBerthId) {
    const berth = state.berths.find((b) => b.id === vessel.assignedBerthId);
    if (berth) {
      const compat = isBerthCompatible(berth, vessel);
      if (!compat.ok && compat.reason) conflicts.push(compat.reason);
    }
  }

  // Weather & pilot/tug safety advisories
  if (!vessel.pilotId && !vessel.isServiceVessel) {
    safetyWarnings.push('Harbour Pilot not yet assigned to vessel.');
  }
  if (vessel.length > 220 && vessel.tugboatIds.length === 0) {
    safetyWarnings.push('Large vessel (>220m LOA): tugboat assistance recommended.');
  }
  if (state.weather.visibilityNm < 1.5) {
    safetyWarnings.push(`Restricted visibility (${state.weather.visibilityNm.toFixed(1)} NM) — radar escort advised.`);
  }

  return {
    valid: conflicts.length === 0,
    conflicts,
    safetyWarnings,
    reservedChannelIds,
  };
}

export function computeCpaAlerts(vessels: Vessel[]): CpaAlert[] {
  const alerts: CpaAlert[] = [];
  const moving = vessels.filter(
    (v) =>
      v.navStatus !== 'BERTHED' &&
      v.navStatus !== 'CARGO_OPS' &&
      v.navStatus !== 'DEPARTED' &&
      v.speed > 0.4
  );

  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const a = moving[i];
      const b = moving[j];
      const rx = b.x - a.x;
      const rz = b.z - a.z;
      const curDist = Math.hypot(rx, rz);

      const aRad = (a.heading * Math.PI) / 180;
      const bRad = (b.heading * Math.PI) / 180;
      const vAx = Math.sin(aRad) * a.speed * KNOT_TO_WORLD_PER_SEC;
      const vAz = -Math.cos(aRad) * a.speed * KNOT_TO_WORLD_PER_SEC;
      const vBx = Math.sin(bRad) * b.speed * KNOT_TO_WORLD_PER_SEC;
      const vBz = -Math.cos(bRad) * b.speed * KNOT_TO_WORLD_PER_SEC;

      const dvx = vBx - vAx;
      const dvz = vBz - vAz;
      const dvSq = dvx * dvx + dvz * dvz;

      let tcpaSec = 0;
      let cpaMeters = curDist;

      if (dvSq > 0.005) {
        tcpaSec = -(rx * dvx + rz * dvz) / dvSq;
        if (tcpaSec > 0 && tcpaSec < 900) {
          cpaMeters = Math.hypot(rx + dvx * tcpaSec, rz + dvz * tcpaSec);
        } else if (tcpaSec <= 0) {
          tcpaSec = 0;
        }
      }

      const cpaNm = cpaMeters / METERS_PER_NM;
      const tcpaMin = tcpaSec / 60;

      if ((tcpaSec > 0 && tcpaMin < 8 && cpaNm < 0.22) || curDist < 175) {
        alerts.push({
          id: `cpa-${a.id}-${b.id}`,
          vesselAId: a.id,
          vesselBId: b.id,
          vesselAName: a.name,
          vesselBName: b.name,
          cpaNm: Number(cpaNm.toFixed(2)),
          tcpaMin: Number(tcpaMin.toFixed(1)),
          severity: cpaNm < 0.1 || curDist < 120 ? 'CRITICAL' : 'CAUTION',
        });
      }
    }
  }
  return alerts;
}

export function stepSimulation(state: SimulationState, realDeltaSec: number): SimulationState {
  if (state.simSpeed === 0) return state;

  const dt = Math.min(realDeltaSec, 0.25) * state.simSpeed;
  const newSimTimeSec = state.simTimeSec + dt;
  const newTimeOfDay = (newSimTimeSec / 3600) % 24;

  let logbook = state.logbook;
  let radioHistory = state.radioHistory;
  let berths = state.berths.map((b) => ({ ...b }));
  let channels = state.channels.map((c) => ({ ...c }));
  let pilots = state.pilots.map((p) => ({ ...p }));
  let tugboats = state.tugboats.map((t) => ({ ...t }));
  let pilotBoats = state.pilotBoats.map((pb) => ({ ...pb }));
  let serviceBoats = state.serviceBoats.map((sb) => ({ ...sb }));
  let emergencies = state.emergencies.map((e) => ({ ...e }));
  const career = { ...state.career };

  const helperLog = (cat: LogCategory, title: string, details: string, sev: 'INFO' | 'WARN' | 'ALERT' = 'INFO') => {
    logbook = [{ id: nextId('log'), simTime: formatSimTime(newSimTimeSec), category: cat, title, details, severity: sev }, ...logbook].slice(0, 250);
  };

  const helperRadio = (msg: Omit<RadioMessage, 'id' | 'simTime'>) => {
    radioHistory = [{ ...msg, id: nextId('rad'), simTime: formatSimTime(newSimTimeSec) }, ...radioHistory].slice(0, 120);
  };

  // Update Weather gently if dynamic
  const weather = { ...state.weather };
  if (Math.floor(newSimTimeSec / 120) !== Math.floor(state.simTimeSec / 120)) {
    const windDelta = (Math.sin(newSimTimeSec * 0.01) * 1.5);
    weather.windSpeedKnots = Math.max(4, Math.min(42, Number((weather.windSpeedKnots + windDelta).toFixed(1))));
    weather.tideMeters = Number((2.2 + Math.sin(newSimTimeSec / 3600) * 1.1).toFixed(2));
  }

  // Update Vessels
  let vessels = state.vessels.map((orig) => {
    let v = { ...orig };
    if (v.navStatus === 'DEPARTED') return v;

    // Cargo Operations Progression at Berth
    if (v.navStatus === 'CARGO_OPS') {
      if (v.cargoProgress < 100) {
        const rate = v.type === 'RORO' ? 1.8 : 0.9; // % per sim-sec (completes in ~1-2 mins)
        v.cargoProgress = Math.min(100, v.cargoProgress + rate * dt);
        if (v.cargoProgress >= 100 && !v.departureRequested) {
          v.navStatus = 'READY_DEPART';
          v.departureRequested = true;
          v.requestedDepartureTime = formatSimTime(newSimTimeSec + 120);
          v = appendVesselHistory(v, newSimTimeSec, 'Cargo operations completed. Requesting departure clearance.');
          helperLog('DEPARTURE', `Departure Request: ${v.name}`, `Cargo complete at ${v.assignedBerthId ?? 'Berth'}. Awaiting exit route & authorization.`);
          helperRadio({
            channel: 12,
            sender: v.name,
            recipient: state.vtsCallSign,
            text: `${state.vtsCallSign}, ${v.name} at berth ${v.assignedBerthId ?? ''}. Cargo operations complete, requesting departure clearance and exit route.`,
            direction: 'RX',
          });
        }
      }
      return v;
    }

    if (v.navStatus === 'BERTHED' || v.navStatus === 'READY_DEPART') {
      v.speed = 0;
      v.targetSpeed = 0;
      return v;
    }

    // Strict Port Authority Rules:
    // 1. Approaching vessel CANNOT cross sea approach gate (x < 1420) unless arrivalAccepted, entryAuthorized, and route LOCKED!
    const isInboundWaiting =
      (v.navStatus === 'APPROACHING' || v.navStatus === 'WAITING_AUTH' || v.navStatus === 'HOLDING') &&
      !v.entryAuthorized;

    // Determine desired speed and course
    let desiredSpeed = v.targetSpeed;
    let desiredCourse = v.targetCourse ?? v.heading;

    if (state.allTrafficStopped || v.holdingPosition) {
      desiredSpeed = 0;
    } else if (v.emergency === 'ENGINE_FAILURE') {
      desiredSpeed = 0;
      // Drifts slowly with wind/current
    } else if (v.emergency === 'STEERING_FAILURE') {
      desiredCourse = normalizeDeg(v.heading + 12 * dt);
    } else if (isInboundWaiting) {
      // Approach holding check
      if (v.x <= 1450) {
        desiredSpeed = 0;
        if (v.navStatus === 'APPROACHING') {
          v.navStatus = 'WAITING_AUTH';
          v = appendVesselHistory(v, newSimTimeSec, 'Holding outside harbour entrance awaiting VTS entry authorization.');
        }
      } else {
        // Slowly approach holding area
        desiredSpeed = Math.min(desiredSpeed || 6, 6);
        desiredCourse = bearingDeg(v.x, v.z, 1520, v.z);
      }
    } else if (v.followingRoute && v.route && v.route.status === 'LOCKED' && v.route.waypoints.length > 0) {
      // Check channel closure
      const ch = channels.find((c) => c.id === v.route?.channelId);
      if (ch && ch.status === 'CLOSED') {
        desiredSpeed = 0;
      } else {
        const wpIdx = Math.min(v.currentWaypointIdx, v.route.waypoints.length - 1);
        const wp = v.route.waypoints[wpIdx];
        const distToWp = distanceMeters(v.x, v.z, wp.x, wp.z);

        const isLastWp = wpIdx === v.route.waypoints.length - 1;
        const arrivalThreshold = isLastWp ? 48 : 85;

        if (distToWp < arrivalThreshold) {
          if (!isLastWp) {
            v.currentWaypointIdx = wpIdx + 1;
          } else {
            // Reached destination!
            if (v.navStatus === 'ENTERING' || v.navStatus === 'BERTHING' || v.navStatus === 'APPROACHING') {
              const berth = berths.find((b) => b.id === v.assignedBerthId);
              if (berth) {
                v.x = berth.x;
                v.z = berth.z;
                v.heading = berth.heading;
                v.speed = 0;
                v.targetSpeed = 0;
                v.followingRoute = false;
                v.navStatus = 'CARGO_OPS';
                v.cargoProgress = 5;
                berth.status = 'OCCUPIED';
                berth.currentVesselId = v.id;
                if (v.route.channelId) {
                  const unlockCh = channels.find((c) => c.id === v.route?.channelId);
                  if (unlockCh && unlockCh.lockedByRouteId === v.route.id) unlockCh.lockedByRouteId = null;
                }
                v.route = { ...v.route, status: 'CANCELLED' };
                // Release pilot & tugs back smoothly
                if (v.pilotId) {
                  const pil = pilots.find((p) => p.id === v.pilotId);
                  if (pil) {
                    pil.status = 'AVAILABLE';
                    pil.assignedVesselId = null;
                    pil.locationLabel = 'Pilot Station';
                  }
                  v.pilotId = null;
                  v.pilotBoarded = false;
                }
                for (const tid of v.tugboatIds) {
                  const tug = tugboats.find((t) => t.id === tid);
                  if (tug) {
                    tug.status = 'RETURNING';
                    tug.operation = 'NONE';
                    tug.assignedVesselId = null;
                  }
                }
                v.tugboatIds = [];
                career.arrivalsCompleted += 1;
                career.score += 50;
                if (career.score >= 300) career.rank = 'Chief Port Control Officer';
                else if (career.score >= 220) career.rank = 'Shift Supervisor';
                else if (career.score >= 160) career.rank = 'Senior VTS Officer';

                v = appendVesselHistory(v, newSimTimeSec, `Safely berthed at ${berth.code}. Cargo operations started.`);
                helperLog('BERTH', `Berth Occupied: ${v.name} at ${berth.code}`, `Arrival sequence completed cleanly. Route unlocked.`);
                helperRadio({
                  channel: 12,
                  sender: v.name,
                  recipient: state.vtsCallSign,
                  text: `${state.vtsCallSign}, ${v.name} all fast alongside ${berth.code}. Thank you for traffic guidance.`,
                  direction: 'RX',
                });
                return v;
              }
            } else if (v.navStatus === 'DEPARTING') {
              v.navStatus = 'DEPARTED';
              v.speed = 0;
              v.followingRoute = false;
              if (v.route.channelId) {
                const unlockCh = channels.find((c) => c.id === v.route?.channelId);
                if (unlockCh && unlockCh.lockedByRouteId === v.route.id) unlockCh.lockedByRouteId = null;
              }
              if (v.pilotId) {
                const pil = pilots.find((p) => p.id === v.pilotId);
                if (pil) {
                  pil.status = 'AVAILABLE';
                  pil.assignedVesselId = null;
                  pil.locationLabel = 'Pilot Station';
                }
                v.pilotId = null;
                v.pilotBoarded = false;
              }
              for (const tid of v.tugboatIds) {
                const tug = tugboats.find((t) => t.id === tid);
                if (tug) {
                  tug.status = 'RETURNING';
                  tug.operation = 'NONE';
                  tug.assignedVesselId = null;
                }
              }
              v.tugboatIds = [];
              career.departuresCompleted += 1;
              career.score += 50;
              v = appendVesselHistory(v, newSimTimeSec, 'Cleared sea buoy and departed VTS sector.');
              helperLog('DEPARTURE', `Departure Completed: ${v.name}`, 'Vessel cleared harbour outbound corridor safely.');
              helperRadio({
                channel: 12,
                sender: v.name,
                recipient: state.vtsCallSign,
                text: `${state.vtsCallSign}, ${v.name} passing sea buoy outward bound. Switching to coastal frequency, good watch.`,
                direction: 'RX',
              });
              return v;
            }
          }
        } else {
          desiredCourse = bearingDeg(v.x, v.z, wp.x, wp.z);
          const wpSpeed = wp.speedLimit ?? 8;
          const chSpeed = ch?.speedLimit ?? 10;
          const weatherPenalty = weather.visibilityNm < 1.5 ? 0.75 : 1.0;
          const tugBoost = v.tugboatIds.length > 0 && distToWp < 220 ? 1.0 : 1.0;
          desiredSpeed = Math.min(v.targetSpeed > 0 ? v.targetSpeed : wpSpeed, wpSpeed, chSpeed) * weatherPenalty * tugBoost;
          if (isLastWp && distToWp < 180 && v.navStatus === 'ENTERING') {
            v.navStatus = 'BERTHING';
            desiredSpeed = Math.min(desiredSpeed, 3.2);
          }
        }
      }
    }

    // Apply Acceleration / Deceleration (realistic inertia)
    if (v.speed < desiredSpeed) {
      v.speed = Math.min(desiredSpeed, v.speed + v.acceleration * dt);
    } else if (v.speed > desiredSpeed) {
      v.speed = Math.max(desiredSpeed, v.speed - v.deceleration * dt);
    }

    // Apply Turning Rate (tugboats and slow-speed thrusters near berths improve turn rate)
    const thrusters = v.navStatus === 'BERTHING' ? 1.5 : 1.0;
    const turnMultiplier = (v.tugboatIds.length > 0 ? 1.65 : Math.max(0.6, Math.min(1.2, v.speed / 5))) * thrusters;
    const maxTurn = v.turnRateDegPerSec * turnMultiplier * dt;
    const diff = shortestAngleDiff(v.heading, desiredCourse);
    if (Math.abs(diff) <= maxTurn) {
      v.heading = normalizeDeg(desiredCourse);
    } else {
      v.heading = normalizeDeg(v.heading + Math.sign(diff) * maxTurn);
    }

    // Kinematics + Wind/Current Drift
    const hdgRad = (v.heading * Math.PI) / 180;
    const vx = Math.sin(hdgRad) * v.speed * KNOT_TO_WORLD_PER_SEC;
    const vz = -Math.cos(hdgRad) * v.speed * KNOT_TO_WORLD_PER_SEC;

    const windRad = ((weather.windDirDeg + 180) * Math.PI) / 180;
    const driftFactor = v.speed < 0.2 && v.navStatus === 'ANCHORED' ? 0 : 0.018;
    const wx = Math.sin(windRad) * weather.windSpeedKnots * driftFactor;
    const wz = -Math.cos(windRad) * weather.windSpeedKnots * driftFactor;

    v.x += (vx + wx) * dt;
    v.z += (vz + wz) * dt;
    v.cog = v.speed > 0.3 ? bearingDeg(0, 0, vx + wx, vz + wz) : v.heading;

    // Record radar trail every ~35m
    const lastPt = v.trail[0];
    if (!lastPt || distanceMeters(lastPt.x, lastPt.z, v.x, v.z) > 40) {
      v.trail = [{ x: v.x, z: v.z }, ...v.trail].slice(0, 28);
    }

    return v;
  });

  // Update Pilot Boats
  pilotBoats = pilotBoats.map((pb) => {
    const unit = { ...pb };
    if (unit.mission === 'GOING_TO_SHIP' && unit.targetVesselId) {
      const target = vessels.find((v) => v.id === unit.targetVesselId);
      if (!target) {
        unit.mission = 'RETURNING';
      } else {
        const dist = distanceMeters(unit.x, unit.z, target.x, target.z);
        if (dist < 55) {
          unit.mission = 'BOARDING';
          unit.speed = target.speed;
          const pil = pilots.find((p) => p.id === unit.assignedPilotId);
          if (pil) {
            pil.status = 'ONBOARD';
            pil.locationLabel = `Onboard ${target.name}`;
          }
          vessels = vessels.map((v) =>
            v.id === target.id
              ? appendVesselHistory({ ...v, pilotBoarded: true }, newSimTimeSec, `Harbour Pilot boarded via ${unit.name}.`)
              : v
          );
          helperLog('PILOT', `Pilot Boarded: ${target.name}`, `${pil?.name ?? 'Pilot'} safely onboard.`);
          helperRadio({
            channel: 9,
            sender: unit.name,
            recipient: state.vtsCallSign,
            text: `${state.vtsCallSign}, ${unit.name}. Pilot safely onboard ${target.name}. Returning to station.`,
            direction: 'RX',
          });
          unit.mission = 'RETURNING';
        } else {
          const brg = bearingDeg(unit.x, unit.z, target.x, target.z);
          unit.heading = brg;
          unit.speed = 18;
          const rad = (brg * Math.PI) / 180;
          unit.x += Math.sin(rad) * unit.speed * KNOT_TO_WORLD_PER_SEC * dt;
          unit.z += -Math.cos(rad) * unit.speed * KNOT_TO_WORLD_PER_SEC * dt;
        }
      }
    } else if (unit.mission === 'RETURNING') {
      const dist = distanceMeters(unit.x, unit.z, unit.homeX, unit.homeZ);
      if (dist < 25) {
        unit.x = unit.homeX;
        unit.z = unit.homeZ;
        unit.speed = 0;
        unit.mission = 'IDLE';
        unit.targetVesselId = null;
        unit.assignedPilotId = null;
      } else {
        const brg = bearingDeg(unit.x, unit.z, unit.homeX, unit.homeZ);
        unit.heading = brg;
        unit.speed = 14;
        const rad = (brg * Math.PI) / 180;
        unit.x += Math.sin(rad) * unit.speed * KNOT_TO_WORLD_PER_SEC * dt;
        unit.z += -Math.cos(rad) * unit.speed * KNOT_TO_WORLD_PER_SEC * dt;
      }
    }
    return unit;
  });

  // Update Tugboats
  tugboats = tugboats.map((t) => {
    const tug = { ...t };
    if ((tug.status === 'DISPATCHED' || tug.status === 'ASSISTING') && tug.assignedVesselId) {
      const target = vessels.find((v) => v.id === tug.assignedVesselId);
      if (!target || target.navStatus === 'DEPARTED') {
        tug.status = 'RETURNING';
        tug.operation = 'NONE';
        tug.assignedVesselId = null;
      } else {
        const idx = target.tugboatIds.indexOf(tug.id);
        const offsetAngle = idx === 0 ? 0.55 : -0.55;
        const offsetDist = Math.max(45, target.length * 0.28);
        const rad = (target.heading * Math.PI) / 180;
        const goalX = target.x + Math.sin(rad + offsetAngle) * offsetDist;
        const goalZ = target.z - Math.cos(rad + offsetAngle) * offsetDist;
        const dist = distanceMeters(tug.x, tug.z, goalX, goalZ);
        if (dist < 30) {
          tug.x = goalX;
          tug.z = goalZ;
          tug.heading = target.heading;
          tug.speed = target.speed;
          if (tug.status === 'DISPATCHED') {
            tug.status = 'ASSISTING';
            tug.operation = idx === 0 ? 'BOW_PUSH' : 'ESCORT';
          }
        } else {
          const brg = bearingDeg(tug.x, tug.z, goalX, goalZ);
          tug.heading = brg;
          tug.speed = 13;
          const bRad = (brg * Math.PI) / 180;
          tug.x += Math.sin(bRad) * tug.speed * KNOT_TO_WORLD_PER_SEC * dt;
          tug.z += -Math.cos(bRad) * tug.speed * KNOT_TO_WORLD_PER_SEC * dt;
        }
      }
    } else if (tug.status === 'RETURNING') {
      const dist = distanceMeters(tug.x, tug.z, tug.homeX, tug.homeZ);
      if (dist < 20) {
        tug.x = tug.homeX;
        tug.z = tug.homeZ;
        tug.heading = 0;
        tug.speed = 0;
        tug.status = 'STANDBY';
      } else {
        const brg = bearingDeg(tug.x, tug.z, tug.homeX, tug.homeZ);
        tug.heading = brg;
        tug.speed = 11;
        const bRad = (brg * Math.PI) / 180;
        tug.x += Math.sin(bRad) * tug.speed * KNOT_TO_WORLD_PER_SEC * dt;
        tug.z += -Math.cos(bRad) * tug.speed * KNOT_TO_WORLD_PER_SEC * dt;
      }
    }
    return tug;
  });

  // Update Service Boats (Rescue / Fire / Patrol)
  serviceBoats = serviceBoats.map((sb) => {
    const boat = { ...sb };
    if ((boat.status === 'DISPATCHED' || boat.status === 'ON_SCENE') && boat.targetEmergencyId) {
      const emg = emergencies.find((e) => e.id === boat.targetEmergencyId && e.active);
      if (!emg) {
        boat.status = 'RETURNING';
        boat.targetEmergencyId = null;
      } else {
        const targetShip = emg.vesselId ? vessels.find((v) => v.id === emg.vesselId) : null;
        const tx = targetShip ? targetShip.x + 55 : emg.x + 40;
        const tz = targetShip ? target.zSafe(targetShip.z) : emg.z + 40;
        const dist = distanceMeters(boat.x, boat.z, tx, tz);
        if (dist < 40) {
          boat.status = 'ON_SCENE';
          boat.speed = targetShip ? targetShip.speed : 0;
          boat.heading = bearingDeg(boat.x, boat.z, targetShip ? targetShip.x : emg.x, targetShip ? targetShip.z : emg.z);
        } else {
          const brg = bearingDeg(boat.x, boat.z, tx, tz);
          boat.heading = brg;
          boat.speed = 22;
          const bRad = (brg * Math.PI) / 180;
          boat.x += Math.sin(bRad) * boat.speed * KNOT_TO_WORLD_PER_SEC * dt;
          boat.z += -Math.cos(bRad) * boat.speed * KNOT_TO_WORLD_PER_SEC * dt;
        }
      }
    } else if (boat.status === 'RETURNING') {
      const dist = distanceMeters(boat.x, boat.z, boat.homeX, boat.homeZ);
      if (dist < 22) {
        boat.x = boat.homeX;
        boat.z = boat.homeZ;
        boat.speed = 0;
        boat.status = 'STANDBY';
      } else {
        const brg = bearingDeg(boat.x, boat.z, boat.homeX, boat.homeZ);
        boat.heading = brg;
        boat.speed = 14;
        const bRad = (brg * Math.PI) / 180;
        boat.x += Math.sin(bRad) * boat.speed * KNOT_TO_WORLD_PER_SEC * dt;
        boat.z += -Math.cos(bRad) * boat.speed * KNOT_TO_WORLD_PER_SEC * dt;
      }
    }
    return boat;
  });

  // Emergency Progression & Resolution
  emergencies = emergencies.map((emg) => {
    if (!emg.active || emg.resolved) return emg;
    const updated = { ...emg, elapsedActiveSec: emg.elapsedActiveSec + dt };
    const ship = updated.vesselId ? vessels.find((v) => v.id === updated.vesselId) : null;
    if (ship) {
      updated.x = ship.x;
      updated.z = ship.z;
    }
    const rescueOnScene = serviceBoats.some((s) => s.kind === 'RESCUE' && s.targetEmergencyId === updated.id && s.status === 'ON_SCENE');
    const fireOnScene = serviceBoats.some((s) => s.kind === 'FIRE' && s.targetEmergencyId === updated.id && s.status === 'ON_SCENE');
    const tugAssisting = ship ? ship.tugboatIds.length > 0 : false;

    const canResolve =
      (updated.type === 'FIRE_ONBOARD' && fireOnScene && updated.elapsedActiveSec > 15) ||
      (updated.type === 'ENGINE_FAILURE' && (tugAssisting || rescueOnScene) && updated.elapsedActiveSec > 18) ||
      (updated.type === 'STEERING_FAILURE' && tugAssisting && updated.elapsedActiveSec > 16) ||
      ((updated.type === 'MEDICAL_EMERGENCY' || updated.type === 'OIL_SPILL') && rescueOnScene && updated.elapsedActiveSec > 15);

    if (canResolve) {
      updated.active = false;
      updated.resolved = true;
      career.emergenciesResolved += 1;
      career.score += 75;
      if (ship) {
        vessels = vessels.map((v) =>
          v.id === ship.id
            ? appendVesselHistory({ ...v, emergency: 'NONE' }, newSimTimeSec, `Emergency (${updated.type}) resolved by port response units.`)
            : v
        );
      }
      helperLog('EMERGENCY', `Emergency Resolved: ${updated.title}`, 'Response units cleared incident. Normal port operations may resume.');
      helperRadio({
        channel: 16,
        sender: ship ? ship.name : 'SAR Control',
        recipient: state.vtsCallSign,
        text: `${state.vtsCallSign}, emergency aboard ${ship?.name ?? 'vessel'} is now under control and resolved. Thank you for rapid response.`,
        direction: 'RX',
      });
    }
    return updated;
  });

  // Dynamic Traffic Spawning
  let nextTrafficSpawnInSec = state.nextTrafficSpawnInSec - dt;
  const activeApproaching = vessels.filter((v) => v.navStatus !== 'DEPARTED').length;
  if (nextTrafficSpawnInSec <= 0 && activeApproaching < 9 && state.mode !== 'TRAINING') {
    const tpl = VESSEL_TEMPLATES[Math.floor(Math.random() * VESSEL_TEMPLATES.length)];
    const zOffset = -260 + Math.random() * 520;
    const suffix = Math.floor(10 + Math.random() * 89);
    const newShip: Vessel = {
      ...tpl,
      id: nextId('v'),
      name: `${tpl.name} ${suffix}`,
      callSign: `${tpl.callSign.slice(0, 3)}${suffix}`,
      mmsi: String(210000000 + Math.floor(Math.random() * 780000000)),
      x: 2150,
      z: zOffset,
      heading: 270,
      cog: 270,
      speed: 8.5,
      targetSpeed: 5.0,
      targetCourse: null,
      navStatus: 'APPROACHING',
      etaStr: formatSimTime(newSimTimeSec + 480),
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
      emergency: 'NONE',
      trail: [{ x: 2250, z: zOffset }],
      actionHistory: [{ simTime: formatSimTime(newSimTimeSec), text: 'Entered VTS approach sector. Requesting arrival.' }],
    };
    vessels = [...vessels, newShip];
    helperLog('ARRIVAL', `New Arrival Request: ${newShip.name}`, `${newShip.type} (LOA ${newShip.length}m, Draft ${newShip.draft}m) approaching Sea Buoy.`);
    helperRadio({
      channel: 12,
      sender: newShip.name,
      recipient: state.vtsCallSign,
      text: `${state.vtsCallSign}, ${newShip.name} approaching outer sector. Requesting arrival clearance.`,
      direction: 'RX',
    });
    nextTrafficSpawnInSec = state.mode === 'CHALLENGE' ? 95 : 170;
  }

  // Dynamic Emergency Spawning in Challenge / Emergency mode
  let nextEmergencyInSec = state.nextEmergencyInSec - dt;
  if (
    nextEmergencyInSec <= 0 &&
    (state.mode === 'CHALLENGE' || state.mode === 'EMERGENCY') &&
    emergencies.filter((e) => e.active).length < 2
  ) {
    const candidates = vessels.filter((v) => v.navStatus !== 'DEPARTED' && v.navStatus !== 'BERTHED' && v.emergency === 'NONE');
    if (candidates.length > 0) {
      const victim = candidates[Math.floor(Math.random() * candidates.length)];
      const types: EmergencyType[] = ['ENGINE_FAILURE', 'STEERING_FAILURE', 'FIRE_ONBOARD', 'MEDICAL_EMERGENCY'];
      const chosenType = types[Math.floor(Math.random() * types.length)];
      const emg: EmergencyEvent = {
        id: nextId('emg'),
        type: chosenType,
        severity: 'CRITICAL',
        vesselId: victim.id,
        x: victim.x,
        z: victim.z,
        title: `${chosenType.replace(/_/g, ' ')} — ${victim.name}`,
        description: `Vessel reported ${chosenType.replace(/_/g, ' ').toLowerCase()} inside VTS sector.`,
        active: true,
        resolved: false,
        rescueDispatched: false,
        fireDispatched: false,
        servicesNotified: false,
        startedAtSimTime: formatSimTime(newSimTimeSec),
        elapsedActiveSec: 0,
      };
      emergencies = [emg, ...emergencies];
      vessels = vessels.map((v) =>
        v.id === victim.id
          ? appendVesselHistory({ ...v, emergency: chosenType }, newSimTimeSec, `MAYDAY: ${chosenType} declared!`)
          : v
      );
      helperLog('EMERGENCY', emg.title, emg.description, 'ALERT');
      helperRadio({
        channel: 16,
        sender: victim.name,
        recipient: 'All Stations / Port Control',
        text: `MAYDAY, ${state.vtsCallSign}, ${victim.name} reporting ${chosenType.replace(/_/g, ' ').toLowerCase()} at current position! Request immediate assistance!`,
        direction: 'RX',
      });
    }
    nextEmergencyInSec = state.mode === 'EMERGENCY' ? 120 : 210;
  }

  const cpaAlerts = computeCpaAlerts(vessels);

  return {
    ...state,
    simTimeSec: newSimTimeSec,
    timeOfDayHours: newTimeOfDay,
    weather,
    vessels,
    pilots,
    tugboats,
    pilotBoats,
    serviceBoats,
    berths,
    channels,
    emergencies,
    cpaAlerts,
    radioHistory,
    logbook,
    career,
    nextTrafficSpawnInSec,
    nextEmergencyInSec,
  };
}

// Helper for service boat z offset
const target = {
  zSafe(z: number) {
    return z + 45;
  },
};

export function executeVesselCommand(
  state: SimulationState,
  vesselId: string,
  command: string,
  numericValue?: number
): { nextState: SimulationState; executed: boolean; feedback: string } {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel) return { nextState: state, executed: false, feedback: 'Vessel not found.' };

  let updatedVessel = { ...vessel };
  let logTitle = '';
  let feedback = '';

  switch (command) {
    case 'HOLD_POSITION': {
      updatedVessel.holdingPosition = true;
      updatedVessel.targetSpeed = 0;
      if (updatedVessel.navStatus === 'APPROACHING') updatedVessel.navStatus = 'HOLDING';
      logTitle = `Command: ${vessel.name} HOLD POSITION`;
      feedback = 'Holding position as instructed.';
      break;
    }
    case 'STOP': {
      updatedVessel.holdingPosition = true;
      updatedVessel.targetSpeed = 0;
      logTitle = `Command: ${vessel.name} ALL STOP`;
      feedback = 'Engines stopped, reducing way.';
      break;
    }
    case 'PROCEED':
    case 'FOLLOW_ROUTE':
    case 'PROCEED_TO_WAYPOINT': {
      if (!updatedVessel.route || updatedVessel.route.status !== 'LOCKED') {
        return {
          nextState: state,
          executed: false,
          feedback: 'Cannot proceed on route: route is not validated and locked.',
        };
      }
      if (!updatedVessel.entryAuthorized && updatedVessel.navStatus !== 'DEPARTING' && updatedVessel.navStatus !== 'ENTERING' && updatedVessel.navStatus !== 'BERTHING') {
        return {
          nextState: state,
          executed: false,
          feedback: 'Cannot proceed: channel entry authorization not yet granted.',
        };
      }
      updatedVessel.holdingPosition = false;
      updatedVessel.followingRoute = true;
      updatedVessel.targetCourse = null;
      updatedVessel.targetSpeed = Math.max(updatedVessel.targetSpeed, 7);
      logTitle = `Command: ${vessel.name} PROCEED ON LOCKED ROUTE`;
      feedback = 'Proceeding along locked navigation route.';
      break;
    }
    case 'REDUCE_SPEED': {
      const spd = numericValue !== undefined && numericValue >= 0 ? Math.min(numericValue, vessel.maxSpeed) : Math.max(2, Math.round(vessel.speed - 3));
      updatedVessel.targetSpeed = spd;
      updatedVessel.holdingPosition = spd === 0;
      logTitle = `Command: ${vessel.name} REDUCE SPEED to ${spd} kt`;
      feedback = `Reducing speed to ${spd} knots.`;
      break;
    }
    case 'INCREASE_SPEED': {
      const spd = numericValue !== undefined && numericValue > 0 ? Math.min(numericValue, vessel.maxSpeed) : Math.min(vessel.maxSpeed, Math.round(vessel.speed + 3));
      updatedVessel.targetSpeed = spd;
      updatedVessel.holdingPosition = false;
      logTitle = `Command: ${vessel.name} INCREASE SPEED to ${spd} kt`;
      feedback = `Increasing speed to ${spd} knots.`;
      break;
    }
    case 'MAINTAIN_COURSE': {
      updatedVessel.followingRoute = false;
      updatedVessel.targetCourse = Math.round(vessel.heading);
      logTitle = `Command: ${vessel.name} MAINTAIN COURSE ${Math.round(vessel.heading)}°`;
      feedback = `Maintaining steady course ${Math.round(vessel.heading)} degrees.`;
      break;
    }
    case 'CHANGE_COURSE': {
      const crs = numericValue !== undefined && numericValue >= 0 ? normalizeDeg(numericValue) : normalizeDeg(vessel.heading + 15);
      updatedVessel.followingRoute = false;
      updatedVessel.holdingPosition = false;
      updatedVessel.targetCourse = crs;
      if (updatedVessel.targetSpeed < 4) updatedVessel.targetSpeed = 5;
      logTitle = `Command: ${vessel.name} ALTER COURSE to ${Math.round(crs)}°`;
      feedback = `Altering course to ${Math.round(crs)} degrees.`;
      break;
    }
    case 'WAIT_ANCHORAGE': {
      updatedVessel.holdingPosition = true;
      updatedVessel.targetSpeed = 0;
      updatedVessel.navStatus = 'ANCHORED';
      logTitle = `Command: ${vessel.name} ANCHOR / WAIT AT ANCHORAGE`;
      feedback = 'Dropping anchor at waiting anchorage.';
      break;
    }
    case 'ENTER_HARBOUR':
    case 'PROCEED_TO_BERTH': {
      if (!updatedVessel.entryAuthorized) {
        return { nextState: state, executed: false, feedback: 'Negative, awaiting formal VTS Entry Authorization.' };
      }
      if (!updatedVessel.route || updatedVessel.route.status !== 'LOCKED') {
        return { nextState: state, executed: false, feedback: 'Negative, navigation route must be locked first.' };
      }
      const ch = state.channels.find((c) => c.id === updatedVessel.assignedChannelId);
      if (ch && ch.status === 'CLOSED') {
        return { nextState: state, executed: false, feedback: `Negative, ${ch.name} is currently closed.` };
      }
      updatedVessel.holdingPosition = false;
      updatedVessel.followingRoute = true;
      updatedVessel.navStatus = 'ENTERING';
      updatedVessel.targetSpeed = 7;
      logTitle = `Command: ${vessel.name} ENTER HARBOUR`;
      feedback = 'Entering harbour on locked route.';
      break;
    }
    case 'DEPART': {
      if (!updatedVessel.departureAuthorized) {
        return { nextState: state, executed: false, feedback: 'Negative, awaiting departure authorization.' };
      }
      if (!updatedVessel.route || updatedVessel.route.status !== 'LOCKED') {
        return { nextState: state, executed: false, feedback: 'Negative, exit route must be locked.' };
      }
      updatedVessel.holdingPosition = false;
      updatedVessel.followingRoute = true;
      updatedVessel.navStatus = 'DEPARTING';
      updatedVessel.targetSpeed = 6;
      logTitle = `Command: ${vessel.name} PROCEED OUTBOUND`;
      feedback = 'Departing berth on locked exit route.';
      break;
    }
    case 'STAND_BY': {
      logTitle = `Command: ${vessel.name} STAND BY`;
      feedback = 'Standing by on working channel.';
      break;
    }
    case 'CONFIRM_STATUS': {
      logTitle = `Status Check: ${vessel.name}`;
      feedback = `Position ${Math.round(vessel.x)}, ${Math.round(vessel.z)}, speed ${vessel.speed.toFixed(1)} kt, heading ${Math.round(vessel.heading)}°, status ${vessel.navStatus}.`;
      break;
    }
    default:
      return { nextState: state, executed: false, feedback: 'Standing by.' };
  }

  updatedVessel = appendVesselHistory(updatedVessel, state.simTimeSec, logTitle);
  const vessels = state.vessels.map((v) => (v.id === vesselId ? updatedVessel : v));
  const logbook = addLog(state, 'TRAFFIC', logTitle, feedback);

  return {
    nextState: { ...state, vessels, logbook },
    executed: true,
    feedback,
  };
}

// Local deterministic maritime VHF parser fallback when API key or network is unavailable
export function parseLocalVhfInstruction(
  state: SimulationState,
  transcript: string,
  channel: number,
  selectedShipId: string | null
): {
  targetShipId: string;
  senderName: string;
  replyText: string;
  command: string;
  numericValue: number;
  proceduralRefusal: boolean;
} {
  const lower = transcript.toLowerCase();

  // Identify target vessel by name or partial name
  let targetShip = state.vessels.find((v) => {
    const cleanName = v.name.toLowerCase().replace(/^(mv|mt|ms|lng)\s+/i, '');
    return lower.includes(cleanName) || lower.includes(v.callSign.toLowerCase());
  });
  if (!targetShip && selectedShipId) {
    targetShip = state.vessels.find((v) => v.id === selectedShipId);
  }
  if (!targetShip) {
    targetShip = state.vessels.find((v) => v.navStatus !== 'DEPARTED');
  }

  if (!targetShip) {
    return {
      targetShipId: '',
      senderName: 'All Stations',
      replyText: 'Port Control, no active vessels in sector.',
      command: 'NONE',
      numericValue: -1,
      proceduralRefusal: false,
    };
  }

  const vts = state.vtsCallSign;
  let command = 'CONFIRM_STATUS';
  let numericValue = -1;

  if (/\bhold\b|\bwait\b|\bstand\s*fast\b/.test(lower)) {
    command = 'HOLD_POSITION';
  } else if (/\ball\s*stop\b|\bstop\b/.test(lower)) {
    command = 'STOP';
  } else if (/\breduce\s*speed\b|\bslow\b/.test(lower)) {
    command = 'REDUCE_SPEED';
    const match = lower.match(/(\d+(?:\.\d+)?)\s*(?:knot|kt|knots)?/);
    if (match) numericValue = Number(match[1]);
  } else if (/\bincrease\s*speed\b|\bspeed\s*up\b/.test(lower)) {
    command = 'INCREASE_SPEED';
    const match = lower.match(/(\d+(?:\.\d+)?)\s*(?:knot|kt|knots)?/);
    if (match) numericValue = Number(match[1]);
  } else if (/\banchor\b|\banchorage\b/.test(lower)) {
    command = 'WAIT_ANCHORAGE';
  } else if (/\bchange\s*course\b|\bturn\b|\bsteer\b|\bheading\b/.test(lower)) {
    command = 'CHANGE_COURSE';
    const match = lower.match(/(\d{1,3})\s*(?:deg|degrees)?/);
    if (match) numericValue = Number(match[1]);
  } else if (/\bmaintain\s*course\b|\bsteady\b/.test(lower)) {
    command = 'MAINTAIN_COURSE';
  } else if (/\bdepart\b|\bleave\b|\bexit\b/.test(lower)) {
    command = 'DEPART';
  } else if (/\benter\b|\bberth\b|\bchannel\s*alpha\b|\bproceed\b/.test(lower)) {
    command = targetShip.navStatus === 'READY_DEPART' ? 'DEPART' : 'ENTER_HARBOUR';
  } else if (/\bstand\s*by\b/.test(lower)) {
    command = 'STAND_BY';
  }

  // Validate against actual simulation truth!
  if (command === 'ENTER_HARBOUR') {
    const ch = state.channels.find((c) => c.id === (targetShip!.assignedChannelId ?? 'CH-ALPHA'));
    if (ch && ch.status === 'CLOSED') {
      return {
        targetShipId: targetShip.id,
        senderName: targetShip.name,
        replyText: `${vts}, ${targetShip.name}. Negative, ${ch.name} is currently closed. Holding outside entrance on channel ${channel}.`,
        command: 'NONE',
        numericValue: -1,
        proceduralRefusal: true,
      };
    }
    if (!targetShip.entryAuthorized) {
      return {
        targetShipId: targetShip.id,
        senderName: targetShip.name,
        replyText: `${vts}, ${targetShip.name}. Awaiting formal Entry Authorization and locked route before entering harbour.`,
        command: 'NONE',
        numericValue: -1,
        proceduralRefusal: true,
      };
    }
    if (!targetShip.route || targetShip.route.status !== 'LOCKED') {
      return {
        targetShipId: targetShip.id,
        senderName: targetShip.name,
        replyText: `${vts}, ${targetShip.name}. Our inbound route is not locked yet. Standing by for locked route.`,
        command: 'NONE',
        numericValue: -1,
        proceduralRefusal: true,
      };
    }
  }

  if (command === 'DEPART' && (!targetShip.departureAuthorized || targetShip.route?.status !== 'LOCKED')) {
    return {
      targetShipId: targetShip.id,
      senderName: targetShip.name,
      replyText: `${vts}, ${targetShip.name}. Awaiting departure authorization and locked exit route before casting off.`,
      command: 'NONE',
      numericValue: -1,
      proceduralRefusal: true,
    };
  }

  const replyMap: Record<string, string> = {
    HOLD_POSITION: `${vts}, ${targetShip.name}. Roger, holding position.`,
    STOP: `${vts}, ${targetShip.name}. All stop, taking way off the vessel.`,
    REDUCE_SPEED: `${vts}, ${targetShip.name}. Reducing speed to ${numericValue >= 0 ? numericValue : Math.max(2, Math.round(targetShip.speed - 3))} knots.`,
    INCREASE_SPEED: `${vts}, ${targetShip.name}. Increasing speed to ${numericValue > 0 ? numericValue : Math.round(targetShip.speed + 3)} knots.`,
    WAIT_ANCHORAGE: `${vts}, ${targetShip.name}. Proceeding to wait at anchorage.`,
    CHANGE_COURSE: `${vts}, ${targetShip.name}. Altering course to ${numericValue >= 0 ? numericValue : Math.round(normalizeDeg(targetShip.heading + 15))} degrees.`,
    MAINTAIN_COURSE: `${vts}, ${targetShip.name}. Maintaining present course ${Math.round(targetShip.heading)} degrees.`,
    ENTER_HARBOUR: `${vts}, ${targetShip.name}. Cleared to enter harbour on locked route. Proceeding inbound.`,
    DEPART: `${vts}, ${targetShip.name}. Cleared for departure on locked exit route. Casting off lines.`,
    STAND_BY: `${vts}, ${targetShip.name}. Standing by on VHF channel ${channel}.`,
    CONFIRM_STATUS: `${vts}, ${targetShip.name}. Speed ${targetShip.speed.toFixed(1)} knots, heading ${Math.round(targetShip.heading)} degrees, status ${targetShip.navStatus.replace(/_/g, ' ')}.`,
  };

  return {
    targetShipId: targetShip.id,
    senderName: targetShip.name,
    replyText: replyMap[command] ?? `${vts}, ${targetShip.name}. Copy, standing by.`,
    command,
    numericValue,
    proceduralRefusal: false,
  };
}

export function setChannelSignalAndStatus(
  state: SimulationState,
  channelId: string,
  status: Channel['status'],
  signalState: IalaSignalState
): SimulationState {
  const channels = state.channels.map((ch) =>
    ch.id === channelId ? { ...ch, status, signalState } : ch
  );
  const targetCh = channels.find((c) => c.id === channelId);
  const logbook = addLog(
    state,
    'TRAFFIC',
    `Channel Signal Updated: ${targetCh?.name ?? channelId}`,
    `Status set to ${status} · IALA Signal: ${signalState.replace(/_/g, ' ')}`,
    status === 'CLOSED' ? 'ALERT' : status === 'RESTRICTED' ? 'WARN' : 'INFO'
  );
  return { ...state, channels, logbook };
}

export function setWeatherCondition(state: SimulationState, condition: WeatherCondition): SimulationState {
  const weather = createWeatherForPreset('DYNAMIC', condition);
  const logbook = addLog(
    state,
    'SYSTEM',
    `Weather Condition Updated: ${condition.replace(/_/g, ' ')}`,
    `Wind ${weather.windSpeedKnots} kt @ ${weather.windDirDeg}° · Visibility ${weather.visibilityNm} NM · Sea State ${weather.seaState}`,
    condition === 'THUNDERSTORM' || condition === 'FOG' ? 'WARN' : 'INFO'
  );
  return { ...state, weather, logbook };
}
