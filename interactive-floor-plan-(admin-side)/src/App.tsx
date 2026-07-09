import React, { useState, useEffect, useRef } from 'react';
import { Building, X, FileSpreadsheet, RefreshCw, Save, Link2, Globe } from 'lucide-react';
import { Unit, ViewMode, Bay } from './types';
import InteractiveMap from './components/InteractiveMap';
import TableSetupGuide from './components/TableSetupGuide';
import { exportBaysToExcel } from './utils/excelExport';
import { m, AnimatePresence } from 'motion/react';
import { fetchBaysFromSupabase, fetchUnitsFromSupabase } from './utils/supabaseQueries';
import { subscribeToRealTimeBays, subscribeToRealTimeUnits } from './utils/supabaseRealtime';
import { manualSaveNow, buildSyncCache, SyncCache } from './utils/supabaseSaveAdvanced';
import { applyBayRealtimeEvent, applyUnitRealtimeEvent } from './utils/supabaseSyncCache';
import { checkAndGuideTableSetup, TABLE_CREATION_SQL } from './utils/supabaseTableSetup';
import { useApp } from './contexts/AppProvider';
import { filterFloorsForEditor, floorRecordToConfig, getOrCreateBuildingId } from './utils/companyHierarchy';
import { FloorConfig } from './constants/floorPlans';
import { getViewerUrl, publishCompanyViewer } from './utils/publishViewer';

