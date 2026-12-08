import {
  AnchorageZone,
  Berth,
  Channel,
  DifficultyLevel,
  GameMode,
  GameSettings,
  NavBuoy,
  Pilot,
  PilotBoatUnit,
  PortConfig,
  RestrictedZone,
  ServiceBoatUnit,
  ShiftType,
  SimulationState,
  Tugboat,
  Vessel,
  WeatherCondition,
  WeatherState,
} from './types';

export const PORTS: PortConfig[] = [
  {
    id: 'harbour_bay',
    name: 'Port of Haven Bay',
    tier: 'SMALL',
    unlockScore: 0,
    country: 'Coastal Port Authority',
    unLocode: 'GBHVN',
    vtsCallSign: 'Haven Port Control',
    workingChannel: 12,
    description: 'Regional commercial harbour ideal for Junior Officers — container, bulk, and Ro-Ro berths.',
  },
  {
    id: 'meridian',
    name: 'Port of Meridian',
    tier: 'MEDIUM',
    unlockScore: 0,
    country: 'North Sea Maritime Authority',
    unLocode: 'NLMRD',
    vtsCallSign: 'Meridian Port Control',
    workingChannel: 12,
    description: 'Deepwater international container, oil, LNG, and cruise gateway with dual-lane TSS.',
  },
  {
    id: 'eurodelta',
    name: 'Europort Delta Gateway',
    tier: 'MEGAPORT',
    unlockScore: 250,
    country: 'Atlantic Port Commission',
    unLocode: 'BEEDG',
    vtsCallSign: 'Delta Traffic Control',
    workingChannel: 14,
    description: 'High-density international megaport (Unlocks at 250 Career Points or Free Play).',
  },
];

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  VIEW_3D: 'F1',
  VIEW_RADAR: 'F2',
  VIEW_SPLIT: 'F3',
  PAUSE_SIM: 'Space',
  FULLSCREEN: 'F11',
  CLOSE_PANEL: 'Escape',
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: {
    quality: 'HIGH',
    shadows: true,
    waterQuality: 'HIGH',
    antialiasing: true,
    fullscreen: false,
    resolutionScale: 1.0,
  },
  audio: {
    masterVolume: 0.75,
    environmentVolume: 0.45,
    shipVolume: 0.65,
  },
  radio: {
    autoRadioEnabled: true,
    portControlVolume: 0.9,
    shipVoiceVolume: 0.85,
    radioStaticLevel: 0.35,
    voiceName: 'default',
    conversationSpeed: 1.0,
    subtitlesEnabled: true,
  },
  controls: {
    cameraSensitivity: 1.0,
    shortcuts: { ...DEFAULT_SHORTCUTS },
  },
  gameplay: {
    difficulty: 'OFFICER',
    trafficDensity: 'NORMAL',
    weatherDifficulty: 'DYNAMIC',
    collisionAssistance: true,
    tutorialAssistance: true,
  },
};

