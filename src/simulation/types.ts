export type GameMode =
  | 'TRAINING'
  | 'FREE'
  | 'CAREER'
  | 'REALISTIC_SHIFT'
  | 'CHALLENGE'
  | 'EMERGENCY'
  | 'SCENARIO_EDITOR';

export type ShiftType = 'MORNING' | 'EVENING' | 'NIGHT';
export type DifficultyLevel = 'CADET' | 'OFFICER' | 'CHIEF_VTS';
export type ViewMode = 'RADAR' | '3D' | 'SPLIT';
export type SimSpeed = 0 | 1 | 2 | 4;

export type VesselType =
  | 'CONTAINER'
  | 'BULK_CARRIER'
  | 'OIL_TANKER'
  | 'LNG_CARRIER'
  | 'GENERAL_CARGO'
  | 'PASSENGER'
  | 'RORO'
  | 'TUGBOAT'
  | 'PILOT_BOAT'
  | 'PATROL_BOAT'
  | 'FIRE_BOAT'
  | 'RESCUE_BOAT';

export type VesselNavStatus =
  | 'APPROACHING'
  | 'HOLDING'
  | 'ANCHORED'
  | 'WAITING_AUTH'
  | 'ENTERING'
  | 'BERTHING'
  | 'BERTHED'
  | 'CARGO_OPS'
  | 'READY_DEPART'
  | 'DEPARTING'
  | 'DEPARTED'
  | 'EMERGENCY';

export type RouteStatus = 'NONE' | 'DRAFT' | 'VALIDATED' | 'APPROVED' | 'LOCKED' | 'CANCELLED';

export type ChannelStatus = 'OPEN' | 'RESTRICTED' | 'CLOSED';

export type IalaSignalState =
  | 'PROCEED_CLEAR' // 3 Green vertical
  | 'PROCEED_ON_INSTRUCTION' // 2 Green + 1 White/Yellow
  | 'ONE_WAY_RESTRICTION' // 1 Red + 1 White + 1 Green
  | 'PROHIBITED' // 3 Red vertical
  | 'SERIOUS_EMERGENCY'; // 3 Flashing Red

export type BerthStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE' | 'RESTRICTED';

export type TerminalType =
  | 'CONTAINER'
  | 'OIL'
  | 'LNG'
  | 'BULK'
  | 'PASSENGER'
  | 'RORO'
  | 'GENERAL'
  | 'SHIPYARD';

export type PilotStatus = 'AVAILABLE' | 'DISPATCHED' | 'BOARDING' | 'ONBOARD' | 'DISEMBARKING';

export type TugStatus = 'STANDBY' | 'DISPATCHED' | 'ASSISTING' | 'RETURNING';
export type TugOperation = 'NONE' | 'ESCORT' | 'BOW_PUSH' | 'STERN_PULL' | 'EMERGENCY_TOW';

export type WeatherCondition =
  | 'CLEAR'
  | 'RAIN'
  | 'HEAVY_RAIN'
  | 'FOG'
  | 'THUNDERSTORM'
  | 'STRONG_WINDS';

export type EmergencyType =
  | 'NONE'
  | 'ENGINE_FAILURE'
  | 'STEERING_FAILURE'
  | 'FIRE_ONBOARD'
  | 'OIL_SPILL'
  | 'MEDICAL_EMERGENCY'
  | 'GROUNDING'
  | 'NAV_EQUIP_FAILURE'
  | 'CHANNEL_OBSTRUCTION';

export type CameraPreset =
  | 'FREE'
  | 'OVERVIEW'
  | 'TOWER'
  | 'SHIP_FOLLOW'
  | 'CONTAINER_TERMINAL'
  | 'TANKER_TERMINAL'
  | 'BERTH_CLOSEUP';

export type CctvStationId =
  | 'MAIN_ENTRANCE'
  | 'OUTER_HARBOUR'
  | 'CONTAINER_TERMINAL'
  | 'TANKER_TERMINAL'
  | 'PASSENGER_TERMINAL'
  | 'BERTH_AREA'
  | 'ANCHORAGE'
  | 'TUGBOAT_STATION';

export interface Waypoint {
  id: string;
  x: number;
  z: number;
  label?: string;
  speedLimit?: number;
}

export interface ShipRoute {
  id: string;
  vesselId: string;
  destinationLabel: string;
  channelId: string | null;
  waypoints: Waypoint[];
  status: RouteStatus;
  totalDistanceNm: number;
  estimatedMinutes: number;
  conflicts: string[];
  safetyWarnings: string[];
  reservedChannelIds: string[];
}

