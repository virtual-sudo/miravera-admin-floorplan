import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Sparkles, 
  Zap, 
  Droplet, 
  Flame, 
  Scale, 
  Sliders, 
  Building, 
  Check, 
  Trash2,
  Minimize2,
  Maximize2,
  Activity,
  DollarSign,
  Info
} from 'lucide-react';
import { Bay, Unit } from '../types';
import { CURRENCY_SYMBOL, formatCurrency, formatCurrencyPerMonth, formatCurrencyPerSqm } from '../utils/currency';

export interface RoomSpecs {
  id: string;
  code: string;
  name: string;
  type: string;
  status: string;
  area: number;
  pricePerSqM: number;
  monthlyRent: number;
  ceilingHeight: number;
  powerCapacity: string;
  waterSupply: boolean;
  gasSupply: boolean;
  description: string;
  tenantName?: string;
  floorName: string;
}

// Deterministic helper to synthesize rich features for any bay room
export function getRoomSpecs(bay: Bay, units: Unit[]): RoomSpecs {
  // Try to find a core unit with matching code/ID
  const unitMatch = units.find(u => u.code.toLowerCase() === bay.code.toLowerCase() || u.id === bay.id);
  
  const floorMap: Record<string, string> = {
    'ground': 'Ground Floor',
    '2nd': '2nd Floor Lvl 2'
  };
  const floorName = floorMap[bay.floor || ''] || 'Commercial Plaza';

  if (unitMatch) {
    return {
      id: bay.id,
      code: bay.code,
      name: unitMatch.name,
      type: unitMatch.type,
      status: bay.status, // use dynamic status from bays map
      area: bay.areaSqM || unitMatch.area,
      pricePerSqM: unitMatch.pricePerSqM,
      monthlyRent: (bay.areaSqM || unitMatch.area) * unitMatch.pricePerSqM,
      ceilingHeight: unitMatch.ceilingHeight,
      powerCapacity: unitMatch.powerCapacity,
      waterSupply: unitMatch.waterSupply,
      gasSupply: unitMatch.gasSupply,
      description: unitMatch.description,
      tenantName: unitMatch.tenantName,
      floorName
    };
  }

  // Synthesize realistic details deterministically based on bay traits
  const cleanIdStr = bay.id.replace(/\D/g, '');
  const seed = cleanIdStr ? parseInt(cleanIdStr.substring(0, 6) || '7', 10) : 7;
  
  const categories = ['retail', 'office', 'food_beverage', 'utility'];
  const guessedType = categories[seed % categories.length];
  
  const basePrice = guessedType === 'food_beverage' ? 50 : guessedType === 'office' ? 28 : guessedType === 'utility' ? 18 : 38;
  const pricePerSqM = basePrice + (seed % 10) * 2;
  
  // Clean up area calculation to avoid 0 area cases
  const area = bay.areaSqM > 0 ? bay.areaSqM : Math.round(bay.w * bay.h * 0.1) || 45;
  const monthlyRent = area * pricePerSqM;
  
  const ceilingHeight = 3.2 + (seed % 4) * 0.4;
  
  const phases = ['Single Phase', '3-Phase'];
  const powerCapacity = `${40 + (seed % 6) * 20}A, ${phases[seed % phases.length]}`;
  
  const waterSupply = guessedType === 'food_beverage' || seed % 3 !== 0;
  const gasSupply = guessedType === 'food_beverage' && seed % 2 === 0;
  
  const names = [
    'Urban Retail Space', 
    'Elite Advisory Suite', 
    'Metro Bistro Space', 
    'Sleek Walkway Corner',
    'Plaza Atrium Outlet',
    'Executive Co-Working Pod'
  ];
  const synthesizedName = names[seed % names.length] + ` ${bay.code}`;

  const defaultDescriptions = [
    'Strategic walkway positioning with double-glass ceiling options. High architectural clarity, premium frontage ideal for high visibility retail setups.',
    'A quiet, climate-balanced workspace layout featuring carpet wiring foundations, multi-point power access channels, and robust sound treatment.',
    'Equipped with quick plumbing drainage inlets and core extraction ducts, perfect for quick-service food stalls or artisanal culinary boutiques.',
    'Compact, elegant studio bay ideally matched for creative brands, telecommunication agencies, or high-end product showcasing booths.'
  ];
  const description = defaultDescriptions[seed % defaultDescriptions.length];

  const tenants = ['Global Brews Café', 'Apex Tech Solutions', 'Luxe Aura Skin', 'Insignia Retailers', 'Sol Design Group'];
  const tenantName = bay.status === 'sold' ? tenants[seed % tenants.length] : undefined;

  return {
    id: bay.id,
    code: bay.code,
    name: synthesizedName,
    type: guessedType,
    status: bay.status,
    area,
    pricePerSqM,
    monthlyRent,
    ceilingHeight,
    powerCapacity,
    waterSupply,
    gasSupply,
    description,
    tenantName,
    floorName
  };
}

