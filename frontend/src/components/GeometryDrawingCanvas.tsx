'use client';

import React, { useRef, useState, useMemo, useCallback } from 'react';
import {
  DrawingElement,
  GeometryFigureSpec,
  StudentDrawingPayload,
} from '@/types';
import {
  GEOMETRY_VIEW_H,
  GEOMETRY_VIEW_W,
  GeometrySvgInner,
  getGeometrySnapPoints,
} from '@/components/GeometryFigure';
import {
  Minus,
  MoreHorizontal,
  MapPin,
  Square,
  Pen,
  Eraser,
  Undo2,
  Trash2,
  Magnet,
} from 'lucide-react';

type DrawingTool = 'dashed_line' | 'line' | 'point' | 'right_angle' | 'freehand' | 'eraser';

interface GeometryDrawingCanvasProps {
  figureType?: string | null;
  figureData?: GeometryFigureSpec | null;
  imageUrl?: string | null;
  value?: StudentDrawingPayload | null;
  onChange?: (payload: StudentDrawingPayload) => void;
  readOnly?: boolean;
  className?: string;
}

const DEFAULT_POINT_NAMES = ['H', 'M', 'N', 'K', 'I', 'E', 'F', 'P', 'Q'];

function renderDrawingElement(
  el: DrawingElement,
  isEraserMode: boolean,
  onErase?: (id: string) => void
) {
  const interactiveProps =
    isEraserMode && onErase
      ? {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            onErase(el.id);
          },
          className: 'cursor-pointer hover:opacity-50',
        }
      : {};

  switch (el.type) {
    case 'line':
    case 'dashed_line': {
      const x1 = el.x1 ?? 0;
      const y1 = el.y1 ?? 0;
      const x2 = el.x2 ?? 0;
      const y2 = el.y2 ?? 0;
      return (
        <g key={el.id} {...interactiveProps}>
          {/* Transparent wide hit-target for easy eraser clicks */}
          {isEraserMode && (
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="transparent"
              strokeWidth={14}
            />
          )}
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={el.color || '#e11d48'}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeDasharray={el.type === 'dashed_line' ? '6 4' : undefined}
          />
        </g>
      );
    }

    case 'point': {
      const cx = el.x ?? 0;
      const cy = el.y ?? 0;
      return (
        <g key={el.id} {...interactiveProps}>
          <circle cx={cx} cy={cy} r={4.2} fill={el.color || '#e11d48'} stroke="white" strokeWidth={1.2} />
          {el.label && (
            <text
              x={cx + 7}
              y={cy - 6}
              fontSize="13.5"
              fontWeight="800"
              fill={el.color || '#be123c'}
            >
              {el.label}
            </text>
          )}
        </g>
      );
    }

    case 'right_angle': {
      const vx = el.x ?? 0;
      const vy = el.y ?? 0;
      const rot = el.rotationDeg ?? 0;
      const s = 11;
      return (
        <g key={el.id} transform={`rotate(${rot} ${vx} ${vy})`} {...interactiveProps}>
          {isEraserMode && <rect x={vx - 4} y={vy - s - 4} width={s + 8} height={s + 8} fill="transparent" />}
          <polyline
            points={`${vx},${vy - s} ${vx + s},${vy - s} ${vx + s},${vy}`}
            fill="none"
            stroke={el.color || '#e11d48'}
            strokeWidth={2}
          />
        </g>
      );
    }

    case 'freehand': {
      const pts = el.points || [];
      if (pts.length < 2) return null;
      const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      return (
        <g key={el.id} {...interactiveProps}>
          {isEraserMode && (
            <path d={d} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round" />
          )}
          <path
            d={d}
            fill="none"
            stroke={el.color || '#2563eb'}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    }

    default:
      return null;
  }
}