export interface VesselActionHistory {
  simTime: string;
  text: string;
}

export interface Vessel {
  id: string;
  name: string;
  callSign: string;
  mmsi: string;
  imo: string;
  flag: string;
  type: VesselType;
  isServiceVessel: boolean;
  length: number; // meters
  width: number; // meters
  draft: number; // meters
  maxSpeed: number; // knots
  acceleration: number; // knots/sec
  deceleration: number; // knots/sec
  turnRateDegPerSec: number;
  turningRadius: number; // meters
  x: number;
  z: number;
  heading: number; // degrees true (0 = North/-Z, 90 = East/+X)
  cog: number; // course over ground
  speed: number; // knots
  targetSpeed: number; // knots
  targetCourse: number | null; // degrees if manual course
  navStatus: VesselNavStatus;
  destination: string;
  requestedTerminal: TerminalType | null;
  etaStr: string;
  requestedDepartureTime: string;
  arrivalAccepted: boolean;
  arrivalRejected: boolean;
  entryAuthorized: boolean;
  departureRequested: boolean;
  departureApproved: boolean;
  departureAuthorized: boolean;
  cargoProgress: number; // 0-100
  assignedBerthId: string | null;
  assignedChannelId: string | null;
  pilotId: string | null;
  pilotBoarded: boolean;
  tugboatIds: string[];
  route: ShipRoute | null;
  currentWaypointIdx: number;
  followingRoute: boolean;
  holdingPosition: boolean;
  emergency: EmergencyType;
  hullColor: string;
  voicePitch: number;
  voiceRate: number;
  trail: Array<{ x: number; z: number }>;
  actionHistory: VesselActionHistory[];
}

export interface Pilot {
  id: string;
  name: string;
  licenseGrade: string;
  status: PilotStatus;
  assignedVesselId: string | null;
  pilotBoatId: string;
  locationLabel: string;
}

export interface Tugboat {
  id: string;
  name: string;
  callSign: string;
  bollardPullTons: number;
  status: TugStatus;
  operation: TugOperation;
  assignedVesselId: string | null;
  x: number;
  z: number;
  heading: number;
  speed: number;
  homeX: number;
  homeZ: number;
}

export interface PilotBoatUnit {
  id: string;
  name: string;
  callSign: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  homeX: number;
  homeZ: number;
  assignedPilotId: string | null;
  targetVesselId: string | null;
  mission: 'IDLE' | 'GOING_TO_SHIP' | 'BOARDING' | 'RETURNING';
}

export interface ServiceBoatUnit {
  id: string;
  name: string;
  kind: 'RESCUE' | 'FIRE' | 'PATROL';
  x: number;
  z: number;
  heading: number;
  speed: number;
  homeX: number;
  homeZ: number;
  targetEmergencyId: string | null;
  status: 'STANDBY' | 'DISPATCHED' | 'ON_SCENE' | 'RETURNING';
}

export interface Berth {
  id: string;
  code: string;
  terminalName: string;
  terminalType: TerminalType;
  maxLength: number;
  maxDraft: number;
  x: number;
  z: number;
  approachX: number;
  approachZ: number;
  heading: number;
  status: BerthStatus;
  currentVesselId: string | null;
  expectedAvailableTime: string;
}

export interface Channel {
  id: string;
  name: string;
  direction: 'INBOUND' | 'OUTBOUND' | 'TWO_WAY';
  status: ChannelStatus;
  signalState: IalaSignalState;
  maxDraft: number;
  speedLimit: number;
  lockedByRouteId: string | null;
  centerline: Array<{ x: number; z: number }>;
  width: number;
}

export interface NavBuoy {
  id: string;
  label: string;
  kind: 'PORT' | 'STARBOARD' | 'SAFE_WATER' | 'SPECIAL' | 'CARDINAL_E';
  x: number;
  z: number;
  lightColor: string;
  flashPeriodSec: number;
}

export interface RestrictedZone {
  id: string;
  name: string;
  reason: string;
  minDepthMeters: number;
  x: number;
  z: number;
  width: number;
  height: number;
}

export interface AnchorageZone {
  id: string;
  name: string;
  kind: 'OUTER' | 'INNER';
  x: number;
  z: number;
  radius: number;
}

