import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  RotateCw,
  Layers,
  Edit2,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  X,
  MousePointer,
  PenTool,
  Building,
  User,
  Clock,
  Printer,
  ChevronRight,
  Clipboard,
  Square,
  Sparkles,
  Info,
  Undo2,
  Redo2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Unit, ViewMode, Bay, BayStatus, UnitType, UnitStatus, UNIT_TYPE_LABELS } from '../types';
import { getRoomSpecs } from '../utils/roomSpecs';
import {
  formatBlockLotCode,
  formatBlockLotLabel,
  formatLotDisplayName,
  formatPolygonAreaLabel,
  formatPolygonBlockLotLabel,
  POLYGON_LABEL_BLOCK_LOT_DY,
  POLYGON_LABEL_FONT_SIZE,
  POLYGON_LABEL_LINE_HEIGHT,
  POLYGON_LABEL_TEXT_SHADOW,
} from '../utils/blockLot';
import { getPolygonLabelCenter } from '../utils/polygonGeometry';
import { FloorConfig } from '../constants/floorPlans';
import {
  areaSqMFromNormalizedBBox,
  bboxFromNormalizedPoints,
  clamp01,
  normalizedToPixel,
  pixelToNormalized,
  roundCoord,
} from '../utils/coordinates';
import {
  ADMIN_TABLE_COLUMNS,
  drawContinuationHeader,
  drawPageFooter,
  drawReportHeader,
  drawSectionTitle,
  drawStatCard,
  drawStatCardBullet,
  drawStatusPill,
  drawTableCell,
  drawTableHeader,
  drawTableRowBackground,
  PDF_LAYOUT,
} from '../utils/pdfReportTheme';

const INSPECTOR_LABEL = 'text-[10px] font-extrabold text-cream-muted uppercase';
const INSPECTOR_INPUT =
  'w-full min-w-0 max-w-full box-border text-xs font-semibold px-2.5 py-1.5 bg-ink border border-ink-border text-cream rounded-xl focus:border-cream/30 focus:ring-2 focus:ring-cream/20 focus:outline-none transition-colors placeholder:text-cream-muted/50';
const INSPECTOR_SELECT =
  'w-full min-w-0 max-w-full box-border text-xs font-bold px-2.5 py-1.5 bg-ink border border-ink-border text-cream rounded-xl focus:border-cream/30 focus:ring-2 focus:ring-cream/20 focus:outline-none transition-colors cursor-pointer';
const INSPECTOR_SECTION =
  'text-[10.5px] uppercase font-black tracking-wider text-cream-muted border-b border-ink-border pb-1';

interface InteractiveMapProps {
  units: Unit[];
  onSetUnits?: (units: Unit[]) => void;
  floors: FloorConfig[];
  onSetFloors?: (floors: FloorConfig[]) => void;
  selectedUnit: Unit | null;
  onSelectUnit: (unit: Unit) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedType: string;
  setSelectedType: (type: string) => void;
  selectedStatus: string;
  setSelectedStatus: (status: string) => void;
  bays: Bay[];
  onBayLeftClick: (id: string) => void;
  onBayRightClick: (id: string) => void;
  onResetBays: () => void;
  onSetBays?: (bays: Bay[]) => void;
  companyId?: string;
}

