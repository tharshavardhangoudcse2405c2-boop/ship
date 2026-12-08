export type GameMode = 'TUTORIAL' | 'FREE_PLAY' | 'CAREER' | 'CHALLENGE';

export type ShiftType = 'MORNING' | 'EVENING' | 'NIGHT';
export type DifficultyLevel = 'CADET' | 'OFFICER' | 'CHIEF_VTS';
export type ViewMode = '3D' | 'RADAR' | 'SPLIT';
export type SimSpeed = 0 | 1 | 2 | 4;

export type NavMenuSection =
  | 'OVERVIEW'
  | 'INCOMING'
  | 'DEPARTING'
  | 'ROUTE_APPROVAL'
  | 'BERTHS'
  | 'SIGNALS'
  | 'TUGBOATS'
  | 'PILOTS'
  | 'RADIO'
  | 'EMERGENCIES'
  | 'TRAFFIC_LOG'
  | 'SETTINGS';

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

// Strict route status colors:
// Blue = AWAITING_APPROVAL, Green = APPROVED, Yellow = WARNING_REVIEW, Red = REJECTED, Grey = CANCELLED
export type RouteStatus =
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'WARNING_REVIEW'
  | 'REJECTED'
  | 'CANCELLED';

export type ChannelStatus = 'OPEN' | 'RESTRICTED' | 'CLOSED';

export type IalaSignalState =
  | 'PROCEED_CLEAR'
  | 'PROCEED_ON_INSTRUCTION'
  | 'ONE_WAY_RESTRICTION'
  | 'PROHIBITED'
  | 'SERIOUS_EMERGENCY';

// Berth status colors: Green = AVAILABLE, Red = OCCUPIED, Yellow = RESERVED, Grey = MAINTENANCE
export type BerthStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';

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
  | 'CLOUDY'
  | 'RAIN'
  | 'HEAVY_RAIN'
  | 'FOG'
  | 'STORM'
  | 'STRONG_WINDS';

export type EmergencyType =
  | 'NONE'
  | 'ENGINE_FAILURE'
  | 'STEERING_FAILURE'
  | 'FIRE_ONBOARD'
  | 'COLLISION_RISK'
  | 'GROUNDING_RISK'
  | 'OIL_SPILL'
  | 'MEDICAL_EMERGENCY'
  | 'MAN_OVERBOARD'
  | 'BLOCKED_CHANNEL'
  | 'SEVERE_WEATHER';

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
  | 'CONTAINER_TERMINAL'
  | 'OIL_TERMINAL'
  | 'BERTHS'
  | 'NAVIGATION_CHANNELS'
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
  direction: 'INBOUND' | 'OUTBOUND';
  destinationLabel: string;
  channelId: string | null;
  waypoints: Waypoint[];
  status: RouteStatus;
  locked: boolean; // AI automatically locks every generated route
  alternativeAttempt: number;
  rejectionReason?: string;
  totalDistanceNm: number;
  estimatedMinutes: number;
  conflicts: string[];
  safetyWarnings: string[];
  safetyStatus: 'SAFE' | 'REVIEW_REQUIRED' | 'UNSAFE';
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
  length: number;
  width: number;
  draft: number;
  maxSpeed: number;
  acceleration: number;
  deceleration: number;
  turnRateDegPerSec: number;
  turningRadius: number;
  x: number;
  z: number;
  heading: number;
  cog: number;
  speed: number;
  targetSpeed: number;
  targetCourse: number | null;
  navStatus: VesselNavStatus;
  destination: string;
  requestedTerminal: TerminalType | null;
  etaStr: string;
  requestedDepartureTime: string;
  arrivalRequested: boolean;
  entryAuthorized: boolean;
  departureRequested: boolean;
  departureAuthorized: boolean;
  cargoProgress: number;
  assignedBerthId: string | null;
  berthConfirmed: boolean;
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
  boardingPoint: string;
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
  maxWidth: number;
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
  role: 'PORT_CONTROL' | 'SHIP_CAPTAIN' | 'TUG' | 'PILOT' | 'EMERGENCY' | 'SYSTEM';
  text: string;
}

export type LogCategory =
  | 'ARRIVAL'
  | 'DEPARTURE'
  | 'ROUTE'
  | 'BERTH'
  | 'SIGNAL'
  | 'TUG'
  | 'PILOT'
  | 'RADIO'
  | 'EMERGENCY'
  | 'COLLISION'
  | 'SYSTEM';

export interface LogEntry {
  id: string;
  simTime: string;
  shipName: string;
  category: LogCategory;
  action: string;
  status: string;
  result: string;
  severity: 'INFO' | 'WARN' | 'ALERT';
}

export interface PortConfig {
  id: string;
  name: string;
  tier: 'SMALL' | 'MEDIUM' | 'MEGAPORT';
  unlockScore: number;
  country: string;
  unLocode: string;
  vtsCallSign: string;
  workingChannel: number;
  description: string;
}

export interface CareerStats {
  rank: string;
  score: number;
  arrivalsCompleted: number;
  departuresCompleted: number;
  routesApproved: number;
  routesRejected: number;
  emergenciesResolved: number;
}

export interface GameSettings {
  graphics: {
    quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
    shadows: boolean;
    waterQuality: 'STANDARD' | 'HIGH';
    antialiasing: boolean;
    fullscreen: boolean;
    resolutionScale: number;
  };
  audio: {
    masterVolume: number;
    environmentVolume: number;
    shipVolume: number;
  };
  radio: {
    autoRadioEnabled: boolean;
    portControlVolume: number;
    shipVoiceVolume: number;
    radioStaticLevel: number;
    voiceName: string;
    conversationSpeed: number;
    subtitlesEnabled: boolean;
  };
  controls: {
    cameraSensitivity: number;
    shortcuts: Record<string, string>;
  };
  gameplay: {
    difficulty: DifficultyLevel;
    trafficDensity: 'LOW' | 'NORMAL' | 'HIGH';
    weatherDifficulty: 'CALM' | 'DYNAMIC' | 'SEVERE';
    collisionAssistance: boolean;
    tutorialAssistance: boolean;
  };
}

export interface NotificationBanner {
  id: string;
  simTime: string;
  code:
    | 'NEW ARRIVAL REQUEST'
    | 'NEW DEPARTURE REQUEST'
    | 'NEW ROUTE AWAITING APPROVAL'
    | 'ROUTE APPROVED'
    | 'ROUTE REJECTED'
    | 'ALTERNATIVE ROUTE GENERATED'
    | 'ENTRY AUTHORIZATION REQUIRED'
    | 'DEPARTURE AUTHORIZATION REQUIRED'
    | 'CHANNEL CLOSED'
    | 'COLLISION WARNING'
    | 'EMERGENCY ALERT'
    | 'ACTION BLOCKED';
  message: string;
  severity: 'INFO' | 'WARN' | 'ALERT' | 'SUCCESS';
  vesselId?: string;
}

export interface SimulationState {
  portId: string;
  portName: string;
  vtsCallSign: string;
  mode: GameMode;
  shift: ShiftType;
  difficulty: DifficultyLevel;
  simTimeSec: number;
  shiftStartSec: number;
  shiftEndSec: number;
  dayNumber: number;
  simSpeed: SimSpeed;
  timeOfDayHours: number;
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
  notifications: NotificationBanner[];
  career: CareerStats;
  selectedShipId: string | null;
  nextTrafficSpawnInSec: number;
  nextEmergencyInSec: number;
}
