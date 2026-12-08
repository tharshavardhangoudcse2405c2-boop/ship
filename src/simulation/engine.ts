import {
  Berth,
  Channel,
  CpaAlert,
  EmergencyEvent,
  EmergencyType,
  IalaSignalState,
  LogCategory,
  LogEntry,
  NotificationBanner,
  RadioMessage,
  RouteStatus,
  ShipRoute,
  SimulationState,
  Vessel,
  Waypoint,
  WeatherCondition,
} from './types';
import { VESSEL_TEMPLATES, createWeatherForPreset, formatSimTime } from './portData';

const KNOT_TO_WORLD_PER_SEC = 1.05;
const METERS_PER_NM = 1852;

let idCounter = 200;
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
  shipName: string,
  category: LogCategory,
  action: string,
  status: string,
  result: string,
  severity: 'INFO' | 'WARN' | 'ALERT' = 'INFO'
): LogEntry[] {
  const entry: LogEntry = {
    id: nextId('log'),
    simTime: formatSimTime(state.simTimeSec),
    shipName,
    category,
    action,
    status,
    result,
    severity,
  };
  return [entry, ...state.logbook].slice(0, 300);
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
  return [entry, ...state.radioHistory].slice(0, 150);
}

export function addNotification(
  state: SimulationState,
  notif: Omit<NotificationBanner, 'id' | 'simTime'>
): NotificationBanner[] {
  const entry: NotificationBanner = {
    ...notif,
    id: nextId('ntf'),
    simTime: formatSimTime(state.simTimeSec),
  };
  return [entry, ...state.notifications].slice(0, 12);
}

export function appendVesselHistory(vessel: Vessel, simTimeSec: number, text: string): Vessel {
  return {
    ...vessel,
    actionHistory: [{ simTime: formatSimTime(simTimeSec), text }, ...vessel.actionHistory].slice(0, 40),
  };
}

export function isBerthCompatible(berth: Berth, vessel: Vessel): { ok: boolean; reason?: string } {
  if (berth.status === 'MAINTENANCE') return { ok: false, reason: `Berth ${berth.code} is under maintenance.` };
  if (berth.status === 'OCCUPIED' && berth.currentVesselId !== vessel.id) {
    return { ok: false, reason: `Berth ${berth.code} is occupied.` };
  }
  if (berth.status === 'RESERVED' && berth.currentVesselId && berth.currentVesselId !== vessel.id) {
    return { ok: false, reason: `Berth ${berth.code} is reserved for another ship.` };
  }
  if (vessel.length > berth.maxLength) {
    return { ok: false, reason: `Vessel length (${vessel.length}m) exceeds berth max (${berth.maxLength}m).` };
  }
  if (vessel.width > berth.maxWidth) {
    return { ok: false, reason: `Vessel beam (${vessel.width}m) exceeds berth max (${berth.maxWidth}m).` };
  }
  if (vessel.draft > berth.maxDraft) {
    return { ok: false, reason: `Vessel draft (${vessel.draft}m) exceeds berth depth (${berth.maxDraft}m).` };
  }
  if (vessel.type === 'LNG_CARRIER' && berth.terminalType !== 'LNG') {
    return { ok: false, reason: `LNG carriers must use CryoGas LNG Terminal.` };
  }
  if (vessel.type === 'OIL_TANKER' && berth.terminalType !== 'OIL' && berth.terminalType !== 'SHIPYARD') {
    return { ok: false, reason: `Oil tankers must berth at Oil Terminal.` };
  }
  if (vessel.type === 'PASSENGER' && berth.terminalType !== 'PASSENGER') {
    return { ok: false, reason: `Passenger vessels require Passenger Terminal.` };
  }
  return { ok: true };
}

