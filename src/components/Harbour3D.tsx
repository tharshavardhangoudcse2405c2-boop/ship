import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BerthStatus,
  CameraPreset,
  CctvStationId,
  GameSettings,
  IalaSignalState,
  RouteStatus,
  SimulationState,
  Vessel,
} from '../simulation/types';

interface Harbour3DProps {
  simRef: React.MutableRefObject<SimulationState>;
  selectedShipId: string | null;
  onSelectShip?: (id: string) => void;
  cameraPreset: CameraPreset;
  cctvActive: boolean;
  cctvStation: CctvStationId;
  cctvNightVision: boolean;
  cctvPtz: { panDeg: number; tiltDeg: number; zoomFov: number };
  cctvFollowShip: boolean;
  cctvPreviewCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  settings: GameSettings;
  isMenuBackdrop?: boolean;
}

const CCTV_POSITIONS: Record<
  CctvStationId,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  MAIN_ENTRANCE: { pos: [410, 48, -230], look: [620, 6, 40] },
  CONTAINER_TERMINAL: { pos: [-520, 75, -360], look: [-950, 10, -600] },
  OIL_TERMINAL: { pos: [-350, 70, -400], look: [40, 10, -680] },
  BERTHS: { pos: [-920, 80, 50], look: [-1250, 8, 50] },
  NAVIGATION_CHANNELS: { pos: [380, 85, 220], look: [1200, 5, 0] },
  ANCHORAGE: { pos: [800, 90, -320], look: [1480, 4, -680] },
  TUGBOAT_STATION: { pos: [-160, 45, 220], look: [-280, 4, 350] },
};

const CAMERA_PRESET_VIEWS: Record<
  Exclude<CameraPreset, 'FREE' | 'SHIP_FOLLOW'>,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  OVERVIEW: { pos: [700, 720, 1150], target: [-150, 0, -40] },
  TOWER: { pos: [-380, 92, 260], target: [420, 8, -20] },
  CONTAINER_TERMINAL: { pos: [-560, 180, -180], target: [-920, 10, -580] },
  TANKER_TERMINAL: { pos: [-260, 190, -240], target: [20, 10, -680] },
  BERTH_CLOSEUP: { pos: [-820, 110, 160], target: [-1260, 8, 40] },
};

function getRoute3dColor(status: RouteStatus): string {
  switch (status) {
    case 'AWAITING_APPROVAL':
      return '#3B82F6';
    case 'APPROVED':
      return '#22C55E';
    case 'WARNING_REVIEW':
      return '#FACC15';
    case 'REJECTED':
      return '#EF4444';
    case 'CANCELLED':
    default:
      return '#64748B';
  }
}

function getBerth3dColor(status: BerthStatus): string {
  switch (status) {
    case 'AVAILABLE':
      return '#22C55E';
    case 'OCCUPIED':
      return '#EF4444';
    case 'RESERVED':
      return '#FACC15';
    case 'MAINTENANCE':
    default:
      return '#64748B';
  }
}

// Reusable scratch math objects (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mouse = new THREE.Vector2();