export default function GeometryDrawingCanvas({
  figureType,
  figureData,
  imageUrl,
  value,
  onChange,
  readOnly = false,
  className = '',
}: GeometryDrawingCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<DrawingTool>('dashed_line');
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [pointLabelInput, setPointLabelInput] = useState<string>('H');
  const [angleRot, setAngleRot] = useState<number>(0);

  // Active drag state
  const [draftElement, setDraftElement] = useState<DrawingElement | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number; label?: string; snapped: boolean } | null>(null);

  const elements: DrawingElement[] = useMemo(() => value?.elements || [], [value]);

  const snapPoints = useMemo(() => getGeometrySnapPoints(figureData), [figureData]);

  // Also allow snapping to points added by the student
  const allSnapPoints = useMemo(() => {
    const userPts = elements
      .filter((el) => el.type === 'point' && el.x !== undefined && el.y !== undefined)
      .map((el) => ({ x: el.x!, y: el.y!, label: el.label }));
    return [...snapPoints, ...userPts];
  }, [snapPoints, elements]);

  const getSvgCoords = useCallback(
    (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number; label?: string; snapped: boolean } => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0, snapped: false };
      const rect = svg.getBoundingClientRect();
      const rawX = ((e.clientX - rect.left) / rect.width) * GEOMETRY_VIEW_W;
      const rawY = ((e.clientY - rect.top) / rect.height) * GEOMETRY_VIEW_H;

      if (snapEnabled) {
        let bestDist = 14; // snap radius in SVG units
        let snappedPt: { x: number; y: number; label?: string } | null = null;
        for (const sp of allSnapPoints) {
          const d = Math.hypot(sp.x - rawX, sp.y - rawY);
          if (d < bestDist) {
            bestDist = d;
            snappedPt = sp;
          }
        }
        if (snappedPt) {
          return { x: snappedPt.x, y: snappedPt.y, label: snappedPt.label, snapped: true };
        }
      }
      return {
        x: Math.max(4, Math.min(GEOMETRY_VIEW_W - 4, rawX)),
        y: Math.max(4, Math.min(GEOMETRY_VIEW_H - 4, rawY)),
        snapped: false,
      };
    },
    [allSnapPoints, snapEnabled]
  );

  /** Generates a lightweight PNG dataURL snapshot of the composite SVG for Gemini Vision grading. */
  const generateSnapshotPng = useCallback(async (): Promise<string | undefined> => {
    const svg = svgRef.current;
    if (!svg || typeof window === 'undefined') return undefined;
    try {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svg);
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      return await new Promise<string | undefined>((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = GEOMETRY_VIEW_W * 2;
            canvas.height = GEOMETRY_VIEW_H * 2;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              const pngUrl = canvas.toDataURL('image/png');
              URL.revokeObjectURL(url);
              resolve(pngUrl);
              return;
            }
          } catch {}
          URL.revokeObjectURL(url);
          resolve(undefined);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(undefined);
        };
        img.src = url;
      });
    } catch {
      return undefined;
    }
  }, []);

  const commitElements = useCallback(
    async (nextElements: DrawingElement[]) => {
      if (!onChange) return;
      // Notify immediately for crisp UI responsiveness, then attach snapshot_png
      onChange({ elements: nextElements, snapshot_png: value?.snapshot_png });
      // Wait 1 animation frame so SVG DOM reflects nextElements before serializing
      requestAnimationFrame(async () => {
        const snap = await generateSnapshotPng();
        if (snap) {
          onChange({ elements: nextElements, snapshot_png: snap });
        }
      });
    },
    [onChange, generateSnapshotPng, value?.snapshot_png]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || tool === 'eraser') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getSvgCoords(e);

    if (tool === 'point') {
      const lbl = pointLabelInput.trim() || 'H';
      const newPt: DrawingElement = {
        id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'point',
        x: Math.round(pt.x * 10) / 10,
        y: Math.round(pt.y * 10) / 10,
        label: lbl,
        color: '#e11d48',
      };
      commitElements([...elements, newPt]);

      // Advance suggested next point letter automatically
      const currIdx = DEFAULT_POINT_NAMES.indexOf(lbl);
      if (currIdx !== -1 && currIdx + 1 < DEFAULT_POINT_NAMES.length) {
        setPointLabelInput(DEFAULT_POINT_NAMES[currIdx + 1]);
      }
      return;
    }

    if (tool === 'right_angle') {
      const newAngle: DrawingElement = {
        id: `ra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'right_angle',
        x: Math.round(pt.x * 10) / 10,
        y: Math.round(pt.y * 10) / 10,
        rotationDeg: angleRot,
        label: pt.label,
        color: '#e11d48',
      };
      commitElements([...elements, newAngle]);
      return;
    }

    if (tool === 'line' || tool === 'dashed_line') {
      setDraftElement({
        id: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: tool,
        x1: Math.round(pt.x * 10) / 10,
        y1: Math.round(pt.y * 10) / 10,
        x2: Math.round(pt.x * 10) / 10,
        y2: Math.round(pt.y * 10) / 10,
        fromLabel: pt.label,
        color: tool === 'dashed_line' ? '#e11d48' : '#0284c7',
      });
      return;
    }

    if (tool === 'freehand') {
      setDraftElement({
        id: `fh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'freehand',
        points: [{ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }],
        color: '#2563eb',
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    const pt = getSvgCoords(e);
    setHoverPoint(pt);

    if (!draftElement) return;
    if (draftElement.type === 'line' || draftElement.type === 'dashed_line') {
      setDraftElement({
        ...draftElement,
        x2: Math.round(pt.x * 10) / 10,
        y2: Math.round(pt.y * 10) / 10,
        toLabel: pt.label,
      });
    } else if (draftElement.type === 'freehand') {
      const pts = draftElement.points || [];
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last.x - pt.x, last.y - pt.y) >= 2.5) {
        setDraftElement({
          ...draftElement,
          points: [...pts, { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }],
        });
      }
    }
  };

  const handlePointerUp = () => {
    if (readOnly || !draftElement) return;
    if (draftElement.type === 'line' || draftElement.type === 'dashed_line') {
      const dist = Math.hypot(
        (draftElement.x2 ?? 0) - (draftElement.x1 ?? 0),
        (draftElement.y2 ?? 0) - (draftElement.y1 ?? 0)
      );
      if (dist >= 6) {
        commitElements([...elements, draftElement]);
      }
    } else if (draftElement.type === 'freehand') {
      if ((draftElement.points || []).length >= 2) {
        commitElements([...elements, draftElement]);
      }
    }
    setDraftElement(null);
  };

  const handleEraseElement = (id: string) => {
    if (readOnly) return;
    commitElements(elements.filter((el) => el.id !== id));
  };

  const handleUndo = () => {
    if (readOnly || elements.length === 0) return;
    commitElements(elements.slice(0, -1));
  };

  const handleClear = () => {
    if (readOnly || elements.length === 0) return;
    commitElements([]);
  };

  const hasBaseSpec = figureType === 'GEOMETRY_SPEC' && Boolean(figureData?.shape);

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs ${className}`}>
      {/* Toolbar (Interactive mode only) */}
      {!readOnly && (
        <div className="border-b border-slate-200 bg-slate-50/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('dashed_line')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'dashed_line'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Vẽ đường cao / đường phụ nét đứt"
            >
              <MoreHorizontal className="w-3.5 h-3.5" /> Nét đứt
            </button>

            <button
              type="button"
              onClick={() => setTool('line')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'line'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Nối đoạn thẳng nét liền"
            >
              <Minus className="w-3.5 h-3.5" /> Đoạn thẳng
            </button>

            <button
              type="button"
              onClick={() => setTool('point')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'point'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Chấm điểm và đặt tên điểm mới"
            >
              <MapPin className="w-3.5 h-3.5" /> Điểm
            </button>

            {tool === 'point' && (
              <input
                type="text"
                maxLength={3}
                value={pointLabelInput}
                onChange={(e) => setPointLabelInput(e.target.value.toUpperCase())}
                className="w-11 px-1.5 py-1 text-xs font-extrabold text-center rounded-lg border border-rose-300 bg-white text-rose-700"
                title="Tên điểm tiếp theo"
              />
            )}

            <button
              type="button"
              onClick={() => setTool('right_angle')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'right_angle'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Đặt ký hiệu góc vuông"
            >
              <Square className="w-3.5 h-3.5" /> Góc vuông
            </button>

            {tool === 'right_angle' && (
              <button
                type="button"
                onClick={() => setAngleRot((r) => (r + 90) % 360)}
                className="px-2 py-1 text-[11px] font-bold rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                title="Xoay hướng ký hiệu góc vuông"
              >
                Xoay {angleRot}°
              </button>
            )}

            <button
              type="button"
              onClick={() => setTool('freehand')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'freehand'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Bút vẽ tay tự do"
            >
              <Pen className="w-3.5 h-3.5" /> Bút vẽ
            </button>

            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                tool === 'eraser'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
              title="Nhấp vào nét em đã vẽ để xóa"
            >
              <Eraser className="w-3.5 h-3.5" /> Tẩy nét
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSnapEnabled((s) => !s)}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                snapEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-slate-500 border-slate-200'
              }`}
              title="Bật/tắt tự động bắt dính vào đỉnh & trung điểm"
            >
              <Magnet className="w-3.5 h-3.5" /> Bắt điểm
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={elements.length === 0}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              title="Hoàn tác nét vừa vẽ"
            >
              <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={elements.length === 0}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
              title="Xóa tất cả nét vẽ của em (giữ nguyên hình đề bài)"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa nét
            </button>
          </div>
        </div>
      )}

      {/* 2-Layer SVG Canvas */}
      <div className="relative bg-gradient-to-b from-slate-50/40 to-white p-2 sm:p-3 flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${GEOMETRY_VIEW_W} ${GEOMETRY_VIEW_H}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setHoverPoint(null)}
          className={`w-full max-w-lg h-auto touch-none select-none rounded-xl border border-slate-100 bg-white ${
            readOnly ? '' : tool === 'eraser' ? 'cursor-pointer' : 'cursor-crosshair'
          }`}
        >
          {/* Subtle coordinate dot grid in interactive mode */}
          {!readOnly && (
            <>
              <defs>
                <pattern id="drawGridDots" width="20" height="20" patternUnits="userSpaceOnUse">
                  <circle cx="10" cy="10" r="0.8" fill="#cbd5e1" />
                </pattern>
              </defs>
              <rect width={GEOMETRY_VIEW_W} height={GEOMETRY_VIEW_H} fill="url(#drawGridDots)" />
            </>
          )}

          {/* Layer 1: Locked Base Problem Figure */}
          {hasBaseSpec && figureData ? (
            <GeometrySvgInner spec={figureData} />
          ) : imageUrl ? (
            <image
              href={imageUrl}
              x="20"
              y="10"
              width={GEOMETRY_VIEW_W - 40}
              height={GEOMETRY_VIEW_H - 20}
              preserveAspectRatio="xMidYMid meet"
            />
          ) : null}

          {/* Snap Point Indicators when drawing */}
          {!readOnly &&
            snapEnabled &&
            tool !== 'eraser' &&
            tool !== 'freehand' &&
            allSnapPoints.map((sp, i) => (
              <circle
                key={`snap_${i}`}
                cx={sp.x}
                cy={sp.y}
                r={3.5}
                fill="#38bdf8"
                fillOpacity={0.35}
                stroke="#0284c7"
                strokeWidth={0.8}
              />
            ))}

          {/* Layer 2: Student's Interactive Drawing Overlay */}
          <g>
            {elements.map((el) =>
              renderDrawingElement(el, !readOnly && tool === 'eraser', handleEraseElement)
            )}
            {draftElement && renderDrawingElement(draftElement, false)}
          </g>

          {/* Magnetic Snap Cursor Ring */}
          {!readOnly && hoverPoint && hoverPoint.snapped && tool !== 'eraser' && (
            <circle
              cx={hoverPoint.x}
              cy={hoverPoint.y}
              r={8}
              fill="none"
              stroke="#0284c7"
              strokeWidth={1.6}
              strokeDasharray="3 2"
            />
          )}
        </svg>

        {!readOnly && (
          <div className="mt-2 flex items-center justify-between w-full max-w-lg text-[11px] text-slate-500 px-1">
            <span>
              💡 Mẹo: Chọn <strong>Nét đứt</strong> hoặc <strong>Đoạn thẳng</strong>, rà chuột gần đỉnh (chấm xanh) để tự động bắt điểm chính xác.
            </span>
            <span className="font-semibold text-slate-600 shrink-0 ml-2">
              {elements.length} nét vẽ
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
