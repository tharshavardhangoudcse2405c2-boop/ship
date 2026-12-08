import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  Pause,
  Play,
  Route,
  ShieldAlert,
  Ship,
  XCircle,
} from 'lucide-react';
import { RouteStatus, SimulationState, Vessel } from '../simulation/types';
import { isBerthCompatible } from '../simulation/engine';

interface RightInspectorProps {
  sim: SimulationState;
  vessel: Vessel | null;
  onApproveRoute: (vesselId: string) => void;
  onRejectRoute: (vesselId: string, reason?: string) => void;
  onConfirmBerth: (vesselId: string, berthId?: string) => void;
  onAssignPilot: (vesselId: string, pilotId: string) => void;
  onAssignTug: (vesselId: string, tugId: string) => void;
  onAuthorizeEntry: (vesselId: string) => void;
  onAuthorizeDeparture: (vesselId: string) => void;
  onHoldOrResume: (vesselId: string, hold: boolean) => void;
}

function routeStatusBadge(status: RouteStatus) {
  switch (status) {
    case 'AWAITING_APPROVAL':
      return {
        label: 'AWAITING APPROVAL (BLUE)',
        cls: 'bg-blue-500/20 border-blue-400/60 text-blue-200',
      };
    case 'APPROVED':
      return {
        label: 'APPROVED (GREEN)',
        cls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
      };
    case 'WARNING_REVIEW':
      return {
        label: 'WARNING / REVIEW (YELLOW)',
        cls: 'bg-yellow-500/20 border-yellow-400/60 text-yellow-200',
      };
    case 'REJECTED':
      return {
        label: 'REJECTED (RED)',
        cls: 'bg-red-500/20 border-red-400/60 text-red-200',
      };
    case 'CANCELLED':
    default:
      return {
        label: 'CANCELLED (GREY)',
        cls: 'bg-slate-600/20 border-slate-500/50 text-slate-300',
      };
  }
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  sim,
  vessel,
  onApproveRoute,
  onRejectRoute,
  onConfirmBerth,
  onAssignPilot,
  onAssignTug,
  onAuthorizeEntry,
  onAuthorizeDeparture,
  onHoldOrResume,
}) => {
  const [showRouteDetails, setShowRouteDetails] = useState(false);
  const [selectedPilotId, setSelectedPilotId] = useState('');
  const [selectedTugId, setSelectedTugId] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  if (!vessel) {
    return (
      <div className="h-full bg-[#091224] border-l border-slate-800 p-4 flex flex-col items-center justify-center text-center text-slate-400 text-xs">
        <Ship className="w-8 h-8 text-slate-600 mb-2" />
        <p className="font-medium text-slate-300">No Vessel Selected</p>
        <p className="mt-1">
          Click any ship on the 2D Radar, 3D Harbour, or queue list to review its AI-assigned route and authorize movement.
        </p>
      </div>
    );
  }

  const assignedBerth = sim.berths.find((b) => b.id === vessel.assignedBerthId);
  const assignedPilot = sim.pilots.find((p) => p.id === vessel.pilotId);
  const availablePilots = sim.pilots.filter((p) => p.status === 'AVAILABLE');
  const availableTugs = sim.tugboats.filter((t) => t.status === 'STANDBY');
  const compatibleBerths = sim.berths.filter((b) => isBerthCompatible(b, vessel).ok);

  const isInboundStage =
    vessel.navStatus === 'APPROACHING' ||
    vessel.navStatus === 'WAITING_AUTH' ||
    vessel.navStatus === 'HOLDING' ||
    vessel.navStatus === 'ANCHORED' ||
    vessel.navStatus === 'ENTERING' ||
    vessel.navStatus === 'BERTHING';

  const isOutboundStage =
    vessel.navStatus === 'CARGO_OPS' ||
    vessel.navStatus === 'BERTHED' ||
    vessel.navStatus === 'READY_DEPART' ||
    vessel.navStatus === 'DEPARTING';

  // Explicit Blocked Action Reason Evaluation
  const routeChannel = sim.channels.find(
    (c) => c.id === (vessel.route?.channelId ?? vessel.assignedChannelId)
  );
  let entryBlockedReason: string | null = null;
  if (!vessel.route) entryBlockedReason = 'Blocked: AI route has not been generated yet.';
  else if (vessel.route.status !== 'APPROVED')
    entryBlockedReason = 'Blocked: Approve the AI-assigned route first before authorizing entry.';
  else if (!vessel.assignedBerthId)
    entryBlockedReason = 'Blocked: No compatible berth assigned.';
  else if (routeChannel && routeChannel.status === 'CLOSED')
    entryBlockedReason = `Blocked: ${routeChannel.name} is CLOSED.`;
  else if (sim.allTrafficStopped)
    entryBlockedReason = 'Blocked: All harbour traffic is stopped due to emergency.';

  let departureBlockedReason: string | null = null;
  if (!vessel.route || vessel.route.direction !== 'OUTBOUND')
    departureBlockedReason = 'Blocked: Waiting for cargo completion and AI outbound route.';
  else if (vessel.route.status !== 'APPROVED')
    departureBlockedReason = 'Blocked: Approve the outbound exit route first before authorizing departure.';
  else if (routeChannel && routeChannel.status === 'CLOSED')
    departureBlockedReason = `Blocked: ${routeChannel.name} is CLOSED.`;
  else if (sim.allTrafficStopped)
    departureBlockedReason = 'Blocked: Harbour traffic is stopped due to emergency.';

  const badge = vessel.route ? routeStatusBadge(vessel.route.status) : null;

  return (
    <div className="h-full bg-[#091224] border-l border-slate-800 flex flex-col text-xs overflow-hidden">
      {/* Ship Identity & Live AIS Telemetry */}
      <div className="p-3 border-b border-slate-800 bg-[#0B162C]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white truncate">{vessel.name}</h2>
              <span className="font-mono-tabular text-[11px] text-sky-400 shrink-0">
                {vessel.callSign}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {vessel.type.replace(/_/g, ' ')} · IMO {vessel.imo} · Flag {vessel.flag}
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold shrink-0 ${
              vessel.emergency !== 'NONE'
                ? 'bg-red-500/20 text-red-300 border border-red-500/50'
                : vessel.entryAuthorized || vessel.navStatus === 'DEPARTING'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
            }`}
          >
            {vessel.navStatus.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 mt-2.5 bg-[#060D1B] border border-slate-800 rounded p-2 font-mono-tabular">
          <div>
            <div className="text-[10px] text-slate-500">SOG</div>
            <div className="text-slate-100 font-semibold">{vessel.speed.toFixed(1)} kt</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">HDG</div>
            <div className="text-slate-100 font-semibold">{Math.round(vessel.heading)}°</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">LOA×BM</div>
            <div className="text-slate-100 font-semibold">
              {vessel.length}×{vessel.width}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">DRAFT</div>
            <div className="text-slate-100 font-semibold">{vessel.draft.toFixed(1)}m</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mt-2 text-[11px]">
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Berth: </span>
            <span className="text-slate-200 font-medium">
              {assignedBerth ? assignedBerth.code : 'Pending'}
            </span>
          </div>
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Pilot: </span>
            <span className={vessel.pilotBoarded ? 'text-emerald-300 font-medium' : 'text-slate-200'}>
              {assignedPilot ? (vessel.pilotBoarded ? 'Onboard' : 'En Route') : 'None'}
            </span>
          </div>
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Tugs: </span>
            <span className="text-slate-200 font-medium">{vessel.tugboatIds.length}</span>
          </div>
        </div>
      </div>

      {/* Stage-Aware Operational Controls */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* 1. AI Route Review & Approval Section */}
        {vessel.route && (
          <div className="bg-[#071022] border border-slate-700/80 rounded p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Route className="w-3.5 h-3.5 text-sky-400" />
                <span>AI Route ({vessel.route.direction})</span>
              </div>
              {vessel.route.locked && (
                <span className="flex items-center gap-1 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px] font-mono-tabular text-sky-300">
                  <Lock className="w-2.5 h-2.5" /> AI LOCKED
                </span>
              )}
            </div>

            {badge && (
              <div className={`px-2 py-1 rounded border text-[10px] font-mono-tabular font-bold ${badge.cls}`}>
                {badge.label}
              </div>
            )}

            <div className="text-[11px] space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Destination</span>
                <span className="font-medium text-right truncate max-w-[175px]">
                  {vessel.route.destinationLabel}
                </span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-slate-400">Distance / ETA</span>
                <span>
                  {vessel.route.totalDistanceNm} NM · ~{vessel.route.estimatedMinutes} min
                </span>
              </div>
              <div className="flex justify-between font-mono-tabular">
                <span className="text-slate-400">Channel</span>
                <span>{vessel.route.channelId ?? 'Main Channel'}</span>
              </div>
            </div>

            {vessel.route.conflicts.length > 0 && (
              <div className="p-2 bg-red-950/50 border border-red-500/50 rounded text-[11px] text-red-200 space-y-0.5">
                <div className="font-semibold flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Route Conflicts:
                </div>
                {vessel.route.conflicts.map((c, i) => (
                  <div key={i}>· {c}</div>
                ))}
              </div>
            )}

            {vessel.route.safetyWarnings.length > 0 && (
              <div className="p-2 bg-yellow-950/40 border border-yellow-500/40 rounded text-[11px] text-yellow-200 space-y-0.5">
                <div className="font-semibold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Safety Advisories:
                </div>
                {vessel.route.safetyWarnings.map((w, i) => (
                  <div key={i}>· {w}</div>
                ))}
              </div>
            )}

            {/* Approve / Reject Route Buttons */}
            {vessel.route.status !== 'APPROVED' && vessel.route.status !== 'CANCELLED' && (
              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={vessel.route.conflicts.length > 0}
                    onClick={() => onApproveRoute(vessel.id)}
                    title={
                      vessel.route.conflicts.length > 0
                        ? 'Cannot approve route with active conflicts — reject for AI alternative'
                        : 'Approve AI-locked route (movement authorization stays separate)'
                    }
                    className="flex items-center justify-center gap-1 py-2 px-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded font-bold text-[11px]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>APPROVE ROUTE</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRejectRoute(
                        vessel.id,
                        rejectReason.trim() || 'Officer requested alternative routing.'
                      );
                      setRejectReason('');
                    }}
                    className="flex items-center justify-center gap-1 py-2 px-2 bg-red-600/25 hover:bg-red-600/40 border border-red-500/60 text-red-200 rounded font-bold text-[11px]"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>REJECT ROUTE</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Optional rejection reason for AI re-routing..."
                  className="w-full bg-[#050B16] border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500"
                />
              </div>
            )}

            {/* View Route Details */}
            <button
              type="button"
              onClick={() => setShowRouteDetails((s) => !s)}
              className="w-full flex items-center justify-between px-2 py-1 bg-[#050B16] hover:bg-[#0D1A33] border border-slate-800 rounded text-[11px] text-slate-300"
            >
              <span>VIEW ROUTE DETAILS ({vessel.route.waypoints.length} Waypoints)</span>
              {showRouteDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showRouteDetails && (
              <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                {vessel.route.waypoints.map((wp, idx) => (
                  <div
                    key={wp.id}
                    className="flex items-center justify-between px-2 py-1 bg-[#050B16] border border-slate-800/80 rounded font-mono-tabular text-[10px] text-slate-300"
                  >
                    <span>
                      WP{idx + 1}: {wp.label ?? 'Route Point'}
                    </span>
                    <span className="text-slate-400">
                      ({Math.round(wp.x)}, {Math.round(wp.z)}) · {wp.speedLimit ?? 8}kt
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. Contextual Berth / Pilot / Tug / Movement Authorization */}
        {isInboundStage && (
          <div className="bg-[#071022] border border-slate-800 rounded p-2.5 space-y-2.5">
            <div className="font-semibold text-slate-200">Inbound Harbour Clearance</div>

            {/* Confirm / Change Berth */}
            {!vessel.entryAuthorized && (
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Assigned Compatible Berth</label>
                <div className="flex gap-1.5">
                  <select
                    value={vessel.assignedBerthId ?? ''}
                    onChange={(e) => e.target.value && onConfirmBerth(vessel.id, e.target.value)}
                    className="flex-1 bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">-- Select Berth --</option>
                    {compatibleBerths.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.terminalName} ({b.maxLength}m)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!vessel.assignedBerthId}
                    onClick={() => onConfirmBerth(vessel.id)}
                    className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-sky-200 whitespace-nowrap"
                  >
                    CONFIRM BERTH
                  </button>
                </div>
              </div>
            )}

            {/* Assign Pilot */}
            {!vessel.pilotId && (
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Assign Harbour Pilot</label>
                <div className="flex gap-1.5">
                  <select
                    value={selectedPilotId}
                    onChange={(e) => setSelectedPilotId(e.target.value)}
                    className="flex-1 bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">-- Available Pilots ({availablePilots.length}) --</option>
                    {availablePilots.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedPilotId}
                    onClick={() => {
                      if (selectedPilotId) {
                        onAssignPilot(vessel.id, selectedPilotId);
                        setSelectedPilotId('');
                      }
                    }}
                    className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-sky-200 whitespace-nowrap"
                  >
                    ASSIGN PILOT
                  </button>
                </div>
              </div>
            )}

            {/* Assign Tugboat */}
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Assign Tugboat Assistance</label>
              <div className="flex gap-1.5">
                <select
                  value={selectedTugId}
                  onChange={(e) => setSelectedTugId(e.target.value)}
                  className="flex-1 bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="">-- Standby Tugs ({availableTugs.length}) --</option>
                  {availableTugs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.bollardPullTons}t BP)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedTugId}
                  onClick={() => {
                    if (selectedTugId) {
                      onAssignTug(vessel.id, selectedTugId);
                      setSelectedTugId('');
                    }
                  }}
                  className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-amber-200 whitespace-nowrap"
                >
                  ASSIGN TUGBOAT
                </button>
              </div>
            </div>

            {/* Authorize Entry + Blocked Reason */}
            {!vessel.entryAuthorized ? (
              <div className="space-y-1.5 pt-1">
                {entryBlockedReason && (
                  <div className="flex items-start gap-1.5 p-2 bg-amber-950/40 border border-amber-600/40 rounded text-[11px] text-amber-200">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                    <span>{entryBlockedReason}</span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={Boolean(entryBlockedReason)}
                  onClick={() => onAuthorizeEntry(vessel.id)}
                  className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded font-bold text-xs tracking-wide transition-colors"
                >
                  AUTHORIZE ENTRY
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onHoldOrResume(vessel.id, !vessel.holdingPosition)}
                  className={`flex items-center justify-center gap-1 py-2 px-2 rounded font-semibold text-[11px] border ${
                    vessel.holdingPosition
                      ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                      : 'bg-amber-600/20 border-amber-500/50 text-amber-200'
                  }`}
                >
                  {vessel.holdingPosition ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{vessel.holdingPosition ? 'RESUME MOVEMENT' : 'HOLD POSITION'}</span>
                </button>
                <div className="flex items-center justify-center px-2 py-2 bg-emerald-950/40 border border-emerald-600/40 rounded text-[11px] text-emerald-300 font-semibold">
                  ENTRY AUTHORIZED
                </div>
              </div>
            )}
          </div>
        )}

        {isOutboundStage && (
          <div className="bg-[#071022] border border-slate-800 rounded p-2.5 space-y-2.5">
            <div className="font-semibold text-slate-200">Berth & Departure Operations</div>

            <div className="bg-[#050B16] border border-slate-800 rounded p-2 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Cargo Progress</span>
                <span className="font-mono-tabular text-sky-300 font-semibold">
                  {Math.round(vessel.cargoProgress)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all"
                  style={{ width: `${Math.round(vessel.cargoProgress)}%` }}
                />
              </div>
              <div className="flex justify-between pt-1 text-[10px] text-slate-400">
                <span>Est. Departure</span>
                <span className="font-mono-tabular text-slate-200">{vessel.requestedDepartureTime}</span>
              </div>
            </div>

            {!vessel.departureAuthorized && (
              <>
                {!vessel.pilotId && (
                  <div className="flex gap-1.5">
                    <select
                      value={selectedPilotId}
                      onChange={(e) => setSelectedPilotId(e.target.value)}
                      className="flex-1 bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="">-- Departure Pilot ({availablePilots.length}) --</option>
                      {availablePilots.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedPilotId}
                      onClick={() => {
                        if (selectedPilotId) {
                          onAssignPilot(vessel.id, selectedPilotId);
                          setSelectedPilotId('');
                        }
                      }}
                      className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-sky-200 whitespace-nowrap"
                    >
                      ASSIGN PILOT
                    </button>
                  </div>
                )}

                <div className="flex gap-1.5">
                  <select
                    value={selectedTugId}
                    onChange={(e) => setSelectedTugId(e.target.value)}
                    className="flex-1 bg-[#050B16] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">-- Departure Tug ({availableTugs.length}) --</option>
                    {availableTugs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.bollardPullTons}t BP)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedTugId}
                    onClick={() => {
                      if (selectedTugId) {
                        onAssignTug(vessel.id, selectedTugId);
                        setSelectedTugId('');
                      }
                    }}
                    className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-amber-200 whitespace-nowrap"
                  >
                    ASSIGN TUG
                  </button>
                </div>

                {departureBlockedReason && (
                  <div className="flex items-start gap-1.5 p-2 bg-amber-950/40 border border-amber-600/40 rounded text-[11px] text-amber-200">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                    <span>{departureBlockedReason}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={Boolean(departureBlockedReason)}
                  onClick={() => onAuthorizeDeparture(vessel.id)}
                  className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded font-bold text-xs tracking-wide transition-colors"
                >
                  AUTHORIZE DEPARTURE
                </button>
              </>
            )}

            {vessel.departureAuthorized && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onHoldOrResume(vessel.id, !vessel.holdingPosition)}
                  className="py-2 px-2 bg-amber-600/20 border border-amber-500/50 text-amber-200 rounded font-semibold text-[11px]"
                >
                  {vessel.holdingPosition ? 'RESUME OUTBOUND' : 'HOLD POSITION'}
                </button>
                <div className="flex items-center justify-center px-2 py-2 bg-emerald-950/40 border border-emerald-600/40 rounded text-[11px] text-emerald-300 font-semibold">
                  DEPARTURE AUTHORIZED
                </div>
              </div>
            )}
          </div>
        )}

        {/* Vessel Action History */}
        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Vessel Event History</div>
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {vessel.actionHistory.map((h, i) => (
              <div key={i} className="text-[11px] bg-[#060D1B] border border-slate-800/80 rounded px-2 py-1">
                <span className="font-mono-tabular text-sky-400 mr-1.5">[{h.simTime}]</span>
                <span className="text-slate-300">{h.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