function buildProceduralShipGroup(vessel: Vessel): THREE.Group {
  const group = new THREE.Group();
  const L = Math.max(24, vessel.length * 0.45);
  const W = Math.max(8, vessel.width * 0.48);
  const H = Math.max(5, Math.min(18, L * 0.11));

  const hullMat = new THREE.MeshStandardMaterial({
    color: vessel.hullColor,
    roughness: 0.55,
    metalness: 0.25,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: vessel.type === 'OIL_TANKER' || vessel.type === 'LNG_CARRIER' ? '#7F1D1D' : '#334155',
    roughness: 0.85,
    metalness: 0.1,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.4,
    metalness: 0.1,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.3,
    metalness: 0.8,
  });

  // 1. Primary Hull (Bow along -Z)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -L * 0.52);
  hullShape.lineTo(W * 0.48, -L * 0.22);
  hullShape.lineTo(W * 0.5, L * 0.45);
  hullShape.lineTo(W * 0.36, L * 0.5);
  hullShape.lineTo(-W * 0.36, L * 0.5);
  hullShape.lineTo(-W * 0.5, L * 0.45);
  hullShape.lineTo(-W * 0.48, -L * 0.22);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: H,
    bevelEnabled: true,
    bevelThickness: 0.8,
    bevelSize: 0.6,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = H * 0.7;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Deck Plate
  const deckGeo = new THREE.BoxGeometry(W * 0.84, 0.8, L * 0.75);
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.set(0, H * 0.72, L * 0.04);
  group.add(deckMesh);

  // 3. Bridge Superstructure
  const bridgeZ = vessel.type === 'PASSENGER' ? -L * 0.02 : L * 0.32;
  const bridgeH = vessel.type === 'PASSENGER' ? H * 1.9 : H * 1.55;
  const bridgeL = vessel.type === 'PASSENGER' ? L * 0.65 : L * 0.14;
  const bridgeGeo = new THREE.BoxGeometry(W * 0.78, bridgeH, bridgeL);
  const bridgeMesh = new THREE.Mesh(bridgeGeo, whiteMat);
  bridgeMesh.position.set(0, H * 0.72 + bridgeH / 2, bridgeZ);
  bridgeMesh.castShadow = true;
  group.add(bridgeMesh);

  // Bridge Windows
  const glassGeo = new THREE.BoxGeometry(W * 0.82, bridgeH * 0.18, bridgeL * 0.88);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    emissive: '#FDE047',
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.9,
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.set(0, H * 0.72 + bridgeH * 0.82, bridgeZ - bridgeL * 0.05);
  group.add(glassMesh);

  // 4. Funnel
  const funnelGeo = new THREE.CylinderGeometry(W * 0.11, W * 0.14, H * 0.9, 10);
  const funnelMat = new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.5, metalness: 0.3 });
  const funnel = new THREE.Mesh(funnelGeo, funnelMat);
  funnel.position.set(0, H * 0.72 + bridgeH + H * 0.35, bridgeZ + bridgeL * 0.25);
  group.add(funnel);

  // 5. Vessel Type Cargo Superstructure
  if (vessel.type === 'CONTAINER') {
    const colors = ['#0284C7', '#DC2626', '#D97706', '#059669', '#475569'];
    for (let row = 0; row < 4; row++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[row % colors.length],
        roughness: 0.6,
        metalness: 0.2,
      });
      const stack = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, H * 0.75, L * 0.13), mat);
      stack.position.set(0, H * 0.72 + H * 0.38, -L * 0.25 + row * (L * 0.145));
      stack.castShadow = true;
      group.add(stack);
    }
  } else if (vessel.type === 'LNG_CARRIER') {
    for (let i = 0; i < 4; i++) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(W * 0.36, 16, 12), whiteMat);
      dome.position.set(0, H * 0.75 + W * 0.1, -L * 0.26 + i * (L * 0.16));
      dome.castShadow = true;
      group.add(dome);
    }
  } else if (vessel.type === 'OIL_TANKER') {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, L * 0.55, 8), darkMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0, H * 0.85, -L * 0.04);
    group.add(pipe);
  } else if (vessel.type === 'BULK_CARRIER') {
    for (let i = 0; i < 4; i++) {
      const hatch = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, H * 0.22, L * 0.12), darkMat);
      hatch.position.set(0, H * 0.8, -L * 0.24 + i * (L * 0.15));
      group.add(hatch);
    }
  }

  // 6. Navigation Lights
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#EF4444' })
  );
  portLight.position.set(-W * 0.44, H * 0.72 + bridgeH * 0.65, bridgeZ);
  group.add(portLight);

  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#22C55E' })
  );
  stbdLight.position.set(W * 0.44, H * 0.72 + bridgeH * 0.65, bridgeZ);
  group.add(stbdLight);

  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#F8FAFC' })
  );
  mastLight.position.set(0, H * 0.72 + bridgeH + H * 0.95, bridgeZ);
  group.add(mastLight);

  // 7. Wake
  const wakeGeo = new THREE.PlaneGeometry(W * 1.1, L * 0.9);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: '#BAE6FD',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(0, 0.35, L * 0.9);
  wake.name = 'wake';
  group.add(wake);

  // 8. Selection Ring
  const ringGeo = new THREE.RingGeometry(L * 0.58, L * 0.64, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.6;
  ring.visible = false;
  ring.name = 'selRing';
  group.add(ring);

  // Invisible raycast hitbox
  const hitGeo = new THREE.BoxGeometry(W * 1.6, H * 3.2, L * 1.2);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = H;
  hitMesh.userData.vesselId = vessel.id;
  hitMesh.layers.set(1);
  group.add(hitMesh);

  return group;
}

