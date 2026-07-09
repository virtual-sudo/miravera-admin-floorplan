import React from 'react';
import { Layers } from 'lucide-react';
import { Unit, Bay } from '../types';

interface OverallMetricsProps {
  units: Unit[];
  bays?: Bay[];
}

export default function OverallMetrics({ units, bays = [] }: OverallMetricsProps) {
  // Bay Stats
  const totalBaysCount = bays.length;
  const soldBaysCount = bays.filter(b => b.status === 'sold').length;
  const availableBaysCount = bays.filter(b => b.status === 'available').length;

  return (
    <div className="flex flex-col md:flex-row gap-4 w-full" id="split-overall-metrics">
      {/* Structural Bays Specs */}
      {totalBaysCount > 0 && (
        <div className="flex-1 bg-white p-4 rounded-2xl border border-slate-100 shadow-tiny flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-800">
              <Layers className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Live Availability Tracker</span>
              <span className="text-sm font-semibold text-slate-700">Total Tracked: {totalBaysCount} Bays</span>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-6 sm:gap-8 text-xs font-semibold select-none">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span>
              <div className="flex flex-col leading-tight">
                <span className="text-slate-400 text-[9px] uppercase font-bold tracking-wider">Available</span>
                <span className="text-sm font-extrabold text-slate-500 font-sans">{availableBaysCount} Free</span>
              </div>
            </div>
            <div className="flex items-center gap-2 border-l border-slate-100 pl-4 sm:pl-6">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
              <div className="flex flex-col leading-tight">
                <span className="text-slate-400 text-[9px] uppercase font-bold tracking-wider">Sold</span>
                <span className="text-sm font-extrabold text-red-600 font-sans">{soldBaysCount} Locked</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