export function findBestCompatibleBerth(
  berths: Berth[],
  vessel: Vessel,
  excludeBerthId?: string | null
): Berth | null {
  const candidates = berths.filter((b) => {
    if (excludeBerthId && b.id === excludeBerthId) return false;
    return isBerthCompatible(b, vessel).ok;
  });
  if (candidates.length === 0) return null;
  // Prefer matching terminal type first
  const exact = candidates.find((b) => b.terminalType === vessel.requestedTerminal);
  return exact ?? candidates[0];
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

export function evaluateRouteSafety(
  state: SimulationState,
  vessel: Vessel,
  waypoints: Waypoint[],
  channelId: string | null,
  routeId: string
): {
  conflicts: string[];
  safetyWarnings: string[];
  safetyStatus: 'SAFE' | 'REVIEW_REQUIRED' | 'UNSAFE';
  reservedChannelIds: string[];
} {
  const conflicts: string[] = [];
  const safetyWarnings: string[] = [];
  const reservedChannelIds: string[] = channelId ? [channelId] : [];

  if (channelId) {
    const ch = state.channels.find((c) => c.id === channelId);
    if (ch) {
      if (ch.status === 'CLOSED') {
        conflicts.push(`${ch.name} is CLOSED.`);
      } else if (ch.status === 'RESTRICTED') {
        safetyWarnings.push(`${ch.name} is RESTRICTED — reduced speed required.`);
      }
      if (vessel.draft > ch.maxDraft) {
        conflicts.push(`Vessel draft (${vessel.draft}m) exceeds channel depth (${ch.maxDraft}m).`);
      }
      if (ch.lockedByRouteId && ch.lockedByRouteId !== routeId) {
        const other = state.vessels.find((v) => v.route?.id === ch.lockedByRouteId);
        if (other) {
          safetyWarnings.push(`Shared corridor timing with ${other.name} (${ch.id}).`);
        }
      }
    }
  }

  for (const wp of waypoints) {
    for (const rz of state.restrictedZones) {
      const hw = rz.width / 2;
      const hh = rz.height / 2;
      if (wp.x >= rz.x - hw && wp.x <= rz.x + hw && wp.z >= rz.z - hh && wp.z <= rz.z + hh) {
        if (vessel.draft > rz.minDepthMeters) {
          conflicts.push(`Waypoint "${wp.label ?? 'WP'}" enters ${rz.name} (Depth ${rz.minDepthMeters}m).`);
        } else {
          safetyWarnings.push(`Waypoint "${wp.label ?? 'WP'}" skirts ${rz.name}.`);
        }
      }
    }
  }

  if (state.weather.visibilityNm < 1.5) {
    safetyWarnings.push(`Low visibility (${state.weather.visibilityNm.toFixed(1)} NM) — radar escort advised.`);
  }
  if (state.weather.windSpeedKnots >= 25) {
    safetyWarnings.push(`High wind (${state.weather.windSpeedKnots} kt) — tugboat escort strongly recommended.`);
  }
  if (vessel.length >= 220 && vessel.tugboatIds.length === 0) {
    safetyWarnings.push('Vessel LOA >= 220m: assign tugboat prior to berthing.');
  }

  const safetyStatus: 'SAFE' | 'REVIEW_REQUIRED' | 'UNSAFE' =
    conflicts.length > 0 ? 'UNSAFE' : safetyWarnings.length > 0 ? 'REVIEW_REQUIRED' : 'SAFE';

  return { conflicts, safetyWarnings, safetyStatus, reservedChannelIds };
}

/**
 * Core AI Automatic Route Generation & Locking Engine.
 * The AI checks ship specs, berth compatibility, channel status, weather & traffic,
 * builds a safe waypoint path, assigns & locks it automatically, and requests player approval.
 */
export function generateAndLockAiRoute(
  state: SimulationState,
  vesselId: string,
  direction: 'INBOUND' | 'OUTBOUND',
  alternativeAttempt = 0
): SimulationState {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel) return state;

  let berths = state.berths.map((b) => ({ ...b }));
  let channels = state.channels.map((c) => ({ ...c }));

  // Unlock any previous route held by this vessel
  if (vessel.route) {
    channels = channels.map((c) =>
      c.lockedByRouteId === vessel.route?.id ? { ...c, lockedByRouteId: null } : c
    );
  }

  const routeId = nextId('rt');
  let assignedBerthId = vessel.assignedBerthId;
  let channelId = direction === 'INBOUND' ? 'CH-ALPHA' : 'CH-BRAVO';

  if (direction === 'INBOUND') {
    const curBerth = berths.find((b) => b.id === assignedBerthId);
    const shouldReassign =
      !curBerth ||
      !isBerthCompatible(curBerth, vessel).ok ||
      (alternativeAttempt > 0 && findBestCompatibleBerth(berths, vessel, assignedBerthId) !== null);

    if (shouldReassign) {
      const best = findBestCompatibleBerth(
        berths,
        vessel,
        alternativeAttempt > 0 ? assignedBerthId : null
      );
      if (best) {
        // Release old reservation if we had one
        berths = berths.map((b) =>
          b.currentVesselId === vessel.id && b.status === 'RESERVED'
            ? { ...b, status: 'AVAILABLE', currentVesselId: null }
            : b
        );
        berths = berths.map((b) =>
          b.id === best.id ? { ...b, status: 'RESERVED', currentVesselId: vessel.id } : b
        );
        assignedBerthId = best.id;
      }
    }
  }

  const targetBerth = berths.find((b) => b.id === assignedBerthId);
  const altOffsetZ = alternativeAttempt === 0 ? 0 : alternativeAttempt % 2 === 1 ? -40 : 40;
  const wps: Waypoint[] = [];

  if (direction === 'INBOUND') {
    if (!targetBerth) {
      // No compatible berth free -> route to Outer Anchorage North
      wps.push(
        { id: nextId('wp'), x: 1620, z: -380, label: 'Anchorage App', speedLimit: 7 },
        { id: nextId('wp'), x: 1420, z: -720, label: 'Outer Anchorage N', speedLimit: 3 }
      );
    } else {
      const startX = Math.max(vessel.x - 60, 1520);
      if (alternativeAttempt > 0) {
        wps.push({ id: nextId('wp'), x: startX, z: -180 + altOffsetZ, label: 'Alt Pilot Gate', speedLimit: 9 });
      } else {
        wps.push({ id: nextId('wp'), x: startX, z: -100, label: 'PBS-1 Pilot', speedLimit: 10 });
      }
      wps.push(
        { id: nextId('wp'), x: 960, z: -85 + altOffsetZ * 0.5, label: 'Alpha Outer', speedLimit: 9 },
        { id: nextId('wp'), x: 420, z: -65, label: 'Breakwater Gate', speedLimit: 7 },
        { id: nextId('wp'), x: -320, z: -60 + altOffsetZ * 0.4, label: 'Turning Basin', speedLimit: 5 }
      );
      if (targetBerth.terminalType === 'OIL' || targetBerth.terminalType === 'LNG') {
        wps.push({ id: nextId('wp'), x: -160, z: -340, label: 'Energy Spur', speedLimit: 4.5 });
      } else if (
        targetBerth.terminalType === 'PASSENGER' ||
        targetBerth.terminalType === 'RORO' ||
        targetBerth.terminalType === 'SHIPYARD'
      ) {
        wps.push({ id: nextId('wp'), x: -480, z: 260, label: 'South Basin', speedLimit: 4.5 });
      }
      wps.push(
        { id: nextId('wp'), x: targetBerth.approachX, z: targetBerth.approachZ, label: `${targetBerth.code} App`, speedLimit: 3.5 },
        { id: nextId('wp'), x: targetBerth.x, z: targetBerth.z, label: targetBerth.code, speedLimit: 2.0 }
      );
    }
  } else {
    if (targetBerth) {
      wps.push({
        id: nextId('wp'),
        x: targetBerth.approachX,
        z: targetBerth.approachZ,
        label: `Clear ${targetBerth.code}`,
        speedLimit: 3.5,
      });
    }
    wps.push(
      { id: nextId('wp'), x: -360, z: 75 + altOffsetZ * 0.4, label: 'Basin Outbound', speedLimit: 6 },
      { id: nextId('wp'), x: 420, z: 75, label: 'Exit Gate', speedLimit: 8 },
      { id: nextId('wp'), x: 1200, z: 85 + altOffsetZ * 0.5, label: 'Bravo Outer', speedLimit: 11 },
      { id: nextId('wp'), x: 2250, z: 95, label: 'Open Sea', speedLimit: 14 }
    );
  }

  const metrics = computeRouteMetrics(wps, 8);
  const evalRes = evaluateRouteSafety(state, vessel, wps, channelId, routeId);

  const routeStatus: RouteStatus =
    evalRes.safetyStatus === 'UNSAFE'
      ? 'WARNING_REVIEW'
      : evalRes.safetyStatus === 'REVIEW_REQUIRED'
      ? 'WARNING_REVIEW'
      : 'AWAITING_APPROVAL';

  // AI automatically locks the route on the channel
  channels = channels.map((c) =>
    c.id === channelId && c.status !== 'CLOSED' ? { ...c, lockedByRouteId: routeId } : c
  );

  const route: ShipRoute = {
    id: routeId,
    vesselId: vessel.id,
    direction,
    destinationLabel:
      direction === 'INBOUND'
        ? targetBerth
          ? `${targetBerth.code} (${targetBerth.terminalName})`
          : 'Outer Anchorage N (All Berths Occupied)'
        : 'Open Sea (Channel Bravo)',
    channelId,
    waypoints: wps,
    status: routeStatus,
    locked: true,
    alternativeAttempt,
    totalDistanceNm: metrics.totalDistanceNm,
    estimatedMinutes: metrics.estimatedMinutes,
    conflicts: evalRes.conflicts,
    safetyWarnings: evalRes.safetyWarnings,
    safetyStatus: evalRes.safetyStatus,
    reservedChannelIds: evalRes.reservedChannelIds,
  };

  const vessels = state.vessels.map((v) =>
    v.id === vessel.id
      ? appendVesselHistory(
          {
            ...v,
            assignedBerthId,
            assignedChannelId: channelId,
            route,
            currentWaypointIdx: 0,
            followingRoute: false,
            entryAuthorized: direction === 'INBOUND' ? false : v.entryAuthorized,
            departureAuthorized: direction === 'OUTBOUND' ? false : v.departureAuthorized,
          },
          state.simTimeSec,
          `${alternativeAttempt > 0 ? 'Alternative ' : ''}AI route (${route.totalDistanceNm} NM) generated, assigned & locked. Awaiting player approval.`
        )
      : v
  );

  const logAction =
    alternativeAttempt > 0 ? 'AI Generated & Locked Alternative Route' : `AI Generated & Locked ${direction} Route`;
  const logbook = addLog(
    state,
    vessel.name,
    'ROUTE',
    logAction,
    'LOCKED · AWAITING APPROVAL',
    `${route.destinationLabel} · ${route.totalDistanceNm} NM`
  );

  const notifications = addNotification(state, {
    code: alternativeAttempt > 0 ? 'ALTERNATIVE ROUTE GENERATED' : 'NEW ROUTE AWAITING APPROVAL',
    message: `${vessel.name}: ${route.destinationLabel} (${route.totalDistanceNm} NM) ready for review.`,
    severity: routeStatus === 'WARNING_REVIEW' ? 'WARN' : 'INFO',
    vesselId: vessel.id,
  });

  const radioHistory = addRadioMsg(state, {
    channel: 12,
    sender: state.vtsCallSign,
    recipient: vessel.name,
    role: 'PORT_CONTROL',
    text: `${vessel.name}, ${state.vtsCallSign}. ${
      alternativeAttempt > 0 ? 'An alternative' : 'A'
    } ${direction.toLowerCase()} route has been assigned and locked. Stand by for route approval.`,
  });

  return {
    ...state,
    berths,
    channels,
    vessels,
    logbook,
    notifications,
    radioHistory,
  };
}