export default function InteractiveMap({
  units,
  onSetUnits,
  floors,
  onSetFloors,
  selectedUnit,
  onSelectUnit,
  viewMode,
  setViewMode,
  searchQuery,
  setSearchQuery,
  selectedType,
  setSelectedType,
  selectedStatus,
  setSelectedStatus,
  bays,
  onBayLeftClick,
  onBayRightClick,
  onResetBays,
  onSetBays,
  companyId,
}: InteractiveMapProps) {

  // SVG coordinate canvas standard dimensions
  const viewWidth = 1000;
  const viewHeight = 1250;

  // Zoom / Panning states
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // CAD Pen Tool drawing vertices state (normalized 0.0–1.0)
  const [drawingPoints, setDrawingPoints] = useState<{ x: number; y: number }[]>([]);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);

  // Layout Designer Modes: 'select' (modify/move), 'draw' (manual vertex polygon tool), 'rect' (rectangle creation tool)
  const [activeTool, setActiveTool] = useState<'select' | 'draw' | 'rect'>('select');
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [selectedEditBayId, setSelectedEditBayId] = useState<string | null>(null);
  
  // Angle slider temp tracker
  const [rotationSliderValue, setRotationSliderValue] = useState<number>(0);

  // Hover popover coordinate tooltips
  const [hoveredBayId, setHoveredBayId] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Clipboard export success
  const [editExportSuccess, setEditExportSuccess] = useState<boolean>(false);
  const [showExportText, setShowExportText] = useState<boolean>(false);

  // Undo & Redo States
  const [undoStack, setUndoStack] = useState<Bay[][]>([]);
  const [redoStack, setRedoStack] = useState<Bay[][]>([]);

  // Push absolute snapshot helper for history tracking
  const pushToHistory = (currentBays: Bay[]) => {
    const snapshot = JSON.parse(JSON.stringify(currentBays));
    setUndoStack(prev => [...prev.slice(-49), snapshot]); // limit history to last 50 states
    setRedoStack([]); // clear redo stack on new action
  };

  const handleUndo = () => {
    if (undoStack.length === 0 || !onSetBays) return;
    const nextUndoStack = [...undoStack];
    const previousState = nextUndoStack.pop()!;
    
    const currentStateCopy = JSON.parse(JSON.stringify(bays));
    setRedoStack(prev => [...prev, currentStateCopy]);
    setUndoStack(nextUndoStack);
    
    onSetBays(previousState);
  };

  const handleRedo = () => {
    if (redoStack.length === 0 || !onSetBays) return;
    const nextRedoStack = [...redoStack];
    const nextState = nextRedoStack.pop()!;
    
    const currentStateCopy = JSON.parse(JSON.stringify(bays));
    setUndoStack(prev => [...prev, currentStateCopy]);
    setRedoStack(nextRedoStack);
    
    onSetBays(nextState);
  };

  // Keyboard shortcut listener for Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' || 
        target.isContentEditable
      ) {
        return; // Ignore inside input fields
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          handleUndo();
        } else if (e.key === 'y' || e.key === 'Y') {
          e.preventDefault();
          handleRedo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [undoStack, redoStack, bays, onSetBays]);

  // Dynamic active Floor matching
  const floorStorageKey = companyId
    ? `lease_bays_active_floor_${companyId}`
    : 'lease_bays_active_floor';

  const [currentFloor, setCurrentFloor] = useState<string>('');

  useEffect(() => {
    if (floors.length === 0) {
      if (currentFloor) setCurrentFloor('');
      return;
    }
    if (!currentFloor || !floors.some((f) => f.id === currentFloor)) {
      const stored = localStorage.getItem(floorStorageKey);
      if (stored && floors.some((f) => f.id === stored)) {
        setCurrentFloor(stored);
      } else {
        setCurrentFloor(floors[0].id);
      }
    }
  }, [floors, currentFloor, floorStorageKey]);

  // Track map dimensions for canvas resize calculations
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const floorImageRef = useRef<HTMLImageElement>(null);

  // Persist current active floor selection
  useEffect(() => {
    if (currentFloor) {
      localStorage.setItem(floorStorageKey, currentFloor);
    }
  }, [currentFloor, floorStorageKey]);

  // Adjust active rotation slider on selection change
  useEffect(() => {
    setRotationSliderValue(0);
  }, [selectedEditBayId]);

  // Sync zoom/pan limits
  const handleZoomIn = () => setZoom(prev => {
    const step = prev >= 5 ? 1.0 : prev >= 2 ? 0.5 : 0.25;
    return Math.min(prev + step, 16);
  });
  const handleZoomOut = () => setZoom(prev => {
    const step = prev > 5 ? 1.0 : prev > 2 ? 0.5 : 0.25;
    return Math.max(prev - step, 0.5);
  });
  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Convert client cursor coords to raw SVG canvas coordinates
  const getSvgCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    
    const scale = Math.max(rect.width / viewWidth, rect.height / viewHeight);
    const scaledWidth = viewWidth * scale;
    const scaledHeight = viewHeight * scale;
    
    const offsetX = (rect.width - scaledWidth) / 2;
    const offsetY = (rect.height - scaledHeight) / 2;
    
    const x = (clientX - rect.left - offsetX) / scale;
    const y = (clientY - rect.top - offsetY) / scale;
    
    return { x, y };
  };

  const getPlanDimensions = () => {
    const imageRect = floorImageRef.current?.getBoundingClientRect();
    if (imageRect && imageRect.width > 0 && imageRect.height > 0) {
      return { width: viewWidth, height: viewHeight };
    }
    return { width: viewWidth, height: viewHeight };
  };

  // Convert click position to normalized fractions relative to the floor-plan canvas
  const getNormalizedCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svgCoords = getSvgCoords(clientX, clientY);
    if (!svgCoords) return null;
    const { width, height } = getPlanDimensions();
    return pixelToNormalized(svgCoords.x, svgCoords.y, width, height);
  };

  const toSvgPoint = (point: { x: number; y: number }) =>
    normalizedToPixel(point.x, point.y, viewWidth, viewHeight);

  const getBayPointsNormalized = (bay: Bay): { x: number; y: number }[] => {
    if (bay.points && bay.points.length > 0) {
      return bay.points.map(p => ({ ...p }));
    }
    return [
      { x: bay.x, y: bay.y },
      { x: bay.x + bay.w, y: bay.y },
      { x: bay.x + bay.w, y: bay.y + bay.h },
      { x: bay.x, y: bay.y + bay.h }
    ];
  };

  // Denormalize stored points (or rect bounds) into SVG coordinates for rendering/editing gestures
  const getBayPointsSvg = (bay: Bay): { x: number; y: number }[] => {
    return getBayPointsNormalized(bay).map(p => toSvgPoint(p));
  };

  // Mouse gesture event handler for dragging geometric geometric vertex handles
  const handleVertexMouseDown = (e: React.MouseEvent<SVGCircleElement>, bay: Bay, index: number) => {
    e.stopPropagation();
    e.preventDefault();
    
    // Save snapshot of state prior to executing coordinate dragging modification
    pushToHistory(bays);
    
    const initialCoords = getNormalizedCoords(e.clientX, e.clientY);
    if (!initialCoords) return;

    const currentPoints = getBayPointsNormalized(bay);
    const originalPoints = currentPoints.map(p => ({ ...p }));
    const originalVertex = { ...originalPoints[index] };

    const handleMouseMoveDocument = (moveEvent: MouseEvent) => {
      const currentCoords = getNormalizedCoords(moveEvent.clientX, moveEvent.clientY);
      if (!currentCoords || !onSetBays) return;

      const dx = currentCoords.x - initialCoords.x;
      const dy = currentCoords.y - initialCoords.y;

      const nextPoints = [...originalPoints];
      nextPoints[index] = {
        x: roundCoord(clamp01(originalVertex.x + dx)),
        y: roundCoord(clamp01(originalVertex.y + dy))
      };

      const bbox = bboxFromNormalizedPoints(nextPoints);
      const computedArea = areaSqMFromNormalizedBBox(bbox.w, bbox.h, viewWidth, viewHeight);

      onSetBays(bays.map(b => {
        if (b.id === bay.id) {
          return {
            ...b,
            points: nextPoints,
            x: bbox.x,
            y: bbox.y,
            w: bbox.w,
            h: bbox.h,
            areaSqM: computedArea || b.areaSqM
          };
        }
        return b;
      }));
    };

    const handleMouseUpDocument = () => {
      window.removeEventListener('mousemove', handleMouseMoveDocument);
      window.removeEventListener('mouseup', handleMouseUpDocument);
    };

    window.addEventListener('mousemove', handleMouseMoveDocument);
    window.addEventListener('mouseup', handleMouseUpDocument);
  };

  // Click handler to insert a brand new vertex midpoint on a polygon segment
  const handleAddVertexAtSegment = (bay: Bay, index: number) => {
    const currentPoints = getBayPointsNormalized(bay);
    const p1 = currentPoints[index];
    const p2 = currentPoints[(index + 1) % currentPoints.length];
    
    const midX = roundCoord((p1.x + p2.x) / 2);
    const midY = roundCoord((p1.y + p2.y) / 2);

    const nextPoints = [...currentPoints];
    nextPoints.splice(index + 1, 0, { x: midX, y: midY });

    const bbox = bboxFromNormalizedPoints(nextPoints);
    const computedArea = areaSqMFromNormalizedBBox(bbox.w, bbox.h, viewWidth, viewHeight);

    if (onSetBays) {
      pushToHistory(bays);
      onSetBays(bays.map(b => {
        if (b.id === bay.id) {
          return {
            ...b,
            points: nextPoints,
            x: bbox.x,
            y: bbox.y,
            w: bbox.w,
            h: bbox.h,
            areaSqM: computedArea || b.areaSqM
          };
        }
        return b;
      }));
    }
  };

  // Double-click handler to remove/delete an unwanted vertex point
  const handleVertexDoubleClick = (e: React.MouseEvent<SVGCircleElement>, bay: Bay, index: number) => {
    e.stopPropagation();
    e.preventDefault();

    const currentPoints = getBayPointsNormalized(bay);
    if (currentPoints.length <= 3) {
      return; // A polygon must consist of at least 3 vertices
    }

    const nextPoints = currentPoints.filter((_, i) => i !== index);

    const bbox = bboxFromNormalizedPoints(nextPoints);
    const computedArea = areaSqMFromNormalizedBBox(bbox.w, bbox.h, viewWidth, viewHeight);

    if (onSetBays) {
      pushToHistory(bays);
      onSetBays(bays.map(b => {
        if (b.id === bay.id) {
          return {
            ...b,
            points: nextPoints,
            x: bbox.x,
            y: bbox.y,
            w: bbox.w,
            h: bbox.h,
            areaSqM: computedArea || b.areaSqM
          };
        }
        return b;
      }));
    }
  };

  // Drag-and-pan canvas mouse gesture managers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'draw' || activeTool === 'rect') return; // let drawing tools bypass pan
    // Check if clicking inside map container but not directly interacting with SVG shapes
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('select') || target.closest('input')) return;
    
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleDragMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Vertex connection/closing helper
  const isNearStartPoint = (coords: { x: number; y: number }): boolean => {
    if (drawingPoints.length === 0) return false;
    const start = toSvgPoint(drawingPoints[0]);
    const current = toSvgPoint(coords);
    const distance = Math.hypot(current.x - start.x, current.y - start.y);
    const closeThreshold = Math.max(3, 18 / zoom);
    return distance <= closeThreshold;
  };

  // Complete manually drawn vertex polygon shape
  const handleCompleteDrawing = () => {
    if (drawingPoints.length < 3) return;
    
    const bbox = bboxFromNormalizedPoints(drawingPoints);
    const minPixelW = bbox.w * viewWidth;
    const minPixelH = bbox.h * viewHeight;

    if (minPixelW > 3 && minPixelH > 3) {
      const newId = `bay-custom-${Date.now()}`;
      const randSuffix = Math.floor(Math.random() * 900 + 100);
      const blockNumber = '1';
      const lotNumber = String(randSuffix);
      const newBay: Bay = {
        id: newId,
        code: formatBlockLotCode(blockNumber, lotNumber),
        blockNumber,
        lotNumber,
        name: `Lot ${lotNumber}`,
        x: bbox.x,
        y: bbox.y,
        w: bbox.w,
        h: bbox.h,
        status: 'available',
        areaSqM: areaSqMFromNormalizedBBox(bbox.w, bbox.h, viewWidth, viewHeight),
        floor: currentFloor,
        floorId: currentFloor,
        companyId,
        points: drawingPoints.map(p => ({ x: roundCoord(p.x), y: roundCoord(p.y) }))
      };

      if (onSetBays) {
        pushToHistory(bays);
        onSetBays([...bays, newBay]);
        setSelectedEditBayId(newId);
        setActiveTool('select');
      }
    }
    setDrawingPoints([]);
    setHoverPoint(null);
  };

  // SVG Mouse Handler: routes according to active drawing tool
  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isEditMode) return;
    
    // Pen Tool Drawing
    if (activeTool === 'draw') {
      e.preventDefault();
      e.stopPropagation();
      if (e.button !== 0) return;
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (!coords) return;

      if (drawingPoints.length >= 3 && isNearStartPoint(coords)) {
        handleCompleteDrawing();
      } else {
        setDrawingPoints(prev => [...prev, coords]);
      }
    }
    
    // Rectangle Direct Creator
    else if (activeTool === 'rect') {
      e.preventDefault();
      e.stopPropagation();
      if (e.button !== 0) return;
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (!coords) return;

      const normW = 70 / viewWidth;
      const normH = 70 / viewHeight;
      const newId = `bay-custom-${Date.now()}`;
      const randSuffix = Math.floor(Math.random() * 900 + 100);
      const blockNumber = '1';
      const lotNumber = String(randSuffix);
      const newBay: Bay = {
        id: newId,
        code: formatBlockLotCode(blockNumber, lotNumber),
        blockNumber,
        lotNumber,
        name: `Lot ${lotNumber}`,
        x: roundCoord(clamp01(coords.x - normW / 2)),
        y: roundCoord(clamp01(coords.y - normH / 2)),
        w: roundCoord(normW),
        h: roundCoord(normH),
        status: 'available',
        areaSqM: 90,
        floor: currentFloor,
        floorId: currentFloor,
        companyId,
      };

      if (onSetBays) {
        pushToHistory(bays);
        onSetBays([...bays, newBay]);
        setSelectedEditBayId(newId);
        setActiveTool('select');
      }
    }
  };

  // Rectangle drag and reposition handlers
  const handleRectMouseDown = (e: React.MouseEvent<SVGElement>, bay: Bay) => {
    if (!isEditMode || activeTool !== 'select') return;
    e.stopPropagation();
    e.preventDefault();
    
    // Save history slice before executing physical drag repositioning
    pushToHistory(bays);
    
    setSelectedEditBayId(bay.id);
    const initialCoords = getNormalizedCoords(e.clientX, e.clientY);
    if (!initialCoords) return;

    const startX = bay.x;
    const startY = bay.y;

    const handleMouseMoveDocument = (moveEvent: MouseEvent) => {
      const currentCoords = getNormalizedCoords(moveEvent.clientX, moveEvent.clientY);
      if (!currentCoords || !onSetBays) return;

      const dx = currentCoords.x - initialCoords.x;
      const dy = currentCoords.y - initialCoords.y;

      onSetBays(bays.map(b => {
        if (b.id === bay.id) {
          const nextX = roundCoord(clamp01(startX + dx));
          const nextY = roundCoord(clamp01(startY + dy));
          const shiftX = nextX - b.x;
          const shiftY = nextY - b.y;

          const updatedPoints = b.points ? b.points.map(p => ({
            x: roundCoord(clamp01(p.x + shiftX)),
            y: roundCoord(clamp01(p.y + shiftY))
          })) : undefined;

          return { ...b, x: nextX, y: nextY, points: updatedPoints };
        }
        return b;
      }));
    };

    const handleMouseUpDocument = () => {
      window.removeEventListener('mousemove', handleMouseMoveDocument);
      window.removeEventListener('mouseup', handleMouseUpDocument);
    };

    window.addEventListener('mousemove', handleMouseMoveDocument);
    window.addEventListener('mouseup', handleMouseUpDocument);
  };

  // Rectangle corner resize click handlers
  const handleResizeHandleMouseDown = (e: React.MouseEvent<SVGCircleElement>, bay: Bay) => {
    e.stopPropagation();
    e.preventDefault();

    // Save snapshot to history prior to resizing layout
    pushToHistory(bays);

    const initialCoords = getNormalizedCoords(e.clientX, e.clientY);
    if (!initialCoords) return;

    const startW = bay.w;
    const startH = bay.h;

    const handleMouseMoveDocument = (moveEvent: MouseEvent) => {
      const currentCoords = getNormalizedCoords(moveEvent.clientX, moveEvent.clientY);
      if (!currentCoords || !onSetBays) return;

      const dw = currentCoords.x - initialCoords.x;
      const dh = currentCoords.y - initialCoords.y;

      onSetBays(bays.map(b => {
        if (b.id === bay.id) {
          const minNormW = 10 / viewWidth;
          const minNormH = 10 / viewHeight;
          const nextW = roundCoord(Math.max(minNormW, startW + dw));
          const nextH = roundCoord(Math.max(minNormH, startH + dh));
          
          const scaleX = b.w > 0 ? nextW / b.w : 1;
          const scaleY = b.h > 0 ? nextH / b.h : 1;
          
          const updatedPoints = b.points ? b.points.map(p => ({
            x: roundCoord(clamp01(b.x + (p.x - b.x) * scaleX)),
            y: roundCoord(clamp01(b.y + (p.y - b.y) * scaleY))
          })) : undefined;

          return { ...b, w: nextW, h: nextH, points: updatedPoints };
        }
        return b;
      }));
    };

    const handleMouseUpDocument = () => {
      window.removeEventListener('mousemove', handleMouseMoveDocument);
      window.removeEventListener('mouseup', handleMouseUpDocument);
    };

    window.addEventListener('mousemove', handleMouseMoveDocument);
    window.addEventListener('mouseup', handleMouseUpDocument);
  };

  // Rotate points list around bounding center
  const handleRotateBay = (bayId: string, angleDegrees: number) => {
    if (!onSetBays) return;
    pushToHistory(bays);
    const angleRadians = (angleDegrees * Math.PI) / 180;
    const cos = Math.cos(angleRadians);
    const sin = Math.sin(angleRadians);

    onSetBays(bays.map(b => {
      if (b.id !== bayId) return b;

      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;

      const originalPoints = getBayPointsNormalized(b);

      const rotatedPoints = originalPoints.map(p => {
        const dx = p.x - cx;
        const dy = p.y - cy;
        return {
          x: roundCoord(clamp01(cx + (dx * cos - dy * sin))),
          y: roundCoord(clamp01(cy + (dx * sin + dy * cos)))
        };
      });

      const bbox = bboxFromNormalizedPoints(rotatedPoints);

      return {
        ...b,
        points: rotatedPoints,
        x: bbox.x,
        y: bbox.y,
        w: bbox.w,
        h: bbox.h
      };
    }));
  };

  // Bulk clone
  const handleCloneBay = (bay: Bay) => {
    const newId = `bay-custom-${Date.now()}`;
    const shiftX = 30 / viewWidth;
    const shiftY = 30 / viewHeight;
    const targetX = roundCoord(clamp01(bay.x + shiftX));
    const targetY = roundCoord(clamp01(bay.y + shiftY));
    const actualShiftX = targetX - bay.x;
    const actualShiftY = targetY - bay.y;

    const clonedBay: Bay = {
      ...bay,
      id: newId,
      lotNumber: bay.lotNumber ? `${bay.lotNumber}-copy` : undefined,
      code: formatBlockLotCode(bay.blockNumber, bay.lotNumber ? `${bay.lotNumber}-copy` : 'copy'),
      name: bay.name + ' (Copy)',
      x: targetX,
      y: targetY,
      points: bay.points ? bay.points.map(p => ({
        x: roundCoord(clamp01(p.x + actualShiftX)),
        y: roundCoord(clamp01(p.y + actualShiftY))
      })) : undefined
    };
    if (onSetBays) {
      pushToHistory(bays);
      onSetBays([...bays, clonedBay]);
      setSelectedEditBayId(newId);
    }
  };

  // Delete
  const handleDeleteBay = (id: string) => {
    if (onSetBays) {
      pushToHistory(bays);
      onSetBays(bays.filter(b => b.id !== id));
      setSelectedEditBayId(null);
    }
    if (onSetUnits) {
      onSetUnits(units.filter(u => u.id !== id && u.code.toLowerCase() !== id.toLowerCase()));
    }
  };

  const isAddingUnit = isEditMode && activeTool === 'draw' && drawingPoints.length === 0;

  const handleStartAddUnit = () => {
    setIsEditMode(true);
    setActiveTool('draw');
    setDrawingPoints([]);
    setHoverPoint(null);
    setSelectedEditBayId(null);
  };

  // Dynamic uploader uploader registrations 
  const handleAddFloorUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert("⚠️ Selected file exceeds 8MB storage size.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;

      const img = new Image();
      img.onload = () => {
        const aspectRatio = img.naturalHeight / img.naturalWidth;
        const computedHeight = Math.round(1000 * aspectRatio);

        const customFloorName = prompt("Construct Floor Identifier Label:", `Floor Lvl ${floors.length + 1}`);
        if (!customFloorName || !customFloorName.trim()) return;

        const newFloorId = `floor-${Date.now()}`;
        const newFloorItem = {
          id: newFloorId,
          name: customFloorName.trim(),
          image: dataUrl,
          width: 1000,
          height: computedHeight,
          isCustom: true
        };

        if (onSetFloors) {
          onSetFloors([...floors, newFloorItem]);
        }
        setCurrentFloor(newFloorId);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDeleteCustomFloor = (floorId: string, floorName: string) => {
    if (window.confirm(`Are you sure you want to delete "${floorName}"?`)) {
      if (onSetFloors) {
        onSetFloors(floors.filter(f => f.id !== floorId));
      }
      if (onSetBays) {
        pushToHistory(bays);
        onSetBays(bays.filter(b => b.floor !== floorId));
      }
      if (currentFloor === floorId) {
        const remaining = floors.filter(f => f.id !== floorId);
        setCurrentFloor(remaining[0]?.id ?? '');
      }
    }
  };

  // Central unified CRM & Specification fields update emitter
  const updateUnitAndBayField = (bayId: string, updatedFields: Partial<Bay>, updatedUnitFields: Partial<Unit>) => {
    const targetBay = bays.find(b => b.id === bayId);
    if (!targetBay) return;

    const blockNumber = updatedFields.blockNumber ?? updatedUnitFields.blockNumber ?? targetBay.blockNumber;
    const lotNumber = updatedFields.lotNumber ?? updatedUnitFields.lotNumber ?? targetBay.lotNumber;
    const areaSqM = updatedFields.areaSqM ?? updatedUnitFields.area ?? targetBay.areaSqM;
    const displayName = formatLotDisplayName(blockNumber, lotNumber);
    const syncedCode = blockNumber && lotNumber ? formatBlockLotCode(blockNumber, lotNumber) : (updatedFields.code || targetBay.code);

    if (onSetBays) {
      pushToHistory(bays);
      onSetBays(bays.map(b => b.id === bayId ? {
        ...b,
        ...updatedFields,
        blockNumber,
        lotNumber,
        areaSqM,
        code: syncedCode,
        name: displayName,
      } : b));
    }

    if (onSetUnits) {
      const unitIndex = units.findIndex(u => u.id === bayId || u.code.toLowerCase() === targetBay.code.toLowerCase());
      const unitPayload: Partial<Unit> = {
        ...updatedUnitFields,
        code: syncedCode,
        blockNumber,
        lotNumber,
        name: displayName,
        area: areaSqM,
        id: bayId,
      };

      if (unitIndex !== -1) {
        const nextUnits = [...units];
        nextUnits[unitIndex] = { ...nextUnits[unitIndex], ...unitPayload };
        onSetUnits(nextUnits);
      } else {
        const newUnit: Unit = {
          id: bayId,
          code: syncedCode,
          blockNumber,
          lotNumber,
          name: displayName,
          type: (updatedUnitFields.type as UnitType) || 'south_view',
          status: updatedUnitFields.status || 'available',
          area: areaSqM || 50,
          pricePerSqM: 0,
          ceilingHeight: updatedUnitFields.ceilingHeight ?? 3.5,
          powerCapacity: '',
          waterSupply: false,
          gasSupply: false,
          description: updatedUnitFields.description || '',
          tenantName: updatedUnitFields.tenantName,
          points: '',
          center: { x: targetBay.x + targetBay.w / 2, y: targetBay.y + targetBay.h / 2 },
          history: [{ date: new Date().toISOString().substring(0, 10), action: 'Created Lot', user: 'Admin', details: 'Added to database.' }],
        };
        onSetUnits([...units, newUnit]);
      }
    }
  };

  // Interactive floor plan bounds filter
  const filteredBays = bays.filter(b => (b.floor || floors[0]?.id || '') === currentFloor);

  // Active blueprint image size properties
  const activeFloorConfig = floors.find(f => f.id === currentFloor) ?? floors[0] ?? null;
  const hasFloors = floors.length > 0;

  // JS PDF Document generation blueprint matching
  const handleGeneratePDFReport = () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const currentFloorItem = floors.find(f => f.id === currentFloor) || floors[0];
      const floorName = currentFloorItem ? currentFloorItem.name : 'Unknown Floor';
      const floorBays = filteredBays;
      const totalUnits = floorBays.length;
      const leasedUnits = floorBays.filter(b => b.status === 'sold').length;
      const vacantUnits = floorBays.filter(b => b.status === 'available').length;

      const totalArea = floorBays.reduce((sum, b) => sum + (getRoomSpecs(b, units).area || 0), 0);
      const occupancyRate = totalUnits > 0 ? Math.round((leasedUnits / totalUnits) * 100) : 0;

      const cols = ADMIN_TABLE_COLUMNS;
      const col = (key: string) => cols.find(c => c.key === key)!;

      drawReportHeader(doc, {
        floorName,
        subtitle: 'CAD Blueprints Real Estate & Asset Specifications Audit System',
      });

      drawSectionTitle(doc, 'I. EXECUTIVE OVERVIEW', 43);

      drawStatCard(doc, 15, 48, 86, 30, 'OCCUPANCY BREAKDOWN STATUS');
      drawStatCardBullet(doc, 19, 59, `Total Tracked Spaces: ${totalUnits}`);
      drawStatCardBullet(doc, 19, 64, `Sold lots: ${leasedUnits} (${occupancyRate}%)`);
      drawStatCardBullet(doc, 19, 69, `Available lots: ${vacantUnits}`);

      drawStatCard(doc, 109, 48, 86, 30, 'AREA METRICS');
      drawStatCardBullet(doc, 113, 59, `Total mapped area: ${totalArea.toLocaleString()} sqm`);
      drawStatCardBullet(doc, 113, 64, `Sold rate: ${occupancyRate}%`);
      drawStatCardBullet(doc, 113, 69, `Available rate: ${totalUnits > 0 ? 100 - occupancyRate : 0}%`);

      drawSectionTitle(doc, 'II. ROOM REGISTRATION & UTILITIES WORKSHEET', 93);

      let yOffset = 98;
      drawTableHeader(doc, yOffset, cols);
      yOffset += PDF_LAYOUT.tableHeaderHeight;

      let currentPage = 1;
      const rowTextY = () => yOffset + 5;

      floorBays.forEach((bay, idx) => {
        if (yOffset > PDF_LAYOUT.paginationY) {
          drawPageFooter(doc, floorName, currentPage);
          doc.addPage();
          currentPage += 1;
          drawContinuationHeader(doc, floorName);
          yOffset = 22;
          drawTableHeader(doc, yOffset, cols);
          yOffset += PDF_LAYOUT.tableHeaderHeight;
        }

        const specs = getRoomSpecs(bay, units);
        drawTableRowBackground(doc, yOffset, idx % 2 === 1);

        drawTableCell(doc, formatBlockLotLabel(specs.blockNumber, specs.lotNumber), col('code').x, rowTextY(), col('code').width, true);
        drawTableCell(doc, specs.name, col('name').x, rowTextY(), col('name').width);
        drawTableCell(doc, specs.typeLabel, col('type').x, rowTextY(), col('type').width);
        drawTableCell(doc, `${specs.area} m²`, col('area').x, rowTextY(), col('area').width, true);
        drawTableCell(doc, specs.typeLabel, col('lease').x, rowTextY(), col('lease').width);
        drawStatusPill(doc, specs.status, col('status').x, rowTextY(), col('status').width);

        yOffset += PDF_LAYOUT.rowHeight;
      });

      drawPageFooter(doc, floorName, currentPage);
      doc.save(`Leasing_CAD_Audit_${floorName.replace(/\s+/g, '_')}_Report.pdf`);
    } catch (err) {
      console.error('PDF construction failure', err);
    }
  };

  const handleCopyClipboardExport = () => {
    const simplifiedBays = bays.map(b => ({
      id: b.id,
      code: b.code,
      name: b.name,
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      status: b.status,
      areaSqM: b.areaSqM,
      floor: b.floor || 'ground',
      points: b.points
    }));
    navigator.clipboard.writeText(JSON.stringify(simplifiedBays, null, 2));
    setEditExportSuccess(true);
    setShowExportText(true);
    setTimeout(() => setEditExportSuccess(false), 2000);
  };

  return (
    <div className="flex flex-col lg:flex-row h-full w-full overflow-hidden bg-ink select-none" id="interactive-map-panel">
      
      {/* CAD Map Central View Block */}
      <div className="flex-1 flex flex-col min-h-0 relative bg-canvas overflow-hidden">
        
        {/* Workspace Toolbar controls */}
        <div className="flex flex-wrap items-center justify-between px-4 py-3 border-b border-ink-border bg-ink-elevated z-10 gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[10px] uppercase font-black tracking-widest text-cream-muted">Blueprint Floors</span>
            <div className="flex bg-ink p-1 rounded-full gap-0.5 border border-ink-border">
              {floors.map(floor => (
                <div key={floor.id} className="relative flex items-center select-none">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFloor(floor.id);
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                      setSelectedEditBayId(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                      currentFloor === floor.id
                        ? 'bg-cream text-ink'
                        : 'text-cream-muted hover:text-cream hover:bg-cream/10'
                    }`}
                  >
                    <span>{floor.name}</span>
                    {floor.isCustom && (
                      <X 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomFloor(floor.id, floor.name);
                        }}
                        className="w-3 h-3 text-cream-muted hover:text-rose-400 transition-colors cursor-pointer"
                        title="Remove custom floor"
                      />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Custom file input */}
            <input 
              type="file" 
              id="blueprint-floor-uploader-trigger" 
              className="hidden" 
              accept="image/*" 
              onChange={handleAddFloorUpload} 
            />
            <button
              type="button"
              onClick={handleStartAddUnit}
              className={`flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-full shadow-tiny transition-all cursor-pointer border ${
                isAddingUnit
                  ? 'text-ink bg-cream border-cream ring-2 ring-cream/30'
                  : 'text-ink bg-cream hover:bg-cream/90 border-cream/20'
              }`}
              title="Draw a new polygon lot on the map"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Lot</span>
            </button>

            <button
              type="button"
              onClick={() => document.getElementById('blueprint-floor-uploader-trigger')?.click()}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-cream border border-ink-border hover:bg-cream/10 rounded-full shadow-tiny transition-all cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Blueprint Upload</span>
            </button>

            <button
              onClick={handleGeneratePDFReport}
              className="p-1.5 bg-slate-50 hover:bg-slate-150 text-slate-700 rounded-lg border border-slate-250 hover:border-slate-300 shadow-tiny transition-all cursor-pointer"
              title="Download print-ready database summary report PDF"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dynamic Zooming CAD canvas */}
        <div
          ref={mapContainerRef}
          onMouseDown={handleMouseDown}
          onMouseMoveCapture={handleDragMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="flex-1 w-full bg-canvas relative overflow-hidden flex items-center justify-center min-h-[460px]"
        >
          {!hasFloors ? (
            <div className="flex flex-col items-center justify-center gap-4 p-8 text-center max-w-md">
              <div className="w-16 h-16 rounded-2xl bg-ink-elevated border border-ink-border flex items-center justify-center">
                <PlusCircle className="w-8 h-8 text-cream" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-cream">No floor plan yet</h3>
                <p className="text-sm text-cream-muted mt-2">
                  Upload your own building blueprint to start drawing units. Each company brings their own floor plans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => document.getElementById('blueprint-floor-uploader-trigger')?.click()}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-ink bg-cream hover:bg-cream/90 rounded-full border border-cream/20 transition-all cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Upload Floor Plan
              </button>
            </div>
          ) : (
          <>
          {isAddingUnit && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 max-w-md px-4 py-2.5 bg-ink-elevated/95 text-cream text-xs font-semibold rounded-2xl shadow-lg border border-ink-border backdrop-blur-md pointer-events-none text-center leading-relaxed">
              <span className="font-black uppercase tracking-wide text-cream-muted text-[10px] block mb-0.5">Adding new unit</span>
              Click on the blueprint to place polygon corners. Click the green start point to finish (minimum 3 points).
            </div>
          )}

          <div
            className="relative transition-transform duration-100 ease-out select-none"
            style={{
              transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`,
              width: `${viewWidth}px`,
              height: `${viewHeight}px`,
            }}
          >
            {/* Blueprint Background Image */}
            <img 
              ref={floorImageRef}
              src={activeFloorConfig?.image ?? ''} 
              alt={activeFloorConfig?.name ?? 'Floor plan'}
              referrerPolicy="no-referrer"
              className="absolute top-0 left-0 w-full h-full object-cover select-none border-0 shadow-lg"
              draggable="false"
            />

            {/* Visual Hotspot Shapes Overlays */}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${viewWidth} ${viewHeight}`}
              className={`absolute top-0 left-0 w-full h-full select-none ${
                isEditMode && activeTool !== 'select' ? 'cursor-crosshair' : ''
              }`}
              draggable="false"
              onMouseDown={handleSvgMouseDown}
              onMouseMove={(e) => {
                const coords = getSvgCoords(e.clientX, e.clientY);
                if (!coords) return;
                
                // Track pen tool coordinates
                if (isEditMode && activeTool === 'draw') {
                  setHoverPoint(coords);
                }

                // Tooltip follow trigger
                const svgContainer = mapContainerRef.current?.getBoundingClientRect();
                if (svgContainer) {
                  setTooltipPos({
                    x: e.clientX - svgContainer.left + 15,
                    y: e.clientY - svgContainer.top + 15
                  });
                }
              }}
              onMouseLeave={() => setHoverPoint(null)}
            >
              {/* Ground & Custom Bays Renders */}
              {filteredBays.map(bay => {
                const isHovered = hoveredBayId === bay.id;
                const isSelected = selectedEditBayId === bay.id;
                const specs = getRoomSpecs(bay, units);

                // Status coloration
                let fill = 'rgba(148, 163, 184, 0.50)';
                let stroke = 'rgba(71, 85, 105, 0.65)';
                let strokeWidth = 0.9;

                if (bay.status === 'sold') {
                  fill = 'rgba(239, 68, 68, 0.60)';
                  stroke = '#ef4444';
                  strokeWidth = 1.3;
                }

                // Highlights / selection glowing overrides
                if (isSelected) {
                  stroke = '#4f46e5';
                  strokeWidth = 2.4;
                  fill = fill.replace(/[\d.]+\)$/, '0.72)');
                } else if (isHovered) {
                  stroke = '#1e293b';
                  strokeWidth = 1.8;
                  fill = fill.replace(/[\d.]+\)$/, bay.status === 'sold' ? '0.75)' : '0.65)');
                }

                // Polygon rendering helper
                const hasPoints = bay.points && bay.points.length > 0;
                const svgPoints = hasPoints ? getBayPointsSvg(bay) : [];
                const rectOrigin = toSvgPoint({ x: bay.x, y: bay.y });
                const rectSize = normalizedToPixel(bay.w, bay.h, viewWidth, viewHeight);
                const labelCenter = hasPoints
                  ? getPolygonLabelCenter(svgPoints)
                  : toSvgPoint({ x: bay.x + bay.w / 2, y: bay.y + bay.h / 2 });
                
                return (
                  <g key={bay.id}>
                    {hasPoints ? (
                      <polygon
                        points={svgPoints.map(p => `${p.x},${p.y}`).join(' ')}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeDasharray={isSelected ? "5,3" : undefined}
                        className="transition-all duration-100 ease-out cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setSelectedEditBayId(bay.id);
                        }}
                        onMouseDown={(e) => handleRectMouseDown(e, bay)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onBayRightClick(bay.id);
                        }}
                        onMouseEnter={() => setHoveredBayId(bay.id)}
                        onMouseLeave={() => setHoveredBayId(null)}
                      />
                    ) : (
                      <rect
                        x={rectOrigin.x}
                        y={rectOrigin.y}
                        width={rectSize.x}
                        height={rectSize.y}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeDasharray={isSelected ? "5,3" : undefined}
                        className="transition-all duration-100 ease-out cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setSelectedEditBayId(bay.id);
                        }}
                        onMouseDown={(e) => handleRectMouseDown(e, bay)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onBayRightClick(bay.id);
                        }}
                        onMouseEnter={() => setHoveredBayId(bay.id)}
                        onMouseLeave={() => setHoveredBayId(null)}
                      />
                    )}

                    {/* Room center block/lot/area labels */}
                    {(() => {
                      const cx = Math.round(labelCenter.x);
                      const cy = Math.round(labelCenter.y);
                      const lh = POLYGON_LABEL_LINE_HEIGHT;
                      return (
                        <text
                          x={cx}
                          y={cy}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#ffffff"
                          className="font-mono font-black pointer-events-none select-none"
                          style={{
                            fontSize: POLYGON_LABEL_FONT_SIZE,
                            textShadow: POLYGON_LABEL_TEXT_SHADOW,
                            whiteSpace: 'pre',
                          }}
                        >
                          <tspan x={cx} dy={POLYGON_LABEL_BLOCK_LOT_DY}>
                            {formatPolygonBlockLotLabel(specs.blockNumber, specs.lotNumber)}
                          </tspan>
                          <tspan x={cx} dy={lh}>{formatPolygonAreaLabel(specs.area)}</tspan>
                        </text>
                      );
                    })()}

                    {/* Resize handle dot */}
                    {isSelected && !hasPoints && (
                      <circle
                        cx={rectOrigin.x + rectSize.x}
                        cy={rectOrigin.y + rectSize.y}
                        r={7 / (zoom > 1 ? zoom * 0.8 : 1)}
                        fill="#ffffff"
                        stroke="#4f46e5"
                        strokeWidth="2.5"
                        className="cursor-se-resize pointer-events-auto shadow-md"
                        onMouseDown={(e) => handleResizeHandleMouseDown(e, bay)}
                      />
                    )}

                    {/* Draggable Vertex & Midpoint Handles for Selected Shape */}
                    {isEditMode && isSelected && (
                      <g id={`vertex-editor-group-${bay.id}`}>
                        {/* 1. Intermediate segment midpoint handles for inserting new vertices */}
                        {(() => {
                          const pts = getBayPointsSvg(bay);
                          return pts.map((p, idx) => {
                            const nextP = pts[(idx + 1) % pts.length];
                            const midX = (p.x + nextP.x) / 2;
                            const midY = (p.y + nextP.y) / 2;
                            return (
                              <g key={`mid-${idx}`}>
                                <line
                                  x1={p.x}
                                  y1={p.y}
                                  x2={nextP.x}
                                  y2={nextP.y}
                                  stroke="#4f46e5"
                                  strokeWidth={1.5 / (zoom > 1 ? zoom * 0.8 : 1)}
                                  strokeDasharray="3,3"
                                  className="pointer-events-none"
                                />
                                <circle
                                  cx={midX}
                                  cy={midY}
                                  r={4.5 / (zoom > 1 ? zoom * 0.8 : 1)}
                                  fill="#10b981"
                                  stroke="#ffffff"
                                  strokeWidth="1.5"
                                  className="cursor-pointer transition-colors hover:fill-emerald-600 hover:stroke-amber-300 shadow-md pointer-events-auto"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    handleAddVertexAtSegment(bay, idx);
                                  }}
                                  title="Add point here"
                                />
                                <text
                                  x={midX}
                                  y={midY + 1.5 / (zoom > 1 ? zoom * 0.8 : 1)}
                                  textAnchor="middle"
                                  fill="#ffffff"
                                  fontSize={`${6 / (zoom > 1 ? zoom * 0.8 : 1)}px`}
                                  fontWeight="black"
                                  className="pointer-events-none select-none font-mono"
                                >
                                  +
                                </text>
                              </g>
                            );
                          });
                        })()}

                        {/* 2. Real vertex corner handles for dragging or double-clicking to delete */}
                        {(() => {
                          const pts = getBayPointsSvg(bay);
                          return pts.map((p, idx) => (
                            <circle
                              key={`vertex-${idx}`}
                              cx={p.x}
                              cy={p.y}
                              r={6.5 / (zoom > 1 ? zoom * 0.8 : 1)}
                              fill="#4f46e5"
                              stroke="#ffffff"
                              strokeWidth="2"
                              className="cursor-move transition-colors hover:fill-indigo-600 hover:stroke-amber-300 shadow-lg pointer-events-auto"
                              onMouseDown={(e) => handleVertexMouseDown(e, bay, idx)}
                              onDoubleClick={(e) => handleVertexDoubleClick(e, bay, idx)}
                              title="Drag to edit point | Double-click to remove point"
                            />
                          ));
                        })()}
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Vector Pen Drawing Preview Layer */}
              {isEditMode && activeTool === 'draw' && drawingPoints.length > 0 && (
                <g id="pen-drawing-draft-lines" className="pointer-events-none">
                  {drawingPoints.length > 1 && (
                    <polyline
                      points={drawingPoints.map(p => {
                        const svg = toSvgPoint(p);
                        return `${svg.x},${svg.y}`;
                      }).join(' ')}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth={3 / (zoom > 1 ? zoom * 0.8 : 1)}
                      strokeLinecap="round"
                    />
                  )}

                  {hoverPoint && (
                    <line
                      x1={toSvgPoint(drawingPoints[drawingPoints.length - 1]).x}
                      y1={toSvgPoint(drawingPoints[drawingPoints.length - 1]).y}
                      x2={hoverPoint.x}
                      y2={hoverPoint.y}
                      stroke="#4f46e5"
                      strokeWidth={2 / (zoom > 1 ? zoom * 0.8 : 1)}
                      strokeDasharray={`${4 / (zoom > 1 ? zoom * 0.8 : 1)},${4 / (zoom > 1 ? zoom * 0.8 : 1)}`}
                    />
                  )}

                  {drawingPoints.length >= 3 && (
                    <line
                      x1={toSvgPoint(drawingPoints[drawingPoints.length - 1]).x}
                      y1={toSvgPoint(drawingPoints[drawingPoints.length - 1]).y}
                      x2={toSvgPoint(drawingPoints[0]).x}
                      y2={toSvgPoint(drawingPoints[0]).y}
                      stroke="rgba(16, 185, 129, 0.7)"
                      strokeWidth={2 / (zoom > 1 ? zoom * 0.8 : 1)}
                      strokeDasharray={`${3 / (zoom > 1 ? zoom * 0.8 : 1)},${3 / (zoom > 1 ? zoom * 0.8 : 1)}`}
                    />
                  )}

                  {drawingPoints.map((p, idx) => {
                    const isFirst = idx === 0;
                    const svg = toSvgPoint(p);
                    return (
                      <circle
                        key={idx}
                        cx={svg.x}
                        cy={svg.y}
                        r={(isFirst ? 7 : 4.5) / (zoom > 1 ? zoom * 0.8 : 1)}
                        fill={isFirst ? '#10b981' : '#4f46e5'}
                        stroke="#ffffff"
                        strokeWidth={2 / (zoom > 1 ? zoom * 0.8 : 1)}
                        className="shadow-sm"
                      />
                    );
                  })}
                </g>
              )}
            </svg>
          </div>

          {/* Canvas Floating Utilities Controls */}
          <div className="absolute top-4 right-4 flex flex-col gap-1.5 bg-ink-elevated/95 backdrop-blur border border-ink-border shadow-xl p-1.5 rounded-2xl z-10" id="map-control-capsule">
            <button
              onClick={handleZoomIn}
              className="p-1.5 text-cream-muted hover:text-cream hover:bg-cream/10 rounded-lg transition-all cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-1.5 text-cream-muted hover:text-cream hover:bg-cream/10 rounded-lg transition-all cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={handleReset}
              className="p-1.5 text-cream-muted hover:text-cream hover:bg-cream/10 rounded-lg transition-all cursor-pointer"
              title="Reset Zoom"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <div className="h-[1px] bg-ink-border mx-1"></div>
            <div className="text-center font-mono text-[9px] font-bold text-cream-muted py-0.5">
              {Math.round(zoom * 100)}%
            </div>
          </div>

          {/* Hover spec tooltips */}
          <AnimatePresence>
            {!isEditMode && hoveredBayId && (
              (() => {
                const bayMatch = filteredBays.find(b => b.id === hoveredBayId);
                if (!bayMatch) return null;
                const specs = getRoomSpecs(bayMatch, units);
                return (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    style={{ position: 'absolute', left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }}
                    className="pointer-events-none z-30 bg-ink-elevated/95 backdrop-blur-md text-cream p-4 rounded-2xl border border-ink-border shadow-2xl flex flex-col gap-2.5 w-64 font-sans select-none"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-black bg-cream/10 text-cream px-1.5 py-0.5 rounded-full border border-ink-border">
                        {formatBlockLotLabel(specs.blockNumber, specs.lotNumber)}
                      </span>
                      <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${
                        specs.status === 'sold' ? 'bg-rose-950/50 text-rose-300 border border-rose-400/25' : 'bg-emerald-950/50 text-emerald-300 border border-emerald-400/25'
                      }`}>
                        {specs.status === 'sold' ? 'Sold' : 'Available'}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-cream">{specs.name}</h4>
                      <div className="flex items-center gap-1.5 text-[9.5px] text-cream-muted mt-0.5">
                        <span>{specs.typeLabel}</span>
                        <span>•</span>
                        <span>{specs.area} m²</span>
                      </div>
                    </div>

                    {specs.tenantName && (
                      <div className="flex flex-col text-[9px] bg-ink p-1.5 rounded-lg border border-ink-border leading-tight">
                        <span className="text-cream-muted font-bold uppercase tracking-wider text-[8px]">Active Tenant</span>
                        <span className="text-cream mt-0.5">{specs.tenantName}</span>
                      </div>
                    )}
                  </motion.div>
                );
              })()
            )}
          </AnimatePresence>
          </>
          )}
        </div>

        {/* Legend bar */}
        <div className="px-4 py-2 bg-ink-elevated border-t border-ink-border text-[10px] text-cream-muted flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="uppercase font-bold text-cream-muted">STATUS KEY:</span>
            <div className="flex items-center gap-1 text-cream"><span className="w-2.5 h-2.5 rounded bg-slate-300 border border-slate-400" /> Available</div>
            <div className="flex items-center gap-1 text-cream"><span className="w-2.5 h-2.5 rounded bg-rose-500/50 border border-rose-600" /> Sold</div>
          </div>
          <p className="text-cream-muted/70 hidden sm:inline">Left-Click: Toggle Available / Sold</p>
        </div>
      </div>

      {/* Side Inspector Drawer (Unified CMS text-field board + CAD Precision Coordinates) */}
      <div className="w-full lg:w-[380px] lg:min-w-[380px] lg:max-w-[380px] shrink-0 border-t lg:border-t-0 lg:border-l border-ink-border bg-ink-elevated shadow-xl flex flex-col overflow-y-auto overflow-x-hidden min-w-0 box-border" id="cad-cms-inspector-sidebar">
        {/* Header toolbar */}
        <div className="p-4 border-b border-ink-border flex flex-col gap-3 bg-ink-elevated text-cream shrink-0 min-w-0">
          <div className="min-w-0">
            <h2 className="text-xs font-black uppercase tracking-wider text-cream-muted">CAD &amp; CMS inspector</h2>
            <p className="text-[10px] text-cream-muted/70 mt-0.5">Edit geometries, utilities, &amp; CRM specifications</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {isEditMode && (
              <div className="flex items-center gap-1 bg-ink rounded-lg p-0.5 border border-ink-border">
                <button
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className={`p-1 rounded-md transition-all cursor-pointer ${
                    undoStack.length > 0
                      ? 'text-cream hover:bg-cream/10'
                      : 'text-cream-muted cursor-not-allowed opacity-40'
                  }`}
                  title="Undo last modification (Ctrl+Z)"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className={`p-1 rounded-md transition-all cursor-pointer ${
                    redoStack.length > 0
                      ? 'text-cream hover:bg-cream/10'
                      : 'text-cream-muted cursor-not-allowed opacity-40'
                  }`}
                  title="Redo (Ctrl+Y or Ctrl+Shift+Z)"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              onClick={handleStartAddUnit}
              className={`px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 text-[10px] font-black uppercase whitespace-nowrap border transition-all cursor-pointer ${
                isAddingUnit
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-md ring-2 ring-emerald-400/50'
                  : 'bg-cream border-cream text-ink hover:bg-cream/90'
              }`}
              title="Draw a new polygon unit on the map"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">Add Lot</span>
            </button>

            <button
              onClick={() => setIsEditMode(prev => !prev)}
              className={`px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 text-[10px] font-black uppercase whitespace-nowrap border transition-all cursor-pointer ${
                isEditMode 
                  ? 'bg-cream border-cream text-ink shadow-md' 
                  : 'bg-ink border-ink-border text-cream-muted hover:text-cream hover:bg-cream/10'
              }`}
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">{isEditMode ? 'Active Editor' : 'Edit Layout'}</span>
            </button>
          </div>
        </div>

        {selectedEditBayId ? (
          (() => {
            const bay = bays.find(b => b.id === selectedEditBayId);
            if (!bay) return <div className="p-10 text-center text-xs text-cream-muted font-mono">Mapped space is not active.</div>;

            // Retrieve matching unit specs
            const unitMatch = units.find(u => u.id === bay.id || u.code.toLowerCase() === bay.code.toLowerCase()) || {
              id: bay.id,
              code: bay.code,
              blockNumber: bay.blockNumber,
              lotNumber: bay.lotNumber,
              name: bay.name || `Lot ${bay.lotNumber ?? bay.code}`,
              type: 'south_view' as UnitType,
              status: 'available' as UnitStatus,
              area: bay.areaSqM || 55,
              pricePerSqM: 0,
              ceilingHeight: 3.5,
              powerCapacity: '',
              waterSupply: false,
              gasSupply: false,
              description: '',
              tenantName: ''
            };

            return (
              <div className="p-5 flex flex-col gap-5 font-sans animate-fade-in min-w-0 max-w-full overflow-x-hidden box-border" id="inspector-specs-container">
                
                {/* Active selected tag */}
                <div className="bg-ink border border-ink-border rounded-xl p-3 flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-cream text-ink rounded-lg">
                      <Building className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-mono text-xs font-black text-cream block">{formatBlockLotLabel(bay.blockNumber, bay.lotNumber)}</span>
                      <span className="text-[9.5px] text-cream-muted font-semibold">{bay.points ? 'Polygon Vector' : 'Rectangle Bounds'} • {activeFloorConfig?.name ?? 'Floor'}</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleCloneBay(bay)}
                      className="p-1.5 hover:bg-cream/10 text-cream-muted hover:text-cream rounded-lg transition-colors cursor-pointer"
                      title="Clone/Duplicate Commercial Space"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteBay(bay.id)}
                      className="p-1.5 hover:bg-red-950/40 text-red-400 rounded-lg transition-colors cursor-pointer"
                      title="Delete Space Mappings"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditMode && (
                  <div className="bg-ink rounded-xl p-3 border border-ink-border flex flex-col gap-2 mb-1">
                    <span className="text-[10px] uppercase font-black text-cream-muted">Design Tooling Mode</span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-ink-elevated rounded-full border border-ink-border">
                      <button
                        onClick={() => setActiveTool('select')}
                        className={`py-1 text-[10px] font-bold rounded-full flex items-center justify-center gap-1 cursor-pointer ${activeTool === 'select' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream hover:bg-cream/10'}`}
                      >
                        <MousePointer className="w-3 h-3" /> Select
                      </button>
                      <button
                        onClick={() => setActiveTool('draw')}
                        className={`py-1 text-[10px] font-bold rounded-full flex items-center justify-center gap-1 cursor-pointer ${activeTool === 'draw' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream hover:bg-cream/10'}`}
                      >
                        <PenTool className="w-3 h-3" /> Draw Pen
                      </button>
                      <button
                        onClick={() => setActiveTool('rect')}
                        className={`py-1 text-[10px] font-bold rounded-full flex items-center justify-center gap-1 cursor-pointer ${activeTool === 'rect' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream hover:bg-cream/10'}`}
                      >
                        <Square className="w-3 h-3" /> Rect Creator
                      </button>
                    </div>
                    <p className="text-[9px] text-cream-muted bg-ink-elevated border border-ink-border p-2 rounded-lg mt-1 font-medium leading-normal">
                      💡 <strong className="text-cream">CAD Tips:</strong> Drag any vertex handle directly on the map to modify shape corners. Click the green <strong>"+"</strong> intermediate segment circles to add new points! Double-click a vertex to remove it. You can undo/redo any change with <strong>Ctrl + Z</strong> / <strong>Ctrl + Y</strong> (or using the Undo toolbar buttons above)!
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  <span className={INSPECTOR_SECTION}>LOT METADATA</span>
                  
                  <div className="grid grid-cols-2 gap-3 min-w-0">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <label className={INSPECTOR_LABEL}>Block Number</label>
                      <input 
                        type="text"
                        value={bay.blockNumber ?? unitMatch.blockNumber ?? ''}
                        onChange={(e) => updateUnitAndBayField(bay.id, { blockNumber: e.target.value }, { blockNumber: e.target.value })}
                        className={INSPECTOR_INPUT}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <label className={INSPECTOR_LABEL}>Lot Number</label>
                      <input 
                        type="text"
                        value={bay.lotNumber ?? unitMatch.lotNumber ?? ''}
                        onChange={(e) => updateUnitAndBayField(bay.id, { lotNumber: e.target.value }, { lotNumber: e.target.value })}
                        className={INSPECTOR_INPUT}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 min-w-0">
                    <label className={INSPECTOR_LABEL}>Area Size (sqm)</label>
                    <input 
                      type="number"
                      value={bay.areaSqM}
                      onChange={(e) => {
                        const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                        updateUnitAndBayField(bay.id, { areaSqM: val }, { area: val });
                      }}
                      className={INSPECTOR_INPUT}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className={INSPECTOR_LABEL}>Owner / Buyer Name</label>
                    <input 
                      type="text"
                      placeholder="Unassigned"
                      value={unitMatch.tenantName || ''}
                      onChange={(e) => updateUnitAndBayField(bay.id, {}, { tenantName: e.target.value })}
                      className={INSPECTOR_INPUT}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 min-w-0">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <label className={INSPECTOR_LABEL}>Sector Category</label>
                      <select
                        value={unitMatch.type}
                        onChange={(e) => updateUnitAndBayField(bay.id, {}, { type: e.target.value as UnitType })}
                        className={INSPECTOR_SELECT}
                      >
                        {(Object.keys(UNIT_TYPE_LABELS) as UnitType[]).map((key) => (
                          <option key={key} value={key}>{UNIT_TYPE_LABELS[key]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <label className={INSPECTOR_LABEL}>Status</label>
                      <select
                        value={bay.status}
                        onChange={(e) => {
                          const bs = e.target.value as BayStatus;
                          const us = bs === 'sold' ? 'occupied' : 'available';
                          updateUnitAndBayField(bay.id, { status: bs }, { status: us as UnitStatus });
                        }}
                        className={INSPECTOR_SELECT}
                      >
                        <option value="available">Available</option>
                        <option value="sold">Sold</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-4">
                  <span className={INSPECTOR_SECTION}>LOT SPECIFICATIONS</span>
                  
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <label className={INSPECTOR_LABEL}>Ceiling Height (meters)</label>
                    <input 
                      type="number"
                      step="0.1"
                      value={unitMatch.ceilingHeight}
                      onChange={(e) => updateUnitAndBayField(bay.id, {}, { ceilingHeight: parseFloat(e.target.value) || 3.0 })}
                      className={INSPECTOR_INPUT}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className={INSPECTOR_LABEL}>Lot Description / Notes</label>
                    <textarea 
                      value={unitMatch.description}
                      onChange={(e) => updateUnitAndBayField(bay.id, {}, { description: e.target.value })}
                      rows={3}
                      className={INSPECTOR_INPUT}
                      placeholder="Add lot notes or physical parameters..."
                    />
                  </div>
                </div>

                {/* Part C: CAD Geometry sliders (drawn only if Edit Mode is Active!) */}
                {isEditMode && (
                  <div className="flex flex-col gap-4 bg-ink p-4 border border-ink-border rounded-2xl min-w-0 max-w-full overflow-hidden">
                    <span className="text-[10px] uppercase font-black tracking-wider text-cream-muted flex items-center gap-1.5 leading-none">
                      <Sparkles className="w-3.5 h-3.5 text-cream" />
                      <span>CAD Coordinate Sliders</span>
                    </span>

                    <div className="grid grid-cols-2 gap-3 text-xs leading-none min-w-0">
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-cream-muted font-bold flex justify-between">X: <span className="font-mono text-cream">{roundCoord(bay.x)}</span></span>
                        <input 
                          type="range" min="0" max="1" step="0.001" value={bay.x} 
                          onChange={(e) => {
                            const val = roundCoord(parseFloat(e.target.value));
                            const dx = val - bay.x;
                            const pts = bay.points ? bay.points.map(p => ({ ...p, x: roundCoord(clamp01(p.x + dx)) })) : undefined;
                            updateUnitAndBayField(bay.id, { x: val, points: pts }, {});
                          }}
                          className="accent-cream cursor-pointer h-1 bg-ink-border appearance-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-cream-muted font-bold flex justify-between">Y: <span className="font-mono text-cream">{roundCoord(bay.y)}</span></span>
                        <input 
                          type="range" min="0" max="1" step="0.001" value={bay.y} 
                          onChange={(e) => {
                            const val = roundCoord(parseFloat(e.target.value));
                            const dy = val - bay.y;
                            const pts = bay.points ? bay.points.map(p => ({ ...p, y: roundCoord(clamp01(p.y + dy)) })) : undefined;
                            updateUnitAndBayField(bay.id, { y: val, points: pts }, {});
                          }}
                          className="accent-cream cursor-pointer h-1 bg-ink-border appearance-none"
                        />
                      </div>
                      {!bay.points && (
                        <>
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] text-cream-muted font-bold flex justify-between">Width: <span className="font-mono text-cream">{roundCoord(bay.w)}</span></span>
                            <input 
                              type="range" min="0.01" max="0.25" step="0.001" value={bay.w} 
                              onChange={(e) => updateUnitAndBayField(bay.id, { w: roundCoord(parseFloat(e.target.value)) }, {})}
                              className="accent-cream cursor-pointer h-1 bg-ink-border appearance-none"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] text-cream-muted font-bold flex justify-between">Height: <span className="font-mono text-cream">{roundCoord(bay.h)}</span></span>
                            <input 
                              type="range" min="0.01" max="0.25" step="0.001" value={bay.h} 
                              onChange={(e) => updateUnitAndBayField(bay.id, { h: roundCoord(parseFloat(e.target.value)) }, {})}
                              className="accent-cream cursor-pointer h-1 bg-ink-border appearance-none"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {/* Rotation slider */}
                    <div className="flex flex-col gap-2 border-t border-ink-border pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-cream-muted uppercase">Rotation Control (0° to 360°)</span>
                        <span className="text-[10px] font-mono text-ink font-bold bg-cream px-1.5 py-0.5 rounded-full">
                          {rotationSliderValue}°
                        </span>
                      </div>
                      <div className="flex items-center gap-1 min-w-0 w-full">
                        <button
                          type="button"
                          onClick={() => {
                            handleRotateBay(bay.id, -5);
                            setRotationSliderValue(prev => Math.max(-180, prev - 5));
                          }}
                          className="shrink-0 p-1 px-1.5 bg-ink border border-ink-border hover:bg-cream/10 text-cream-muted rounded-full text-[9px] font-bold"
                        >
                          -5°
                        </button>
                        <input 
                          type="range" min="-180" max="180" value={rotationSliderValue}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            const dx = val - rotationSliderValue;
                            handleRotateBay(bay.id, dx);
                            setRotationSliderValue(val);
                          }}
                          className="flex-1 min-w-0 accent-cream cursor-pointer h-1 bg-ink-border appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            handleRotateBay(bay.id, 5);
                            setRotationSliderValue(prev => Math.min(180, prev + 5));
                          }}
                          className="shrink-0 p-1 px-1.5 bg-ink border border-ink-border hover:bg-cream/10 text-cream-muted rounded-full text-[9px] font-bold"
                        >
                          +5°
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          handleRotateBay(bay.id, -rotationSliderValue);
                          setRotationSliderValue(0);
                        }}
                        className="text-[9px] text-cream bg-ink hover:bg-cream/10 font-black self-center px-3 py-1 rounded-full mt-1 border border-ink-border"
                      >
                        Reset Angle to 0°
                      </button>
                    </div>
                  </div>
                )}

                {/* Part D: Snapshot Copy Clipboard code */}
                <div className="mt-2 text-center">
                  <button
                    onClick={handleCopyClipboardExport}
                    className="w-full flex items-center justify-center gap-1.5 py-2 hover:bg-cream/10 bg-ink border border-ink-border text-cream rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    <span>{editExportSuccess ? 'Copied Mapped Coordinates!' : 'Export Layout Coordinates JSON'}</span>
                  </button>
                  {showExportText && (
                    <div className="mt-2 text-left animate-fade-in relative">
                      <div className="flex items-center justify-between font-mono text-[9px] text-cream-muted mb-1">
                        <span>LAYERS EXPORT STRING</span>
                        <button onClick={() => setShowExportText(false)} className="text-red-400 uppercase font-bold hover:underline">Hide Board</button>
                      </div>
                      <textarea
                        readOnly
                        value={JSON.stringify(bays.map(b => ({
                          id: b.id,
                          code: b.code,
                          name: b.name,
                          x: b.x,
                          y: b.y,
                          w: b.w,
                          h: b.h,
                          status: b.status,
                          areaSqM: b.areaSqM,
                          floor: b.floor || 'ground',
                          points: b.points
                        })), null, 2)}
                        rows={5}
                        className="w-full text-[9.5px] font-mono bg-ink text-cream-muted rounded-lg p-2.5 border border-ink-border focus:outline-none"
                      />
                    </div>
                  )}
                </div>

              </div>
            );
          })()
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-4 bg-ink" id="sidebar-placeholder">
            <div className="w-12 h-12 bg-ink-elevated border border-ink-border text-cream rounded-full flex items-center justify-center">
              <MousePointer className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-cream">Select Space to Inspect</h3>
              <p className="text-[10px] text-cream-muted max-w-[240px] leading-relaxed mt-1">
                Click directly on any office space or kiosk polygon on the CAD map. This reveals the complete specification workbook, tenant details, utilities, and precision CAD tools.
              </p>
            </div>
            
            {/* Design Tool selection in sidebar empty states */}
            {isEditMode && (
              <div className="flex flex-col gap-1 bg-ink border border-ink-border rounded-xl p-3 w-full max-w-[280px]">
                <span className="text-[9.5px] uppercase font-black text-cream-muted tracking-wider">Design Tooling Mode</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-ink-elevated rounded-full border border-ink-border">
                  <button
                    onClick={() => setActiveTool('select')}
                    className={`py-1 text-[9.5px] font-bold rounded-full ${activeTool === 'select' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream'}`}
                  >
                    Select
                  </button>
                  <button
                    onClick={() => setActiveTool('draw')}
                    className={`py-1 text-[9.5px] font-bold rounded-full ${activeTool === 'draw' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream'}`}
                  >
                    Pen
                  </button>
                  <button
                    onClick={() => setActiveTool('rect')}
                    className={`py-1 text-[9.5px] font-bold rounded-full ${activeTool === 'rect' ? 'bg-cream text-ink' : 'text-cream-muted hover:text-cream'}`}
                  >
                    Rect
                  </button>
                </div>
                
                <p className="text-[9.5px] text-cream-muted mt-2 font-medium leading-normal">
                  {activeTool === 'draw' ? '🖋️ Click coordinates stepwise on the blueprint to place boundary vertices, then connect back to the start (green dot).' : activeTool === 'rect' ? '⏹️ Click anywhere on the map to spawn a 70x70 rectangle and immediately bind its CMS specs.' : '🖱️ Click any existing shape center to reposition, resize, clone, or delete.'}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
}