export interface WeatherState {
  condition: WeatherCondition;
  windSpeedKnots: number;
  windDirDeg: number;
  visibilityNm: number;
  tideMeters: number;
  tideTrend: 'RISING' | 'FALLING' | 'SLACK';
  currentSpeedKnots: number;
  currentDirDeg: number;
  seaState: number;
}

export interface EmergencyEvent {
  id: string;
  type: EmergencyType;
  severity: 'WARNING' | 'CRITICAL';
  vesselId: string | null;
  x: number;
  z: number;
  title: string;
  description: string;
  active: boolean;
  resolved: boolean;
  rescueDispatched: boolean;
  fireDispatched: boolean;
  servicesNotified: boolean;
  startedAtSimTime: string;
  elapsedActiveSec: number;
}

export interface CpaAlert {
  id: string;
  vesselAId: string;
  vesselBId: string;
  vesselAName: string;
  vesselBName: string;
  cpaNm: number;
  tcpaMin: number;
  severity: 'CAUTION' | 'CRITICAL';
}

export interface RadioMessage {
  id: string;
  simTime: string;
  channel: number;
  sender: string;
  recipient: string;
  text: string;
  direction: 'TX' | 'RX' | 'SYSTEM';
  statusNote?: string;
}

export type LogCategory =
  | 'ARRIVAL'
  | 'DEPARTURE'
  | 'RADIO'
  | 'ROUTE'
  | 'PILOT'
  | 'TUG'
  | 'BERTH'
  | 'EMERGENCY'
  | 'TRAFFIC'
  | 'SYSTEM';

export interface LogEntry {
  id: string;
  simTime: string;
  category: LogCategory;
  title: string;
  details: string;
  severity: 'INFO' | 'WARN' | 'ALERT';
}

export interface PortConfig {
  id: string;
  name: string;
  country: string;
  unLocode: string;
  vtsCallSign: string;
  workingChannel: number;
  tugChannel: number;
  pilotChannel: number;
  description: string;
  waterTint: string;
}

export interface CareerStats {
  rank: string;
  score: number;
  arrivalsCompleted: number;
  departuresCompleted: number;
  emergenciesResolved: number;
  safetyViolations: number;
}

export interface GameSettings {
  graphics: {
    quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
    shadows: boolean;
    waterQuality: 'STANDARD' | 'HIGH';
    antialiasing: boolean;
    vsync: boolean;
    fullscreen: boolean;
  };
  audio: {
    masterVolume: number;
    radioVolume: number;
    environmentVolume: number;
    shipVolume: number;
    musicVolume: number;
  };
  controls: {
    cameraSensitivity: number;
    mouseSensitivity: number;
    shortcuts: Record<string, string>;
  };
  radio: {
    microphoneDeviceId: string;
    inputSensitivity: number;
    voiceRecognitionEnabled: boolean;
    ttsEnabled: boolean;
    speechVolume: number;
    pttKey: string;
  };
  gameplay: {
    difficulty: DifficultyLevel;
    trafficDensity: 'LOW' | 'NORMAL' | 'HIGH';
    weatherDifficulty: 'CALM' | 'DYNAMIC' | 'SEVERE';
    collisionAssistance: boolean;
    tutorialAssistance: boolean;
  };
}

export interface SimulationState {
  portId: string;
  portName: string;
  vtsCallSign: string;
  mode: GameMode;
  shift: ShiftType;
  difficulty: DifficultyLevel;
  simTimeSec: number; // seconds since midnight (can go > 86400)
  shiftStartSec: number;
  shiftEndSec: number;
  dayNumber: number;
  simSpeed: SimSpeed;
  timeOfDayHours: number; // 0..24
  allTrafficStopped: boolean;
  generalAlarmActive: boolean;
  weather: WeatherState;
  vessels: Vessel[];
  pilots: Pilot[];
  tugboats: Tugboat[];
  pilotBoats: PilotBoatUnit[];
  serviceBoats: ServiceBoatUnit[];
  berths: Berth[];
  channels: Channel[];
  buoys: NavBuoy[];
  restrictedZones: RestrictedZone[];
  anchorages: AnchorageZone[];
  emergencies: EmergencyEvent[];
  cpaAlerts: CpaAlert[];
  radioHistory: RadioMessage[];
  logbook: LogEntry[];
  career: CareerStats;
  trainingStep: number;
  selectedShipId: string | null;
  nextTrafficSpawnInSec: number;
  nextEmergencyInSec: number;
}
