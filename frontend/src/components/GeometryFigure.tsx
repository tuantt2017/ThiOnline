'use client';

import React, { useState, useId } from 'react';
import { GeometryFigureSpec } from '@/types';
import { ZoomIn, X } from 'lucide-react';

interface GeometryFigureProps {
  figureType?: string | null;
  figureData?: GeometryFigureSpec | null;
  imageUrl?: string | null;
  compact?: boolean;
  allowZoom?: boolean;
  className?: string;
}

interface Point {
  x: number;
  y: number;
}

export interface GeometrySnapPoint {
  x: number;
  y: number;
  label?: string;
}

export const GEOMETRY_VIEW_W = 360;
export const GEOMETRY_VIEW_H = 230;
const VIEW_W = GEOMETRY_VIEW_W;
const VIEW_H = GEOMETRY_VIEW_H;

/** Returns exact vertex & midpoint snap anchors matching the rendered SVG coordinates. */
export function getGeometrySnapPoints(spec?: GeometryFigureSpec | null): GeometrySnapPoint[] {
  if (!spec || !spec.shape) return [];
  const shape = spec.shape.toLowerCase();
  const dims = spec.dimensions || {};
  const pts: GeometrySnapPoint[] = [];

  const addMid = (p1: Point, p2: Point) => {
    pts.push({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
  };

  if (shape === 'triangle') {
    const verts = spec.vertices?.length === 3 ? spec.vertices : ['A', 'B', 'C'];
    const bVal = toNum(dims.base, 12);
    const hVal = toNum(dims.height, 8);
    const ratio = Math.min(1.6, Math.max(0.45, hVal / bVal));
    const drawW = 220;
    const drawH = Math.min(145, Math.max(85, drawW * ratio * 0.85));
    const baseY = 182;
    const topY = baseY - drawH;
    const B = { x: 70, y: baseY };
    const C = { x: 70 + drawW, y: baseY };
    const isIso = (spec.equal_sides || []).length >= 2;
    const A = { x: isIso ? (B.x + C.x) / 2 : 145, y: topY };
    const H_foot = { x: A.x, y: baseY };
    pts.push({ ...A, label: verts[0] }, { ...B, label: verts[1] }, { ...C, label: verts[2] });
    pts.push({ ...H_foot, label: spec.altitude?.foot_label || 'H' });
    addMid(A, B);
    addMid(A, C);
    addMid(B, C);
  } else if (shape === 'right_triangle') {
    const verts = spec.vertices?.length === 3 ? spec.vertices : ['A', 'B', 'C'];
    const legA = toNum(dims.leg_a, 6);
    const legB = toNum(dims.leg_b, 8);
    const maxSide = Math.max(legA, legB);
    const scale = 140 / maxSide;
    const drawH = Math.max(70, Math.min(138, legA * scale));
    const drawW = Math.max(95, Math.min(210, legB * scale));
    const A = { x: 85, y: 180 };
    const B = { x: 85, y: 180 - drawH };
    const C = { x: 85 + drawW, y: 180 };
    pts.push({ ...A, label: verts[0] }, { ...B, label: verts[1] }, { ...C, label: verts[2] });
    addMid(A, B);
    addMid(A, C);
    addMid(B, C);
  } else if (shape === 'rectangle' || shape === 'square') {
    const isSquare = shape === 'square';
    const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
    const wVal = isSquare ? toNum(dims.side, 8) : toNum(dims.width, 14);
    const hVal = isSquare ? wVal : toNum(dims.height, 9);
    const ratio = Math.min(1.15, Math.max(0.4, hVal / wVal));
    const drawW = isSquare ? 132 : 205;
    const drawH = isSquare ? 132 : Math.max(76, Math.min(142, drawW * ratio));
    const x0 = (VIEW_W - drawW) / 2;
    const y0 = (VIEW_H - 22 - drawH) / 2 + 8;
    const A = { x: x0, y: y0 };
    const B = { x: x0 + drawW, y: y0 };
    const C = { x: x0 + drawW, y: y0 + drawH };
    const D = { x: x0, y: y0 + drawH };
    pts.push(
      { ...A, label: verts[0] },
      { ...B, label: verts[1] },
      { ...C, label: verts[2] },
      { ...D, label: verts[3] }
    );
    addMid(A, B);
    addMid(B, C);
    addMid(C, D);
    addMid(D, A);
  } else if (shape === 'trapezoid') {
    const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
    const topB = toNum(dims.top_base, 6);
    const botB = toNum(dims.bottom_base, 10);
    const hVal = toNum(dims.height, 5);
    const isRight = Boolean(spec.is_right) || (spec.right_angles || []).length >= 2;
    const drawBotW = 220;
    const drawTopW = Math.max(80, Math.min(drawBotW - 35, drawBotW * (topB / Math.max(botB, topB + 1))));
    const drawH = Math.max(78, Math.min(130, drawBotW * (hVal / Math.max(botB, 1)) * 0.9));
    const xBotLeft = (VIEW_W - drawBotW) / 2;
    const yBot = 178;
    const yTop = yBot - drawH;
    const xTopLeft = isRight ? xBotLeft : xBotLeft + (drawBotW - drawTopW) * 0.4;
    const A = { x: xTopLeft, y: yTop };
    const B = { x: xTopLeft + drawTopW, y: yTop };
    const C = { x: xBotLeft + drawBotW, y: yBot };
    const D = { x: xBotLeft, y: yBot };
    const H_foot = { x: B.x, y: yBot };
    pts.push(
      { ...A, label: verts[0] },
      { ...B, label: verts[1] },
      { ...C, label: verts[2] },
      { ...D, label: verts[3] },
      { ...H_foot, label: spec.altitude?.foot_label || 'H' },
      { x: A.x, y: yBot }
    );
    addMid(A, B);
    addMid(D, C);
  } else if (shape === 'parallelogram') {
    const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
    const drawW = 185;
    const shift = 46;
    const drawH = 108;
    const x0 = (VIEW_W - (drawW + shift)) / 2;
    const yBot = 176;
    const yTop = yBot - drawH;
    const A = { x: x0 + shift, y: yTop };
    const B = { x: x0 + shift + drawW, y: yTop };
    const C = { x: x0 + drawW, y: yBot };
    const D = { x: x0, y: yBot };
    const H_foot = { x: A.x, y: yBot };
    pts.push(
      { ...A, label: verts[0] },
      { ...B, label: verts[1] },
      { ...C, label: verts[2] },
      { ...D, label: verts[3] },
      { ...H_foot, label: spec.altitude?.foot_label || 'H' }
    );
  } else if (shape === 'rhombus') {
    const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
    const cx = VIEW_W / 2;
    const cy = 110;
    const rx = 95;
    const ry = 68;
    pts.push(
      { x: cx, y: cy - ry, label: verts[0] },
      { x: cx + rx, y: cy, label: verts[1] },
      { x: cx, y: cy + ry, label: verts[2] },
      { x: cx - rx, y: cy, label: verts[3] },
      { x: cx, y: cy, label: spec.labels?.center || 'O' }
    );
  } else if (shape === 'circle') {
    const cx = VIEW_W / 2;
    const cy = 112;
    const r = 74;
    pts.push(
      { x: cx, y: cy, label: spec.center || 'O' },
      { x: cx - r, y: cy, label: 'A' },
      { x: cx + r, y: cy, label: 'B' },
      { x: cx, y: cy - r },
      { x: cx, y: cy + r }
    );
  }
  return pts;
}

function toNum(v: number | string | undefined, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string') {
    const parsed = parseFloat(v.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
}

function fmtDim(val: number | string | undefined, unit?: string): string {
  if (val === undefined || val === null || val === '') return '';
  const s = String(val).trim();
  if (unit && !s.toLowerCase().includes(unit.toLowerCase())) {
    return `${s} ${unit}`;
  }
  return s;
}

/** Computes a label position pushed outward from a polygon centroid. */
function outwardLabelPos(p: Point, centroid: Point, dist = 16): Point {
  const dx = p.x - centroid.x;
  const dy = p.y - centroid.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: p.x + (dx / len) * dist,
    y: p.y + (dy / len) * dist + 4,
  };
}

/** Draws a crisp right-angle square corner at `vertex` along segments to `p1` and `p2`. */
function RightAngleMark({
  vertex,
  p1,
  p2,
  size = 12,
}: {
  vertex: Point;
  p1: Point;
  p2: Point;
  size?: number;
}) {
  const l1 = Math.hypot(p1.x - vertex.x, p1.y - vertex.y) || 1;
  const l2 = Math.hypot(p2.x - vertex.x, p2.y - vertex.y) || 1;
  const u1 = { x: (p1.x - vertex.x) / l1, y: (p1.y - vertex.y) / l1 };
  const u2 = { x: (p2.x - vertex.x) / l2, y: (p2.y - vertex.y) / l2 };

  const a = { x: vertex.x + u1.x * size, y: vertex.y + u1.y * size };
  const b = {
    x: vertex.x + u1.x * size + u2.x * size,
    y: vertex.y + u1.y * size + u2.y * size,
  };
  const c = { x: vertex.x + u2.x * size, y: vertex.y + u2.y * size };

  return (
    <polyline
      points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}`}
      fill="none"
      stroke="#dc2626"
      strokeWidth={1.6}
    />
  );
}

/** Draws a small tick mark across segment p1-p2 to indicate equal sides. */
function TickMark({ p1, p2, count = 1 }: { p1: Point; p2: Point; count?: number }) {
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const tx = dx / len;
  const ty = dy / len;

  const offsets = count === 2 ? [-3, 3] : [0];
  return (
    <>
      {offsets.map((off, idx) => (
        <line
          key={idx}
          x1={mx + tx * off - nx * 5}
          y1={my + ty * off - ny * 5}
          x2={mx + tx * off + nx * 5}
          y2={my + ty * off + ny * 5}
          stroke="#0284c7"
          strokeWidth={1.8}
        />
      ))}
    </>
  );
}

/** Renders a pill badge behind dimension text so it stays readable over any line. */
function DimLabel({
  x,
  y,
  text,
  color = '#0f172a',
}: {
  x: number;
  y: number;
  text: string;
  color?: string;
}) {
  if (!text) return null;
  const approxW = Math.max(28, text.length * 7.2 + 10);
  return (
    <g>
      <rect
        x={x - approxW / 2}
        y={y - 10}
        width={approxW}
        height={18}
        rx={4}
        fill="white"
        fillOpacity={0.92}
        stroke="#e2e8f0"
        strokeWidth={0.8}
      />
      <text
        x={x}
        y={y + 3}
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        fill={color}
      >
        {text}
      </text>
    </g>
  );
}

export function GeometrySvgInner({ spec }: { spec: GeometryFigureSpec }) {
  const uid = useId().replace(/:/g, '');
  const hatchId = `geoHatch-${uid}`;

  const shape = (spec.shape || '').toLowerCase();
  const dims = spec.dimensions || {};
  const labels = spec.labels || {};
  const unit = typeof dims.unit === 'string' ? dims.unit : undefined;
  const isShadedAll = spec.shaded === true || spec.shaded === 'all';
  const fillColor = isShadedAll ? `url(#${hatchId})` : '#f8fafc';

  const renderShape = () => {
    switch (shape) {
      case 'triangle': {
        const verts = spec.vertices?.length === 3 ? spec.vertices : ['A', 'B', 'C'];
        const bVal = toNum(dims.base, 12);
        const hVal = toNum(dims.height, 8);
        const ratio = Math.min(1.6, Math.max(0.45, hVal / bVal));

        const drawW = 220;
        const drawH = Math.min(145, Math.max(85, drawW * ratio * 0.85));
        const baseY = 182;
        const topY = baseY - drawH;
        const B: Point = { x: 70, y: baseY };
        const C: Point = { x: 70 + drawW, y: baseY };
        // Slightly asymmetric apex unless equal_sides indicates isosceles
        const isIso = (spec.equal_sides || []).length >= 2;
        const A: Point = { x: isIso ? (B.x + C.x) / 2 : 145, y: topY };
        const H: Point = { x: A.x, y: baseY };
        const centroid = { x: (A.x + B.x + C.x) / 3, y: (A.y + B.y + C.y) / 3 };

        const showAlt = spec.altitude?.show ?? Boolean(dims.height || spec.altitude?.label);
        const baseLabel = labels.base || fmtDim(dims.base, unit);
        const heightLabel = spec.altitude?.label || labels.height || fmtDim(dims.height, unit);
        const sideALabel = labels.side_a || labels.side_b || '';
        const sideBLabel = labels.side_c || '';

        const pA = outwardLabelPos(A, centroid, 16);
        const pB = outwardLabelPos(B, centroid, 16);
        const pC = outwardLabelPos(C, centroid, 16);

        return (
          <g>
            <polygon
              points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            {showAlt && (
              <>
                <line
                  x1={A.x}
                  y1={A.y}
                  x2={H.x}
                  y2={H.y}
                  stroke="#0284c7"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
                <RightAngleMark vertex={H} p1={A} p2={C} size={10} />
                <text
                  x={H.x}
                  y={H.y + 15}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill="#0369a1"
                >
                  {spec.altitude?.foot_label || 'H'}
                </text>
                {heightLabel && (
                  <DimLabel x={A.x + 28} y={(A.y + H.y) / 2} text={heightLabel} color="#0369a1" />
                )}
              </>
            )}
            {(spec.equal_sides || []).includes('AB') && <TickMark p1={A} p2={B} />}
            {(spec.equal_sides || []).includes('AC') && <TickMark p1={A} p2={C} />}
            {(spec.equal_sides || []).includes('BC') && <TickMark p1={B} p2={C} />}

            <text x={pA.x} y={pA.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={pB.x} y={pB.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={pC.x} y={pC.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>

            {baseLabel && <DimLabel x={(B.x + C.x) / 2} y={baseY + 22} text={baseLabel} />}
            {sideALabel && <DimLabel x={(A.x + B.x) / 2 - 18} y={(A.y + B.y) / 2} text={sideALabel} />}
            {sideBLabel && <DimLabel x={(A.x + C.x) / 2 + 18} y={(A.y + C.y) / 2} text={sideBLabel} />}
          </g>
        );
      }

      case 'right_triangle': {
        const verts = spec.vertices?.length === 3 ? spec.vertices : ['A', 'B', 'C'];
        const legA = toNum(dims.leg_a, 6);
        const legB = toNum(dims.leg_b, 8);
        const maxSide = Math.max(legA, legB);
        const scale = 140 / maxSide;
        const drawH = Math.max(70, Math.min(138, legA * scale));
        const drawW = Math.max(95, Math.min(210, legB * scale));

        const A: Point = { x: 85, y: 180 }; // Right angle at bottom-left
        const B: Point = { x: 85, y: 180 - drawH };
        const C: Point = { x: 85 + drawW, y: 180 };
        const centroid = { x: (A.x + B.x + C.x) / 3, y: (A.y + B.y + C.y) / 3 };

        const labelA = labels.leg_a || fmtDim(dims.leg_a, unit);
        const labelB = labels.leg_b || fmtDim(dims.leg_b, unit);
        const labelHyp = labels.hypotenuse || fmtDim(dims.hypotenuse, unit);

        const pA = outwardLabelPos(A, centroid, 17);
        const pB = outwardLabelPos(B, centroid, 17);
        const pC = outwardLabelPos(C, centroid, 17);

        return (
          <g>
            <polygon
              points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            <RightAngleMark vertex={A} p1={B} p2={C} size={12} />

            <text x={pA.x} y={pA.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={pB.x} y={pB.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={pC.x} y={pC.y} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>

            {labelA && <DimLabel x={A.x - 28} y={(A.y + B.y) / 2} text={labelA} />}
            {labelB && <DimLabel x={(A.x + C.x) / 2} y={A.y + 20} text={labelB} />}
            {labelHyp && (
              <DimLabel x={(B.x + C.x) / 2 + 20} y={(B.y + C.y) / 2 - 10} text={labelHyp} />
            )}
          </g>
        );
      }

      case 'rectangle':
      case 'square': {
        const isSquare = shape === 'square';
        const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
        const wVal = isSquare ? toNum(dims.side, 8) : toNum(dims.width, 14);
        const hVal = isSquare ? wVal : toNum(dims.height, 9);
        const ratio = Math.min(1.15, Math.max(0.4, hVal / wVal));

        const drawW = isSquare ? 132 : 205;
        const drawH = isSquare ? 132 : Math.max(76, Math.min(142, drawW * ratio));
        const x0 = (VIEW_W - drawW) / 2;
        const y0 = (VIEW_H - 22 - drawH) / 2 + 8;

        const A: Point = { x: x0, y: y0 };
        const B: Point = { x: x0 + drawW, y: y0 };
        const C: Point = { x: x0 + drawW, y: y0 + drawH };
        const D: Point = { x: x0, y: y0 + drawH };

        const wLabel = isSquare
          ? labels.side || fmtDim(dims.side, unit)
          : labels.width || fmtDim(dims.width, unit);
        const hLabel = isSquare ? '' : labels.height || fmtDim(dims.height, unit);

        const isDiffCircle = isSquare && spec.shaded === 'inscribed_circle_diff';
        const isHalf = spec.shaded === 'half';

        return (
          <g>
            <rect
              x={x0}
              y={y0}
              width={drawW}
              height={drawH}
              fill={isDiffCircle ? `url(#${hatchId})` : fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
            />
            {isHalf && (
              <polygon
                points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
                fill={`url(#${hatchId})`}
                stroke="#1e293b"
                strokeWidth={1.8}
              />
            )}
            {isDiffCircle && (
              <circle
                cx={x0 + drawW / 2}
                cy={y0 + drawH / 2}
                r={drawW / 2}
                fill="white"
                stroke="#0284c7"
                strokeWidth={2}
              />
            )}
            {spec.diagonal?.show && (
              <line
                x1={A.x}
                y1={A.y}
                x2={C.x}
                y2={C.y}
                stroke="#0284c7"
                strokeWidth={1.8}
                strokeDasharray="5 4"
              />
            )}

            <RightAngleMark vertex={A} p1={B} p2={D} size={9} />
            <text x={A.x - 12} y={A.y - 6} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={B.x + 6} y={B.y - 6} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={C.x + 6} y={C.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>
            <text x={D.x - 14} y={D.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[3]}
            </text>

            {wLabel && <DimLabel x={x0 + drawW / 2} y={C.y + 20} text={wLabel} />}
            {hLabel && <DimLabel x={B.x + 30} y={y0 + drawH / 2} text={hLabel} />}
          </g>
        );
      }

      case 'trapezoid': {
        const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
        const topB = toNum(dims.top_base, 6);
        const botB = toNum(dims.bottom_base, 10);
        const hVal = toNum(dims.height, 5);
        const isRight = Boolean(spec.is_right) || (spec.right_angles || []).length >= 2;

        const drawBotW = 220;
        const drawTopW = Math.max(80, Math.min(drawBotW - 35, drawBotW * (topB / Math.max(botB, topB + 1))));
        const drawH = Math.max(78, Math.min(130, drawBotW * (hVal / Math.max(botB, 1)) * 0.9));

        const xBotLeft = (VIEW_W - drawBotW) / 2;
        const yBot = 178;
        const yTop = yBot - drawH;
        const xTopLeft = isRight ? xBotLeft : xBotLeft + (drawBotW - drawTopW) * 0.4;

        const A: Point = { x: xTopLeft, y: yTop };
        const B: Point = { x: xTopLeft + drawTopW, y: yTop };
        const C: Point = { x: xBotLeft + drawBotW, y: yBot };
        const D: Point = { x: xBotLeft, y: yBot };
        const H: Point = { x: B.x, y: yBot };

        const topLabel = labels.top_base || fmtDim(dims.top_base, unit);
        const botLabel = labels.bottom_base || fmtDim(dims.bottom_base, unit);
        const hLabel = spec.altitude?.label || labels.height || fmtDim(dims.height, unit);
        const showAlt = spec.altitude?.show !== false && Boolean(hLabel);

        return (
          <g>
            <polygon
              points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y} ${D.x},${D.y}`}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            {isRight && (
              <>
                <RightAngleMark vertex={A} p1={B} p2={D} size={10} />
                <RightAngleMark vertex={D} p1={A} p2={C} size={10} />
              </>
            )}
            {showAlt && !isRight && (
              <>
                <line
                  x1={B.x}
                  y1={B.y}
                  x2={H.x}
                  y2={H.y}
                  stroke="#0284c7"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
                <RightAngleMark vertex={H} p1={B} p2={D} size={9} />
                <text x={H.x} y={H.y + 15} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0369a1">
                  {spec.altitude?.foot_label || 'H'}
                </text>
                <DimLabel x={B.x - 24} y={(B.y + H.y) / 2} text={hLabel} color="#0369a1" />
              </>
            )}
            {showAlt && isRight && (
              <DimLabel x={A.x - 28} y={(A.y + D.y) / 2} text={hLabel} color="#0369a1" />
            )}

            <text x={A.x - 10} y={A.y - 7} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={B.x + 6} y={B.y - 7} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={C.x + 6} y={C.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>
            <text x={D.x - 14} y={D.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[3]}
            </text>

            {topLabel && <DimLabel x={(A.x + B.x) / 2} y={A.y - 14} text={topLabel} />}
            {botLabel && <DimLabel x={(D.x + C.x) / 2} y={D.y + 22} text={botLabel} />}
          </g>
        );
      }

      case 'parallelogram': {
        const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
        const drawW = 185;
        const shift = 46;
        const drawH = 108;
        const x0 = (VIEW_W - (drawW + shift)) / 2;
        const yBot = 176;
        const yTop = yBot - drawH;

        const A: Point = { x: x0 + shift, y: yTop };
        const B: Point = { x: x0 + shift + drawW, y: yTop };
        const C: Point = { x: x0 + drawW, y: yBot };
        const D: Point = { x: x0, y: yBot };
        const H: Point = { x: A.x, y: yBot };

        const baseLabel = labels.base || fmtDim(dims.base, unit);
        const sideLabel = labels.side || fmtDim(dims.side, unit);
        const hLabel = spec.altitude?.label || labels.height || fmtDim(dims.height, unit);

        return (
          <g>
            <polygon
              points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y} ${D.x},${D.y}`}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            {hLabel && (
              <>
                <line
                  x1={A.x}
                  y1={A.y}
                  x2={H.x}
                  y2={H.y}
                  stroke="#0284c7"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />
                <RightAngleMark vertex={H} p1={A} p2={C} size={9} />
                <text x={H.x} y={H.y + 15} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0369a1">
                  {spec.altitude?.foot_label || 'H'}
                </text>
                <DimLabel x={A.x + 25} y={(A.y + H.y) / 2} text={hLabel} color="#0369a1" />
              </>
            )}

            <text x={A.x - 4} y={A.y - 8} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={B.x + 8} y={B.y - 8} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={C.x + 8} y={C.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>
            <text x={D.x - 14} y={D.y + 14} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[3]}
            </text>

            {baseLabel && <DimLabel x={(D.x + C.x) / 2} y={yBot + 22} text={baseLabel} />}
            {sideLabel && <DimLabel x={(A.x + D.x) / 2 - 24} y={(A.y + D.y) / 2} text={sideLabel} />}
          </g>
        );
      }

      case 'rhombus': {
        const verts = spec.vertices?.length === 4 ? spec.vertices : ['A', 'B', 'C', 'D'];
        const cx = VIEW_W / 2;
        const cy = 110;
        const rx = 95;
        const ry = 68;

        const A: Point = { x: cx, y: cy - ry };
        const B: Point = { x: cx + rx, y: cy };
        const C: Point = { x: cx, y: cy + ry };
        const D: Point = { x: cx - rx, y: cy };
        const O: Point = { x: cx, y: cy };

        const d1Label = labels.diag1 || fmtDim(dims.diag1, unit);
        const d2Label = labels.diag2 || fmtDim(dims.diag2, unit);
        const sideLabel = labels.side || fmtDim(dims.side, unit);

        return (
          <g>
            <polygon
              points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y} ${D.x},${D.y}`}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            <line x1={A.x} y1={A.y} x2={C.x} y2={C.y} stroke="#0284c7" strokeWidth={1.6} strokeDasharray="5 4" />
            <line x1={D.x} y1={D.y} x2={B.x} y2={B.y} stroke="#0284c7" strokeWidth={1.6} strokeDasharray="5 4" />
            <RightAngleMark vertex={O} p1={A} p2={B} size={9} />

            <text x={A.x} y={A.y - 9} textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[0]}
            </text>
            <text x={B.x + 12} y={B.y + 4} textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[1]}
            </text>
            <text x={C.x} y={C.y + 18} textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[2]}
            </text>
            <text x={D.x - 12} y={D.y + 4} textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#0f172a">
              {verts[3]}
            </text>
            <text x={O.x - 10} y={O.y + 14} fontSize="12" fontWeight="700" fill="#0369a1">
              {labels.center || 'O'}
            </text>

            {d1Label && <DimLabel x={cx - 46} y={cy - 28} text={d1Label} color="#0369a1" />}
            {d2Label && <DimLabel x={cx + 52} y={cy + 24} text={d2Label} color="#0369a1" />}
            {sideLabel && <DimLabel x={(A.x + B.x) / 2 + 24} y={(A.y + B.y) / 2 - 6} text={sideLabel} />}
          </g>
        );
      }

      case 'circle': {
        const cx = VIEW_W / 2;
        const cy = 112;
        const r = 74;
        const centerLabel = spec.center || 'O';
        const rLabel = labels.radius || (dims.radius ? fmtDim(dims.radius, unit) : '');
        const dLabel = labels.diameter || (dims.diameter ? fmtDim(dims.diameter, unit) : '');
        const showDiam = Boolean(spec.show_diameter || dLabel);
        const showRad = spec.show_radius ?? (!showDiam || Boolean(rLabel));

        const isHalf = spec.shaded === 'half';
        const isSector = spec.shaded === 'sector';
        const sectorDeg = toNum(dims.sector_angle, 90);
        const radAngle = (sectorDeg * Math.PI) / 180;
        const sx = cx + r * Math.cos(-radAngle);
        const sy = cy + r * Math.sin(-radAngle);
        const largeArc = sectorDeg > 180 ? 1 : 0;

        return (
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill={isShadedAll ? `url(#${hatchId})` : '#f8fafc'}
              stroke="#1e293b"
              strokeWidth={2.3}
            />
            {isHalf && (
              <path
                d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`}
                fill={`url(#${hatchId})`}
                stroke="#1e293b"
                strokeWidth={2}
              />
            )}
            {isSector && (
              <path
                d={`M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 ${largeArc} 0 ${sx} ${sy} Z`}
                fill={`url(#${hatchId})`}
                stroke="#1e293b"
                strokeWidth={2}
              />
            )}

            {showDiam && (
              <>
                <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="#0284c7" strokeWidth={2} />
                {dLabel && <DimLabel x={cx} y={cy - 16} text={dLabel} color="#0369a1" />}
              </>
            )}

            {showRad && (
              <>
                <line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="#0284c7" strokeWidth={2} />
                {rLabel && <DimLabel x={cx + r / 2} y={cy - 15} text={rLabel} color="#0369a1" />}
              </>
            )}

            <circle cx={cx} cy={cy} r={3.2} fill="#0f172a" />
            <text x={cx - 12} y={cy + 15} fontSize="13.5" fontWeight="800" fill="#0f172a">
              {centerLabel}
            </text>
          </g>
        );
      }

      case 'angle': {
        const subtype = (spec.subtype || 'supplementary').toLowerCase();
        const deg = toNum(spec.angle_deg ?? (dims.angle_deg as number), 60);
        const clampedDeg = Math.min(165, Math.max(20, deg));
        const rad = (clampedDeg * Math.PI) / 180;
        const firstLabel = spec.angle_label || `${deg}°`;
        const secondLabel = spec.second_angle_label || '';

        if (subtype === 'parallel_transversal') {
          const y1 = 72;
          const y2 = 156;
          const tTop = { x: 235, y: 35 };
          const tBot = { x: 125, y: 192 };
          const i1 = { x: 208.8, y: y1 };
          const i2 = { x: 150.2, y: y2 };

          return (
            <g>
              <line x1={48} y1={y1} x2={312} y2={y1} stroke="#1e293b" strokeWidth={2.3} />
              <line x1={48} y1={y2} x2={312} y2={y2} stroke="#1e293b" strokeWidth={2.3} />
              <line x1={tTop.x} y1={tTop.y} x2={tBot.x} y2={tBot.y} stroke="#0284c7" strokeWidth={2.2} />

              <text x={54} y={y1 - 8} fontSize="13" fontWeight="800" fill="#0f172a">a</text>
              <text x={54} y={y2 - 8} fontSize="13" fontWeight="800" fill="#0f172a">b</text>
              <text x={tTop.x + 10} y={tTop.y + 8} fontSize="13" fontWeight="800" fill="#0369a1">c</text>

              <path
                d={`M ${i1.x + 24} ${y1} A 24 24 0 0 1 ${i1.x - 14} ${y1 + 20}`}
                fill="none"
                stroke="#dc2626"
                strokeWidth={2}
              />
              <DimLabel x={i1.x + 34} y={y1 + 22} text={firstLabel} color="#dc2626" />

              {secondLabel && (
                <>
                  <path
                    d={`M ${i2.x + 14} ${y2 - 20} A 24 24 0 0 1 ${i2.x + 26} ${y2}`}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth={2}
                  />
                  <DimLabel x={i2.x - 28} y={y2 - 18} text={secondLabel} color="#0369a1" />
                </>
              )}
            </g>
          );
        }

        const ox = VIEW_W / 2;
        const oy = 165;
        const rayLen = 115;
        const rx = ox + rayLen * Math.cos(-rad);
        const ry = oy + rayLen * Math.sin(-rad);
        const arcR = 32;
        const ax = ox + arcR * Math.cos(-rad);
        const ay = oy + arcR * Math.sin(-rad);

        return (
          <g>
            {/* Base horizontal line (ray Ox or full line zOx if supplementary) */}
            <line
              x1={subtype === 'supplementary' ? ox - rayLen : ox}
              y1={oy}
              x2={ox + rayLen}
              y2={oy}
              stroke="#1e293b"
              strokeWidth={2.3}
            />
            <line x1={ox} y1={oy} x2={rx} y2={ry} stroke="#1e293b" strokeWidth={2.3} />

            {clampedDeg === 90 ? (
              <RightAngleMark vertex={{ x: ox, y: oy }} p1={{ x: ox + 30, y: oy }} p2={{ x: rx, y: ry }} size={13} />
            ) : (
              <path
                d={`M ${ox + arcR} ${oy} A ${arcR} ${arcR} 0 0 0 ${ax} ${ay}`}
                fill="none"
                stroke="#dc2626"
                strokeWidth={2}
              />
            )}

            <DimLabel
              x={ox + 48 * Math.cos(-rad / 2)}
              y={oy + 48 * Math.sin(-rad / 2)}
              text={firstLabel}
              color="#dc2626"
            />

            {subtype === 'supplementary' && secondLabel && (
              <>
                <path
                  d={`M ${ax} ${ay} A ${arcR} ${arcR} 0 0 0 ${ox - arcR} ${oy}`}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth={2}
                />
                <DimLabel x={ox - 46} y={oy - 26} text={secondLabel} color="#0369a1" />
              </>
            )}

            <circle cx={ox} cy={oy} r={3.2} fill="#0f172a" />
            <text x={ox} y={oy + 18} textAnchor="middle" fontSize="13.5" fontWeight="800" fill="#0f172a">
              {spec.vertex || 'O'}
            </text>
            <text x={ox + rayLen + 10} y={oy + 4} fontSize="12.5" fontWeight="700" fill="#475569">x</text>
            <text x={rx + 6} y={ry - 6} fontSize="12.5" fontWeight="700" fill="#475569">y</text>
            {subtype === 'supplementary' && (
              <text x={ox - rayLen - 14} y={oy + 4} fontSize="12.5" fontWeight="700" fill="#475569">z</text>
            )}
          </g>
        );
      }

      case 'composite': {
        const sub = (spec.subtype || 'l_shape').toLowerCase();
        const aLabel = labels.a || fmtDim(dims.a, unit);
        const bLabel = labels.b || fmtDim(dims.b, unit);
        const cLabel = labels.c || fmtDim(dims.c, unit);
        const dLabel = labels.d || fmtDim(dims.d, unit);

        if (sub === 'rect_plus_semicircle') {
          const x0 = 95;
          const y0 = 62;
          const w = 135;
          const h = 96;
          return (
            <g>
              <path
                d={`M ${x0} ${y0} L ${x0 + w} ${y0} A ${h / 2} ${h / 2} 0 0 1 ${x0 + w} ${y0 + h} L ${x0} ${y0 + h} Z`}
                fill={fillColor}
                stroke="#1e293b"
                strokeWidth={2.3}
              />
              <line
                x1={x0 + w}
                y1={y0}
                x2={x0 + w}
                y2={y0 + h}
                stroke="#0284c7"
                strokeWidth={1.6}
                strokeDasharray="5 4"
              />
              {aLabel && <DimLabel x={x0 + w / 2} y={y0 + h + 20} text={aLabel} />}
              {bLabel && <DimLabel x={x0 - 26} y={y0 + h / 2} text={bLabel} />}
            </g>
          );
        }

        // Default L-shape composite
        const pts = '85,48 165,48 165,112 275,112 275,180 85,180';
        return (
          <g>
            <polygon
              points={pts}
              fill={fillColor}
              stroke="#1e293b"
              strokeWidth={2.3}
              strokeLinejoin="round"
            />
            {aLabel && <DimLabel x={180} y={196} text={aLabel} />}
            {bLabel && <DimLabel x={60} y={114} text={bLabel} />}
            {cLabel && <DimLabel x={125} y={36} text={cLabel} />}
            {dLabel && <DimLabel x={298} y={146} text={dLabel} />}
          </g>
        );
      }

      default:
        return null;
    }
  };

  const rendered = renderShape();
  if (!rendered) return null;

  return (
    <>
      <defs>
        <pattern
          id={hatchId}
          width="8"
          height="8"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="8" height="8" fill="#e0f2fe" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="#7dd3fc" strokeWidth="2.5" />
        </pattern>
      </defs>
      {rendered}
    </>
  );
}

export function GeometrySvgContent({ spec }: { spec: GeometryFigureSpec }) {
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="w-full h-auto max-h-[260px] select-none"
      role="img"
      aria-label={spec.caption || 'Hình vẽ minh họa bài toán hình học'}
    >
      <GeometrySvgInner spec={spec} />
    </svg>
  );
}

export default function GeometryFigure({
  figureType,
  figureData,
  imageUrl,
  compact = false,
  allowZoom = true,
  className = '',
}: GeometryFigureProps) {
  const [zoomOpen, setZoomOpen] = useState(false);

  const hasSpec = figureType === 'GEOMETRY_SPEC' && figureData && figureData.shape;
  const hasImg = Boolean(imageUrl);

  if (!hasSpec && !hasImg) return null;

  return (
    <>
      <div
        className={`relative rounded-2xl border border-slate-200/90 bg-gradient-to-b from-slate-50/70 to-white p-3 sm:p-4 flex flex-col items-center justify-center ${
          compact ? 'max-w-[280px]' : 'max-w-md mx-auto'
        } ${className}`}
      >
        {allowZoom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomOpen(true);
            }}
            title="Phóng to hình vẽ"
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-white/90 hover:bg-blue-50 text-slate-500 hover:text-blue-600 border border-slate-200 shadow-xs transition"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        )}

        {hasSpec && figureData ? (
          <GeometrySvgContent spec={figureData} />
        ) : hasImg && imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt="Hình minh họa câu hỏi"
            className="max-h-56 w-auto object-contain rounded-xl"
          />
        ) : null}

        {figureData?.caption && (
          <p className="mt-1.5 text-[11px] font-semibold text-slate-500 italic text-center">
            {figureData.caption}
          </p>
        )}
      </div>

      {/* Fullscreen Zoom Modal */}
      {zoomOpen && (
        <div
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-[100] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl border border-slate-200"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
            >
              <X className="w-5 h-5" />
            </button>
            <h4 className="text-sm font-bold text-slate-800 mb-3">
              📐 {figureData?.caption || 'Hình vẽ minh họa chi tiết'}
            </h4>
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 flex items-center justify-center">
              {hasSpec && figureData ? (
                <div className="w-full max-w-lg">
                  <GeometrySvgContent spec={figureData} />
                </div>
              ) : (
                imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl} alt="Hình minh họa phóng to" className="max-h-[70vh] object-contain" />
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
