import React, { useState, useEffect, useRef } from 'react';
import { 
  FileSpreadsheet, 
  TrendingUp,
  Award,
  Save,
  Trash2,
  FolderOpen,
  History,
  Calendar,
  Star,
  Download,
  Upload
} from 'lucide-react';
import { Bay } from '../types';

interface Snapshot {
  id: string;
  name: string;
  timestamp: string;
  bays: Bay[];
  stats: {
    soldCount: number;
    negCount: number;
    freeCount: number;
    occupancyRate: number;
  };
}

interface LiveActivityFeedProps {
  bays: Bay[];
  onSetBays: (bays: Bay[]) => void;
  onExportExcel: () => void;
  onAddToast: (message: string, type: 'success' | 'info' | 'warning') => void;
}

export default function LiveActivityFeed({
  bays,
  onSetBays,
  onExportExcel,
  onAddToast
}: LiveActivityFeedProps) {
  const [snapshotName, setSnapshotName] = useState<string>('');
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [defaultSnapshotId, setDefaultSnapshotId] = useState<string | null>(() => {
    return localStorage.getItem('lease_bays_default_snap_id');
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculate current real-time stats based on current user-controlled bays state
  const soldCount = bays.filter(b => b.status === 'sold').length;
  const freeCount = bays.filter(b => b.status === 'available').length;
  const occupancyRate = bays.length ? Math.round((soldCount / bays.length) * 100) : 0;

  // Read saved snapshots on initiation
  useEffect(() => {
    const saved = localStorage.getItem('lease_bays_snapshots');
    if (saved) {
      try {
        setSnapshots(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse saved blueprint snapshots', e);
      }
    }
  }, []);

  // Save current status of interactive map and total live availability
  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    
    const label = snapshotName.trim() || `Configuration Snapshot #${snapshots.length + 1}`;
    
    const newSnapshot: Snapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: label,
      timestamp: new Date().toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      bays: [...bays], // deep clone the array of bay statuses
      stats: {
        soldCount,
        negCount: 0,
        freeCount,
        occupancyRate
      }
    };

    const updated = [newSnapshot, ...snapshots];
    setSnapshots(updated);
    localStorage.setItem('lease_bays_snapshots', JSON.stringify(updated));
    
    // Auto-set as default startup configuration
    setDefaultSnapshotId(newSnapshot.id);
    localStorage.setItem('lease_bays_default_snap_id', newSnapshot.id);

    setSnapshotName('');
    onAddToast(`💾 Snapshot "${label}" saved AND automatically set as your default startup layout!`, 'success');
  };

  // Restore/Load layout configurations onto interactive map
  const handleLoadSnapshot = (snapshot: Snapshot) => {
    onSetBays([...snapshot.bays]);
    onAddToast(`📂 Restored Blueprint Layout: "${snapshot.name}" has been loaded onto active map views.`, 'info');
  };

  // Delete a snapshot
  const handleDeleteSnapshot = (id: string, name: string) => {
    const filtered = snapshots.filter(s => s.id !== id);
    setSnapshots(filtered);
    localStorage.setItem('lease_bays_snapshots', JSON.stringify(filtered));
    if (defaultSnapshotId === id) {
      setDefaultSnapshotId(null);
      localStorage.removeItem('lease_bays_default_snap_id');
    }
    onAddToast(`🗑️ Blueprint layout snapshot "${name}" deleted.`, 'warning');
  };

  const handleToggleDefaultSnapshot = (id: string, name: string) => {
    if (defaultSnapshotId === id) {
      setDefaultSnapshotId(null);
      localStorage.removeItem('lease_bays_default_snap_id');
      onAddToast(`⚠️ "${name}" is no longer marked as the startup default layout.`, 'info');
    } else {
      setDefaultSnapshotId(id);
      localStorage.setItem('lease_bays_default_snap_id', id);
      
      // Load it immediately to simplify experience
      const found = snapshots.find(s => s.id === id);
      if (found) {
        onSetBays([...found.bays]);
      }
      onAddToast(`🌟 Default set: "${name}" will now load automatically on startup/browser refresh!`, 'success');
    }
  };

  const handleDownloadJSONConfig = () => {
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
    
    const jsonString = JSON.stringify(simplifiedBays, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'saved_config.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    onAddToast(`📥 File Downloaded: "saved_config.json" contains your active layouts. Place this in your local VSCode folder to make it the default!`, 'success');
  };

  const handleUploadJSONConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawText = event.target?.result as string;
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].id) {
          onSetBays(parsed as Bay[]);
          onAddToast(`📂 Configuration Loaded: Successfully imported layout configuration containing ${parsed.length} units to the map!`, 'success');
        } else {
          onAddToast('❌ Import Error: The uploaded file holds an incompatible layout format. Must be a JSON array of workspace units.', 'warning');
        }
      } catch (err) {
        console.error(err);
        onAddToast('❌ JSON Loader Error: Check if the file is a healthy, valid JSON layout format.', 'warning');
      }
      // Reset input value so they can upload same file again
      if (e.target) {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col gap-5" id="live-activity-feed-panel">
      
      {/* EXPORT MANAGER CARD */}
      <div className="flex flex-col bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden h-fit">
        {/* Exporter Panel Header */}
        <div className="p-4 border-b border-slate-100 bg-slate-900 text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-emerald-400" />
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-100">
              Export Manager
            </h3>
            <p className="text-[9px] text-slate-400 font-medium">Download Lease Matrix Data</p>
          </div>
        </div>

        {/* Real-Time Live Occupancy Widget */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400 font-extrabold">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              <span>Yield Index Status</span>
            </div>
            <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
              {occupancyRate}% commitments
            </span>
          </div>
          
          {/* Visual yield bar */}
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden flex">
            <div className="h-full bg-rose-500 transition-all duration-500" style={{ width: `${bays.length ? (soldCount / bays.length) * 100 : 0}%` }} title={`Sold: ${soldCount}`} />
            <div className="h-full bg-slate-300 transition-all duration-500" style={{ width: `${bays.length ? (freeCount / bays.length) * 100 : 0}%` }} title={`Available: ${freeCount}`} />
          </div>

          <div className="flex items-center justify-between text-[9px] text-slate-400 mt-1">
            <span>Active Lots: {bays.length}</span>
            <span className="font-mono font-medium">{soldCount} Sold • {freeCount} Available</span>
          </div>
        </div>

        {/* Bulk Exporter Segment */}
        <div className="p-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onExportExcel}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#107c41] text-white rounded-xl text-xs font-extrabold shadow-md shadow-emerald-700/10 hover:bg-[#0f6f3a] hover:scale-[1.01] transition-all cursor-pointer"
            id="live-activity-excel-trigger"
          >
            <FileSpreadsheet className="w-4.5 h-4.5 text-white" />
            <span>Export Master Inventory to Excel (.xlsx)</span>
          </button>
        </div>

        {/* VSCODE DEFAULT SAVE / OFFLINE SYSTEM DEFAULTS FILE MANAGER */}
        <div className="p-4 border-t border-slate-100 flex flex-col gap-2.5 bg-slate-50/50">
          <div className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400">
            VSCode / File System Defaults
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadJSONConfig}
              className="flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-[10px] font-bold transition-all cursor-pointer shadow-tiny"
              title="Download layout config file to update saved_config.json"
            >
              <Download className="w-3.5 h-3.5 text-slate-550" />
              <span>Download JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 px-3 py-2 border border-indigo-100 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-[10px] font-bold transition-all cursor-pointer shadow-tiny"
              title="Upload layout configuration JSON file"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-500" />
              <span>Upload JSON</span>
            </button>
          </div>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleUploadJSONConfig} 
            className="hidden" 
            accept=".json" 
          />
          <p className="text-[9px] text-slate-450 leading-normal font-medium">
            📥 Download your active layouts and drag/save the file inside your local workspace folder as <code>src/saved_config.json</code> to load your customized blueprint automatically on startup!
          </p>
        </div>

        {/* Footer Network Badge */}
        <div className="px-4 py-2 bg-slate-900 flex items-center justify-between text-[8px] font-mono font-bold text-slate-400 uppercase tracking-widest border-t border-slate-800">
          <span>INVENTORY STATS</span>
          <span className="text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
            READY
          </span>
        </div>
      </div>

      {/* RE-ARCHITECTED SNAPSHOT SAVE MANAGER */}
      <div className="flex flex-col bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden h-fit">
        {/* Header segment */}
        <div className="p-4 border-b border-slate-100 bg-slate-900 text-white flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-400" />
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-slate-100">
              Snapshot Vault
            </h3>
            <p className="text-[9px] text-slate-400 font-medium">Save &amp; Restore Custom Map Layouts</p>
          </div>
        </div>

        {/* Saved states action submission */}
        <form onSubmit={handleSaveSnapshot} className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="snapshot-name-input" className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500">
              New Snapshot Title
            </label>
            <input
              id="snapshot-name-input"
              type="text"
              placeholder="e.g., Phase A Lease Targets"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 font-medium"
            />
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/10 cursor-pointer active:scale-95"
            id="save-layout-snapshot-btn"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Current Layout</span>
          </button>
        </form>

        {/* Snapshot list section */}
        <div className="p-4 flex flex-col gap-3 max-h-[320px] overflow-y-auto scrollbar-thin">
          <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400">
            Saved Config Files ({snapshots.length})
          </span>

          {snapshots.length === 0 ? (
            <div className="text-center py-6 px-4 bg-slate-50/50 rounded-xl border border-dashed border-slate-150">
              <Calendar className="w-6 h-6 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-450 font-medium text-[10px] leading-normal">
                No custom configuration slots are stored.<br/>Save current interactive map layout to start.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {snapshots.map((snap) => (
                <div 
                  key={snap.id} 
                  className="p-3 bg-white border border-slate-100 hover:border-indigo-200 rounded-xl flex flex-col gap-2.5 transition-all group shadow-tiny"
                >
                  {/* Title & Time */}
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-slate-800 font-bold text-xs truncate leading-tight">
                          {snap.name}
                        </h4>
                        {defaultSnapshotId === snap.id && (
                          <span className="text-[8px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold uppercase tracking-wider h-fit text-center">
                            DEFAULT
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                        <ClockIcon className="w-2.5 h-2.5 text-slate-350" />
                        {snap.timestamp}
                      </p>
                    </div>
                    
                    <div className="flex items-center gap-0.5 shrink-0">
                      {/* Set Snapshot as Default Layout Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleDefaultSnapshot(snap.id, snap.name)}
                        className={`p-1 rounded transition-all cursor-pointer ${
                          defaultSnapshotId === snap.id 
                            ? 'text-amber-500 hover:text-amber-600' 
                            : 'text-slate-300 hover:text-amber-500 hover:scale-110'
                        }`}
                        title={defaultSnapshotId === snap.id ? "Remove default star designation" : "Set as default startup layout"}
                      >
                        <Star className={`w-3.5 h-3.5 ${defaultSnapshotId === snap.id ? 'fill-amber-400' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSnapshot(snap.id, snap.name)}
                        className="text-slate-350 hover:text-red-500 p-1 rounded-md hover:bg-red-50 cursor-pointer transition-colors"
                        title="Permanently remove backup snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Micro dashboard layout status indicators */}
                  <div className="flex items-center gap-2 justify-between bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-100">
                    <div className="flex items-center gap-1 flex-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                      <span className="font-mono text-[9px] font-bold text-slate-600">{snap.stats.soldCount}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                      <span className="font-mono text-[9px] font-bold text-slate-600">{snap.stats.negCount}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                      <span className="font-mono text-[9px] font-bold text-slate-600">{snap.stats.freeCount}</span>
                    </div>
                    <span className="font-mono text-[9px] font-bold text-indigo-600 bg-indigo-50/50 px-1 py-0.2 rounded border border-indigo-100/40">
                      {snap.stats.occupancyRate}% commitments
                    </span>
                  </div>

                  {/* Actions restore selector */}
                  <button
                    type="button"
                    onClick={() => handleLoadSnapshot(snap)}
                    className="w-full py-1.5 px-3 bg-slate-50 group-hover:bg-indigo-600 group-hover:text-white border border-slate-100 group-hover:border-indigo-500 text-slate-700 rounded-lg text-[10px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-tiny text-center"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Load Snapshot Configuration</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg 
      className={className} 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