export function approveShipRoute(state: SimulationState, vesselId: string): SimulationState {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel?.route) return state;

  const updatedRoute: ShipRoute = {
    ...vessel.route,
    status: 'APPROVED',
    rejectionReason: undefined,
  };

  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          { ...v, route: updatedRoute },
          state.simTimeSec,
          `Route APPROVED by Port Control (${updatedRoute.destinationLabel}). Awaiting movement authorization.`
        )
      : v
  );

  const logbook = addLog(
    state,
    vessel.name,
    'ROUTE',
    'Route Approved by Officer',
    'APPROVED (GREEN)',
    `Movement still requires separate ${updatedRoute.direction === 'INBOUND' ? 'Entry' : 'Departure'} Authorization.`
  );

  const notifications = addNotification(state, {
    code: 'ROUTE APPROVED',
    message: `${vessel.name} route approved. Next: ${
      updatedRoute.direction === 'INBOUND' ? 'Authorize Entry' : 'Authorize Departure'
    } when ready.`,
    severity: 'SUCCESS',
    vesselId,
  });

  const radioHistory = addRadioMsg(state, {
    channel: 12,
    sender: state.vtsCallSign,
    recipient: vessel.name,
    role: 'PORT_CONTROL',
    text: `${vessel.name}, ${state.vtsCallSign}. Your route has been approved. Await ${
      updatedRoute.direction === 'INBOUND' ? 'entry' : 'departure'
    } authorization.`,
  });

  return {
    ...state,
    vessels,
    logbook,
    notifications,
    radioHistory,
    career: {
      ...state.career,
      routesApproved: state.career.routesApproved + 1,
      score: state.career.score + 15,
    },
  };
}

export function rejectShipRoute(
  state: SimulationState,
  vesselId: string,
  reason = 'Officer requested alternative routing due to traffic or harbour conditions.'
): SimulationState {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel?.route) return state;

  const nextAttempt = vessel.route.alternativeAttempt + 1;
  const dir = vessel.route.direction;

  const rejectedRoute: ShipRoute = {
    ...vessel.route,
    status: 'REJECTED',
    rejectionReason: reason,
  };

  let intermediate: SimulationState = {
    ...state,
    vessels: state.vessels.map((v) =>
      v.id === vesselId
        ? appendVesselHistory({ ...v, route: rejectedRoute }, state.simTimeSec, `Route REJECTED: ${reason}`)
        : v
    ),
    logbook: addLog(state, vessel.name, 'ROUTE', 'Route Rejected by Officer', 'REJECTED (RED)', reason, 'WARN'),
    notifications: addNotification(state, {
      code: 'ROUTE REJECTED',
      message: `${vessel.name} route rejected. AI is generating an alternative locked route.`,
      severity: 'WARN',
      vesselId,
    }),
    radioHistory: addRadioMsg(state, {
      channel: 12,
      sender: state.vtsCallSign,
      recipient: vessel.name,
      role: 'PORT_CONTROL',
      text: `${vessel.name}, ${state.vtsCallSign}. Previous route rejected. Stand by for alternative route assignment.`,
    }),
    career: {
      ...state.career,
      routesRejected: state.career.routesRejected + 1,
    },
  };

  // Immediately generate and lock alternative route!
  return generateAndLockAiRoute(intermediate, vesselId, dir, nextAttempt);
}

export function authorizeVesselEntry(
  state: SimulationState,
  vesselId: string
): { nextState: SimulationState; ok: boolean; reason?: string } {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel) return { nextState: state, ok: false, reason: 'Blocked: Vessel not found.' };
  if (!vessel.route) {
    return { nextState: state, ok: false, reason: 'Blocked: No AI route assigned yet.' };
  }
  if (vessel.route.status !== 'APPROVED') {
    return {
      nextState: state,
      ok: false,
      reason: 'Blocked: You must APPROVE the assigned route before authorizing entry.',
    };
  }
  if (!vessel.assignedBerthId) {
    return { nextState: state, ok: false, reason: 'Blocked: No compatible berth assigned.' };
  }
  const ch = state.channels.find((c) => c.id === (vessel.route?.channelId ?? 'CH-ALPHA'));
  if (ch && ch.status === 'CLOSED') {
    return { nextState: state, ok: false, reason: `Blocked: ${ch.name} is CLOSED.` };
  }
  if (state.allTrafficStopped) {
    return { nextState: state, ok: false, reason: 'Blocked: All harbour traffic is currently stopped due to emergency.' };
  }

  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          {
            ...v,
            entryAuthorized: true,
            berthConfirmed: true,
            holdingPosition: false,
            followingRoute: true,
            navStatus: 'ENTERING',
            targetSpeed: 8,
          },
          state.simTimeSec,
          `ENTRY AUTHORIZED via ${ch?.name ?? 'Main Entry Channel'} to ${v.assignedBerthId}.`
        )
      : v
  );

  let radioHistory = addRadioMsg(state, {
    channel: 12,
    sender: state.vtsCallSign,
    recipient: vessel.name,
    role: 'PORT_CONTROL',
    text: `${vessel.name}, ${state.vtsCallSign}. Entry authorized. Proceed along your approved route to berth ${vessel.assignedBerthId}.`,
  });
  radioHistory = [
    {
      id: nextId('rad'),
      simTime: formatSimTime(state.simTimeSec),
      channel: 12,
      sender: vessel.name,
      recipient: state.vtsCallSign,
      role: 'SHIP_CAPTAIN' as const,
      text: `Entry authorization received. Proceeding along approved route.`,
    },
    ...radioHistory,
  ].slice(0, 150);

  const logbook = addLog(
    state,
    vessel.name,
    'ARRIVAL',
    'Entry Authorized',
    'PROCEEDING INBOUND',
    `Following approved route to berth ${vessel.assignedBerthId}.`
  );

  return {
    nextState: { ...state, vessels, radioHistory, logbook },
    ok: true,
  };
}

