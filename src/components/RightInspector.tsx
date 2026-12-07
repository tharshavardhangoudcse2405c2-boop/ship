import React, { useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Compass,
  Lock,
  Navigation,
  Plus,
  Route,
  ShieldCheck,
  Ship,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import { SimulationState, Vessel } from '../simulation/types';
import { isBerthCompatible } from '../simulation/engine';

export type InspectorTab = 'ARRIVAL' | 'DEPARTURE' | 'ROUTE' | 'COMMANDS';

interface RightInspectorProps {
  sim: SimulationState;
  vessel: Vessel | null;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  routeEditMode: boolean;
  onToggleRouteEditMode: () => void;
  onAcceptArrival: (vesselId: string) => void;
  onHoldArrival: (vesselId: string) => void;
  onRejectArrival: (vesselId: string) => void;
  onAssignPilot: (vesselId: string, pilotId: string) => void;
  onAssignTug: (vesselId: string, tugId: string) => void;
  onAssignBerth: (vesselId: string, berthId: string) => void;
  onSelectChannel: (vesselId: string, channelId: string) => void;
  onAuthorizeEntry: (vesselId: string) => void;
  onRequestDeparture: (vesselId: string) => void;
  onApproveDeparture: (vesselId: string) => void;
  onHoldDeparture: (vesselId: string) => void;
  onClearBerth: (vesselId: string) => void;
  onAuthorizeDeparture: (vesselId: string) => void;
  onCancelDeparture: (vesselId: string) => void;
  onCreateRoute: (vesselId: string, direction: 'INBOUND' | 'OUTBOUND') => void;
  onValidateRoute: (vesselId: string) => void;
  onApproveRoute: (vesselId: string) => void;
  onLockRoute: (vesselId: string) => void;
  onUnlockRoute: (vesselId: string) => void;
  onCancelRoute: (vesselId: string) => void;
  onDeleteWaypoint: (wpId: string) => void;
  onVesselCommand: (vesselId: string, command: string, value?: number) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  sim,
  vessel,
  activeTab,
  onTabChange,
  routeEditMode,
  onToggleRouteEditMode,
  onAcceptArrival,
  onHoldArrival,
  onRejectArrival,
  onAssignPilot,
  onAssignTug,
  onAssignBerth,
  onSelectChannel,
  onAuthorizeEntry,
  onRequestDeparture,
  onApproveDeparture,
  onHoldDeparture,
  onClearBerth,
  onAuthorizeDeparture,
  onCancelDeparture,
  onCreateRoute,
  onValidateRoute,
  onApproveRoute,
  onLockRoute,
  onUnlockRoute,
  onCancelRoute,
  onDeleteWaypoint,
  onVesselCommand,
}) => {
  const [speedInput, setSpeedInput] = useState(5);
  const [courseInput, setCourseInput] = useState(270);
  const [selectedPilotId, setSelectedPilotId] = useState('');
  const [selectedTugId, setSelectedTugId] = useState('');

  if (!vessel) {
    return (
      <div className="h-full bg-[#091224] border-l border-slate-800 p-4 flex flex-col items-center justify-center text-center text-slate-400 text-xs">
        <Ship className="w-8 h-8 text-slate-600 mb-2" />
        <p className="font-medium text-slate-300">No Vessel Selected</p>
        <p className="mt-1">Click any radar target, 3D ship, or queue item to inspect AIS telemetry and issue VTS authorizations.</p>
      </div>
    );
  }

  const assignedBerth = sim.berths.find((b) => b.id === vessel.assignedBerthId);
  const assignedPilot = sim.pilots.find((p) => p.id === vessel.pilotId);
  const availablePilots = sim.pilots.filter((p) => p.status === 'AVAILABLE');
  const availableTugs = sim.tugboats.filter((t) => t.status === 'STANDBY');
  const compatibleBerths = sim.berths.filter((b) => isBerthCompatible(b, vessel).ok);

  return (
    <div className="h-full bg-[#091224] border-l border-slate-800 flex flex-col text-xs overflow-hidden">
      {/* Ship Identity & AIS Telemetry Header */}
      <div className="p-3 border-b border-slate-800 bg-[#0B162C]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white">{vessel.name}</h2>
              <span className="font-mono-tabular text-[11px] text-sky-400">{vessel.callSign}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {vessel.type.replace(/_/g, ' ')} · IMO {vessel.imo} · MMSI {vessel.mmsi}
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold ${
              vessel.emergency !== 'NONE'
                ? 'bg-red-500/20 text-red-300 border border-red-500/50'
                : vessel.entryAuthorized || vessel.navStatus === 'DEPARTING'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
          >
            {vessel.navStatus.replace(/_/g, ' ')}
          </span>
        </div>

        {/* Dimensions & Live Kinematics Grid */}
        <div className="grid grid-cols-4 gap-1.5 mt-2.5 bg-[#060D1B] border border-slate-800 rounded p-2 font-mono-tabular">
          <div>
            <div className="text-[10px] text-slate-500">SOG</div>
            <div className="text-slate-100 font-semibold">{vessel.speed.toFixed(1)} kt</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">HDG / COG</div>
            <div className="text-slate-100 font-semibold">
              {Math.round(vessel.heading)}° / {Math.round(vessel.cog)}°
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">LOA × BEAM</div>
            <div className="text-slate-100 font-semibold">
              {vessel.length}×{vessel.width}m
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500">DRAFT</div>
            <div className="text-slate-100 font-semibold">{vessel.draft.toFixed(1)} m</div>
          </div>
        </div>

        {/* Operational Status Summary */}
        <div className="grid grid-cols-3 gap-1.5 mt-2 text-[11px]">
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Berth: </span>
            <span className="text-slate-200 font-medium">{assignedBerth ? assignedBerth.code : 'Unassigned'}</span>
          </div>
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Pilot: </span>
            <span className={vessel.pilotBoarded ? 'text-emerald-300 font-medium' : 'text-slate-200'}>
              {assignedPilot ? (vessel.pilotBoarded ? 'Onboard' : 'Assigned') : 'None'}
            </span>
          </div>
          <div className="px-2 py-1 bg-[#071022] border border-slate-800 rounded truncate">
            <span className="text-slate-500">Tugs: </span>
            <span className="text-slate-200 font-medium">{vessel.tugboatIds.length}</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-[#070E1D]">
        {(
          [
            ['ARRIVAL', 'Arrival'],
            ['DEPARTURE', 'Depart'],
            ['ROUTE', 'Route'],
            ['COMMANDS', 'Helm'],
          ] as Array<[InspectorTab, string]>
        ).map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => onTabChange(t)}
            className={`py-2 text-[11px] font-semibold transition-colors border-b-2 ${
              activeTab === t
                ? 'border-sky-400 text-sky-300 bg-[#0E1B33]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {activeTab === 'ARRIVAL' && (
          <div className="space-y-2.5">
            <div className="text-[11px] text-slate-400">
              Dest: <span className="text-slate-200">{vessel.destination}</span> · ETA:{' '}
              <span className="font-mono-tabular text-slate-200">{vessel.etaStr}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onAcceptArrival(vessel.id)}
                title="Accept incoming arrival request (does not authorize channel entry yet)"
                className={`py-1.5 px-2 rounded font-semibold text-[11px] border transition-colors ${
                  vessel.arrivalAccepted
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white'
                }`}
              >
                {vessel.arrivalAccepted ? 'ACCEPTED' : 'ACCEPT ARRIVAL'}
              </button>
              <button
                type="button"
                onClick={() => onHoldArrival(vessel.id)}
                title="Instruct vessel to hold outside harbour entrance"
                className="py-1.5 px-2 rounded font-semibold text-[11px] bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/50 text-amber-200"
              >
                HOLD ARRIVAL
              </button>
              <button
                type="button"
                onClick={() => onRejectArrival(vessel.id)}
                title="Reject arrival request"
                className="py-1.5 px-2 rounded font-semibold text-[11px] bg-red-600/20 hover:bg-red-600/30 border border-red-500/50 text-red-200"
              >
                REJECT REQUEST
              </button>
            </div>

            {/* Assign Berth */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-300">Assign Compatible Berth</label>
              <select
                value={vessel.assignedBerthId ?? ''}
                onChange={(e) => e.target.value && onAssignBerth(vessel.id, e.target.value)}
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
              >
                <option value="">-- Select Berth --</option>
                {compatibleBerths.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.terminalName} (Max {b.maxLength}m / {b.maxDraft}m)
                  </option>
                ))}
              </select>
            </div>

            {/* Select Entry Channel */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-300">Select Entry Channel</label>
              <select
                value={vessel.assignedChannelId ?? ''}
                onChange={(e) => e.target.value && onSelectChannel(vessel.id, e.target.value)}
                className="w-full bg-[#060D1B] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
              >
                <option value="">-- Select Channel --</option>
                {sim.channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} [{c.status}]
                  </option>
                ))}
              </select>
            </div>

            {/* Assign Pilot */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-300">Assign Harbour Pilot</label>
              <div className="flex gap-1.5">
                <select
                  value={selectedPilotId || vessel.pilotId || ''}
                  onChange={(e) => setSelectedPilotId(e.target.value)}
                  className="flex-1 bg-[#060D1B] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="">-- Available Pilots ({availablePilots.length}) --</option>
                  {availablePilots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.licenseGrade})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedPilotId}
                  onClick={() => selectedPilotId && onAssignPilot(vessel.id, selectedPilotId)}
                  className="px-2.5 py-1.5 bg-[#16294A] hover:bg-[#1E3763] disabled:opacity-40 border border-slate-600 rounded text-[11px] font-semibold text-sky-200 whitespace-nowrap"
                >
                  ASSIGN PILOT
                </button>
              </div>
            </div>

            {/* Assign Tugboat */}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-300">Assign Tugboat Assistance</label>
              <div className="flex gap-1.5">
                <select
                  value={selectedTugId}
                  onChange={(e) => setSelectedTugId(e.target.value)}
                  className="flex-1 bg-[#060D1B] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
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

            {/* Final Entry Authorization */}
            <button
              type="button"
              onClick={() => onAuthorizeEntry(vessel.id)}
              title="Verify channel open, route locked & berth assigned, then authorize vessel entry"
              className={`w-full py-2.5 px-3 rounded font-bold text-xs tracking-wide transition-colors ${
                vessel.entryAuthorized
                  ? 'bg-emerald-600/30 border border-emerald-400 text-emerald-200'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {vessel.entryAuthorized ? 'ENTRY AUTHORIZED (INBOUND)' : 'AUTHORIZE ENTRY'}
            </button>
          </div>
        )}

        {activeTab === 'DEPARTURE' && (
          <div className="space-y-2.5">
            <div className="bg-[#060D1B] border border-slate-800 rounded p-2 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Cargo Completion</span>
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
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Requested Departure</span>
                <span className="font-mono-tabular text-slate-200">{vessel.requestedDepartureTime}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onRequestDeparture(vessel.id)}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                REQUEST DEPARTURE
              </button>
              <button
                type="button"
                onClick={() => onApproveDeparture(vessel.id)}
                className={`py-1.5 px-2 rounded font-semibold text-[11px] border ${
                  vessel.departureApproved
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white'
                }`}
              >
                {vessel.departureApproved ? 'APPROVED' : 'APPROVE DEPARTURE'}
              </button>
              <button
                type="button"
                onClick={() => onHoldDeparture(vessel.id)}
                className="py-1.5 px-2 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/50 rounded font-semibold text-[11px] text-amber-200"
              >
                HOLD DEPARTURE
              </button>
              <button
                type="button"
                onClick={() => onClearBerth(vessel.id)}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                CLEAR BERTH
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateRoute(vessel.id, 'OUTBOUND');
                }}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-sky-200"
              >
                BUILD EXIT ROUTE
              </button>
              <button
                type="button"
                onClick={() =>
                  vessel.route?.status === 'LOCKED' ? onUnlockRoute(vessel.id) : onLockRoute(vessel.id)
                }
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-emerald-200"
              >
                {vessel.route?.status === 'LOCKED' ? 'UNLOCK EXIT ROUTE' : 'LOCK EXIT ROUTE'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onAuthorizeDeparture(vessel.id)}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-[11px]"
              >
                AUTHORIZE DEPARTURE
              </button>
              <button
                type="button"
                onClick={() => onCancelDeparture(vessel.id)}
                className="py-2 px-2 bg-red-600/20 hover:bg-red-600/30 border border-red-500/50 text-red-200 rounded font-semibold text-[11px]"
              >
                CANCEL DEPARTURE
              </button>
            </div>
          </div>
        )}

        {activeTab === 'ROUTE' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onCreateRoute(
                    vessel.id,
                    vessel.navStatus === 'READY_DEPART' || vessel.navStatus === 'CARGO_OPS' || vessel.navStatus === 'DEPARTING'
                      ? 'OUTBOUND'
                      : 'INBOUND'
                  )
                }
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold text-[11px]"
              >
                <Route className="w-3.5 h-3.5" />
                <span>CREATE ROUTE</span>
              </button>
              <button
                type="button"
                onClick={onToggleRouteEditMode}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded font-semibold text-[11px] border ${
                  routeEditMode
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-[#14233F] hover:bg-[#1C3057] border-slate-700 text-slate-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{routeEditMode ? 'DONE WAYPOINTS' : 'ADD WAYPOINT'}</span>
              </button>
              <button
                type="button"
                onClick={() => onValidateRoute(vessel.id)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-sky-200"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>VALIDATE ROUTE</span>
              </button>
              <button
                type="button"
                onClick={() => onApproveRoute(vessel.id)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-cyan-200"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>APPROVE ROUTE</span>
              </button>
              <button
                type="button"
                onClick={() => onLockRoute(vessel.id)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-semibold text-[11px]"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>LOCK ROUTE</span>
              </button>
              <button
                type="button"
                onClick={() => onUnlockRoute(vessel.id)}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-amber-200"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>UNLOCK ROUTE</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onCancelRoute(vessel.id)}
              className="w-full flex items-center justify-center gap-1 py-1.5 px-2 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 rounded font-semibold text-[11px] text-red-200"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>CANCEL ROUTE</span>
            </button>

            {vessel.route ? (
              <div className="bg-[#060D1B] border border-slate-800 rounded p-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Status</span>
                  <span
                    className={`font-mono-tabular font-bold ${
                      vessel.route.status === 'LOCKED'
                        ? 'text-emerald-400'
                        : vessel.route.status === 'VALIDATED' || vessel.route.status === 'APPROVED'
                        ? 'text-sky-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {vessel.route.status}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Distance / ETA</span>
                  <span className="font-mono-tabular text-slate-200">
                    {vessel.route.totalDistanceNm} NM · ~{vessel.route.estimatedMinutes} min
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Channel</span>
                  <span className="font-mono-tabular text-slate-200">{vessel.route.channelId ?? 'Custom'}</span>
                </div>

                {vessel.route.conflicts.length > 0 && (
                  <div className="p-2 bg-red-950/50 border border-red-500/50 rounded text-red-200 space-y-0.5">
                    <div className="font-semibold">Route Conflicts:</div>
                    {vessel.route.conflicts.map((c, i) => (
                      <div key={i}>· {c}</div>
                    ))}
                  </div>
                )}

                {vessel.route.safetyWarnings.length > 0 && (
                  <div className="p-2 bg-amber-950/40 border border-amber-500/40 rounded text-amber-200 space-y-0.5">
                    <div className="font-semibold">Safety Advisories:</div>
                    {vessel.route.safetyWarnings.map((w, i) => (
                      <div key={i}>· {w}</div>
                    ))}
                  </div>
                )}

                <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                  <div className="text-slate-400 font-medium">Waypoints ({vessel.route.waypoints.length}):</div>
                  {vessel.route.waypoints.map((wp, idx) => (
                    <div
                      key={wp.id}
                      className="flex items-center justify-between px-2 py-1 bg-[#0C172D] rounded font-mono-tabular text-[10px]"
                    >
                      <span>
                        WP{idx + 1}: {wp.label ?? 'Custom'} ({wp.x}, {wp.z})
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteWaypoint(wp.id)}
                        title="Delete Waypoint"
                        className="text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-slate-500 text-center py-4 border border-dashed border-slate-800 rounded">
                No navigation route assigned. Click CREATE ROUTE or ADD WAYPOINT.
              </div>
            )}
          </div>
        )}

        {activeTab === 'COMMANDS' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'HOLD_POSITION')}
                className="py-1.5 px-2 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/50 rounded font-semibold text-[11px] text-amber-200"
              >
                HOLD POSITION
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'PROCEED')}
                className="py-1.5 px-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 rounded font-semibold text-[11px] text-emerald-200"
              >
                PROCEED
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'STOP')}
                className="py-1.5 px-2 bg-red-600/20 hover:bg-red-600/30 border border-red-500/50 rounded font-semibold text-[11px] text-red-200"
              >
                ALL STOP
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'FOLLOW_ROUTE')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-sky-200"
              >
                FOLLOW ROUTE
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'WAIT_ANCHORAGE')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                WAIT AT ANCHORAGE
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'ENTER_HARBOUR')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-emerald-200"
              >
                ENTER HARBOUR
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'PROCEED_TO_BERTH')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-sky-200"
              >
                PROCEED TO BERTH
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'MAINTAIN_COURSE')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                MAINTAIN COURSE
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'STAND_BY')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                STAND BY
              </button>
              <button
                type="button"
                onClick={() => onVesselCommand(vessel.id, 'CONFIRM_STATUS')}
                className="py-1.5 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded font-semibold text-[11px] text-slate-200"
              >
                REQ CONFIRMATION
              </button>
            </div>

            {/* Speed & Course Controls */}
            <div className="bg-[#060D1B] border border-slate-800 rounded p-2 space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={vessel.maxSpeed}
                  value={speedInput}
                  onChange={(e) => setSpeedInput(Number(e.target.value))}
                  className="w-16 bg-[#0B1528] border border-slate-700 rounded px-2 py-1 font-mono-tabular text-xs"
                />
                <button
                  type="button"
                  onClick={() => onVesselCommand(vessel.id, 'REDUCE_SPEED', speedInput)}
                  className="flex-1 py-1 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded text-[11px]"
                >
                  REDUCE SPEED
                </button>
                <button
                  type="button"
                  onClick={() => onVesselCommand(vessel.id, 'INCREASE_SPEED', speedInput)}
                  className="flex-1 py-1 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded text-[11px]"
                >
                  INCREASE SPEED
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={359}
                  value={courseInput}
                  onChange={(e) => setCourseInput(Number(e.target.value))}
                  className="w-16 bg-[#0B1528] border border-slate-700 rounded px-2 py-1 font-mono-tabular text-xs"
                />
                <button
                  type="button"
                  onClick={() => onVesselCommand(vessel.id, 'CHANGE_COURSE', courseInput)}
                  className="flex-1 flex items-center justify-center gap-1 py-1 px-2 bg-[#14233F] hover:bg-[#1C3057] border border-slate-700 rounded text-[11px]"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>CHANGE COURSE (°T)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Vessel Action History */}
        <div className="pt-2 border-t border-slate-800">
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Vessel Action History</div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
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
