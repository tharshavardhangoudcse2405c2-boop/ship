import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Layers,
  Maximize2,
  Minus,
  Navigation,
  Plus,
  Ruler,
  Waypoints,
} from 'lucide-react';
import { SimulationState, Vessel } from '../simulation/types';
import { bearingDeg, distanceMeters } from '../simulation/engine';

const METERS_PER_NM = 1852;

interface RadarCanvasProps {
  simRef: React.MutableRefObject<SimulationState>;
  selectedShipId: string | null;
  onSelectShip: (id: string) => void;
  routeEditMode: boolean;
  onAddWaypoint: (x: number, z: number) => void;
  onMoveWaypoint: (wpId: string, x: number, z: number) => void;
  onDeleteWaypoint: (wpId: string) => void;
}

interface LayerState {
  radarSweep: boolean;
  aisLabels: boolean;
  channels: boolean;
  restricted: boolean;
  trails: boolean;
  routes: boolean;
  buoys: boolean;
}

export const RadarCanvas: React.FC<RadarCanvasProps> = ({
  simRef,
  selectedShipId,
  onSelectShip,
  routeEditMode,
  onAddWaypoint,
  onMoveWaypoint,
  onDeleteWaypoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [zoom, setZoom] = useState(0.32); // pixels per world meter
  const [pan, setPan] = useState({ x: 180, z: 0 }); // world center
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePts, setMeasurePts] = useState<Array<{ x: number; z: number }>>([]);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; z: number } | null>(null);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [layers, setLayers] = useState<LayerState>({
    radarSweep: true,
    aisLabels: true,
    channels: true,
    restricted: true,
    trails: true,
    routes: true,
    buoys: true,
  });

  const viewRef = useRef({ zoom, pan, measureMode, measurePts, layers, routeEditMode, selectedShipId });
  viewRef.current = { zoom, pan, measureMode, measurePts, layers, routeEditMode, selectedShipId };

  const dragRef = useRef<{
    active: boolean;
    draggingWpId: string | null;
    startX: number;
    startY: number;
    startPanX: number;
    startPanZ: number;
    moved: boolean;
  }>({
    active: false,
    draggingWpId: null,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanZ: 0,
    moved: false,
  });

  const sweepAngleRef = useRef(0);

  const screenToWorld = (sx: number, sy: number, width: number, height: number) => {
    const { zoom: z, pan: p } = viewRef.current;
    return {
      x: (sx - width / 2) / z + p.x,
      z: (sy - height / 2) / z + p.z,
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    const draw = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const state = simRef.current;
      const { zoom: zScale, pan: pCenter, layers: lyr, selectedShipId: selId, measurePts: mPts } = viewRef.current;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background ECDIS Deep Sea
      ctx.fillStyle = '#050C18';
      ctx.fillRect(0, 0, w, h);

      const toSx = (wx: number) => (wx - pCenter.x) * zScale + w / 2;
      const toSy = (wz: number) => (wz - pCenter.z) * zScale + h / 2;

      // Subtle lat/lon chart grid
      ctx.strokeStyle = 'rgba(30, 58, 95, 0.28)';
      ctx.lineWidth = 1;
      for (let gx = -2400; gx <= 2400; gx += 400) {
        const sx = toSx(gx);
        if (sx >= 0 && sx <= w) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, h);
          ctx.stroke();
        }
      }
      for (let gz = -1600; gz <= 1600; gz += 400) {
        const sy = toSy(gz);
        if (sy >= 0 && sy <= h) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(w, sy);
          ctx.stroke();
        }
      }

      // Draw Anchorages
      for (const anc of state.anchorages) {
        const ax = toSx(anc.x);
        const az = toSy(anc.z);
        const ar = anc.radius * zScale;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.fillStyle = 'rgba(14, 116, 144, 0.08)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ax, az, ar, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(125, 211, 252, 0.7)';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(anc.name.toUpperCase(), ax, az + 4);
        ctx.restore();
      }

      // Draw Restricted Navigation Zones
      if (lyr.restricted) {
        for (const rz of state.restrictedZones) {
          const rx = toSx(rz.x - rz.width / 2);
          const rzY = toSy(rz.z - rz.height / 2);
          const rw = rz.width * zScale;
          const rh = rz.height * zScale;
          ctx.save();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.09)';
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.2;
          ctx.fillRect(rx, rzY, rw, rh);
          ctx.strokeRect(rx, rzY, rw, rh);
          ctx.fillStyle = 'rgba(252, 165, 165, 0.75)';
          ctx.font = '500 9px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(rz.name.toUpperCase(), rx + rw / 2, rzY + rh / 2);
          ctx.fillText(`MIN ${rz.minDepthMeters}m`, rx + rw / 2, rzY + rh / 2 + 12);
          ctx.restore();
        }
      }

      // Draw Navigation Channels
      if (lyr.channels) {
        for (const ch of state.channels) {
          if (ch.centerline.length < 2) continue;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineWidth = ch.width * zScale;
          if (ch.status === 'CLOSED') {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.16)';
          } else if (ch.status === 'RESTRICTED') {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
          } else if (ch.lockedByRouteId) {
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.14)';
          } else {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
          }
          ctx.beginPath();
          ctx.moveTo(toSx(ch.centerline[0].x), toSy(ch.centerline[0].z));
          for (let i = 1; i < ch.centerline.length; i++) {
            ctx.lineTo(toSx(ch.centerline[i].x), toSy(ch.centerline[i].z));
          }
          ctx.stroke();

          // Centerline dashed axis
          ctx.lineWidth = 1.2;
          ctx.setLineDash([8, 8]);
          ctx.strokeStyle =
            ch.status === 'CLOSED'
              ? 'rgba(248, 113, 113, 0.65)'
              : ch.lockedByRouteId
              ? 'rgba(52, 211, 153, 0.75)'
              : 'rgba(56, 189, 248, 0.45)';
          ctx.beginPath();
          ctx.moveTo(toSx(ch.centerline[0].x), toSy(ch.centerline[0].z));
          for (let i = 1; i < ch.centerline.length; i++) {
            ctx.lineTo(toSx(ch.centerline[i].x), toSy(ch.centerline[i].z));
          }
          ctx.stroke();

          // Label midpoint
          const mid = ch.centerline[Math.floor(ch.centerline.length / 2)];
          ctx.setLineDash([]);
          ctx.fillStyle =
            ch.status === 'CLOSED' ? '#FCA5A5' : ch.lockedByRouteId ? '#6EE7B7' : 'rgba(148, 163, 184, 0.85)';
          ctx.font = '600 9px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            `${ch.id} [${ch.status}${ch.lockedByRouteId ? ' · LOCKED' : ''}]`,
            toSx(mid.x),
            toSy(mid.z) - 6
          );
          ctx.restore();
        }
      }

      // Draw Landmasses & Concrete Terminal Piers
      const drawPoly = (pts: Array<[number, number]>, fill: string, stroke: string) => {
        ctx.beginPath();
        ctx.moveTo(toSx(pts[0][0]), toSy(pts[0][1]));
        for (let i = 1; i < pts.length; i++) ctx.lineTo(toSx(pts[i][0]), toSy(pts[i][1]));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      };

      // West Container & Bulk Mainland
      drawPoly(
        [
          [-2400, -1400],
          [-480, -1400],
          [-480, -640],
          [-1180, -640],
          [-1180, -520],
          [-1300, -520],
          [-1300, 480],
          [-1150, 480],
          [-1150, 680],
          [320, 680],
          [320, 1400],
          [-2400, 1400],
        ],
        '#141E30',
        '#334155'
      );

      // North Energy Peninsula (Oil & LNG Terminals)
      drawPoly(
        [
          [-380, -1400],
          [420, -1400],
          [420, -700],
          [-380, -700],
        ],
        '#172336',
        '#334155'
      );

      // North Breakwater
      drawPoly(
        [
          [20, -1100],
          [440, -210],
          [385, -195],
          [-35, -1080],
        ],
        '#1E293B',
        '#475569'
      );

      // South Breakwater
      drawPoly(
        [
          [20, 1100],
          [440, 210],
          [385, 195],
          [-35, 1080],
        ],
        '#1E293B',
        '#475569'
      );

      // Port Control Tower marker
      const towerX = toSx(-380);
      const towerZ = toSy(260);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(towerX, towerZ, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(towerX, towerZ, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#BAE6FD';
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('VTS TOWER', towerX + 12, towerZ + 3);

      // Radar Sweep centered at VTS Control Tower
      if (lyr.radarSweep) {
        sweepAngleRef.current = (sweepAngleRef.current + dt * 1.15) % (Math.PI * 2);
        const maxR = 2500 * zScale;
        ctx.save();
        ctx.translate(towerX, towerZ);
        // Range rings
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.lineWidth = 1;
        for (const nm of [0.25, 0.5, 1.0, 1.5]) {
          const r = nm * METERS_PER_NM * zScale;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(52, 211, 153, 0.45)';
          ctx.font = '500 9px "IBM Plex Mono", monospace';
          ctx.fillText(`${nm.toFixed(2)} NM`, 4, -r + 10);
        }

        // Sweep wedge
        const steps = 16;
        for (let i = 0; i < steps; i++) {
          const a0 = sweepAngleRef.current - (i * 0.035);
          const a1 = sweepAngleRef.current - ((i + 1) * 0.035);
          const alpha = (1 - i / steps) * 0.18;
          ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, maxR, a1, a0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sweepAngleRef.current) * maxR, Math.sin(sweepAngleRef.current) * maxR);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Berths
      for (const berth of state.berths) {
        const bx = toSx(berth.x);
        const bz = toSy(berth.z);
        const col =
          berth.status === 'AVAILABLE'
            ? '#10B981'
            : berth.status === 'OCCUPIED'
            ? '#38BDF8'
            : berth.status === 'RESERVED'
            ? '#F59E0B'
            : '#EF4444';

        ctx.save();
        ctx.translate(bx, bz);
        ctx.fillStyle = col;
        ctx.fillRect(-16 * Math.max(0.5, zScale * 2), -5, 32 * Math.max(0.5, zScale * 2), 10);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(berth.code, 0, -9);
        ctx.restore();
      }

      // Draw IALA Navigation Buoys with live flashing lights
      if (lyr.buoys) {
        const timeSec = now / 1000;
        for (const buoy of state.buoys) {
          const bx = toSx(buoy.x);
          const bz = toSy(buoy.z);
          const flashOn = (timeSec % buoy.flashPeriodSec) < 0.65;
          ctx.save();
          ctx.fillStyle = buoy.kind === 'PORT' ? '#EF4444' : buoy.kind === 'STARBOARD' ? '#22C55E' : '#FACC15';
          ctx.beginPath();
          ctx.arc(bx, bz, 3.2, 0, Math.PI * 2);
          ctx.fill();
          if (flashOn) {
            ctx.fillStyle = buoy.lightColor;
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.arc(bx, bz, 8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 8px "IBM Plex Mono", monospace';
          ctx.fillText(buoy.label, bx + 6, bz + 3);
          ctx.restore();
        }
      }

      // Draw Vessel Routes
      if (lyr.routes) {
        for (const v of state.vessels) {
          if (!v.route || v.route.status === 'CANCELLED' || v.route.waypoints.length === 0) continue;
          const isSel = v.id === selId;
          const routeColor =
            v.route.status === 'LOCKED'
              ? '#10B981'
              : v.route.status === 'VALIDATED' || v.route.status === 'APPROVED'
              ? '#38BDF8'
              : '#F59E0B';

          ctx.save();
          ctx.strokeStyle = routeColor;
          ctx.lineWidth = isSel ? 2.4 : 1.3;
          if (v.route.status !== 'LOCKED') ctx.setLineDash([6, 4]);

          ctx.beginPath();
          ctx.moveTo(toSx(v.x), toSy(v.z));
          for (let i = v.currentWaypointIdx; i < v.route.waypoints.length; i++) {
            const wp = v.route.waypoints[i];
            ctx.lineTo(toSx(wp.x), toSy(wp.z));
          }
          ctx.stroke();

          ctx.setLineDash([]);
          v.route.waypoints.forEach((wp, idx) => {
            const wx = toSx(wp.x);
            const wz = toSy(wp.z);
            ctx.fillStyle = idx < v.currentWaypointIdx ? '#475569' : routeColor;
            ctx.beginPath();
            ctx.arc(wx, wz, isSel ? 5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
            if (isSel) {
              ctx.strokeStyle = '#F8FAFC';
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = '#E2E8F0';
              ctx.font = '500 9px "IBM Plex Mono", monospace';
              ctx.fillText(`WP${idx + 1}${wp.label ? ` ${wp.label}` : ''}`, wx + 7, wz - 5);
            }
          });
          ctx.restore();
        }
      }

      // Draw CPA Collision Risk Lines
      for (const alert of state.cpaAlerts) {
        const va = state.vessels.find((v) => v.id === alert.vesselAId);
        const vb = state.vessels.find((v) => v.id === alert.vesselBId);
        if (!va || !vb) continue;
        ctx.save();
        ctx.strokeStyle = alert.severity === 'CRITICAL' ? '#EF4444' : '#F59E0B';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(toSx(va.x), toSy(va.z));
        ctx.lineTo(toSx(vb.x), toSy(vb.z));
        ctx.stroke();
        const mx = (toSx(va.x) + toSx(vb.x)) / 2;
        const mz = (toSy(va.z) + toSy(vb.z)) / 2;
        ctx.fillStyle = '#EF4444';
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillText(`CPA ${alert.cpaNm}NM · ${alert.tcpaMin}m`, mx + 6, mz - 4);
        ctx.restore();
      }

      // Draw Tugboats, Pilot Boats, Service Boats
      const drawAuxUnit = (x: number, z: number, hdg: number, color: string, tag: string) => {
        const sx = toSx(x);
        const sy = toSy(z);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((hdg * Math.PI) / 180);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (lyr.aisLabels) {
          ctx.fillStyle = color;
          ctx.font = '500 8px "IBM Plex Mono", monospace';
          ctx.fillText(tag, sx + 7, sy + 3);
        }
      };

      for (const tug of state.tugboats) {
        drawAuxUnit(tug.x, tug.z, tug.heading, tug.status === 'STANDBY' ? '#94A3B8' : '#F59E0B', tug.name);
      }
      for (const pb of state.pilotBoats) {
        drawAuxUnit(pb.x, pb.z, pb.heading, '#FACC15', pb.name);
      }
      for (const sb of state.serviceBoats) {
        drawAuxUnit(
          sb.x,
          sb.z,
          sb.heading,
          sb.kind === 'FIRE' ? '#EF4444' : sb.kind === 'RESCUE' ? '#FB923C' : '#38BDF8',
          sb.name
        );
      }

      // Draw Vessels
      for (const v of state.vessels) {
        if (v.navStatus === 'DEPARTED') continue;
        const sx = toSx(v.x);
        const sy = toSy(v.z);
        const isSel = v.id === selId;

        // Historical Trail
        if (lyr.trails && v.trail.length > 0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          for (const pt of v.trail) {
            ctx.beginPath();
            ctx.arc(toSx(pt.x), toSy(pt.z), 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Heading Vector (proportional to speed)
        if (v.speed > 0.2) {
          const vecLen = Math.max(16, v.speed * 4.5);
          const rad = (v.heading * Math.PI) / 180;
          ctx.strokeStyle = v.emergency !== 'NONE' ? '#EF4444' : '#38BDF8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.sin(rad) * vecLen, sy - Math.cos(rad) * vecLen);
          ctx.stroke();
        }

        // Scaled Ship Hull or AIS Polygon
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((v.heading * Math.PI) / 180);
        const halfL = Math.max(8, (v.length * zScale) / 2);
        const halfW = Math.max(3.5, (v.width * zScale) / 2);

        ctx.fillStyle =
          v.emergency !== 'NONE'
            ? '#EF4444'
            : v.navStatus === 'CARGO_OPS' || v.navStatus === 'READY_DEPART'
            ? '#38BDF8'
            : v.entryAuthorized || v.navStatus === 'DEPARTING'
            ? '#10B981'
            : '#F59E0B';
        ctx.strokeStyle = isSel ? '#FFFFFF' : '#0F172A';
        ctx.lineWidth = isSel ? 2 : 1;

        ctx.beginPath();
        ctx.moveTo(0, -halfL);
        ctx.lineTo(halfW, -halfL * 0.35);
        ctx.lineTo(halfW, halfL * 0.85);
        ctx.lineTo(-halfW, halfL * 0.85);
        ctx.lineTo(-halfW, -halfL * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Selection Reticle
        if (isSel) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(sx - 16, sy - 16, 32, 32);
        }

        // Emergency Ring
        if (v.emergency !== 'NONE') {
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, 20, 0, Math.PI * 2);
          ctx.stroke();
        }

        // AIS Label
        if (lyr.aisLabels) {
          ctx.fillStyle = isSel ? '#F8FAFC' : '#CBD5E1';
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(v.name, sx + 14, sy - 2);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 9px "IBM Plex Mono", monospace';
          ctx.fillText(`${v.speed.toFixed(1)}kt · ${Math.round(v.heading)}°`, sx + 14, sy + 9);
        }
      }

      // Draw Measurement Line
      if (mPts.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        const p1 = mPts[0];
        const p2 = mPts[1] ?? cursorWorld;
        if (p2) {
          ctx.beginPath();
          ctx.moveTo(toSx(p1.x), toSy(p1.z));
          ctx.lineTo(toSx(p2.x), toSy(p2.z));
          ctx.stroke();
          const distM = distanceMeters(p1.x, p1.z, p2.x, p2.z);
          const brg = bearingDeg(p1.x, p1.z, p2.x, p2.z);
          const mx = (toSx(p1.x) + toSx(p2.x)) / 2;
          const mz = (toSy(p1.z) + toSy(p2.z)) / 2;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(mx - 58, mz - 18, 116, 20);
          ctx.fillStyle = '#FACC15';
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${(distM / METERS_PER_NM).toFixed(2)} NM · ${Math.round(brg)}°`, mx, mz - 4);
        }
        ctx.restore();
      }

      ctx.restore();
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [simRef, cursorWorld]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy, rect.width, rect.height);

    // Check if dragging an existing waypoint in routeEditMode
    if (routeEditMode && selectedShipId) {
      const ship = simRef.current.vessels.find((v) => v.id === selectedShipId);
      if (ship?.route) {
        for (const wp of ship.route.waypoints) {
          const dist = Math.hypot((wp.x - world.x) * zoom, (wp.z - world.z) * zoom);
          if (dist < 14) {
            if (e.button === 2 || e.altKey) {
              onDeleteWaypoint(wp.id);
              return;
            }
            dragRef.current = {
              active: true,
              draggingWpId: wp.id,
              startX: e.clientX,
              startY: e.clientY,
              startPanX: pan.x,
              startPanZ: pan.z,
              moved: false,
            };
            return;
          }
        }
      }
    }

    dragRef.current = {
      active: true,
      draggingWpId: null,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanZ: pan.z,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy, rect.width, rect.height);
    setCursorWorld(world);

    if (!dragRef.current.active) return;

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;

    if (dragRef.current.draggingWpId) {
      onMoveWaypoint(dragRef.current.draggingWpId, Math.round(world.x), Math.round(world.z));
    } else if (dragRef.current.moved) {
      setPan({
        x: dragRef.current.startPanX - dx / zoom,
        z: dragRef.current.startPanZ - dy / zoom,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    const wasDraggingWp = dragRef.current.draggingWpId;
    dragRef.current.active = false;
    dragRef.current.draggingWpId = null;

    if (wasMoved || wasDraggingWp) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);

    if (measureMode) {
      if (measurePts.length >= 2) {
        setMeasurePts([world]);
      } else {
        setMeasurePts([...measurePts, world]);
      }
      return;
    }

    // Check ship click first
    let clickedShip: Vessel | null = null;
    let bestDist = 26 / zoom;
    for (const v of simRef.current.vessels) {
      if (v.navStatus === 'DEPARTED') continue;
      const d = distanceMeters(v.x, v.z, world.x, world.z);
      if (d < bestDist) {
        bestDist = d;
        clickedShip = v;
      }
    }

    if (clickedShip) {
      onSelectShip(clickedShip.id);
      return;
    }

    if (routeEditMode && selectedShipId) {
      onAddWaypoint(Math.round(world.x), Math.round(world.z));
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    setZoom((z) => Math.max(0.14, Math.min(1.5, Number((z * factor).toFixed(3)))));
  };

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#050C18] select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className={`w-full h-full block ${
          routeEditMode || measureMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Top-Left Radar Telemetry Overlay */}
      <div className="absolute top-3 left-3 flex items-center gap-3 px-3 py-1.5 bg-[#0A1426]/90 border border-slate-700/60 rounded text-xs font-mono-tabular text-slate-300 pointer-events-none">
        <span className="text-emerald-400 font-semibold">ARPA RADAR / ECDIS</span>
        <span className="text-slate-600">|</span>
        <span>SCALE 1:{Math.round(1000 / zoom)}</span>
        {cursorWorld && (
          <>
            <span className="text-slate-600">|</span>
            <span>
              POS X:{Math.round(cursorWorld.x)}m Z:{Math.round(cursorWorld.z)}m
            </span>
          </>
        )}
      </div>

      {/* Top-Right Radar Controls Toolbar */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.5, Number((z * 1.2).toFixed(3))))}
          title="Zoom In Radar"
          className="p-2 bg-[#0A1426]/90 hover:bg-[#13233F] border border-slate-700/60 rounded text-slate-200 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.14, Number((z * 0.82).toFixed(3))))}
          title="Zoom Out Radar"
          className="p-2 bg-[#0A1426]/90 hover:bg-[#13233F] border border-slate-700/60 rounded text-slate-200 transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(0.32);
            setPan({ x: 180, z: 0 });
          }}
          title="Reset Harbour Center"
          className="p-2 bg-[#0A1426]/90 hover:bg-[#13233F] border border-slate-700/60 rounded text-slate-200 transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setMeasureMode((m) => !m);
            setMeasurePts([]);
          }}
          title="Measure Distance & Bearing (Click 2 Points)"
          className={`flex items-center gap-1.5 px-2.5 py-2 border rounded text-xs font-medium transition-colors whitespace-nowrap ${
            measureMode
              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
              : 'bg-[#0A1426]/90 hover:bg-[#13233F] border-slate-700/60 text-slate-200'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          <span>EBL/VRM</span>
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowLayerMenu((s) => !s)}
            title="Toggle Radar & Chart Layers"
            className="flex items-center gap-1.5 px-2.5 py-2 bg-[#0A1426]/90 hover:bg-[#13233F] border border-slate-700/60 rounded text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Layers</span>
          </button>
          {showLayerMenu && (
            <div className="absolute right-0 mt-1.5 w-48 bg-[#0B1528] border border-slate-700 rounded shadow-xl p-2 z-20 space-y-1">
              {(
                [
                  ['radarSweep', 'Radar Sweep & Rings'],
                  ['aisLabels', 'AIS Vessel Labels'],
                  ['channels', 'Navigation Channels'],
                  ['restricted', 'Restricted Zones'],
                  ['trails', 'Historical Trails'],
                  ['routes', 'Vessel Routes'],
                  ['buoys', 'Navigation Buoys'],
                ] as Array<[keyof LayerState, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between px-2 py-1 text-xs text-slate-300 hover:bg-slate-800/60 rounded cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className="accent-sky-500"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Route Edit Hint */}
      {routeEditMode && (
        <div className="absolute bottom-3 left-3 flex items-center gap-2 px-3 py-1.5 bg-sky-950/90 border border-sky-500/50 rounded text-xs text-sky-200">
          <Waypoints className="w-4 h-4 text-sky-400" />
          <span>
            Route Editor Active: Click chart to add waypoint · Drag waypoint to move · Right-click waypoint to delete
          </span>
        </div>
      )}

      {measureMode && (
        <div className="absolute bottom-3 left-3 flex items-center gap-2 px-3 py-1.5 bg-amber-950/90 border border-amber-500/50 rounded text-xs text-amber-200">
          <Crosshair className="w-4 h-4 text-amber-400" />
          <span>EBL / VRM Measurement: Click two points on the radar chart to measure range & true bearing</span>
        </div>
      )}
    </div>
  );
};