export function authorizeVesselDeparture(
  state: SimulationState,
  vesselId: string
): { nextState: SimulationState; ok: boolean; reason?: string } {
  const vessel = state.vessels.find((v) => v.id === vesselId);
  if (!vessel) return { nextState: state, ok: false, reason: 'Blocked: Vessel not found.' };
  if (!vessel.route || vessel.route.direction !== 'OUTBOUND') {
    return { nextState: state, ok: false, reason: 'Blocked: Outbound exit route not generated yet.' };
  }
  if (vessel.route.status !== 'APPROVED') {
    return {
      nextState: state,
      ok: false,
      reason: 'Blocked: You must APPROVE the exit route before authorizing departure.',
    };
  }
  const ch = state.channels.find((c) => c.id === (vessel.route?.channelId ?? 'CH-BRAVO'));
  if (ch && ch.status === 'CLOSED') {
    return { nextState: state, ok: false, reason: `Blocked: ${ch.name} is CLOSED.` };
  }
  if (state.allTrafficStopped) {
    return { nextState: state, ok: false, reason: 'Blocked: Harbour traffic is stopped.' };
  }

  const berths = state.berths.map((b) =>
    b.id === vessel.assignedBerthId
      ? { ...b, status: 'AVAILABLE' as const, currentVesselId: null, expectedAvailableTime: 'NOW' }
      : b
  );

  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          {
            ...v,
            departureAuthorized: true,
            holdingPosition: false,
            followingRoute: true,
            navStatus: 'DEPARTING',
            targetSpeed: 7,
            currentWaypointIdx: 0,
          },
          state.simTimeSec,
          `DEPARTURE AUTHORIZED via ${ch?.name ?? 'Channel Bravo'}.`
        )
      : v
  );

  let radioHistory = addRadioMsg(state, {
    channel: 12,
    sender: state.vtsCallSign,
    recipient: vessel.name,
    role: 'PORT_CONTROL',
    text: `${vessel.name}, ${state.vtsCallSign}. Departure authorized via ${ch?.name ?? 'Channel Bravo'}. Proceed along approved exit route.`,
  });
  radioHistory = [
    {
      id: nextId('rad'),
      simTime: formatSimTime(state.simTimeSec),
      channel: 12,
      sender: vessel.name,
      recipient: state.vtsCallSign,
      role: 'SHIP_CAPTAIN' as const,
      text: `Departure authorization received. Casting off and proceeding outbound.`,
    },
    ...radioHistory,
  ].slice(0, 150);

  const logbook = addLog(
    state,
    vessel.name,
    'DEPARTURE',
    'Departure Authorized',
    'PROCEEDING OUTBOUND',
    `Departed ${vessel.assignedBerthId ?? 'berth'} via ${ch?.name ?? 'Channel Bravo'}.`
  );

  return {
    nextState: { ...state, berths, vessels, radioHistory, logbook },
    ok: true,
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
  let notifications = state.notifications;
  let berths = state.berths.map((b) => ({ ...b }));
  let channels = state.channels.map((c) => ({ ...c }));
  let pilots = state.pilots.map((p) => ({ ...p }));
  let tugboats = state.tugboats.map((t) => ({ ...t }));
  let pilotBoats = state.pilotBoats.map((pb) => ({ ...pb }));
  let serviceBoats = state.serviceBoats.map((sb) => ({ ...sb }));
  let emergencies = state.emergencies.map((e) => ({ ...e }));
  const career = { ...state.career };

  const helperLog = (
    shipName: string,
    cat: LogCategory,
    action: string,
    status: string,
    result: string,
    sev: 'INFO' | 'WARN' | 'ALERT' = 'INFO'
  ) => {
    logbook = [
      { id: nextId('log'), simTime: formatSimTime(newSimTimeSec), shipName, category: cat, action, status, result, severity: sev },
      ...logbook,
    ].slice(0, 300);
  };

  const helperRadio = (msg: Omit<RadioMessage, 'id' | 'simTime'>) => {
    radioHistory = [{ ...msg, id: nextId('rad'), simTime: formatSimTime(newSimTimeSec) }, ...radioHistory].slice(0, 150);
  };

  const helperNotif = (ntf: Omit<NotificationBanner, 'id' | 'simTime'>) => {
    notifications = [{ ...ntf, id: nextId('ntf'), simTime: formatSimTime(newSimTimeSec) }, ...notifications].slice(0, 12);
  };

  const weather = { ...state.weather };
  if (Math.floor(newSimTimeSec / 120) !== Math.floor(state.simTimeSec / 120)) {
    const windDelta = Math.sin(newSimTimeSec * 0.01) * 1.2;
    weather.windSpeedKnots = Math.max(4, Math.min(42, Number((weather.windSpeedKnots + windDelta).toFixed(1))));
    weather.tideMeters = Number((2.2 + Math.sin(newSimTimeSec / 3600) * 1.1).toFixed(2));
  }

  const shipsNeedingDepartureRoute: string[] = [];

  let vessels = state.vessels.map((orig) => {
    let v = { ...orig };
    if (v.navStatus === 'DEPARTED') return v;

    if (v.navStatus === 'CARGO_OPS') {
      if (v.cargoProgress < 100) {
        const rate = v.type === 'RORO' ? 2.0 : 1.1;
        v.cargoProgress = Math.min(100, v.cargoProgress + rate * dt);
        if (v.cargoProgress >= 100 && !v.departureRequested) {
          v.navStatus = 'READY_DEPART';
          v.departureRequested = true;
          v.requestedDepartureTime = formatSimTime(newSimTimeSec + 120);
          v = appendVesselHistory(v, newSimTimeSec, 'Cargo complete. Requesting departure clearance.');
          helperLog(v.name, 'DEPARTURE', 'New Departure Request', 'REQUESTED', `At ${v.assignedBerthId ?? 'Berth'}`);
          helperNotif({
            code: 'NEW DEPARTURE REQUEST',
            message: `${v.name} completed cargo at ${v.assignedBerthId} and requests departure.`,
            severity: 'INFO',
            vesselId: v.id,
          });
          helperRadio({
            channel: 12,
            sender: v.name,
            recipient: state.vtsCallSign,
            role: 'SHIP_CAPTAIN',
            text: `${state.vtsCallSign}, ${v.name} at berth ${v.assignedBerthId ?? ''}. Cargo complete, requesting departure clearance.`,
          });
          shipsNeedingDepartureRoute.push(v.id);
        }
      }
      return v;
    }

    if (v.navStatus === 'BERTHED' || v.navStatus === 'READY_DEPART') {
      v.speed = 0;
      v.targetSpeed = 0;
      return v;
    }

    const isInboundWaiting =
      (v.navStatus === 'APPROACHING' || v.navStatus === 'WAITING_AUTH' || v.navStatus === 'HOLDING') &&
      !v.entryAuthorized;

    let desiredSpeed = v.targetSpeed;
    let desiredCourse = v.targetCourse ?? v.heading;

    if (state.allTrafficStopped || v.holdingPosition) {
      desiredSpeed = 0;
    } else if (v.emergency === 'ENGINE_FAILURE') {
      desiredSpeed = 0;
    } else if (v.emergency === 'STEERING_FAILURE') {
      desiredCourse = normalizeDeg(v.heading + 12 * dt);
    } else if (isInboundWaiting) {
      if (v.x <= 1500) {
        desiredSpeed = 0;
        v.navStatus = 'WAITING_AUTH';
      } else {
        desiredSpeed = 6;
        desiredCourse = bearingDeg(v.x, v.z, 1520, v.z);
      }
    } else if (
      v.followingRoute &&
      v.route &&
      v.route.status === 'APPROVED' &&
      v.route.locked &&
      v.route.waypoints.length > 0
    ) {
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
          } else if (v.navStatus === 'ENTERING' || v.navStatus === 'BERTHING') {
            const berth = berths.find((b) => b.id === v.assignedBerthId);
            if (berth) {
              v.x = berth.x;
              v.z = berth.z;
              v.heading = berth.heading;
              v.speed = 0;
              v.targetSpeed = 0;
              v.followingRoute = false;
              v.navStatus = 'CARGO_OPS';
              v.cargoProgress = 10;
              berth.status = 'OCCUPIED';
              berth.currentVesselId = v.id;
              if (v.route.channelId) {
                const unlockCh = channels.find((c) => c.id === v.route?.channelId);
                if (unlockCh && unlockCh.lockedByRouteId === v.route.id) unlockCh.lockedByRouteId = null;
              }
              v.route = { ...v.route, status: 'CANCELLED', locked: false };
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
              v = appendVesselHistory(v, newSimTimeSec, `Safely berthed at ${berth.code}. Cargo operations started.`);
              helperLog(v.name, 'BERTH', 'Berthing Completed', 'OCCUPIED (RED)', `All fast at ${berth.code}`);
              helperRadio({
                channel: 12,
                sender: v.name,
                recipient: state.vtsCallSign,
                role: 'SHIP_CAPTAIN',
                text: `${state.vtsCallSign}, ${v.name} all fast alongside ${berth.code}.`,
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
            v = appendVesselHistory(v, newSimTimeSec, 'Safely exited harbour and cleared VTS sector.');
            helperLog(v.name, 'DEPARTURE', 'Harbour Exit Completed', 'DEPARTED', 'Cleared sea buoy safely');
            helperRadio({
              channel: 12,
              sender: v.name,
              recipient: state.vtsCallSign,
              role: 'SHIP_CAPTAIN',
              text: `${state.vtsCallSign}, ${v.name} passing sea buoy outward bound. Good watch.`,
            });
            return v;
          }
        } else {
          desiredCourse = bearingDeg(v.x, v.z, wp.x, wp.z);
          const wpSpeed = wp.speedLimit ?? 8;
          const chSpeed = ch?.speedLimit ?? 10;
          const weatherPenalty = weather.visibilityNm < 1.5 ? 0.75 : 1.0;
          desiredSpeed = Math.min(v.targetSpeed > 0 ? v.targetSpeed : wpSpeed, wpSpeed, chSpeed) * weatherPenalty;
          if (isLastWp && distToWp < 180 && v.navStatus === 'ENTERING') {
            v.navStatus = 'BERTHING';
            desiredSpeed = Math.min(desiredSpeed, 3.2);
          }
        }
      }
    }

    if (v.speed < desiredSpeed) {
      v.speed = Math.min(desiredSpeed, v.speed + v.acceleration * dt);
    } else if (v.speed > desiredSpeed) {
      v.speed = Math.max(desiredSpeed, v.speed - v.deceleration * dt);
    }

    const thrusters = v.navStatus === 'BERTHING' ? 1.5 : 1.0;
    const turnMultiplier = (v.tugboatIds.length > 0 ? 1.65 : Math.max(0.6, Math.min(1.2, v.speed / 5))) * thrusters;
    const maxTurn = v.turnRateDegPerSec * turnMultiplier * dt;
    const diff = shortestAngleDiff(v.heading, desiredCourse);
    if (Math.abs(diff) <= maxTurn) {
      v.heading = normalizeDeg(desiredCourse);
    } else {
      v.heading = normalizeDeg(v.heading + Math.sign(diff) * maxTurn);
    }

    const hdgRad = (v.heading * Math.PI) / 180;
    const vx = Math.sin(hdgRad) * v.speed * KNOT_TO_WORLD_PER_SEC;
    const vz = -Math.cos(hdgRad) * v.speed * KNOT_TO_WORLD_PER_SEC;

    const windRad = ((weather.windDirDeg + 180) * Math.PI) / 180;
    const driftFactor = v.speed < 0.2 ? 0 : 0.015;
    const wx = Math.sin(windRad) * weather.windSpeedKnots * driftFactor;
    const wz = -Math.cos(windRad) * weather.windSpeedKnots * driftFactor;

    v.x += (vx + wx) * dt;
    v.z += (vz + wz) * dt;
    v.cog = v.speed > 0.3 ? bearingDeg(0, 0, vx + wx, vz + wz) : v.heading;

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
          const pil = pilots.find((p) => p.id === unit.assignedPilotId);
          if (pil) {
            pil.status = 'ONBOARD';
            pil.locationLabel = `Onboard ${target.name}`;
          }
          vessels = vessels.map((v) =>
            v.id === target.id
              ? appendVesselHistory({ ...v, pilotBoarded: true }, newSimTimeSec, `Pilot boarded via ${unit.name}.`)
              : v
          );
          helperLog(target.name, 'PILOT', 'Pilot Boarded', 'ONBOARD', `${pil?.name ?? 'Pilot'} safely onboard`);
          helperRadio({
            channel: 9,
            sender: unit.name,
            recipient: state.vtsCallSign,
            role: 'PILOT',
            text: `${state.vtsCallSign}, ${unit.name}. Pilot safely onboard ${target.name}.`,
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

  // Update Service Boats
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
        const tz = targetShip ? targetShip.z + 45 : emg.z + 40;
        const dist = distanceMeters(boat.x, boat.z, tx, tz);
        if (dist < 40) {
          boat.status = 'ON_SCENE';
          boat.speed = targetShip ? targetShip.speed : 0;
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
      (updated.type === 'FIRE_ONBOARD' && fireOnScene && updated.elapsedActiveSec > 14) ||
      (updated.type === 'ENGINE_FAILURE' && (tugAssisting || rescueOnScene) && updated.elapsedActiveSec > 16) ||
      (updated.type === 'STEERING_FAILURE' && tugAssisting && updated.elapsedActiveSec > 14) ||
      (rescueOnScene && updated.elapsedActiveSec > 14);

    if (canResolve) {
      updated.active = false;
      updated.resolved = true;
      career.emergenciesResolved += 1;
      career.score += 75;
      if (ship) {
        vessels = vessels.map((v) =>
          v.id === ship.id
            ? appendVesselHistory({ ...v, emergency: 'NONE' }, newSimTimeSec, `Emergency (${updated.type}) resolved.`)
            : v
        );
      }
      helperLog(ship?.name ?? 'PORT', 'EMERGENCY', 'Emergency Resolved', 'CLEARED', updated.title);
      helperRadio({
        channel: 16,
        sender: ship ? ship.name : 'Emergency Services',
        recipient: state.vtsCallSign,
        role: 'EMERGENCY',
        text: `${state.vtsCallSign}, incident involving ${ship?.name ?? 'vessel'} is under control and resolved.`,
      });
    }
    return updated;
  });

  // Spawn Incoming AI Traffic & Automatically Generate/Lock Route!
  let nextTrafficSpawnInSec = state.nextTrafficSpawnInSec - dt;
  const activeCount = vessels.filter((v) => v.navStatus !== 'DEPARTED').length;
  let newShipIdToRoute: string | null = null;

  if (nextTrafficSpawnInSec <= 0 && activeCount < 8 && state.mode !== 'TUTORIAL') {
    const tpl = VESSEL_TEMPLATES[Math.floor(Math.random() * VESSEL_TEMPLATES.length)];
    const zOffset = -220 + Math.random() * 440;
    const suffix = Math.floor(10 + Math.random() * 89);
    const newId = nextId('v');
    const newShip: Vessel = {
      ...tpl,
      id: newId,
      name: `${tpl.name} ${suffix}`,
      callSign: `${tpl.callSign.slice(0, 3)}${suffix}`,
      mmsi: String(210000000 + Math.floor(Math.random() * 780000000)),
      x: 2050,
      z: zOffset,
      heading: 270,
      cog: 270,
      speed: 7.5,
      targetSpeed: 0,
      targetCourse: null,
      navStatus: 'APPROACHING',
      etaStr: formatSimTime(newSimTimeSec + 420),
      requestedDepartureTime: '--:--',
      arrivalRequested: true,
      entryAuthorized: false,
      departureRequested: false,
      departureAuthorized: false,
      cargoProgress: 0,
      assignedBerthId: null,
      berthConfirmed: false,
      assignedChannelId: null,
      pilotId: null,
      pilotBoarded: false,
      tugboatIds: [],
      route: null,
      currentWaypointIdx: 0,
      followingRoute: false,
      holdingPosition: false,
      emergency: 'NONE',
      trail: [{ x: 2180, z: zOffset }],
      actionHistory: [{ simTime: formatSimTime(newSimTimeSec), text: 'Approached VTS sector and requested harbour entry.' }],
    };
    vessels = [...vessels, newShip];
    helperLog(newShip.name, 'ARRIVAL', 'New Arrival Request', 'APPROACHING', `${newShip.type} · ${newShip.length}m · Draft ${newShip.draft}m`);
    helperNotif({
      code: 'NEW ARRIVAL REQUEST',
      message: `${newShip.name} (${newShip.type.replace(/_/g, ' ')}) requesting entry.`,
      severity: 'INFO',
      vesselId: newShip.id,
    });
    helperRadio({
      channel: 12,
      sender: newShip.name,
      recipient: state.vtsCallSign,
      role: 'SHIP_CAPTAIN',
      text: `${state.vtsCallSign}, ${newShip.name} requesting permission to enter harbour.`,
    });
    newShipIdToRoute = newId;
    nextTrafficSpawnInSec = state.mode === 'CHALLENGE' ? 85 : 150;
  }

  // Dynamic Emergency Spawning in Challenge Mode
  let nextEmergencyInSec = state.nextEmergencyInSec - dt;
  const vesselsNeedingAltRoute: Array<{ id: string; dir: 'INBOUND' | 'OUTBOUND' }> = [];

  if (
    nextEmergencyInSec <= 0 &&
    state.mode === 'CHALLENGE' &&
    emergencies.filter((e) => e.active).length < 1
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
        description: `Vessel declared ${chosenType.replace(/_/g, ' ').toLowerCase()} inside VTS sector.`,
        active: true,
        resolved: false,
        rescueDispatched: false,
        fireDispatched: false,
        servicesNotified: false,
        startedAtSimTime: formatSimTime(newSimTimeSec),
        elapsedActiveSec: 0,
      };
      emergencies = [emg, ...emergencies];
      vessels = vessels.map((v) => {
        if (v.id === victim.id) {
          return appendVesselHistory(
            {
              ...v,
              emergency: chosenType,
              holdingPosition: true,
              route: v.route ? { ...v.route, status: 'WARNING_REVIEW', safetyStatus: 'UNSAFE' } : null,
            },
            newSimTimeSec,
            `EMERGENCY: ${chosenType}`
          );
        }
        // Hold nearby ships on APPROVED routes in the same channel and flag for alternative AI routing
        if (
          v.route &&
          v.route.status === 'APPROVED' &&
          v.assignedChannelId &&
          v.assignedChannelId === victim.assignedChannelId &&
          distanceMeters(v.x, v.z, victim.x, victim.z) < 600
        ) {
          vesselsNeedingAltRoute.push({ id: v.id, dir: v.route.direction });
          return appendVesselHistory(
            {
              ...v,
              holdingPosition: true,
              route: {
                ...v.route,
                status: 'WARNING_REVIEW',
                safetyStatus: 'REVIEW_REQUIRED',
                safetyWarnings: [...v.route.safetyWarnings, `Adjacent vessel ${victim.name} emergency`],
              },
            },
            newSimTimeSec,
            `Held safely due to emergency involving ${victim.name}. AI generating alternative route.`
          );
        }
        return v;
      });
      helperLog(victim.name, 'EMERGENCY', emg.title, 'ACTIVE', emg.description, 'ALERT');
      helperNotif({
        code: 'EMERGENCY ALERT',
        message: emg.title,
        severity: 'ALERT',
        vesselId: victim.id,
      });
      helperRadio({
        channel: 16,
        sender: victim.name,
        recipient: 'All Stations / Port Control',
        role: 'EMERGENCY',
        text: `MAYDAY, ${state.vtsCallSign}, ${victim.name} reporting ${chosenType.replace(/_/g, ' ').toLowerCase()}! Request assistance!`,
      });
    }
    nextEmergencyInSec = 190;
  }

  const cpaAlerts = computeCpaAlerts(vessels);
  for (const alert of cpaAlerts) {
    if (alert.severity === 'CRITICAL') {
      const prevAlert = state.cpaAlerts.find((a) => a.id === alert.id && a.severity === 'CRITICAL');
      if (!prevAlert) {
        helperLog(
          `${alert.vesselAName} / ${alert.vesselBName}`,
          'COLLISION',
          'Critical CPA Collision Risk',
          'WARNING',
          `CPA ${alert.cpaNm} NM · TCPA ${alert.tcpaMin} min`,
          'ALERT'
        );
        helperNotif({
          code: 'COLLISION WARNING',
          message: `CPA ${alert.cpaNm} NM between ${alert.vesselAName} and ${alert.vesselBName}. Hold or re-route traffic.`,
          severity: 'ALERT',
          vesselId: alert.vesselAId,
        });
        helperRadio({
          channel: 12,
          sender: state.vtsCallSign,
          recipient: `${alert.vesselAName}, ${alert.vesselBName}`,
          role: 'PORT_CONTROL',
          text: `${alert.vesselAName}, ${alert.vesselBName}, ${state.vtsCallSign}. Collision warning, CPA ${alert.cpaNm} nautical miles. Reduce speed and keep clear.`,
        });
      }
    }
  }

  let nextState: SimulationState = {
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
    notifications,
    career,
    nextTrafficSpawnInSec,
    nextEmergencyInSec,
  };

  if (newShipIdToRoute) {
    nextState = generateAndLockAiRoute(nextState, newShipIdToRoute, 'INBOUND', 0);
  }
  for (const depId of shipsNeedingDepartureRoute) {
    nextState = generateAndLockAiRoute(nextState, depId, 'OUTBOUND', 0);
  }
  for (const alt of vesselsNeedingAltRoute) {
    const sh = nextState.vessels.find((v) => v.id === alt.id);
    const attempt = (sh?.route?.alternativeAttempt ?? 0) + 1;
    nextState = generateAndLockAiRoute(nextState, alt.id, alt.dir, attempt);
  }

  return nextState;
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
  let nextState: SimulationState = {
    ...state,
    channels,
    logbook: addLog(
      state,
      'CHANNEL',
      'SIGNAL',
      `Channel ${status}: ${targetCh?.name ?? channelId}`,
      status,
      `Signal set to ${signalState.replace(/_/g, ' ')}`,
      status === 'CLOSED' ? 'ALERT' : status === 'RESTRICTED' ? 'WARN' : 'INFO'
    ),
    radioHistory: addRadioMsg(state, {
      channel: 12,
      sender: state.vtsCallSign,
      recipient: 'All Ships',
      role: 'PORT_CONTROL',
      text: `All stations, ${state.vtsCallSign}. ${targetCh?.name ?? channelId} is now ${status}.`,
    }),
  };

  if (status === 'CLOSED') {
    nextState = {
      ...nextState,
      notifications: addNotification(nextState, {
        code: 'CHANNEL CLOSED',
        message: `${targetCh?.name ?? channelId} closed. Affected movements held safely.`,
        severity: 'ALERT',
      }),
    };
    const affected = nextState.vessels.filter(
      (v) => v.route?.channelId === channelId && (v.followingRoute || v.route.status === 'APPROVED')
    );
    for (const v of affected) {
      nextState = {
        ...nextState,
        vessels: nextState.vessels.map((sh) =>
          sh.id === v.id
            ? appendVesselHistory(
                {
                  ...sh,
                  holdingPosition: true,
                  targetSpeed: 0,
                  route: sh.route
                    ? {
                        ...sh.route,
                        status: 'WARNING_REVIEW',
                        safetyStatus: 'UNSAFE',
                        conflicts: [`${targetCh?.name ?? channelId} is CLOSED`],
                      }
                    : null,
                },
                nextState.simTimeSec,
                `Held safely: ${targetCh?.name ?? channelId} closed.`
              )
            : sh
        ),
      };
    }
  }

  return nextState;
}

export function setWeatherCondition(state: SimulationState, condition: WeatherCondition): SimulationState {
  const weather = createWeatherForPreset('DYNAMIC', condition);
  return {
    ...state,
    weather,
    logbook: addLog(
      state,
      'WEATHER',
      'SYSTEM',
      `Weather Updated: ${condition.replace(/_/g, ' ')}`,
      condition,
      `Wind ${weather.windSpeedKnots} kt · Vis ${weather.visibilityNm} NM · Sea ${weather.seaState}`,
      condition === 'STORM' || condition === 'FOG' ? 'WARN' : 'INFO'
    ),
  };
}

export function assignPilotToVessel(
  state: SimulationState,
  vesselId: string,
  pilotId: string
): { nextState: SimulationState; ok: boolean; reason?: string } {
  const pilot = state.pilots.find((p) => p.id === pilotId);
  const ship = state.vessels.find((v) => v.id === vesselId);
  if (!pilot || !ship) return { nextState: state, ok: false, reason: 'Blocked: Pilot or vessel not found.' };
  if (pilot.status !== 'AVAILABLE') {
    return { nextState: state, ok: false, reason: `Blocked: ${pilot.name} is currently ${pilot.status}.` };
  }
  const pilots = state.pilots.map((p) =>
    p.id === pilotId
      ? { ...p, status: 'DISPATCHED' as const, assignedVesselId: vesselId, locationLabel: `Boarding ${ship.name}` }
      : p
  );
  const pilotBoats = state.pilotBoats.map((pb) =>
    pb.id === pilot.pilotBoatId
      ? { ...pb, assignedPilotId: pilotId, targetVesselId: vesselId, mission: 'GOING_TO_SHIP' as const }
      : pb
  );
  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory({ ...v, pilotId }, state.simTimeSec, `Harbour Pilot ${pilot.name} dispatched via ${pilot.pilotBoatId}.`)
      : v
  );
  const logbook = addLog(state, ship.name, 'PILOT', 'Assign Pilot', 'DISPATCHED', `${pilot.name} via ${pilot.pilotBoatId}`);
  const radioHistory = addRadioMsg(state, {
    channel: 9,
    sender: state.vtsCallSign,
    recipient: pilot.pilotBoatId,
    role: 'PORT_CONTROL',
    text: `${pilot.pilotBoatId}, ${state.vtsCallSign}. Proceed to ${ship.name} with ${pilot.name} for boarding.`,
  });
  return { nextState: { ...state, pilots, pilotBoats, vessels, logbook, radioHistory }, ok: true };
}