function buildAuxBoatGroup(color: string, length: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(width, 4.5, length),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3 })
  );
  hull.position.y = 2.2;
  hull.castShadow = true;
  g.add(hull);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.72, 4.5, length * 0.42),
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35 })
  );
  cabin.position.set(0, 6.2, -length * 0.08);
  g.add(cabin);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#FACC15' })
  );
  beacon.position.set(0, 9.2, -length * 0.08);
  g.add(beacon);

  return g;
}

export const Harbour3D: React.FC<Harbour3DProps> = ({
  simRef,
  selectedShipId,
  onSelectShip,
  cameraPreset,
  cctvActive,
  cctvStation,
  cctvNightVision,
  cctvPtz,
  cctvFollowShip,
  cctvPreviewCanvasRef,
  settings,
  isMenuBackdrop = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const propsRef = useRef({
    selectedShipId,
    onSelectShip,
    cameraPreset,
    cctvActive,
    cctvStation,
    cctvNightVision,
    cctvPtz,
    cctvFollowShip,
    cctvPreviewCanvasRef,
    settings,
    isMenuBackdrop,
  });
  propsRef.current = {
    selectedShipId,
    onSelectShip,
    cameraPreset,
    cctvActive,
    cctvStation,
    cctvNightVision,
    cctvPtz,
    cctvFollowShip,
    cctvPreviewCanvasRef,
    settings,
    isMenuBackdrop,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && propsRef.current.settings.graphics.antialiasing,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, 2) * propsRef.current.settings.graphics.resolutionScale
    );
    renderer.shadowMap.enabled = !isSoftwareGl && propsRef.current.settings.graphics.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#0C1D35');
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2('#0C1D35', 0.00022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      2,
      8000
    );
    camera.position.set(700, 720, 1150);

    const cctvCamera = new THREE.PerspectiveCamera(42, 16 / 9, 2, 6000);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 40;
    controls.maxDistance = 2600;
    controls.target.set(-150, 0, -40);

    let userInteracting = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
    });

    // Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#93C5FD', '#0F172A', 0.75);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF7ED', 1.65);
    sunLight.position.set(900, 950, 600);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.left = -1600;
    sunLight.shadow.camera.right = 1600;
    sunLight.shadow.camera.top = 1400;
    sunLight.shadow.camera.bottom = -1400;
    sunLight.shadow.camera.near = 50;
    sunLight.shadow.camera.far = 3500;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.45);
    rimLight.position.set(-1000, 400, -900);
    scene.add(rimLight);

    // Animated Water Surface
    const waterUniforms = { uTime: { value: 0 }, uAmp: { value: 1.0 } };
    const waterGeo = new THREE.PlaneGeometry(6800, 5200, 72, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#0B2F4D',
      roughness: 0.22,
      metalness: 0.65,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.uniforms.uAmp = waterUniforms.uAmp;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uAmp;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float w1 = sin(transformed.x * 0.02 + uTime * 1.4) * cos(transformed.z * 0.018 + uTime * 1.1) * 1.4 * uAmp;
          float w2 = sin(transformed.x * 0.045 - uTime * 2.1 + transformed.z * 0.03) * 0.65 * uAmp;
          transformed.y += w1 + w2;
          `
        );
    };
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Port Land, Terminal Quays & Breakwaters
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88, metalness: 0.08 });
    const darkRockMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.94, metalness: 0.05 });

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      m.castShadow = true;
      scene.add(m);
      return m;
    };

    addBox(1200, 14, 2800, -1880, 5, 0, concreteMat);
    addBox(750, 14, 780, -860, 5, -1010, concreteMat);
    addBox(1520, 14, 760, -420, 5, 1020, concreteMat);
    addBox(820, 14, 720, 20, 5, -1050, concreteMat);

    const bwNorth = new THREE.Mesh(new THREE.BoxGeometry(58, 16, 980), darkRockMat);
    bwNorth.position.set(210, 6, -640);
    bwNorth.rotation.y = -0.46;
    bwNorth.receiveShadow = true;
    scene.add(bwNorth);

    const bwSouth = new THREE.Mesh(new THREE.BoxGeometry(58, 16, 980), darkRockMat);
    bwSouth.position.set(210, 6, 640);
    bwSouth.rotation.y = 0.46;
    bwSouth.receiveShadow = true;
    scene.add(bwSouth);

    // Lighthouses
    const buildLighthouse = (x: number, z: number, color: string) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(7, 10, 32, 10),
        new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.5 })
      );
      base.position.y = 16;
      g.add(base);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(7.6, 7.6, 8, 10),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
      );
      band.position.y = 22;
      g.add(band);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 10, 10),
        new THREE.MeshBasicMaterial({ color })
      );
      lamp.position.y = 35;
      g.add(lamp);
      g.position.set(x, 8, z);
      scene.add(g);
    };
    buildLighthouse(420, -210, '#22C55E');
    buildLighthouse(420, 210, '#EF4444');

    // IALA Signal Mast
    const signalMastGroup = new THREE.Group();
    signalMastGroup.position.set(420, 12, -245);
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.8, 52, 8), darkRockMat);
    mastPole.position.y = 26;
    signalMastGroup.add(mastPole);
    const signalLamps: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#22C55E' })
      );
      lamp.position.set(0, 48 - i * 8, 0);
      signalMastGroup.add(lamp);
      signalLamps.push(lamp);
    }
    scene.add(signalMastGroup);

    // Port Control Tower
    const towerGroup = new THREE.Group();
    towerGroup.position.set(-380, 12, 260);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(36, 18, 36), concreteMat);
    tBase.position.y = 9;
    towerGroup.add(tBase);
    const tShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 11, 56, 12),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.5 })
    );
    tShaft.position.y = 42;
    tShaft.castShadow = true;
    towerGroup.add(tShaft);
    const tCab = new THREE.Mesh(
      new THREE.CylinderGeometry(17, 13, 12, 8),
      new THREE.MeshStandardMaterial({
        color: '#0F172A',
        emissive: '#38BDF8',
        emissiveIntensity: 0.3,
        roughness: 0.15,
        metalness: 0.8,
      })
    );
    tCab.position.y = 74;
    towerGroup.add(tCab);
    const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(19, 18, 4, 8), darkRockMat);
    tRoof.position.y = 82;
    towerGroup.add(tRoof);
    const tRadar = new THREE.Mesh(
      new THREE.BoxGeometry(16, 2.5, 2.5),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', metalness: 0.6 })
    );
    tRadar.position.y = 87;
    towerGroup.add(tRadar);
    scene.add(towerGroup);

    // Gantry Cranes
    const craneMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.45, metalness: 0.35 });
    const buildGantryCrane = (x: number, z: number) => {
      const g = new THREE.Group();
      const legGeo = new THREE.BoxGeometry(4, 54, 4);
      [
        [-12, -10],
        [12, -10],
        [-12, 10],
        [12, 10],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, craneMat);
        leg.position.set(lx, 27, lz);
        leg.castShadow = true;
        g.add(leg);
      });
      const boom = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 95), craneMat);
      boom.position.set(0, 48, 24);
      boom.castShadow = true;
      g.add(boom);
      const top = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 28), craneMat);
      top.position.set(0, 56, 0);
      g.add(top);
      g.position.set(x, 12, z);
      scene.add(g);
    };
    [-1080, -960, -760, -640].forEach((cx) => buildGantryCrane(cx, -650));

    // Instanced Containers
    const contGeo = new THREE.BoxGeometry(22, 9, 9);
    const contMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 });
    const contCount = 96;
    const contInst = new THREE.InstancedMesh(contGeo, contMat, contCount);
    const dummy = new THREE.Object3D();
    const cPalette = [
      new THREE.Color('#0284C7'),
      new THREE.Color('#DC2626'),
      new THREE.Color('#D97706'),
      new THREE.Color('#059669'),
      new THREE.Color('#475569'),
    ];
    let idx = 0;
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 4; col++) {
        for (let tier = 0; tier < 2; tier++) {
          if (idx >= contCount) break;
          dummy.position.set(-1120 + row * 48, 16.5 + tier * 9.5, -750 - col * 24);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          contInst.setMatrixAt(idx, dummy.matrix);
          contInst.setColorAt(idx, cPalette[(row + col + tier) % cPalette.length]);
          idx++;
        }
      }
    }
    contInst.computeBoundingSphere();
    contInst.castShadow = true;
    contInst.receiveShadow = true;
    scene.add(contInst);

    // Oil & LNG Tanks
    const tankMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.35, metalness: 0.3 });
    for (let i = 0; i < 4; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 30, 18), tankMat);
      tank.position.set(-220 + i * 90, 27, -860);
      tank.castShadow = true;
      scene.add(tank);
    }
    for (let i = 0; i < 2; i++) {
      const lngSphere = new THREE.Mesh(new THREE.SphereGeometry(28, 20, 16), tankMat);
      lngSphere.position.set(220 + i * 85, 36, -860);
      lngSphere.castShadow = true;
      scene.add(lngSphere);
    }

    // Berth Status Markers in 3D Scene (Green Available, Red Occupied, Yellow Reserved, Grey Maintenance)
    const berthMarkers = new Map<string, THREE.Mesh>();
    for (const b of simRef.current.berths) {
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(36, 3.2, 10),
        new THREE.MeshBasicMaterial({ color: getBerth3dColor(b.status) })
      );
      marker.position.set(b.x, 14, b.z);
      marker.rotation.y = -THREE.MathUtils.degToRad(b.heading);
      scene.add(marker);
      berthMarkers.set(b.id, marker);
    }

    // Navigation Buoys
    const buoyMeshes = new Map<string, THREE.Mesh>();
    for (const b of simRef.current.buoys) {
      const bg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(2.5, 4.2, 10, 8),
        new THREE.MeshStandardMaterial({
          color: b.kind === 'PORT' ? '#DC2626' : b.kind === 'STARBOARD' ? '#16A34A' : '#EAB308',
          roughness: 0.45,
        })
      );
      body.position.y = 4;
      bg.add(body);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(1.8, 8, 8),
        new THREE.MeshBasicMaterial({ color: b.lightColor })
      );
      lamp.position.y = 10;
      bg.add(lamp);
      bg.position.set(b.x, 0, b.z);
      scene.add(bg);
      buoyMeshes.set(b.id, lamp);
    }

    // Rain Particles
    const rainCount = 900;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 3200;
      rainPositions[i * 3 + 1] = Math.random() * 500;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 2600;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({ color: '#94A3B8', size: 2.2, transparent: true, opacity: 0.55 });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // 3D Routes Container & Cache
    const routeGroupMap = new Map<
      string,
      { signature: string; group: THREE.Group; lineMat: THREE.LineBasicMaterial }
    >();

    // Dynamic Vessel & Aux Unit Maps
    const shipGroups = new Map<string, THREE.Group>();
    const tugGroups = new Map<string, THREE.Group>();
    const pbGroups = new Map<string, THREE.Group>();
    const sbGroups = new Map<string, THREE.Group>();

    // Raycaster for 3D Ship Selection
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const onPointerDown = (ev: PointerEvent) => {
      if (propsRef.current.isMenuBackdrop) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouse, camera);
      const hits = raycaster.intersectObjects(Array.from(shipGroups.values()), true);
      if (hits.length > 0 && hits[0].object.userData.vesselId) {
        propsRef.current.onSelectShip?.(hits[0].object.userData.vesselId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    // ResizeObserver
    const handleResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    handleResize();

    let prevPreset = propsRef.current.cameraPreset;
    let lastCctvRenderTime = 0;
    let frameId = 0;
    let prevTime = performance.now();

    function updateSignalGantry(signalState: IalaSignalState, timeSec: number) {
      const blink = Math.floor(timeSec * 2) % 2 === 0;
      const colors: [string, string, string] =
        signalState === 'PROCEED_CLEAR'
          ? ['#22C55E', '#22C55E', '#22C55E']
          : signalState === 'PROCEED_ON_INSTRUCTION'
          ? ['#22C55E', '#F8FAFC', '#22C55E']
          : signalState === 'ONE_WAY_RESTRICTION'
          ? ['#EF4444', '#F8FAFC', '#22C55E']
          : signalState === 'SERIOUS_EMERGENCY'
          ? [blink ? '#EF4444' : '#3F0E0E', blink ? '#EF4444' : '#3F0E0E', blink ? '#EF4444' : '#3F0E0E']
          : ['#EF4444', '#EF4444', '#EF4444'];

      signalLamps.forEach((lamp, i) => {
        (lamp.material as THREE.MeshBasicMaterial).color.set(colors[i]);
      });
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.1);
      prevTime = now;
      const elapsed = now / 1000;

      const state = simRef.current;
      const p = propsRef.current;

      waterUniforms.uTime.value = elapsed;
      waterUniforms.uAmp.value =
        state.weather.condition === 'STORM' || state.weather.condition === 'STRONG_WINDS'
          ? 2.2
          : state.weather.condition === 'HEAVY_RAIN'
          ? 1.5
          : 1.0;
      tRadar.rotation.y += dt * 1.4;

      // Day / Night & Weather Lighting (including CLOUDY and STORM)
      const hr = state.timeOfDayHours;
      const isNight = hr < 5.5 || hr > 19.5;
      const isDusk = (hr >= 5.5 && hr < 7.5) || (hr >= 17.5 && hr <= 19.5);
      const isCloudyOrStorm =
        state.weather.condition === 'CLOUDY' ||
        state.weather.condition === 'STORM' ||
        state.weather.condition === 'HEAVY_RAIN';

      if (isNight) {
        skyColor.set('#040914');
        sunLight.intensity = 0.28;
        sunLight.color.set('#93C5FD');
        hemiLight.intensity = 0.35;
      } else if (isDusk) {
        skyColor.set('#1E293B');
        sunLight.intensity = 1.05;
        sunLight.color.set('#FDBA74');
        hemiLight.intensity = 0.55;
      } else if (state.weather.condition === 'STORM') {
        skyColor.set('#0B1524');
        const lightning = Math.sin(elapsed * 19.7) > 0.992 ? 2.4 : 0.6;
        sunLight.intensity = lightning;
        sunLight.color.set('#CBD5E1');
        hemiLight.intensity = 0.45;
      } else if (isCloudyOrStorm) {
        skyColor.set('#162B44');
        sunLight.intensity = 0.95;
        sunLight.color.set('#E2E8F0');
        hemiLight.intensity = 0.65;
      } else {
        skyColor.set('#0F2942');
        sunLight.intensity = 1.65;
        sunLight.color.set('#FFF7ED');
        hemiLight.intensity = 0.8;
      }

      if (p.cctvActive && p.cctvNightVision) {
        skyColor.set('#051B11');
      }

      scene.background = skyColor;
      const fogDensity =
        state.weather.visibilityNm < 1.0
          ? 0.0012
          : state.weather.visibilityNm < 3.5
          ? 0.00055
          : 0.0002;
      (scene.fog as THREE.FogExp2).color.copy(skyColor);
      (scene.fog as THREE.FogExp2).density = fogDensity;

      // Rain / Storm Particles
      const isRaining =
        state.weather.condition === 'RAIN' ||
        state.weather.condition === 'HEAVY_RAIN' ||
        state.weather.condition === 'STORM';
      rainPoints.visible = isRaining;
      if (isRaining) {
        const arr = rainGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < rainCount; i++) {
          arr[i * 3 + 1] -= dt * (state.weather.condition === 'STORM' ? 380 : 280);
          if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 480;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }

      // Sync Berth Status Beacons
      for (const b of state.berths) {
        const m = berthMarkers.get(b.id);
        if (m) {
          (m.material as THREE.MeshBasicMaterial).color.set(getBerth3dColor(b.status));
        }
      }

      // Flashing Buoys & IALA Entrance Signal
      for (const b of state.buoys) {
        const mesh = buoyMeshes.get(b.id);
        if (mesh) {
          mesh.visible = elapsed % b.flashPeriodSec < 0.65;
        }
      }
      const alphaCh = state.channels.find((c) => c.id === 'CH-ALPHA');
      if (alphaCh) {
        updateSignalGantry(
          state.generalAlarmActive ? 'SERIOUS_EMERGENCY' : alphaCh.signalState,
          elapsed
        );
      }

      // Sync 3D AI Routes (Blue/Green/Yellow/Red/Grey matching 2D Radar)
      const activeRouteVesselIds = new Set<string>();
      if (!p.isMenuBackdrop) {
        for (const v of state.vessels) {
          if (v.navStatus === 'DEPARTED' || !v.route || v.route.waypoints.length === 0) continue;
          activeRouteVesselIds.add(v.id);
          const colorHex = getRoute3dColor(v.route.status);
          const sig = `${v.route.id}:${v.route.status}:${v.route.waypoints.length}:${v.id === p.selectedShipId}`;
          const existing = routeGroupMap.get(v.id);
          if (!existing || existing.signature !== sig) {
            if (existing) {
              scene.remove(existing.group);
              existing.group.traverse((obj) => {
                if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
              });
              existing.lineMat.dispose();
            }
            const rg = new THREE.Group();
            const pts = [
              new THREE.Vector3(v.x, 5, v.z),
              ...v.route.waypoints.map((wp) => new THREE.Vector3(wp.x, 5, wp.z)),
            ];
            const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
            const lineMat = new THREE.LineBasicMaterial({
              color: colorHex,
              transparent: true,
              opacity: v.id === p.selectedShipId ? 0.95 : 0.6,
            });
            const line = new THREE.Line(lineGeo, lineMat);
            rg.add(line);

            const wpGeo = new THREE.SphereGeometry(v.id === p.selectedShipId ? 7.5 : 5, 10, 10);
            const wpMat = new THREE.MeshBasicMaterial({ color: colorHex });
            for (const wp of v.route.waypoints) {
              const dot = new THREE.Mesh(wpGeo, wpMat);
              dot.position.set(wp.x, 6, wp.z);
              rg.add(dot);
            }
            scene.add(rg);
            routeGroupMap.set(v.id, { signature: sig, group: rg, lineMat });
          }
        }
      }
      for (const [vid, item] of routeGroupMap.entries()) {
        if (!activeRouteVesselIds.has(vid)) {
          scene.remove(item.group);
          item.lineMat.dispose();
          routeGroupMap.delete(vid);
        }
      }

      // Sync Ships
      const activeIds = new Set<string>();
      for (const v of state.vessels) {
        if (v.navStatus === 'DEPARTED') continue;
        activeIds.add(v.id);
        let grp = shipGroups.get(v.id);
        if (!grp) {
          grp = buildProceduralShipGroup(v);
          scene.add(grp);
          shipGroups.set(v.id, grp);
        }
        grp.position.set(v.x, Math.sin(elapsed * 1.2 + v.x * 0.01) * 0.6, v.z);
        grp.rotation.y = -THREE.MathUtils.degToRad(v.heading);

        const selRing = grp.getObjectByName('selRing');
        if (selRing) selRing.visible = v.id === p.selectedShipId && !p.isMenuBackdrop;
        const wake = grp.getObjectByName('wake') as THREE.Mesh | undefined;
        if (wake) {
          const mat = wake.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.min(0.42, v.speed * 0.04);
          wake.scale.z = Math.max(0.2, Math.min(1.8, v.speed / 8));
        }
      }
      for (const [id, grp] of shipGroups.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(grp);
          shipGroups.delete(id);
        }
      }

      // Sync Aux Units
      const syncAux = (
        list: Array<{ id: string; x: number; z: number; heading: number }>,
        map: Map<string, THREE.Group>,
        colorFn: (id: string) => string,
        l: number,
        w: number
      ) => {
        for (const u of list) {
          let grp = map.get(u.id);
          if (!grp) {
            grp = buildAuxBoatGroup(colorFn(u.id), l, w);
            scene.add(grp);
            map.set(u.id, grp);
          }
          grp.position.set(u.x, Math.sin(elapsed * 2 + u.x) * 0.35, u.z);
          grp.rotation.y = -THREE.MathUtils.degToRad(u.heading);
        }
      };

      syncAux(state.tugboats, tugGroups, () => '#F59E0B', 22, 10);
      syncAux(state.pilotBoats, pbGroups, () => '#FACC15', 16, 6);
      syncAux(
        state.serviceBoats,
        sbGroups,
        (id) => (id.startsWith('FIRE') ? '#DC2626' : id.startsWith('SAR') ? '#F97316' : '#0284C7'),
        18,
        7
      );

      // Camera Choreography
      if (p.isMenuBackdrop) {
        const angle = elapsed * 0.06;
        camera.position.set(Math.cos(angle) * 950 + 100, 320, Math.sin(angle) * 850);
        camera.lookAt(-150, 20, -40);
      } else if (p.cctvActive) {
        const st = CCTV_POSITIONS[p.cctvStation];
        camera.fov = p.cctvPtz.zoomFov;
        camera.updateProjectionMatrix();
        _v1.set(st.pos[0], st.pos[1], st.pos[2]);
        camera.position.lerp(_v1, 1 - Math.exp(-6 * dt));

        const followShip = p.cctvFollowShip
          ? state.vessels.find((v) => v.id === p.selectedShipId)
          : null;
        if (followShip) {
          _v2.set(followShip.x, 12, followShip.z);
        } else {
          const baseDx = st.look[0] - st.pos[0];
          const baseDz = st.look[2] - st.pos[2];
          const baseYaw = Math.atan2(baseDx, baseDz) + THREE.MathUtils.degToRad(p.cctvPtz.panDeg);
          const dist = Math.hypot(baseDx, baseDz);
          _v2.set(
            st.pos[0] + Math.sin(baseYaw) * dist,
            Math.max(-40, st.look[1] + p.cctvPtz.tiltDeg * 5),
            st.pos[2] + Math.cos(baseYaw) * dist
          );
        }
        controls.enabled = false;
        camera.lookAt(_v2);
      } else {
        controls.enabled = true;
        if (camera.fov !== 48) {
          camera.fov = 48;
          camera.updateProjectionMatrix();
        }
        if (p.cameraPreset !== prevPreset) {
          userInteracting = false;
          prevPreset = p.cameraPreset;
        }

        if (p.cameraPreset === 'SHIP_FOLLOW') {
          const ship = state.vessels.find((v) => v.id === p.selectedShipId);
          if (ship) {
            const rad = THREE.MathUtils.degToRad(ship.heading);
            _v1.set(ship.x - Math.sin(rad) * 190, 82, ship.z + Math.cos(rad) * 190);
            _v2.set(ship.x, 14, ship.z);
            if (!userInteracting) {
              camera.position.x = THREE.MathUtils.damp(camera.position.x, _v1.x, 4, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, _v1.y, 4, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, _v1.z, 4, dt);
            }
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _v2.x, 5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _v2.y, 5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _v2.z, 5, dt);
          }
        } else if (p.cameraPreset !== 'FREE' && !userInteracting) {
          const preset = CAMERA_PRESET_VIEWS[p.cameraPreset];
          camera.position.x = THREE.MathUtils.damp(camera.position.x, preset.pos[0], 4, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, preset.pos[1], 4, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, preset.pos[2], 4, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, preset.target[0], 5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, preset.target[1], 5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, preset.target[2], 5, dt);
        }
        controls.update();
      }

      // Live CCTV Secondary Preview Canvas Copy
      const cctvCanvas = p.cctvPreviewCanvasRef?.current;
      if (cctvCanvas && now - lastCctvRenderTime > 200 && !p.isMenuBackdrop) {
        lastCctvRenderTime = now;
        const st = CCTV_POSITIONS[p.cctvStation];
        cctvCamera.position.set(st.pos[0], st.pos[1], st.pos[2]);
        cctvCamera.fov = p.cctvPtz.zoomFov;
        cctvCamera.updateProjectionMatrix();
        const followShip = p.cctvFollowShip
          ? state.vessels.find((v) => v.id === p.selectedShipId)
          : null;
        if (followShip) {
          cctvCamera.lookAt(followShip.x, 12, followShip.z);
        } else {
          const baseDx = st.look[0] - st.pos[0];
          const baseDz = st.look[2] - st.pos[2];
          const baseYaw = Math.atan2(baseDx, baseDz) + THREE.MathUtils.degToRad(p.cctvPtz.panDeg);
          const dist = Math.hypot(baseDx, baseDz);
          cctvCamera.lookAt(
            st.pos[0] + Math.sin(baseYaw) * dist,
            Math.max(-40, st.look[1] + p.cctvPtz.tiltDeg * 5),
            st.pos[2] + Math.cos(baseYaw) * dist
          );
        }
        renderer.render(scene, cctvCamera);
        const c2d = cctvCanvas.getContext('2d');
        if (c2d) {
          c2d.drawImage(renderer.domElement, 0, 0, cctvCanvas.width, cctvCanvas.height);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [simRef]);

  return (
    <div className="relative w-full h-full bg-[#040914] overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />
      {cctvActive && cctvNightVision && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-screen opacity-35"
          style={{
            background: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(2,44,34,0.85) 100%)',
          }}
        />
      )}
    </div>
  );
};