export function createInitialBerths(): Berth[] {
  return [
    {
      id: 'CT-01',
      code: 'CT-01',
      terminalName: 'North Container Terminal',
      terminalType: 'CONTAINER',
      maxLength: 390,
      maxWidth: 54,
      maxDraft: 15.8,
      x: -1020,
      z: -620,
      approachX: -950,
      approachZ: -440,
      heading: 270,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'CT-02',
      code: 'CT-02',
      terminalName: 'North Container Terminal',
      terminalType: 'CONTAINER',
      maxLength: 360,
      maxWidth: 48,
      maxDraft: 15.0,
      x: -680,
      z: -620,
      approachX: -660,
      approachZ: -440,
      heading: 270,
      status: 'OCCUPIED',
      currentVesselId: 'v-nordic-horizon',
      expectedAvailableTime: '07:05',
    },
    {
      id: 'CT-03',
      code: 'CT-03',
      terminalName: 'North Container Terminal',
      terminalType: 'CONTAINER',
      maxLength: 310,
      maxWidth: 44,
      maxDraft: 13.8,
      x: -1240,
      z: -420,
      approachX: -1080,
      approachZ: -380,
      heading: 180,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'OT-01',
      code: 'OT-01',
      terminalName: 'Meridian Oil Terminal',
      terminalType: 'OIL',
      maxLength: 320,
      maxWidth: 50,
      maxDraft: 15.5,
      x: -220,
      z: -680,
      approachX: -220,
      approachZ: -510,
      heading: 270,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'OT-02',
      code: 'OT-02',
      terminalName: 'Meridian Oil Terminal',
      terminalType: 'OIL',
      maxLength: 275,
      maxWidth: 45,
      maxDraft: 14.0,
      x: 40,
      z: -680,
      approachX: 40,
      approachZ: -510,
      heading: 270,
      status: 'MAINTENANCE',
      currentVesselId: null,
      expectedAvailableTime: '16:00',
    },
    {
      id: 'LNG-01',
      code: 'LNG-01',
      terminalName: 'CryoGas LNG Terminal',
      terminalType: 'LNG',
      maxLength: 315,
      maxWidth: 50,
      maxDraft: 14.2,
      x: 290,
      z: -680,
      approachX: 250,
      approachZ: -500,
      heading: 270,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'BK-01',
      code: 'BK-01',
      terminalName: 'West Bulk Cargo Terminal',
      terminalType: 'BULK',
      maxLength: 290,
      maxWidth: 42,
      maxDraft: 14.8,
      x: -1280,
      z: -140,
      approachX: -1100,
      approachZ: -140,
      heading: 0,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'BK-02',
      code: 'BK-02',
      terminalName: 'West Bulk Cargo Terminal',
      terminalType: 'BULK',
      maxLength: 250,
      maxWidth: 38,
      maxDraft: 13.8,
      x: -1280,
      z: 140,
      approachX: -1100,
      approachZ: 140,
      heading: 0,
      status: 'OCCUPIED',
      currentVesselId: 'v-iron-vanguard',
      expectedAvailableTime: '07:40',
    },
    {
      id: 'GC-01',
      code: 'GC-01',
      terminalName: 'General Cargo Terminal',
      terminalType: 'GENERAL',
      maxLength: 220,
      maxWidth: 32,
      maxDraft: 11.5,
      x: -1280,
      z: 390,
      approachX: -1080,
      approachZ: 360,
      heading: 0,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'PAX-01',
      code: 'PAX-01',
      terminalName: 'International Passenger Terminal',
      terminalType: 'PASSENGER',
      maxLength: 345,
      maxWidth: 45,
      maxDraft: 11.2,
      x: -980,
      z: 660,
      approachX: -940,
      approachZ: 490,
      heading: 90,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'RORO-01',
      code: 'RORO-01',
      terminalName: 'South Ro-Ro Terminal',
      terminalType: 'RORO',
      maxLength: 240,
      maxWidth: 34,
      maxDraft: 9.8,
      x: -640,
      z: 660,
      approachX: -620,
      approachZ: 490,
      heading: 90,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
    {
      id: 'SY-01',
      code: 'SY-01',
      terminalName: 'Harbour Shipyard & Drydock',
      terminalType: 'SHIPYARD',
      maxLength: 260,
      maxWidth: 40,
      maxDraft: 11.5,
      x: -240,
      z: 660,
      approachX: -240,
      approachZ: 490,
      heading: 90,
      status: 'AVAILABLE',
      currentVesselId: null,
      expectedAvailableTime: 'NOW',
    },
  ];
}

export function createInitialChannels(): Channel[] {
  return [
    {
      id: 'CH-ALPHA',
      name: 'Main Entry Channel (Alpha)',
      direction: 'INBOUND',
      status: 'OPEN',
      signalState: 'PROCEED_CLEAR',
      maxDraft: 16.5,
      speedLimit: 10,
      lockedByRouteId: null,
      width: 170,
      centerline: [
        { x: 1950, z: -90 },
        { x: 1200, z: -80 },
        { x: 460, z: -65 },
        { x: -300, z: -60 },
        { x: -750, z: -60 },
      ],
    },
    {
      id: 'CH-BRAVO',
      name: 'Main Exit Channel (Bravo)',
      direction: 'OUTBOUND',
      status: 'OPEN',
      signalState: 'PROCEED_CLEAR',
      maxDraft: 16.5,
      speedLimit: 12,
      lockedByRouteId: null,
      width: 170,
      centerline: [
        { x: -750, z: 75 },
        { x: -300, z: 75 },
        { x: 460, z: 75 },
        { x: 1200, z: 85 },
        { x: 1950, z: 95 },
      ],
    },
    {
      id: 'CH-ENERGY',
      name: 'Energy Terminal Secondary Channel',
      direction: 'TWO_WAY',
      status: 'OPEN',
      signalState: 'PROCEED_ON_INSTRUCTION',
      maxDraft: 16.0,
      speedLimit: 6,
      lockedByRouteId: null,
      width: 140,
      centerline: [
        { x: -350, z: -90 },
        { x: -180, z: -320 },
        { x: 20, z: -480 },
      ],
    },
    {
      id: 'CH-SOUTH',
      name: 'South Basin Secondary Channel',
      direction: 'TWO_WAY',
      status: 'OPEN',
      signalState: 'PROCEED_ON_INSTRUCTION',
      maxDraft: 12.0,
      speedLimit: 7,
      lockedByRouteId: null,
      width: 150,
      centerline: [
        { x: -550, z: 90 },
        { x: -640, z: 340 },
        { x: -780, z: 470 },
      ],
    },
  ];
}

export function createInitialBuoys(): NavBuoy[] {
  return [
    { id: 'RW-SEA', label: 'SEA BUOY', kind: 'SAFE_WATER', x: 1820, z: 0, lightColor: '#FFFFFF', flashPeriodSec: 4 },
    { id: 'G-1', label: 'A-1 STBD', kind: 'STARBOARD', x: 1500, z: -185, lightColor: '#22C55E', flashPeriodSec: 3 },
    { id: 'R-2', label: 'B-2 PORT', kind: 'PORT', x: 1500, z: 185, lightColor: '#EF4444', flashPeriodSec: 3 },
    { id: 'G-3', label: 'A-3 STBD', kind: 'STARBOARD', x: 1020, z: -180, lightColor: '#22C55E', flashPeriodSec: 3 },
    { id: 'R-4', label: 'B-4 PORT', kind: 'PORT', x: 1020, z: 180, lightColor: '#EF4444', flashPeriodSec: 3 },
    { id: 'G-5', label: 'ENT-N STBD', kind: 'STARBOARD', x: 540, z: -175, lightColor: '#22C55E', flashPeriodSec: 2.5 },
    { id: 'R-6', label: 'ENT-S PORT', kind: 'PORT', x: 540, z: 175, lightColor: '#EF4444', flashPeriodSec: 2.5 },
    { id: 'G-7', label: 'IN-N', kind: 'STARBOARD', x: -120, z: -210, lightColor: '#22C55E', flashPeriodSec: 4 },
    { id: 'R-8', label: 'IN-S', kind: 'PORT', x: -120, z: 210, lightColor: '#EF4444', flashPeriodSec: 4 },
    { id: 'SP-CABLE', label: 'CABLE-W', kind: 'SPECIAL', x: 740, z: -340, lightColor: '#FACC15', flashPeriodSec: 2 },
    { id: 'SP-SHOAL', label: 'SHOAL-N', kind: 'CARDINAL_E', x: 720, z: 330, lightColor: '#FACC15', flashPeriodSec: 1.5 },
    { id: 'PBS-1', label: 'PILOT STN', kind: 'SAFE_WATER', x: 1480, z: -85, lightColor: '#38BDF8', flashPeriodSec: 2 },
  ];
}

export function createInitialRestrictedZones(): RestrictedZone[] {
  return [
    {
      id: 'REST-CABLE',
      name: 'Submarine Power Cable Zone',
      reason: 'No anchoring or deep-draft transit',
      minDepthMeters: 14,
      x: 920,
      z: -480,
      width: 440,
      height: 240,
    },
    {
      id: 'REST-SHOAL',
      name: 'South Sandbar Shoal',
      reason: 'Shallow water 5.8m CD — Grounding Hazard',
      minDepthMeters: 5.8,
      x: 780,
      z: 510,
      width: 480,
      height: 300,
    },
    {
      id: 'REST-NAVAL',
      name: 'Harbour Security Zone',
      reason: 'Authorized Harbour Craft Only',
      minDepthMeters: 12,
      x: 220,
      z: 360,
      width: 240,
      height: 160,
    },
  ];
}

export function createInitialAnchorages(): AnchorageZone[] {
  return [
    { id: 'ANC-OUT-N', name: 'Outer Anchorage North', kind: 'OUTER', x: 1420, z: -720, radius: 240 },
    { id: 'ANC-OUT-S', name: 'Outer Anchorage South', kind: 'OUTER', x: 1420, z: 720, radius: 240 },
    { id: 'ANC-INN', name: 'Inner Anchorage', kind: 'INNER', x: -160, z: 330, radius: 140 },
  ];
}

export function createInitialPilots(): Pilot[] {
  return [
    { id: 'PIL-01', name: 'Capt. Henrik Lindqvist', licenseGrade: 'Unlimited VLCC / ULCS', status: 'AVAILABLE', assignedVesselId: null, pilotBoatId: 'PB-01', boardingPoint: 'Sea Buoy PBS-1', locationLabel: 'Pilot Station' },
    { id: 'PIL-02', name: 'Capt. Elena Rostova', licenseGrade: 'Unlimited LNG / Tanker', status: 'AVAILABLE', assignedVesselId: null, pilotBoatId: 'PB-02', boardingPoint: 'Sea Buoy PBS-1', locationLabel: 'Pilot Station' },
    { id: 'PIL-03', name: 'Capt. Marcus Vance', licenseGrade: 'Senior Harbour Pilot', status: 'AVAILABLE', assignedVesselId: null, pilotBoatId: 'PB-01', boardingPoint: 'Sea Buoy PBS-1', locationLabel: 'Pilot Station' },
    { id: 'PIL-04', name: 'Capt. Kenji Takahashi', licenseGrade: 'Harbour Pilot Class I', status: 'AVAILABLE', assignedVesselId: null, pilotBoatId: 'PB-02', boardingPoint: 'Sea Buoy PBS-1', locationLabel: 'Pilot Station' },
  ];
}

export function createInitialTugboats(): Tugboat[] {
  return [
    { id: 'TUG-01', name: 'RT Titan', callSign: 'Harbour Tug 1', bollardPullTons: 85, status: 'STANDBY', operation: 'NONE', assignedVesselId: null, x: -340, z: 350, heading: 0, speed: 0, homeX: -340, homeZ: 350 },
    { id: 'TUG-02', name: 'RT Atlas', callSign: 'Harbour Tug 2', bollardPullTons: 85, status: 'STANDBY', operation: 'NONE', assignedVesselId: null, x: -290, z: 350, heading: 0, speed: 0, homeX: -290, homeZ: 350 },
    { id: 'TUG-03', name: 'RT Vanguard', callSign: 'Harbour Tug 3', bollardPullTons: 70, status: 'STANDBY', operation: 'NONE', assignedVesselId: null, x: -240, z: 350, heading: 0, speed: 0, homeX: -240, homeZ: 350 },
    { id: 'TUG-04', name: 'RT Borealis', callSign: 'Harbour Tug 4', bollardPullTons: 70, status: 'STANDBY', operation: 'NONE', assignedVesselId: null, x: -190, z: 350, heading: 0, speed: 0, homeX: -190, homeZ: 350 },
  ];
}

export function createInitialPilotBoats(): PilotBoatUnit[] {
  return [
    { id: 'PB-01', name: 'Pilot Launch Alpha', callSign: 'Pilot One', x: 260, z: 245, heading: 90, speed: 0, homeX: 260, homeZ: 245, assignedPilotId: null, targetVesselId: null, mission: 'IDLE' },
    { id: 'PB-02', name: 'Pilot Launch Bravo', callSign: 'Pilot Two', x: 220, z: 245, heading: 90, speed: 0, homeX: 220, homeZ: 245, assignedPilotId: null, targetVesselId: null, mission: 'IDLE' },
  ];
}

export function createInitialServiceBoats(): ServiceBoatUnit[] {
  return [
    { id: 'SAR-01', name: 'Rescue Boat Guardian', kind: 'RESCUE', x: 160, z: 245, heading: 0, speed: 0, homeX: 160, homeZ: 245, targetEmergencyId: null, status: 'STANDBY' },
    { id: 'FIRE-01', name: 'Fireboat Poseidon', kind: 'FIRE', x: 110, z: 245, heading: 0, speed: 0, homeX: 110, homeZ: 245, targetEmergencyId: null, status: 'STANDBY' },
    { id: 'PAT-01', name: 'Harbour Patrol 7', kind: 'PATROL', x: 300, z: 245, heading: 90, speed: 0, homeX: 300, homeZ: 245, targetEmergencyId: null, status: 'STANDBY' },
  ];
}

export const VESSEL_TEMPLATES: Array<
  Omit<
    Vessel,
    | 'id'
    | 'x'
    | 'z'
    | 'heading'
    | 'cog'
    | 'speed'
    | 'targetSpeed'
    | 'targetCourse'
    | 'navStatus'
    | 'etaStr'
    | 'requestedDepartureTime'
    | 'arrivalRequested'
    | 'entryAuthorized'
    | 'departureRequested'
    | 'departureAuthorized'
    | 'cargoProgress'
    | 'assignedBerthId'
    | 'berthConfirmed'
    | 'assignedChannelId'
    | 'pilotId'
    | 'pilotBoarded'
    | 'tugboatIds'
    | 'route'
    | 'currentWaypointIdx'
    | 'followingRoute'
    | 'holdingPosition'
    | 'emergency'
    | 'trail'
    | 'actionHistory'
  >
> = [
  {
    name: 'MV Ocean Star',
    callSign: 'V7OS4',
    mmsi: '538009412',
    imo: '9784512',
    flag: 'MHL',
    type: 'CONTAINER',
    isServiceVessel: false,
    length: 295,
    width: 40,
    draft: 13.4,
    maxSpeed: 18,
    acceleration: 0.4,
    deceleration: 0.5,
    turnRateDegPerSec: 3.6,
    turningRadius: 420,
    destination: 'Container Terminal',
    requestedTerminal: 'CONTAINER',
    hullColor: '#1E4E79',
    voicePitch: 0.92,
    voiceRate: 1.0,
  },
  {
    name: 'MT Atlantic Venture',
    callSign: '3EAV9',
    mmsi: '372941004',
    imo: '9651289',
    flag: 'PAN',
    type: 'OIL_TANKER',
    isServiceVessel: false,
    length: 248,
    width: 44,
    draft: 14.2,
    maxSpeed: 15,
    acceleration: 0.28,
    deceleration: 0.35,
    turnRateDegPerSec: 2.8,
    turningRadius: 480,
    destination: 'Oil Terminal',
    requestedTerminal: 'OIL',
    hullColor: '#7F1D1D',
    voicePitch: 0.85,
    voiceRate: 0.96,
  },
  {
    name: 'LNG Cryo Meridian',
    callSign: 'D5CM2',
    mmsi: '636019882',
    imo: '9832410',
    flag: 'LBR',
    type: 'LNG_CARRIER',
    isServiceVessel: false,
    length: 288,
    width: 46,
    draft: 12.1,
    maxSpeed: 17,
    acceleration: 0.32,
    deceleration: 0.4,
    turnRateDegPerSec: 3.0,
    turningRadius: 450,
    destination: 'LNG Terminal',
    requestedTerminal: 'LNG',
    hullColor: '#0F4C5C',
    voicePitch: 1.05,
    voiceRate: 1.02,
  },
  {
    name: 'MS Crown Aurora',
    callSign: 'C6CA7',
    mmsi: '311000842',
    imo: '9811400',
    flag: 'BHS',
    type: 'PASSENGER',
    isServiceVessel: false,
    length: 312,
    width: 38,
    draft: 8.6,
    maxSpeed: 20,
    acceleration: 0.45,
    deceleration: 0.55,
    turnRateDegPerSec: 4.0,
    turningRadius: 340,
    destination: 'Passenger Terminal',
    requestedTerminal: 'PASSENGER',
    hullColor: '#F1F5F9',
    voicePitch: 1.08,
    voiceRate: 1.0,
  },
  {
    name: 'MV Pacific Harvester',
    callSign: '9VPH3',
    mmsi: '563014722',
    imo: '9542811',
    flag: 'SGP',
    type: 'BULK_CARRIER',
    isServiceVessel: false,
    length: 229,
    width: 32,
    draft: 13.6,
    maxSpeed: 14.5,
    acceleration: 0.3,
    deceleration: 0.38,
    turnRateDegPerSec: 3.2,
    turningRadius: 390,
    destination: 'Bulk Cargo Terminal',
    requestedTerminal: 'BULK',
    hullColor: '#78350F',
    voicePitch: 0.88,
    voiceRate: 0.94,
  },
  {
    name: 'MV Nordic Express',
    callSign: 'LAEX5',
    mmsi: '257091200',
    imo: '9711308',
    flag: 'NOR',
    type: 'RORO',
    isServiceVessel: false,
    length: 196,
    width: 28,
    draft: 7.4,
    maxSpeed: 19,
    acceleration: 0.48,
    deceleration: 0.6,
    turnRateDegPerSec: 4.5,
    turningRadius: 290,
    destination: 'Ro-Ro Terminal',
    requestedTerminal: 'RORO',
    hullColor: '#1D4ED8',
    voicePitch: 1.0,
    voiceRate: 1.05,
  },
  {
    name: 'MV Baltic Trader',
    callSign: 'P3BT8',
    mmsi: '209441800',
    imo: '9490221',
    flag: 'CYP',
    type: 'GENERAL_CARGO',
    isServiceVessel: false,
    length: 162,
    width: 24,
    draft: 8.9,
    maxSpeed: 15,
    acceleration: 0.42,
    deceleration: 0.5,
    turnRateDegPerSec: 4.4,
    turningRadius: 270,
    destination: 'General Cargo Terminal',
    requestedTerminal: 'GENERAL',
    hullColor: '#334155',
    voicePitch: 0.95,
    voiceRate: 0.98,
  },
];

export function formatSimTime(simTimeSec: number): string {
  const totalSec = Math.floor(simTimeSec) % 86400;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createWeatherForPreset(
  preset: 'CALM' | 'DYNAMIC' | 'SEVERE',
  conditionOverride?: WeatherCondition
): WeatherState {
  const cond: WeatherCondition =
    conditionOverride ?? (preset === 'SEVERE' ? 'STORM' : 'CLEAR');

  switch (cond) {
    case 'CLOUDY':
      return { condition: 'CLOUDY', windSpeedKnots: 12, windDirDeg: 245, visibilityNm: 8.0, tideMeters: 2.2, tideTrend: 'RISING', currentSpeedKnots: 1.0, currentDirDeg: 210, seaState: 2 };
    case 'FOG':
      return { condition: 'FOG', windSpeedKnots: 7, windDirDeg: 225, visibilityNm: 0.5, tideMeters: 2.1, tideTrend: 'RISING', currentSpeedKnots: 0.9, currentDirDeg: 195, seaState: 2 };
    case 'RAIN':
      return { condition: 'RAIN', windSpeedKnots: 16, windDirDeg: 260, visibilityNm: 3.2, tideMeters: 2.6, tideTrend: 'RISING', currentSpeedKnots: 1.2, currentDirDeg: 205, seaState: 3 };
    case 'HEAVY_RAIN':
      return { condition: 'HEAVY_RAIN', windSpeedKnots: 24, windDirDeg: 275, visibilityNm: 1.4, tideMeters: 3.0, tideTrend: 'SLACK', currentSpeedKnots: 1.6, currentDirDeg: 215, seaState: 4 };
    case 'STORM':
      return { condition: 'STORM', windSpeedKnots: 38, windDirDeg: 295, visibilityNm: 0.8, tideMeters: 3.5, tideTrend: 'FALLING', currentSpeedKnots: 2.3, currentDirDeg: 235, seaState: 6 };
    case 'STRONG_WINDS':
      return { condition: 'STRONG_WINDS', windSpeedKnots: 32, windDirDeg: 310, visibilityNm: 4.5, tideMeters: 2.9, tideTrend: 'FALLING', currentSpeedKnots: 1.9, currentDirDeg: 240, seaState: 5 };
    default:
      return { condition: 'CLEAR', windSpeedKnots: 9, windDirDeg: 240, visibilityNm: 10.0, tideMeters: 2.3, tideTrend: 'RISING', currentSpeedKnots: 0.8, currentDirDeg: 210, seaState: 2 };
  }
}

export function createInitialSimulation(options: {
  portId?: string;
  mode?: GameMode;
  shift?: ShiftType;
  difficulty?: DifficultyLevel;
  weatherCondition?: WeatherCondition;
}): SimulationState {
  const port = PORTS.find((p) => p.id === (options.portId ?? 'meridian')) ?? PORTS[1];
  const mode: GameMode = options.mode ?? 'FREE_PLAY';
  const shift: ShiftType = options.shift ?? 'MORNING';
  const difficulty: DifficultyLevel = options.difficulty ?? 'OFFICER';

  const shiftStartSec =
    shift === 'MORNING' ? 6 * 3600 + 30 * 60 : shift === 'EVENING' ? 14 * 3600 + 30 * 60 : 22 * 3600 + 30 * 60;
  const shiftEndSec = shiftStartSec + 8 * 3600;
  const simTimeStr = formatSimTime(shiftStartSec);

  const berths = createInitialBerths();
  const channels = createInitialChannels();
  const weather = createWeatherForPreset(
    mode === 'CHALLENGE' ? 'SEVERE' : 'DYNAMIC',
    options.weatherCondition
  );

  // Incoming Vessel 1: MV Ocean Star — AI has ALREADY checked berth CT-01, generated & locked route, awaiting player approval!
  const oceanStarRoute = {
    id: 'rt-init-ocean-star',
    vesselId: 'v-ocean-star',
    direction: 'INBOUND' as const,
    destinationLabel: 'CT-01 (North Container Terminal)',
    channelId: 'CH-ALPHA',
    waypoints: [
      { id: 'wp-os-1', x: 1520, z: -100, label: 'PBS-1 Pilot', speedLimit: 10 },
      { id: 'wp-os-2', x: 960, z: -85, label: 'Alpha Outer', speedLimit: 9 },
      { id: 'wp-os-3', x: 420, z: -65, label: 'Breakwater Gate', speedLimit: 7 },
      { id: 'wp-os-4', x: -320, z: -60, label: 'Turning Basin', speedLimit: 5 },
      { id: 'wp-os-5', x: -950, z: -440, label: 'CT-01 Approach', speedLimit: 3.5 },
      { id: 'wp-os-6', x: -1020, z: -620, label: 'Berth CT-01', speedLimit: 2.0 },
    ],
    status: 'AWAITING_APPROVAL' as const,
    locked: true,
    alternativeAttempt: 0,
    totalDistanceNm: 1.62,
    estimatedMinutes: 12,
    conflicts: [],
    safetyWarnings: ['Large container vessel (295m LOA): pilot & tugboat escort recommended.'],
    safetyStatus: 'SAFE' as const,
    reservedChannelIds: ['CH-ALPHA'],
  };

  // Reserve CT-01 & lock CH-ALPHA automatically as required by AI auto-locking
  const ct01 = berths.find((b) => b.id === 'CT-01');
  if (ct01) {
    ct01.status = 'RESERVED';
    ct01.currentVesselId = 'v-ocean-star';
  }
  channels[0].lockedByRouteId = oceanStarRoute.id;

  const oceanStar: Vessel = {
    ...VESSEL_TEMPLATES[0],
    id: 'v-ocean-star',
    x: 1780,
    z: -140,
    heading: 270,
    cog: 270,
    speed: 6.0,
    targetSpeed: 0,
    targetCourse: null,
    navStatus: 'WAITING_AUTH',
    etaStr: formatSimTime(shiftStartSec + 420),
    requestedDepartureTime: '--:--',
    arrivalRequested: true,
    entryAuthorized: false,
    departureRequested: false,
    departureAuthorized: false,
    cargoProgress: 0,
    assignedBerthId: 'CT-01',
    berthConfirmed: false,
    assignedChannelId: 'CH-ALPHA',
    pilotId: null,
    pilotBoarded: false,
    tugboatIds: [],
    route: oceanStarRoute,
    currentWaypointIdx: 0,
    followingRoute: false,
    holdingPosition: false,
    emergency: 'NONE',
    trail: [{ x: 1980, z: -140 }, { x: 1880, z: -140 }],
    actionHistory: [
      { simTime: simTimeStr, text: 'AI detected approach and reserved compatible berth CT-01.' },
      { simTime: simTimeStr, text: 'AI automatically generated and locked inbound route via Channel Alpha. Awaiting player route approval.' },
    ],
  };

  // Berthed Vessel finishing cargo -> AI generates & locks departure route for approval!
  const nordicDepRoute = {
    id: 'rt-init-nordic-dep',
    vesselId: 'v-nordic-horizon',
    direction: 'OUTBOUND' as const,
    destinationLabel: 'Open Sea (Channel Bravo)',
    channelId: 'CH-BRAVO',
    waypoints: [
      { id: 'wp-nh-1', x: -660, z: -440, label: 'Clear CT-02', speedLimit: 3.5 },
      { id: 'wp-nh-2', x: -360, z: 75, label: 'Basin Outbound', speedLimit: 6 },
      { id: 'wp-nh-3', x: 420, z: 75, label: 'Exit Gate', speedLimit: 8 },
      { id: 'wp-nh-4', x: 1200, z: 85, label: 'Bravo Outer', speedLimit: 11 },
      { id: 'wp-nh-5', x: 2250, z: 95, label: 'Open Sea', speedLimit: 14 },
    ],
    status: 'AWAITING_APPROVAL' as const,
    locked: true,
    alternativeAttempt: 0,
    totalDistanceNm: 1.68,
    estimatedMinutes: 11,
    conflicts: [],
    safetyWarnings: ['Assign pilot prior to casting off from CT-02.'],
    safetyStatus: 'SAFE' as const,
    reservedChannelIds: ['CH-BRAVO'],
  };
  channels[1].lockedByRouteId = nordicDepRoute.id;

  const nordicHorizon: Vessel = {
    ...VESSEL_TEMPLATES[0],
    id: 'v-nordic-horizon',
    name: 'MV Nordic Horizon',
    callSign: 'OZNJ2',
    mmsi: '219024881',
    imo: '9741098',
    flag: 'DNK',
    hullColor: '#0E7490',
    length: 310,
    width: 42,
    draft: 13.8,
    x: -680,
    z: -620,
    heading: 270,
    cog: 270,
    speed: 0,
    targetSpeed: 0,
    targetCourse: null,
    navStatus: 'READY_DEPART',
    destination: 'Hamburg',
    etaStr: 'BERTHED',
    requestedDepartureTime: formatSimTime(shiftStartSec + 180),
    arrivalRequested: true,
    entryAuthorized: true,
    departureRequested: true,
    departureAuthorized: false,
    cargoProgress: 100,
    assignedBerthId: 'CT-02',
    berthConfirmed: true,
    assignedChannelId: 'CH-BRAVO',
    pilotId: null,
    pilotBoarded: false,
    tugboatIds: [],
    route: nordicDepRoute,
    currentWaypointIdx: 0,
    followingRoute: false,
    holdingPosition: true,
    emergency: 'NONE',
    trail: [],
    actionHistory: [
      { simTime: simTimeStr, text: 'Cargo operations 100% complete at CT-02. Requested departure.' },
      { simTime: simTimeStr, text: 'AI generated and locked outbound exit route via Channel Bravo. Awaiting route approval.' },
    ],
  };

  // Berthed bulk carrier mid-cargo ops
  const ironVanguard: Vessel = {
    ...VESSEL_TEMPLATES[4],
    id: 'v-iron-vanguard',
    name: 'MV Iron Vanguard',
    callSign: '9HA81',
    mmsi: '248991204',
    imo: '9601204',
    flag: 'MLT',
    x: -1280,
    z: 140,
    heading: 0,
    cog: 0,
    speed: 0,
    targetSpeed: 0,
    targetCourse: null,
    navStatus: 'CARGO_OPS',
    destination: 'Rotterdam',
    etaStr: 'BERTHED',
    requestedDepartureTime: formatSimTime(shiftStartSec + 600),
    arrivalRequested: true,
    entryAuthorized: true,
    departureRequested: false,
    departureAuthorized: false,
    cargoProgress: 76,
    assignedBerthId: 'BK-02',
    berthConfirmed: true,
    assignedChannelId: null,
    pilotId: null,
    pilotBoarded: false,
    tugboatIds: [],
    route: null,
    currentWaypointIdx: 0,
    followingRoute: false,
    holdingPosition: true,
    emergency: 'NONE',
    trail: [],
    actionHistory: [{ simTime: simTimeStr, text: 'Discharging iron ore at BK-02 (76% complete).' }],
  };

  return {
    portId: port.id,
    portName: port.name,
    vtsCallSign: port.vtsCallSign,
    mode,
    shift,
    difficulty,
    simTimeSec: shiftStartSec,
    shiftStartSec,
    shiftEndSec,
    dayNumber: 1,
    simSpeed: 1,
    timeOfDayHours: (shiftStartSec / 3600) % 24,
    allTrafficStopped: false,
    generalAlarmActive: false,
    weather,
    vessels: [oceanStar, nordicHorizon, ironVanguard],
    pilots: createInitialPilots(),
    tugboats: createInitialTugboats(),
    pilotBoats: createInitialPilotBoats(),
    serviceBoats: createInitialServiceBoats(),
    berths,
    channels,
    buoys: createInitialBuoys(),
    restrictedZones: createInitialRestrictedZones(),
    anchorages: createInitialAnchorages(),
    emergencies: [],
    cpaAlerts: [],
    radioHistory: [
      {
        id: 'rad-init-1',
        simTime: simTimeStr,
        channel: port.workingChannel,
        sender: 'MV Ocean Star',
        recipient: port.vtsCallSign,
        role: 'SHIP_CAPTAIN',
        text: `${port.vtsCallSign}, MV Ocean Star requesting permission to enter harbour.`,
      },
      {
        id: 'rad-init-2',
        simTime: simTimeStr,
        channel: port.workingChannel,
        sender: port.vtsCallSign,
        recipient: 'MV Ocean Star',
        role: 'PORT_CONTROL',
        text: `MV Ocean Star, ${port.vtsCallSign}. Your arrival request has been received. Entry route to berth CT-01 has been assigned and locked. Stand by for route approval.`,
      },
      {
        id: 'rad-init-3',
        simTime: simTimeStr,
        channel: port.workingChannel,
        sender: 'MV Nordic Horizon',
        recipient: port.vtsCallSign,
        role: 'SHIP_CAPTAIN',
        text: `${port.vtsCallSign}, MV Nordic Horizon at berth CT-02. Cargo complete, requesting departure clearance via Channel Bravo.`,
      },
    ],
    logbook: [
      {
        id: 'log-init-1',
        simTime: simTimeStr,
        shipName: 'SYSTEM',
        category: 'SYSTEM',
        action: `${shift} Watch Commenced (${mode})`,
        status: 'ACTIVE',
        result: `${port.name} · Weather: ${weather.condition}`,
        severity: 'INFO',
      },
      {
        id: 'log-init-2',
        simTime: simTimeStr,
        shipName: 'MV Ocean Star',
        category: 'ROUTE',
        action: 'AI Generated & Locked Entry Route',
        status: 'AWAITING APPROVAL',
        result: 'Berth CT-01 reserved · Channel Alpha locked',
        severity: 'INFO',
      },
      {
        id: 'log-init-3',
        simTime: simTimeStr,
        shipName: 'MV Nordic Horizon',
        category: 'DEPARTURE',
        action: 'AI Generated & Locked Exit Route',
        status: 'AWAITING APPROVAL',
        result: 'Departure from CT-02 via Channel Bravo',
        severity: 'INFO',
      },
    ],
    notifications: [
      {
        id: 'notif-init-1',
        simTime: simTimeStr,
        code: 'NEW ROUTE AWAITING APPROVAL',
        message: 'MV Ocean Star (Inbound → CT-01) & MV Nordic Horizon (Outbound → Sea) await route review.',
        severity: 'INFO',
        vesselId: 'v-ocean-star',
      },
    ],
    career: {
      rank: 'Junior Harbour Officer',
      score: 100,
      arrivalsCompleted: 0,
      departuresCompleted: 0,
      routesApproved: 0,
      routesRejected: 0,
      emergenciesResolved: 0,
    },
    selectedShipId: 'v-ocean-star',
    nextTrafficSpawnInSec: mode === 'CHALLENGE' ? 65 : 130,
    nextEmergencyInSec: mode === 'CHALLENGE' ? 110 : 280,
  };
}