export function releasePilotFromDuty(state: SimulationState, pilotId: string): SimulationState {
  const pilot = state.pilots.find((p) => p.id === pilotId);
  if (!pilot) return state;
  const pilots = state.pilots.map((p) =>
    p.id === pilotId ? { ...p, status: 'AVAILABLE' as const, assignedVesselId: null, locationLabel: 'Pilot Station' } : p
  );
  const vessels = state.vessels.map((v) =>
    v.id === pilot.assignedVesselId ? { ...v, pilotId: null, pilotBoarded: false } : v
  );
  const logbook = addLog(state, pilot.name, 'PILOT', 'Release Pilot', 'AVAILABLE', 'Returned to Pilot Station');
  return { ...state, pilots, vessels, logbook };
}

export function assignTugToVessel(
  state: SimulationState,
  vesselId: string,
  tugId: string
): { nextState: SimulationState; ok: boolean; reason?: string } {
  const tug = state.tugboats.find((t) => t.id === tugId);
  const ship = state.vessels.find((v) => v.id === vesselId);
  if (!tug || !ship) return { nextState: state, ok: false, reason: 'Blocked: Tugboat or vessel not found.' };
  if (tug.status !== 'STANDBY') {
    return { nextState: state, ok: false, reason: `Blocked: ${tug.name} is ${tug.status}.` };
  }
  const tugboats = state.tugboats.map((t) =>
    t.id === tugId ? { ...t, status: 'DISPATCHED' as const, operation: 'ESCORT' as const, assignedVesselId: vesselId } : t
  );
  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          { ...v, tugboatIds: v.tugboatIds.includes(tugId) ? v.tugboatIds : [...v.tugboatIds, tugId] },
          state.simTimeSec,
          `Tugboat ${tug.name} (${tug.bollardPullTons}t) dispatched.`
        )
      : v
  );
  const logbook = addLog(state, ship.name, 'TUG', 'Assign Tugboat', 'DISPATCHED', `${tug.name} (${tug.bollardPullTons}t BP)`);
  const radioHistory = addRadioMsg(state, {
    channel: 14,
    sender: state.vtsCallSign,
    recipient: tug.name,
    role: 'PORT_CONTROL',
    text: `${tug.name}, ${state.vtsCallSign}. Proceed to assist ${ship.name}.`,
  });
  return { nextState: { ...state, tugboats, vessels, logbook, radioHistory }, ok: true };
}

