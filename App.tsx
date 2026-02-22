import React, { useState, useEffect } from 'react';
import { TRANSLATIONS } from './constants';
import { useGPS } from './hooks/useGPS';
import { useSceneManager, calculateBearing } from './hooks/useSceneManager';
import VRViewer from './components/VRViewer';
import UIOverlay from './components/UIOverlay';

const App: React.FC = () => {
  const [language, setLanguage] = useState<'zh' | 'en'>('zh');
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [pendingHotspotId, setPendingHotspotId] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [movingHotspotId, setMovingHotspotId] = useState<string | null>(null);
  const [currentHeading, setCurrentHeading] = useState<number>(0);

  // Hooks
  const { userLocation } = useGPS();
  const { 
    scenes, setScenes, activeSceneId, setActiveSceneId, homeSceneId, setHomeSceneId,
    addScenes, replaceSceneImage, deleteScene, addLayer, deleteLayer, renameLayer, switchLayer, updateSceneRotation, 
    addHotspot, updateHotspotPos, processedSceneIds, saveSystem, saveStatus, importScenes, importProgress, visitorId,
    isSystemInitialized // Received from hook
  } = useSceneManager(language);

  // Optical Transition Logic
  const handleSceneSelectWithTransition = (id: string) => {
    if (id === activeSceneId) return;
    setIsTransitioning(true);
    // Allow slight delay for "warp-out" animation before switching data
    setTimeout(() => {
        setActiveSceneId(id);
        // Keep transitioning state true slightly longer to allow new scene to start loading under the veil
        // The VRViewer's internal Suspense will take over if texture loading is slow
        setTimeout(() => setIsTransitioning(false), 300);
    }, 600);
  };

  const handleExportData = () => {
    const data = { version: "1.0", timestamp: new Date().toISOString(), homeSceneId, scenes };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AURA_BACKUP_${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportData = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target?.result as string);
            
            // Use the optimizing importer from the hook
            const result = await importScenes(data);

            if (result.scenes && result.scenes.length > 0) {
                 const targetId = result.homeSceneId || result.scenes[0].id;
                 handleSceneSelectWithTransition(targetId);
            }
        } catch (err) { 
            console.error(err);
            alert("Failed to parse file or upload assets."); 
        }
    };
    reader.readAsText(file);
  };

  const handleSetCurrentViewAsNorth = () => {
    if (activeSceneId) {
        let newOffset = -currentHeading;
        if (newOffset < 0) newOffset += 360;
        updateSceneRotation(activeSceneId, Math.round(newOffset));
    }
  };

  const handleAutoAlignNorth = () => {
      const active = scenes.find(s => s.id === activeSceneId);
      if (!active || !active.location) return;
      const validHotspot = active.hotspots.find(h => {
          if (!h.targetSceneId) return false;
          const target = scenes.find(s => s.id === h.targetSceneId);
          return target && target.location;
      });
      if (!validHotspot || !validHotspot.targetSceneId) { alert("Alignment Failed: No linked hotspots with GPS data."); return; }
      const target = scenes.find(s => s.id === validHotspot.targetSceneId)!;
      const trueBearing = calculateBearing(active.location.lat, active.location.lng, target.location!.lat, target.location!.lng);
      const visualAngleRad = Math.atan2(validHotspot.position.x, -validHotspot.position.z);
      let visualAngleDeg = (visualAngleRad * 180) / Math.PI;
      if (visualAngleDeg < 0) visualAngleDeg += 360;
      let offset = trueBearing - visualAngleDeg;
      if (offset < 0) offset += 360;
      updateSceneRotation(active.id, Math.round(offset));
  };

  const handleRenameScene = (id: string, newName: string) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, name: newName } : s));
  };
  const handleToggleSceneMark = (id: string) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, marked: !s.marked } : s));
  };
  const handleRenameHotspot = (hotspotId: string, newLabel: string) => {
     if (!activeSceneId) return;
     setScenes(prev => prev.map(s => s.id === activeSceneId ? { ...s, hotspots: s.hotspots.map(h => h.id === hotspotId ? { ...h, label: newLabel } : h) } : s));
  };
  const handleToggleHotspotMark = (hotspotId: string) => {
     if (!activeSceneId) return;
     setScenes(prev => prev.map(s => s.id === activeSceneId ? { ...s, hotspots: s.hotspots.map(h => h.id === hotspotId ? { ...h, variant: h.variant === 'warning' ? 'info' : (h.variant === 'info' ? 'default' : 'warning') as any } : h) } : s));
  };
  const handleDeleteHotspot = (hotspotId: string) => {
    if (!activeSceneId) return;
    setScenes(prev => prev.map(s => s.id === activeSceneId ? { ...s, hotspots: s.hotspots.filter(h => h.id !== hotspotId) } : s));
    if (movingHotspotId === hotspotId) setMovingHotspotId(null);
  };
  const handleLinkHotspot = (hotspotId: string, targetSceneId: string) => {
    if (!activeSceneId) return;
    const targetScene = scenes.find(s => s.id === targetSceneId);
    setScenes(prev => prev.map(s => s.id === activeSceneId ? { ...s, hotspots: s.hotspots.map(h => h.id === hotspotId ? { ...h, targetSceneId, label: `${TRANSLATIONS[language].to}: ${targetScene?.name || 'UNKNOWN'}` } : h) } : s));
    setPendingHotspotId(null);
  };
  const handleAddHotspotTrigger = (pos: any) => {
    if (!activeSceneId) return;
    if (movingHotspotId) { updateHotspotPos(activeSceneId, movingHotspotId, pos); setMovingHotspotId(null); } 
    else { addHotspot(activeSceneId, pos); }
  };

  const activeScene = scenes.find(s => s.id === activeSceneId);

  return (
    // Hardcoded background color #050505 here ensures that if VRViewer unmounts or Canvas clears, 
    // the user sees the dark theme color, not the browser default white.
    <div className="w-full h-screen bg-[#050505] text-slate-800 overflow-hidden font-sans select-none relative">
      <div className={`scene-container w-full h-full absolute inset-0 z-0 ${isTransitioning ? 'warp-out' : ''}`}>
        {activeScene && (
            <VRViewer
            activeScene={activeScene}
            mode={mode}
            language={language}
            scenes={scenes}
            movingHotspotId={movingHotspotId}
            onAddHotspot={handleAddHotspotTrigger}
            onHotspotClick={(h) => h.targetSceneId && handleSceneSelectWithTransition(h.targetSceneId)}
            onDeleteHotspot={handleDeleteHotspot}
            onStartMoveHotspot={setMovingHotspotId}
            onRenameHotspot={handleRenameHotspot}
            onToggleHotspotMark={handleToggleHotspotMark}
            onLinkHotspot={(id) => setPendingHotspotId(id)}
            onCameraRotate={setCurrentHeading}
            />
        )}
      </div>

      <UIOverlay
          scenes={scenes}
          activeSceneId={activeSceneId}
          homeSceneId={homeSceneId}
          mode={mode}
          language={language}
          isSidebarOpen={isSidebarOpen}
          movingHotspotId={movingHotspotId}
          isTransitioning={isTransitioning}
          currentHeading={currentHeading}
          userLocation={userLocation}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onSceneSelect={handleSceneSelectWithTransition}
          onAddScene={addScenes}
          onReplaceSceneImage={(id, f) => {
              replaceSceneImage(id, f);
              setIsTransitioning(true);
              setTimeout(() => setIsTransitioning(false), 600);
          }}
          onDeleteScene={deleteScene}
          onRenameScene={handleRenameScene}
          onToggleSceneMark={handleToggleSceneMark}
          onSetHomeScene={setHomeSceneId}
          onUpdateSceneRotation={updateSceneRotation}
          onSetCurrentViewAsNorth={handleSetCurrentViewAsNorth}
          onToggleMode={() => { setMode(mode === 'view' ? 'edit' : 'view'); setMovingHotspotId(null); }}
          onToggleLanguage={() => setLanguage(l => l === 'zh' ? 'en' : 'zh')}
          onLinkHotspot={handleLinkHotspot}
          pendingHotspotId={pendingHotspotId}
          setPendingHotspotId={setPendingHotspotId}
          onExportData={handleExportData}
          onImportData={handleImportData}
          onAutoAlignNorth={handleAutoAlignNorth}
          onAddLayer={addLayer}
          onDeleteLayer={deleteLayer}
          onRenameLayer={renameLayer}
          onSwitchLayer={(sid, vid) => { switchLayer(sid, vid); setIsTransitioning(true); setTimeout(() => setIsTransitioning(false), 300); }}
          onSaveSystem={saveSystem}
          saveStatus={saveStatus}
          importProgress={importProgress}
          visitorId={visitorId}
          isSystemInitialized={isSystemInitialized} // Passed to UI
      />
    </div>
  );
};

export default App;