export default function App() {
  const { company, hierarchy, companyId, refreshCompany } = useApp();
  const [units, setUnits] = useState<Unit[]>([]);
  const [bays, setBays] = useState<Bay[]>([]);
  const [floors, setFloors] = useState<FloorConfig[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('none');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'saving' | 'unsaved' | 'error'>('synced');
  const [showSetupGuide, setShowSetupGuide] = useState<boolean>(false);
  const hasInitialized = useRef(false);
  const floorsHydratedRef = useRef(false);
  const hasUnsavedChanges = useRef(false);
  const isSaving = useRef(false);
  const syncCacheRef = useRef<SyncCache>({ remoteBayIds: new Set(), remoteUnitIds: new Set() });

  const [toasts, setToasts] = useState<{ id: string; message: string; type: 'success' | 'info' | 'warning' }[]>([]);

  const addToast = (message: string, type: 'success' | 'info' | 'warning' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  useEffect(() => {
    floorsHydratedRef.current = false;
    hasInitialized.current = false;
  }, [companyId]);

  useEffect(() => {
    if (!hierarchy?.floors?.length || floorsHydratedRef.current || hasUnsavedChanges.current) return;
    setFloors(filterFloorsForEditor(hierarchy.floors.map(floorRecordToConfig)));
    floorsHydratedRef.current = true;
  }, [hierarchy]);

  useEffect(() => {
    async function loadDataFromSupabase() {
      if (hasInitialized.current || !companyId) return;
      hasInitialized.current = true;

      try {
        setIsLoading(true);

        const setupStatus = await checkAndGuideTableSetup();
        if (!setupStatus.success) {
          addToast('⚠️ Database tables not found - setup required', 'warning');
          setShowSetupGuide(true);
          setIsLoading(false);
          return;
        }

        const [baysData, unitsData] = await Promise.all([
          fetchBaysFromSupabase(companyId),
          fetchUnitsFromSupabase(companyId),
        ]);

        setBays(baysData);
        setUnits(unitsData);
        syncCacheRef.current = buildSyncCache(baysData, unitsData);

        const baysSubscription = subscribeToRealTimeBays((payload) => {
          if (hasUnsavedChanges.current || isSaving.current) return;
          setBays(prev => {
            const next = applyBayRealtimeEvent(prev, payload);
            if (next) {
              syncCacheRef.current = {
                ...syncCacheRef.current,
                remoteBayIds: new Set(next.map(b => b.id)),
              };
            }
            return next ?? prev;
          });
        });

        const unitsSubscription = subscribeToRealTimeUnits((payload) => {
          if (hasUnsavedChanges.current || isSaving.current) return;
          setUnits(prev => {
            const next = applyUnitRealtimeEvent(prev, payload);
            if (next) {
              syncCacheRef.current = {
                ...syncCacheRef.current,
                remoteUnitIds: new Set(next.map(u => u.id)),
              };
            }
            return next ?? prev;
          });
        });

        if (baysData.length === 0 && unitsData.length === 0 && !(hierarchy?.floors?.length)) {
          addToast('📭 Upload your floor plan blueprint to get started.', 'info');
        } else if (baysData.length === 0 && unitsData.length === 0) {
          addToast('📭 Your floor plan is empty. Start adding spaces!', 'info');
        } else {
          addToast(`⚡ Loaded ${baysData.length} bays and ${unitsData.length} units`, 'success');
        }

        return () => {
          baysSubscription?.unsubscribe();
          unitsSubscription?.unsubscribe();
        };
      } catch (err) {
        console.error('Failed to load from Supabase:', err);
        addToast('❌ Supabase connection error. Check network and credentials.', 'warning');
        setBays([]);
        setUnits([]);
      } finally {
        setIsLoading(false);
      }
    }

    const cleanup = loadDataFromSupabase();
    return () => {
      cleanup?.then((fn) => fn?.());
    };
  }, [companyId, hierarchy]);

  const markUnsaved = () => {
    hasUnsavedChanges.current = true;
    setSyncStatus(prev => (prev === 'saving' ? 'saving' : 'unsaved'));
  };

  const handleSetBays = (newBays: Bay[]) => {
    markUnsaved();
    setBays(newBays);
  };

  const handleSetUnits = (newUnits: Unit[]) => {
    markUnsaved();
    setUnits(newUnits);
  };

  const handleSetFloors = (newFloors: FloorConfig[]) => {
    markUnsaved();
    setFloors(newFloors);
  };

  const handleManualSave = async () => {
    if (!companyId) return;
    setSyncStatus('saving');
    isSaving.current = true;
    try {
      let buildingId = hierarchy?.building?.id;
      if (floors.length > 0) {
        buildingId = await getOrCreateBuildingId(companyId);
      }

      const result = await manualSaveNow(
        bays,
        units,
        companyId,
        syncCacheRef.current,
        floors,
        buildingId,
      );

      syncCacheRef.current = result.syncCache;

      if (result.persistedFloors) {
        setFloors(result.persistedFloors);
        floorsHydratedRef.current = true;
      }

      if (result.success) {
        hasUnsavedChanges.current = false;
        setSyncStatus('synced');
        await refreshCompany();
        addToast(result.message.replace('✅ SUCCESS: ', '✅ '), 'success');
      } else {
        setSyncStatus('error');
        addToast(result.message.replace('❌ FAILED: ', '❌ ').replace('⚠️ PARTIAL: ', '⚠️ '), 'warning');
      }
    } catch (error) {
      setSyncStatus('error');
      addToast(`❌ Save failed: ${String(error)}`, 'warning');
    } finally {
      isSaving.current = false;
    }
  };

  const handlePublish = async () => {
    if (!company) return;
    if (syncStatus === 'unsaved') {
      addToast('Save your changes before publishing.', 'warning');
      return;
    }
    if (floors.length === 0) {
      addToast('Upload and save at least one floor plan before publishing.', 'warning');
      return;
    }

    try {
      const result = await publishCompanyViewer(company);
      await refreshCompany();
      await navigator.clipboard.writeText(result.url);
      addToast(
        result.alreadyPublished
          ? `Viewer link copied: ${result.url}`
          : `Published! Viewer link copied: ${result.url}`,
        'success',
      );
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to publish viewer', 'warning');
    }
  };

  const viewerUrl = company?.viewer_slug ? getViewerUrl(company.viewer_slug) : null;

  const handleBayLeftClick = (id: string) => {
    markUnsaved();
    setBays(prev =>
      prev.map(bay => {
        if (bay.id === id) {
          const nextStatus = bay.status === 'sold' ? 'available' : 'sold';
          setUnits(currUnits => currUnits.map(u => {
            if (u.code.toLowerCase() === bay.code.toLowerCase() || u.id === bay.id) {
              return { ...u, status: nextStatus === 'sold' ? 'occupied' : 'available' };
            }
            return u;
          }));
          return { ...bay, status: nextStatus };
        }
        return bay;
      })
    );
  };

  const handleBayRightClick = (_id: string) => {
    // Right-click status toggle removed (Available / Sold only)
  };

  const handleResetBays = () => {
    markUnsaved();
    setBays(prev => prev.map(bay => ({ ...bay, status: 'available' })));
    setUnits(prev => prev.map(u => ({ ...u, status: 'available', tenantName: '' })));
    addToast('🔄 Reset All: All leasing boundaries set back to AVAILABLE.', 'info');
  };

  const handleExportExcel = () => {
    exportBaysToExcel(bays);
    addToast('📊 Excel export complete.', 'success');
  };

  const selectedUnit = units.find(u => u.id === selectedUnitId) || null;
  const propertyName = hierarchy?.property?.name ?? 'Main Property';
  const buildingName = hierarchy?.building?.name ?? 'Building A';

  return (
    <div className="w-screen h-screen bg-ink text-cream flex flex-col font-sans antialiased overflow-hidden relative" id="app-root-shell">
      <TableSetupGuide
        isVisible={showSetupGuide}
        onDismiss={() => setShowSetupGuide(false)}
        sqlCommand={TABLE_CREATION_SQL}
      />

      <header className="mx-4 mt-3 mb-1 shrink-0 z-10 bg-ink-elevated/90 backdrop-blur border border-ink-border rounded-2xl px-5 py-3 flex items-center justify-between" id="cad-studio-header">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full border border-ink-border bg-ink flex items-center justify-center text-cream">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-cream flex items-center gap-1.5 leading-none">
              {company?.company_name ?? 'Admin Portal'}
              <span className="text-[9px] bg-cream/10 border border-ink-border text-cream-muted font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                Floorplan Editor
              </span>
            </h1>
            <p className="text-[10px] text-cream-muted font-medium mt-1">
              {propertyName} · {buildingName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 select-none">
          <div className="flex items-center gap-2 bg-ink border border-ink-border font-mono text-[9px] uppercase font-bold px-3 py-1.5 rounded-full">
            {syncStatus === 'synced' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-emerald-400 font-bold">Synced</span>
              </>
            ) : syncStatus === 'saving' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-spin" />
                <span className="text-amber-400 font-bold">Saving...</span>
              </>
            ) : syncStatus === 'unsaved' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-amber-300 font-bold">Unsaved</span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span className="text-rose-400 font-bold">Sync Error</span>
              </>
            )}
          </div>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-cream-muted hover:text-cream bg-transparent hover:bg-cream/10 border border-ink-border rounded-full transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Export</span>
          </button>

          <button
            onClick={handleManualSave}
            disabled={syncStatus === 'saving'}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-cream border border-ink-border hover:bg-cream/10 rounded-full transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className={`w-3.5 h-3.5 ${syncStatus === 'saving' ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">{syncStatus === 'saving' ? 'Saving...' : 'Save'}</span>
          </button>

          <button
            onClick={handlePublish}
            disabled={floors.length === 0 || syncStatus === 'unsaved'}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-ink bg-cream hover:bg-cream/90 border border-cream/20 rounded-full transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title={viewerUrl ?? 'Publish your public viewer link'}
          >
            {company?.is_published ? (
              <Link2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="hidden sm:inline">
              {company?.is_published ? 'Copy Viewer Link' : 'Publish'}
            </span>
          </button>
        </div>
      </header>

      {isLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center bg-ink gap-3">
          <div className="p-3 bg-ink-elevated border border-ink-border rounded-2xl">
            <RefreshCw className="w-6 h-6 text-cream animate-spin" />
          </div>
          <p className="text-xs font-semibold text-cream-muted font-mono">Loading floor plan data...</p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full h-full relative flex flex-col bg-canvas">
          <div className="flex-1 min-h-0 relative w-full h-full">
            <InteractiveMap
              units={units}
              onSetUnits={handleSetUnits}
              floors={floors}
              onSetFloors={handleSetFloors}
              selectedUnit={selectedUnit}
              onSelectUnit={(unit) => setSelectedUnitId(unit.id)}
              viewMode={viewMode}
              setViewMode={setViewMode}
              searchQuery=""
              setSearchQuery={() => {}}
              selectedType="all"
              setSelectedType={() => {}}
              selectedStatus="all"
              setSelectedStatus={() => {}}
              bays={bays}
              onBayLeftClick={handleBayLeftClick}
              onBayRightClick={handleBayRightClick}
              onResetBays={handleResetBays}
              onSetBays={handleSetBays}
              companyId={companyId ?? undefined}
            />
          </div>
        </div>
      )}

      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map(toast => (
            <m.div
              key={toast.id}
              initial={{ opacity: 0, y: 30, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: -20 }}
              className={`p-4 rounded-2xl shadow-xl border backdrop-blur-md flex items-start gap-3 pointer-events-auto text-xs font-semibold ${
                toast.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-400/30 text-emerald-200'
                  : toast.type === 'warning'
                    ? 'bg-amber-950/90 border-amber-400/30 text-amber-200'
                    : 'bg-ink-elevated/95 border-ink-border text-cream'
              }`}
            >
              <div className="flex-1">{toast.message}</div>
              <button
                type="button"
                className="text-cream-muted hover:text-cream cursor-pointer mt-0.5"
                onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