export function releaseTugboat(state: SimulationState, tugId: string): SimulationState {
  const tug = state.tugboats.find((t) => t.id === tugId);
  if (!tug) return state;
  const tugboats = state.tugboats.map((t) =>
    t.id === tugId ? { ...t, status: 'RETURNING' as const, operation: 'NONE' as const, assignedVesselId: null } : t
  );
  const vessels = state.vessels.map((v) =>
    v.id === tug.assignedVesselId ? { ...v, tugboatIds: v.tugboatIds.filter((id) => id !== tugId) } : v
  );
  const logbook = addLog(state, tug.name, 'TUG', 'Release Tugboat', 'RETURNING', 'Returning to Tugboat Station');
  return { ...state, tugboats, vessels, logbook };
}

export function confirmShipBerth(
  state: SimulationState,
  vesselId: string,
  berthId?: string
): { nextState: SimulationState; ok: boolean; reason?: string } {
  const ship = state.vessels.find((v) => v.id === vesselId);
  if (!ship) return { nextState: state, ok: false, reason: 'Blocked: Vessel not found.' };
  const targetId = berthId ?? ship.assignedBerthId;
  const berth = state.berths.find((b) => b.id === targetId);
  if (!berth) return { nextState: state, ok: false, reason: 'Blocked: No compatible berth selected.' };

  const compat = isBerthCompatible(berth, ship);
  if (!compat.ok) return { nextState: state, ok: false, reason: `Blocked: ${compat.reason}` };

  const berths = state.berths.map((b) => {
    if (b.currentVesselId === vesselId && b.id !== berth.id && b.status === 'RESERVED') {
      return { ...b, status: 'AVAILABLE' as const, currentVesselId: null, expectedAvailableTime: 'NOW' };
    }
    if (b.id === berth.id) {
      return { ...b, status: 'RESERVED' as const, currentVesselId: vesselId };
    }
    return b;
  });

  const berthChanged = ship.assignedBerthId !== berth.id;
  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          { ...v, assignedBerthId: berth.id, berthConfirmed: true },
          state.simTimeSec,
          `Berth ${berth.code} (${berth.terminalName}) confirmed.`
        )
      : v
  );
  const logbook = addLog(state, ship.name, 'BERTH', 'Confirm Berth', 'RESERVED (YELLOW)', `${berth.code} confirmed`);
  let next: SimulationState = { ...state, berths, vessels, logbook };
  if (berthChanged) {
    next = generateAndLockAiRoute(next, vesselId, 'INBOUND', (ship.route?.alternativeAttempt ?? 0) + 1);
  }
  return { nextState: next, ok: true };
}