interface FloatingComparisonPanelProps {
  bays: Bay[];
  units: Unit[];
  selectedCompareIds: string[];
  onToggleComparison: (id: string) => void;
  onClearComparison: () => void;
  hoveredCompareId: string | null;
  setHoveredCompareId: (id: string | null) => void;
}

export default function FloatingComparisonPanel({
  bays,
  units,
  selectedCompareIds,
  onToggleComparison,
  onClearComparison,
  hoveredCompareId,
  setHoveredCompareId
}: FloatingComparisonPanelProps) {
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  // Resolve specification objects for selected compare bays
  const selectedSpecs = selectedCompareIds
    .map(id => {
      const foundBay = bays.find(b => b.id === id);
      if (!foundBay) return null;
      return getRoomSpecs(foundBay, units);
    })
    .filter((s): s is RoomSpecs => s !== null);

  // Derive maximum values in current set for bar chart normalizations
  const maxArea = Math.max(...selectedSpecs.map(s => s.area), 150);
  const maxRent = Math.max(...selectedSpecs.map(s => s.monthlyRent), 6000);

  const getCategoryColor = (type: string) => {
    switch (type) {
      case 'anchor': return 'bg-indigo-500 text-indigo-50 border border-indigo-500/10';
      case 'food_beverage': return 'bg-emerald-500 text-emerald-50 border border-emerald-505/10';
      case 'office': return 'bg-sky-500 text-sky-50 border border-sky-505/10';
      case 'retail': return 'bg-pink-500 text-pink-50 border border-pink-505/10';
      case 'utility': return 'bg-slate-500 text-slate-50 border border-slate-510/10';
      default: return 'bg-slate-500 text-slate-50';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'available': return 'bg-slate-100 text-slate-700 border border-slate-200';
      case 'sold': return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'negotiation': return 'bg-amber-50 text-amber-800 border border-amber-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="absolute top-4 left-4 z-40 max-w-[calc(100vw-32px)] w-[400px] transition-all" id="floating-comparison-widget">
      <AnimatePresence mode="wait">
        {isMinimized ? (
          <motion.button
            key="minimized-btn"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={() => setIsMinimized(false)}
            className="flex items-center gap-2 px-3 py-2 bg-ink-elevated text-cream rounded-2xl shadow-2xl border border-ink-border font-sans font-bold text-xs select-none cursor-pointer hover:bg-ink"
          >
            <Activity className="w-3.5 h-3.5 text-cream animate-pulse" />
            <span>Comparison Grid ({selectedCompareIds.length}/3 selected)</span>
            <span className="bg-cream text-ink px-1.5 py-0.5 text-[9px] rounded-full ml-1">Expand</span>
          </motion.button>
        ) : (
          <motion.div
            key="maximized-panel"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-ink-elevated/95 backdrop-blur-md border border-ink-border rounded-2xl shadow-2xl overflow-hidden flex flex-col font-sans text-cream max-h-[calc(100vh-140px)]"
          >
            {/* Widget Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-ink-border bg-ink">
              <div className="flex items-center gap-2">
                <div className="p-1 px-1.5 bg-cream text-ink rounded-lg font-extrabold text-[9px] tracking-tight flex items-center justify-center shrink-0">
                  FIFO Compare
                </div>
                <div>
                  <h3 className="text-[11px] font-bold text-cream flex items-center gap-1">
                    Floorplan Specification Duel
                  </h3>
                  <p className="text-[9px] text-cream-muted">Comparing structural parameters side-by-side</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsMinimized(true)}
                  className="p-1 hover:bg-cream/10 rounded-md text-cream-muted transition-all cursor-pointer"
                  title="Minimize Panel"
                >
                  <Minimize2 className="w-3 h-3" />
                </button>
                {selectedCompareIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearComparison}
                    className="p-1 hover:bg-rose-50 rounded-md text-rose-500 hover:text-rose-600 transition-all cursor-pointer"
                    title="Clear All Selections"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Widget Main Area */}
            <div className="p-3.5 overflow-y-auto flex flex-col gap-3.5 max-h-[485px] select-none">
              {selectedCompareIds.length === 0 ? (
                // Invitation Empty State
                <div className="flex flex-col items-center justify-center text-center py-10 px-4 gap-3 bg-slate-50 rounded-xl border border-dashed border-slate-150">
                  <div className="w-12 h-12 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center text-indigo-500">
                    <Sliders className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">No rooms queued</h4>
                    <p className="text-[10.5px] text-slate-400 mt-1 max-w-[340px] leading-relaxed">
                      Click directly on any office, kiosk, department store, or hallway room on the blueprint map. 
                      You can select up to <strong>3 units</strong> for instant comparisons.
                    </p>
                  </div>
                  
                  <div className="flex items-start gap-2 bg-slate-900 border border-slate-800 text-slate-200 p-2.5 rounded-lg text-[9px] max-w-[360px] text-left mt-1.5 shadow-sm leading-normal">
                    <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Interactive FIFO Rule:</strong> This interface uses First-In, First-Out behavior. Selecting a 4th room replaces the oldest select record automatically.
                    </div>
                  </div>
                </div>
              ) : (
                // Live Side-by-Side Comparison Columns
                <div className="flex flex-col gap-4">
                  
                  {/* The comparison heads (the column title cards) */}
                  <div className="grid grid-cols-12 gap-3.5">
                    {selectedSpecs.map((spec, idx) => (
                      <div 
                        key={spec.id} 
                        className={`col-span-4 flex flex-col p-2.5 rounded-xl border transition-all relative ${
                          hoveredCompareId === spec.id 
                            ? 'border-indigo-500 bg-indigo-50/50 shadow-md scale-[1.01]' 
                            : 'border-slate-150 bg-slate-50/40'
                        }`}
                        onMouseEnter={() => setHoveredCompareId(spec.id)}
                        onMouseLeave={() => setHoveredCompareId(null)}
                      >
                        {/* Selected Order Badge */}
                        <div className="absolute top-1 right-1 px-1.5 py-0.5 bg-slate-900 text-white rounded text-[8px] font-extrabold font-mono tracking-tight shadow-tiny">
                          #{idx + 1}
                        </div>

                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-200/80 px-1 py-0.2 rounded">
                            {spec.code}
                          </span>
                        </div>
                        <h4 className="text-[11px] font-extrabold text-slate-900 truncate mt-1">
                          {spec.name}
                        </h4>
                        <span className="text-[8.5px] text-slate-400 font-medium truncate mt-0.5">
                          {spec.floorName}
                        </span>

                        {/* Category Badge & Status Badge row with padding */}
                        <div className="flex flex-wrap gap-1 mt-2">
                          <span className={`text-[8px] font-extrabold uppercase px-1 py-0.2 rounded truncate max-w-full ${getCategoryColor(spec.type)}`}>
                            {spec.type.replace('_', ' ')}
                          </span>
                          <span className={`text-[8px] font-semibold px-1 py-0.2 rounded truncate max-w-full ${getStatusBadge(spec.status)}`}>
                            {spec.status}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleComparison(spec.id)}
                          className="mt-3 w-full py-1 border border-slate-200 hover:border-rose-100 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 text-[9px] font-extrabold rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all"
                        >
                          <X className="w-2.5 h-2.5" />
                          <span>Deselect</span>
                        </button>
                      </div>
                    ))}

                    {/* Placeholder columns if selected fewer than 3 */}
                    {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                      <div 
                        key={`placeholder-${i}`}
                        className="col-span-4 border border-dashed border-slate-200 bg-slate-50/20 rounded-xl flex flex-col items-center justify-center p-4 py-8 text-center"
                      >
                        <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-400 border border-slate-200">
                          +
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold mt-2">Queue 3rd</span>
                      </div>
                    ))}
                  </div>

                  {/* SPECIFICATION PARAMETERS (Divided sequentially) */}
                  <div className="bg-white rounded-xl border border-slate-150 p-3 flex flex-col gap-3 shadow-tiny">
                    
                    {/* Dimension: Area Comparison */}
                    <div className="flex flex-col gap-2">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-500 flex items-center gap-1.5">
                        <Scale className="w-3 h-3 text-slate-400" />
                        Space Size (Square Meters)
                      </span>
                      <div className="grid grid-cols-12 gap-3.5">
                        {selectedSpecs.map(spec => {
                          const percentage = Math.max(10, (spec.area / maxArea) * 100);
                          return (
                            <div key={spec.id} className="col-span-4 flex flex-col gap-1">
                              <span className="text-xs font-bold text-slate-800 font-mono">
                                {spec.area} SQM
                              </span>
                              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-indigo-500 rounded-full transition-all duration-300" 
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                          <div key={i} className="col-span-4 bg-slate-50/40 h-6 rounded" />
                        ))}
                      </div>
                    </div>

                    <div className="h-[1px] bg-slate-100" />

                    {/* Pricing Comparison: Rates */}
                    <div className="flex flex-col gap-2">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-500 flex items-center gap-1.5">
                        <DollarSign className="w-3 h-3 text-slate-400" />
                        Monthly Booking Rate ({CURRENCY_SYMBOL})
                      </span>
                      <div className="grid grid-cols-12 gap-3.5">
                        {selectedSpecs.map(spec => {
                          const percentage = Math.max(10, (spec.monthlyRent / maxRent) * 100);
                          return (
                            <div key={spec.id} className="col-span-4 flex flex-col gap-1">
                              <span className="text-[11px] font-extrabold text-indigo-650 font-mono">
                                {formatCurrencyPerMonth(spec.monthlyRent)}
                              </span>
                              <span className="text-[8px] text-slate-400 font-semibold font-mono">
                                {formatCurrencyPerSqm(spec.pricePerSqM)} rent
                              </span>
                              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-indigo-600 rounded-full transition-all duration-300" 
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                          <div key={i} className="col-span-4 bg-slate-50/40 h-6 rounded" />
                        ))}
                      </div>
                    </div>

                    <div className="h-[1px] bg-slate-100" />

                    {/* Structural: Ceiling Height */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-500">
                        Ceiling Height (Clear Volume)
                      </span>
                      <div className="grid grid-cols-12 gap-3.5">
                        {selectedSpecs.map(spec => (
                          <div key={spec.id} className="col-span-4 flex items-baseline gap-1 text-[11px] font-bold text-slate-800">
                            <span className="font-mono text-xs font-extrabold">{spec.ceilingHeight}</span>
                            <span className="text-[9px] text-slate-400">meters</span>
                          </div>
                        ))}
                        {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                          <div key={i} className="col-span-4 h-4" />
                        ))}
                      </div>
                    </div>

                    <div className="h-[1px] bg-slate-100" />

                    {/* Technical Capacity: Electrical power specs */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-500 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-500" />
                        Power Supply Allocation
                      </span>
                      <div className="grid grid-cols-12 gap-3.5">
                        {selectedSpecs.map(spec => (
                          <div key={spec.id} className="col-span-4 flex flex-col">
                            <span className="text-[10px] font-bold text-slate-800 truncate leading-tight">
                              {spec.powerCapacity}
                            </span>
                          </div>
                        ))}
                        {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                          <div key={i} className="col-span-4 h-4" />
                        ))}
                      </div>
                    </div>

                    <div className="h-[1px] bg-slate-100" />

                    {/* Utility hookups: Water, Gas checkmarks */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-500">
                        Utilities Hookup
                      </span>
                      <div className="grid grid-cols-12 gap-3.5">
                        {selectedSpecs.map(spec => (
                          <div key={spec.id} className="col-span-4 flex flex-col gap-1">
                            <div className="flex items-center gap-1">
                              <Droplet className={`w-3.5 h-3.5 ${spec.waterSupply ? 'text-indigo-500' : 'text-slate-300'}`} />
                              <span className="text-[9px] text-slate-500 font-semibold">Water Inlet</span>
                              {spec.waterSupply && <Check className="w-3 h-3 text-indigo-500 font-bold ml-auto shrink-0" />}
                            </div>
                            <div className="flex items-center gap-1">
                              <Flame className={`w-3.5 h-3.5 ${spec.gasSupply ? 'text-amber-500' : 'text-slate-300'}`} />
                              <span className="text-[9px] text-slate-500 font-semibold">Gas Line</span>
                              {spec.gasSupply && <Check className="w-3 h-3 text-amber-500 font-bold ml-auto shrink-0" />}
                            </div>
                          </div>
                        ))}
                        {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                          <div key={i} className="col-span-4 h-8" />
                        ))}
                      </div>
                    </div>

                  </div>

                  {/* Summarized/Description Text comparing things */}
                  <div className="flex flex-col gap-2.5">
                    <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">
                      Floor Layout Overview descriptions:
                    </span>
                    <div className="grid grid-cols-12 gap-3.5">
                      {selectedSpecs.map(spec => (
                        <div key={spec.id} className="col-span-4">
                          <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                            {spec.description}
                          </p>
                          {spec.tenantName && (
                            <div className="mt-2 bg-slate-100 p-1.5 rounded-lg border border-slate-150">
                              <span className="text-[8px] uppercase tracking-wider font-bold text-slate-400 block">Tenant Co.</span>
                              <span className="text-[9.5px] font-bold text-slate-700 truncate block">{spec.tenantName}</span>
                            </div>
                          )}
                        </div>
                      ))}
                      {Array.from({ length: 3 - selectedSpecs.length }).map((_, i) => (
                        <div key={i} className="col-span-4 bg-slate-50/20 h-10 rounded-xl" />
                      ))}
                    </div>
                  </div>

                  {/* Selection Status indicator label */}
                  <div className="text-center font-sans font-bold text-[9px] text-slate-400 tracking-wider">
                    👉 Queue state is First-In First-Out (3 max). Click more blueprint cells to cycle the selection!
                  </div>

                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