export function toggleBerthMaintenance(state: SimulationState, berthId: string): SimulationState {
  const berth = state.berths.find((b) => b.id === berthId);
  if (!berth || berth.status === 'OCCUPIED') return state;
  const nextStatus = berth.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
  const berths = state.berths.map((b) =>
    b.id === berthId
      ? {
          ...b,
          status: nextStatus as Berth['status'],
          currentVesselId: nextStatus === 'MAINTENANCE' ? null : b.currentVesselId,
          expectedAvailableTime: nextStatus === 'MAINTENANCE' ? 'MAINT' : 'NOW',
        }
      : b
  );
  const logbook = addLog(
    state,
    berth.code,
    'BERTH',
    `Berth ${nextStatus}`,
    nextStatus,
    `${berth.terminalName}`
  );
  return { ...state, berths, logbook };
}

export function holdOrResumeVessel(
  state: SimulationState,
  vesselId: string,
  hold: boolean
): SimulationState {
  const ship = state.vessels.find((v) => v.id === vesselId);
  if (!ship) return state;
  const vessels = state.vessels.map((v) =>
    v.id === vesselId
      ? appendVesselHistory(
          {
            ...v,
            holdingPosition: hold,
            targetSpeed: hold ? 0 : 7,
            navStatus: hold ? 'HOLDING' : v.entryAuthorized ? 'ENTERING' : v.departureAuthorized ? 'DEPARTING' : v.navStatus,
          },
          state.simTimeSec,
          hold ? 'Vessel ordered to HOLD POSITION.' : 'Vessel cleared to RESUME movement.'
        )
      : v
  );
  const logbook = addLog(state, ship.name, 'ROUTE', hold ? 'Hold Vessel' : 'Resume Vessel', hold ? 'HOLDING' : 'PROCEEDING', ship.assignedChannelId ?? 'Harbour');
  return { ...state, vessels, logbook };
}

