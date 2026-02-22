import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Scene, Language } from '../types';
import { TRANSLATIONS, VOID_SCENE_ID, AUTH_TOKEN_KEY } from '../constants';
import { 
  Upload, ChevronRight, X, Activity, LayoutGrid, Home, Lock, Unlock, Download, ChevronLeft, Trash2, Cpu, Database, Radio, RefreshCcw, Plus, Save, Map, Shield, Key, WifiOff, User, Loader2, HardDrive, Target, Link, FileDigit, MoreHorizontal, Compass, Layers, Fingerprint, Scan, AlertTriangle
} from 'lucide-react';
import { SceneDetailPanel, AUI, AUIFrame } from './AUI'; 
import { CompassBar } from './CompassBar';
import { MiniMap } from './MiniMap';
import { SaveStatus } from '../hooks/useSceneManager';

// --- Helper: Lazy Image Component ---
const LazyImage: React.FC<{ src: string; srcSet?: string; className?: string }> = ({ src, srcSet, className }) => {
    const [isVisible, setIsVisible] = useState(false);
    const imgRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            });
        }, { rootMargin: '50px' });

        if (imgRef.current) {
            observer.observe(imgRef.current);
        }

        return () => observer.disconnect();
    }, []);

    return (
        <img 
            ref={imgRef}
            src={isVisible ? src : undefined} 
            srcSet={isVisible ? srcSet : undefined}
            className={`${className} ${isVisible ? 'opacity-100' : 'opacity-0'} transition-opacity duration-500`}
            loading="lazy"
        />
    );
};

// --- Component: Scene Data Unit (The Card) ---
const SceneDataUnit: React.FC<{
    scene: Scene;
    isHome: boolean;
    onAction: (action: string, id: string, payload?: any) => void;
    t: any;
}> = ({ scene, isHome, onAction, t }) => {
    // Construct responsive sources
    const thumbSrc = scene.thumbnails ? scene.thumbnails.thumb1x : (scene.thumbnailData || scene.imageData);
    const srcSet = scene.thumbnails ? `${scene.thumbnails.thumb1x} 1x, ${scene.thumbnails.thumb2x} 2x` : undefined;

    return (
        <AUIFrame className="h-full group flex flex-col overflow-hidden bg-[#0a0a0a] hover:bg-[#111] transition-colors border-white/5 hover:border-lime/50">
            {/* Header Status Strip */}
            <div className="h-6 flex items-center justify-between px-2 bg-white/[0.02] border-b border-white/5">
                <div className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${isHome ? 'bg-lime shadow-[0_0_5px_var(--color-lime)]' : 'bg-white/20'}`}></div>
                    <span className="text-[9px] font-mono text-white/40 tracking-widest">{scene.id.slice(0, 4).toUpperCase()}</span>
                </div>
                {scene.marked && <span className="text-[8px] bg-amber-500/20 text-amber-500 px-1 rounded-sm border border-amber-500/30">KEY</span>}
            </div>

            {/* Visual Core (Image) */}
            <div className="relative flex-1 overflow-hidden group/image">
                {/* Image */}
                <LazyImage 
                    src={thumbSrc} 
                    srcSet={srcSet}
                    className="w-full h-full object-cover opacity-60 grayscale-[0.3] group-hover/image:grayscale-0 group-hover/image:opacity-100 group-hover/image:scale-105 transition-all duration-700" 
                />
                
                {/* Hover Overlay - No raster */}
                <div className="absolute inset-0 bg-lime/5 opacity-0 group-hover/image:opacity-100 transition-opacity pointer-events-none mix-blend-overlay"></div>

                {/* Hover Actions HUD */}
                <div className="absolute inset-0 bg-black/80 backdrop-blur-sm opacity-0 group-hover/image:opacity-100 transition-all duration-300 flex flex-col items-center justify-center gap-3">
                    <div className="flex items-center gap-2 transform translate-y-4 group-hover/image:translate-y-0 transition-transform duration-300 delay-75">
                         <button 
                            onClick={() => onAction('replace', scene.id)} 
                            className="w-8 h-8 flex items-center justify-center rounded-sm border border-white/20 text-white hover:border-lime hover:text-lime hover:bg-lime/10 transition-all"
                            title={t.importButton}
                        >
                            <RefreshCcw size={14} />
                        </button>
                        <button 
                            onClick={() => onAction('setHome', scene.id)} 
                            className={`w-8 h-8 flex items-center justify-center rounded-sm border transition-all ${isHome ? 'border-lime text-lime bg-lime/10 cursor-default' : 'border-white/20 text-white hover:border-lime hover:text-lime hover:bg-lime/10'}`}
                            title={t.setHomeAction}
                        >
                            <Home size={14} />
                        </button>
                        <button 
                            onClick={() => onAction('delete', scene.id)} 
                            className="w-8 h-8 flex items-center justify-center rounded-sm border border-red-500/30 text-red-500 hover:bg-red-500 hover:text-black hover:border-red-500 transition-all"
                            title={t.deleteTag}
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                    <span className="text-[9px] font-mono text-lime tracking-widest uppercase transform translate-y-4 group-hover/image:translate-y-0 transition-transform duration-300 delay-100">
                        {t.systemOps}
                    </span>
                </div>
            </div>

            {/* Data Footer */}
            <div className="p-2 border-t border-white/5 bg-[#080808] flex flex-col gap-1.5 relative">
                {/* Input Name */}
                <input 
                    value={scene.name} 
                    onChange={(e) => onAction('rename', scene.id, e.target.value)} 
                    className="w-full bg-transparent border-none focus:outline-none text-xs font-bold text-white/80 focus:text-lime placeholder-white/20 font-mono tracking-wide"
                    placeholder="UNTITLED_UNIT"
                />

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-2 text-[9px] font-mono text-white/40">
                    <div className="flex items-center gap-1.5">
                        <Target size={10} />
                        <span>{scene.hotspots.length} NODES</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <Compass size={10} />
                        <span>{scene.northOffset}°</span>
                    </div>
                </div>
                
                {/* Node Density Visualization Bar */}
                <div className="w-full h-1 flex gap-[1px] mt-1 opacity-50">
                    {Array.from({ length: 12 }).map((_, i) => (
                        <div 
                            key={i} 
                            className={`flex-1 rounded-[1px] ${i < scene.hotspots.length ? 'bg-lime' : 'bg-white/10'}`}
                        ></div>
                    ))}
                </div>
                
                {/* Corner Decoration */}
                <div className="absolute bottom-0 right-0 w-2 h-2 border-r border-b border-white/10 group-hover:border-lime/50 transition-colors"></div>
            </div>
        </AUIFrame>
    );
};

// --- Helper: Virtual Grid for Efficient Rendering ---
const VirtualSceneGrid: React.FC<{ 
    scenes: Scene[]; 
    homeSceneId: string | null; 
    onAction: (action: string, id: string, payload?: any) => void;
    t: any;
}> = ({ scenes, homeSceneId, onAction, t }) => {
    // FILTER: Hide Void Scene from Grid
    const visibleScenes = useMemo(() => scenes.filter(s => s.id !== VOID_SCENE_ID), [scenes]);

    const containerRef = useRef<HTMLDivElement>(null);
    const [scrollTop, setScrollTop] = useState(0);
    const [containerWidth, setContainerWidth] = useState(0);

    const GAP = 16;
    const CARD_HEIGHT = 240; 
    
    const columns = useMemo(() => {
        if (containerWidth < 640) return 2;
        if (containerWidth < 1024) return 3;
        if (containerWidth < 1400) return 4;
        return 5;
    }, [containerWidth]);

    const totalRows = Math.ceil(visibleScenes.length / columns);
    const totalHeight = totalRows * CARD_HEIGHT;

    useEffect(() => {
        if (!containerRef.current) return;
        const observer = new ResizeObserver(entries => {
            for (let entry of entries) setContainerWidth(entry.contentRect.width);
        });
        observer.observe(containerRef.current);
        setContainerWidth(containerRef.current.clientWidth);

        const handleScroll = () => { if (containerRef.current) setScrollTop(containerRef.current.scrollTop); };
        const el = containerRef.current;
        el.addEventListener('scroll', handleScroll);
        return () => { el.removeEventListener('scroll', handleScroll); observer.disconnect(); };
    }, []);

    const buffer = 2;
    const visibleRows = Math.ceil((containerRef.current?.clientHeight || 600) / CARD_HEIGHT);
    const startRow = Math.floor(scrollTop / CARD_HEIGHT);
    const endRow = startRow + visibleRows + buffer;
    
    const startIndex = startRow * columns;
    const endIndex = Math.min(visibleScenes.length, endRow * columns);

    const visibleItems = [];
    for (let i = startIndex; i < endIndex; i++) {
        if (i >= 0 && i < visibleScenes.length) {
            visibleItems.push({ index: i, data: visibleScenes[i] });
        }
    }

    if (visibleScenes.length === 0) {
        return <div className="w-full h-full flex items-center justify-center text-white/30 font-mono">{t.noScenesAvailable}</div>;
    }

    return (
        <div ref={containerRef} className="w-full h-full overflow-y-auto custom-scrollbar relative pr-1">
             <div style={{ height: `${totalHeight}px`, width: '100%' }} className="relative">
                 {visibleItems.map(({ index, data: scene }) => {
                     const row = Math.floor(index / columns);
                     const col = index % columns;
                     const top = row * CARD_HEIGHT;
                     const leftPercent = (col / columns) * 100;
                     const widthPercent = 100 / columns;
                     
                     const style: React.CSSProperties = {
                         position: 'absolute',
                         top: `${top}px`,
                         left: `${leftPercent}%`,
                         width: `${widthPercent}%`,
                         height: `${CARD_HEIGHT - GAP}px`,
                         paddingRight: `${GAP}px`,
                         paddingBottom: `${GAP}px`
                     };

                     return (
                         <div key={scene.id} style={style}>
                            <SceneDataUnit 
                                scene={scene} 
                                isHome={homeSceneId === scene.id} 
                                onAction={onAction} 
                                t={t} 
                            />
                         </div>
                     );
                 })}
             </div>
        </div>
    );
};

// Reusing DataHeader from previous file context
const DataHeader: React.FC<{ title: string, subtitle?: string, active?: boolean, children?: React.ReactNode }> = ({ title, subtitle, active, children }) => (
    <div className={`flex flex-col mb-4 ${active ? 'opacity-100' : 'opacity-70'}`}>
        <div className="flex items-center gap-2">
            <div className={`px-2 py-1 text-xs font-bold tracking-widest uppercase border-l-2 ${active ? 'bg-lime text-black border-lime' : 'border-lime text-lime'}`}>
                {title}
            </div>
            {children}
        </div>
        {subtitle && <div className="text-[9px] text-white/60 uppercase tracking-widest mt-1 pl-2">{subtitle}</div>}
    </div>
);

interface UIOverlayProps {
  scenes: Scene[];
  activeSceneId: string | null;
  homeSceneId: string | null;
  mode: 'view' | 'edit';
  language: Language;
  isSidebarOpen: boolean; 
  movingHotspotId: string | null;
  isTransitioning: boolean;
  currentHeading: number;
  userLocation: { lat: number, lng: number } | null;
  onToggleSidebar: () => void;
  onSceneSelect: (id: string) => void;
  onAddScene: (files: FileList) => void;
  onReplaceSceneImage: (id: string, file: File) => void;
  onDeleteScene: (id: string) => void;
  onRenameScene: (id: string, name: string) => void;
  onToggleSceneMark: (id: string) => void;
  onSetHomeScene: (id: string) => void;
  onUpdateSceneRotation: (id: string, degrees: number) => void;
  onSetCurrentViewAsNorth: () => void;
  onToggleMode: () => void;
  onToggleLanguage: () => void;
  onLinkHotspot: (hotspotId: string, targetId: string) => void;
  pendingHotspotId: string | null;
  setPendingHotspotId: (id: string | null) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  onAutoAlignNorth: () => void;
  onAddLayer: (sceneId: string, files: FileList) => void;
  onDeleteLayer: (sceneId: string, variantId: string) => void;
  onRenameLayer: (sceneId: string, variantId: string, newName: string) => void;
  onSwitchLayer: (sceneId: string, variantId: string) => void;
  onSaveSystem: () => void;
  saveStatus: SaveStatus;
  importProgress?: {current: number, total: number} | null;
  visitorId?: string | null;
  isSystemInitialized?: boolean;
}

const UIOverlay: React.FC<UIOverlayProps> = (props) => {
  const {
    scenes, activeSceneId, homeSceneId, mode, language, isSidebarOpen, movingHotspotId, isTransitioning, currentHeading, userLocation,
    onToggleSidebar, onSceneSelect, onAddScene, onReplaceSceneImage, onDeleteScene, onRenameScene, onSetHomeScene, onUpdateSceneRotation,
    onSetCurrentViewAsNorth, onToggleMode, onToggleLanguage, onLinkHotspot, pendingHotspotId, setPendingHotspotId, onExportData, onImportData,
    onAutoAlignNorth, onAddLayer, onDeleteLayer, onRenameLayer, onSwitchLayer, onSaveSystem, saveStatus, visitorId,
    isSystemInitialized
  } = props;

  const activeScene = scenes.find(s => s.id === activeSceneId);
  const isVoidState = activeSceneId === VOID_SCENE_ID;
  const t = TRANSLATIONS[language];
  const [showManager, setShowManager] = useState(false);
  const [isInfoPanelExpanded, setIsInfoPanelExpanded] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isMapHovered, setIsMapHovered] = useState(false);
  const [previewSceneId, setPreviewSceneId] = useState<string | null>(null);
  
  // Lifted state from MiniMap
  const [is3DMode, setIs3DMode] = useState(false);

  // Authentication State
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [inputUser, setInputUser] = useState('');
  const [inputPass, setInputPass] = useState('');
  const [authError, setAuthError] = useState(false);
  const [authMsg, setAuthMsg] = useState<string>('');

  // FORCE OPEN AUTH IF SYSTEM NOT INITIALIZED
  useEffect(() => {
    if (isSystemInitialized === false) {
        setIsAuthOpen(true);
        setInputUser('admin'); // Suggest admin
    }
  }, [isSystemInitialized]);

  // Filter scenes for MiniMap to hide VOID_SCENE
  const realScenes = useMemo(() => scenes.filter(s => s.id !== VOID_SCENE_ID), [scenes]);

  const previewScene = scenes.find(s => s.id === previewSceneId);
  
  // Input refs
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [targetReplaceId, setTargetReplaceId] = useState<string | null>(null);
  const layerInputRef = useRef<HTMLInputElement>(null);

  const handleTriggerReplace = (id: string) => { setTargetReplaceId(id); replaceInputRef.current?.click(); };
  const handleTriggerAddLayer = () => { layerInputRef.current?.click(); };
  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0] && targetReplaceId) onReplaceSceneImage(targetReplaceId, e.target.files[0]); setTargetReplaceId(null); replaceInputRef.current!.value = ''; };
  const handleLayerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files && e.target.files.length > 0 && activeSceneId) onAddLayer(activeSceneId, e.target.files); layerInputRef.current!.value = ''; };

  // Grid Action Handler
  const handleGridAction = (action: string, id: string, payload?: any) => {
      if (action === 'rename') onRenameScene(id, payload);
      if (action === 'delete') onDeleteScene(id);
      if (action === 'setHome') onSetHomeScene(id);
      if (action === 'replace') handleTriggerReplace(id);
  };

  useEffect(() => {
    if (pendingHotspotId) {
      const candidates = realScenes.filter(s => s.id !== activeSceneId);
      if (candidates.length > 0) setPreviewSceneId(candidates[0].id);
    }
  }, [pendingHotspotId, activeSceneId, realScenes]);

  const canAutoAlign = activeScene?.hotspots.some(h => scenes.find(s => s.id === h.targetSceneId)?.location) && !!activeScene.location;

  const styleInjection = (
      <style>{`
        .tech-clip-path { clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px); }
        .anim-scan { animation: scanline 2s linear infinite; }
        @keyframes scanline { 0% { transform: translateY(-100%); } 100% { transform: translateY(100%); } }
      `}</style>
  );

  const getSaveStatusColor = () => {
      switch(saveStatus) {
          case 'saving': return 'text-amber-400';
          case 'saved': return 'text-lime';
          case 'error': return 'text-red-500';
          case 'offline': return 'text-red-500';
          default: return 'text-white/50';
      }
  };

  const getSaveIcon = () => {
      if (saveStatus === 'saving') return <RefreshCcw size={12} className="animate-spin" />;
      if (saveStatus === 'error') return <X size={12} />;
      if (saveStatus === 'offline') return <WifiOff size={12} />;
      return <Save size={12} />;
  };

  // Auth Handler
  const handleModeToggleClick = () => {
      if (mode === 'edit') {
          // If currently editing, just lock it
          onToggleMode();
      } else {
          // If view mode, require auth
          setIsAuthOpen(true);
          setInputUser('');
          setInputPass('');
          setAuthError(false);
          setAuthMsg('');
      }
  };

  const isSetupMode = isSystemInitialized === false;

  const submitAuth = async (e?: React.FormEvent) => {
      e?.preventDefault();
      setAuthError(false);
      setAuthMsg('');
      
      const endpoint = isSetupMode ? '/api/setup' : '/api/login';

      try {
          const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: inputUser || 'admin', password: inputPass }) 
          });
          
          const data = await res.json();
          
          if (res.ok) {
              if (data.success && data.token) {
                  // SECURITY: Store token
                  localStorage.setItem(AUTH_TOKEN_KEY, data.token);
                  onToggleMode(); // Enter Edit Mode
                  setIsAuthOpen(false);
                  setInputUser('');
                  setInputPass('');
                  // If setup was just done, reloading page might be good to refresh state, 
                  // but React state update should handle it if hook fetches again.
                  // For now, assume setup success grants token and we proceed.
                  if (isSetupMode) {
                     window.location.reload(); // Hard refresh to clear initialization state cleanly
                  }
                  return;
              }
          } else {
             setAuthError(true);
             setAuthMsg(data.error || 'Access Denied');
          }
      } catch (err) { 
          console.error("Auth error:", err); 
          setAuthError(true);
          setAuthMsg('Connection Error');
      }
      
      setInputPass('');
  };

  return (
    <>
      {styleInjection}
      <div className={`luminous-overlay ${isTransitioning ? 'active' : ''}`}></div>
      
      {!isVoidState && (
         <CompassBar heading={currentHeading} offset={activeScene?.northOffset || 0} hotspots={activeScene?.hotspots || []} />
      )}

      <input type="file" accept="image/*" ref={replaceInputRef} onChange={handleReplaceFileChange} className="hidden" />
      <input type="file" accept="image/*" multiple ref={layerInputRef} onChange={handleLayerFileChange} className="hidden" />

      {/* MiniMap: Enabled in Void State so map is visible even if empty */}
      <MiniMap 
        scenes={realScenes} activeSceneId={activeSceneId} homeSceneId={homeSceneId} userLocation={userLocation} currentHeading={currentHeading}
        onSceneSelect={onSceneSelect} isSidebarOpen={isSidebarOpen} t={t}
        setHoveredNodeId={setHoveredNodeId} hoveredNodeId={hoveredNodeId} setIsMapHovered={setIsMapHovered} isMapHovered={isMapHovered}
        is3DMode={is3DMode} // Pass down state
      />

      {/* MOVED TO TOP LEFT: Main Toolbar & 3D Toggle */}
      <div className="absolute top-6 left-6 pointer-events-none z-[95] flex flex-col gap-4 items-start">
          <AUIFrame className="pointer-events-auto flex items-center p-1.5 gap-2">
             {/* VISUAL CONTROLS GROUP: Only active if scene exists */}
             {!isVoidState && (
                <>
                    <button onClick={onToggleSidebar} className={`p-2 transition-all rounded-sm ${isSidebarOpen ? 'text-lime bg-lime/10 shadow-[0_0_10px_rgba(204,255,0,0.2)]' : 'text-white/50 hover:text-white hover:bg-white/5'}`} title={t.toggleHud}>
                        <Map size={16} />
                    </button>
                    
                    <button 
                        onClick={() => setIs3DMode(!is3DMode)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm transition-all text-[10px] font-mono font-bold uppercase tracking-wider ${is3DMode ? 'bg-lime text-black shadow-[0_0_15px_var(--color-lime)]' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}`}
                    >
                        <Layers size={12} /> {is3DMode ? '3D' : '2D'}
                    </button>
                    
                    <div className="w-[1px] h-5 bg-white/10"></div>
                </>
             )}
             
             {/* MODE CONTROL GROUP */}
             <button onClick={handleModeToggleClick} className={`flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold tracking-wider transition-all rounded-sm border ${mode === 'edit' ? 'border-lime bg-lime text-black shadow-[0_0_10px_var(--color-lime)]' : 'border-transparent text-white/70 hover:text-lime hover:bg-white/5 hover:border-white/10'}`}>
                 {mode === 'edit' ? <Unlock size={12} /> : <Lock size={12} />}
                 <span className="hidden md:inline font-mono uppercase">{mode === 'edit' ? t.editMode : t.viewMode}</span>
             </button>
             
             <div className="w-[1px] h-5 bg-white/10"></div>
             
             {/* SYSTEM CONTROLS GROUP */}
             <button 
                onClick={onSaveSystem} 
                disabled={saveStatus === 'saving' || saveStatus === 'offline'}
                className={`flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold tracking-wider transition-all rounded-sm border border-transparent hover:border-white/10 ${getSaveStatusColor()}`}
                title={saveStatus === 'offline' ? "System Offline: Auto-save Disabled" : "Sync System Data"}
             >
                 {getSaveIcon()}
                 <span className="hidden md:inline font-mono uppercase">{saveStatus === 'idle' ? 'SYNC' : saveStatus.toUpperCase()}</span>
             </button>
             
             <div className="w-[1px] h-5 bg-white/10"></div>
             
             <button onClick={onToggleLanguage} className="w-8 h-8 flex items-center justify-center text-[10px] font-mono font-bold text-white/50 hover:text-lime hover:bg-white/5 rounded-sm transition-all border border-transparent hover:border-lime/30">
                 {language === 'zh' ? 'CN' : 'EN'}
             </button>
          </AUIFrame>
      </div>

      {/* Right Side Tools (Edit Mode only) - Kept on right side but adjusted position if needed */}
      {mode === 'edit' && (
          <div className="absolute top-6 right-6 pointer-events-none z-[95] flex flex-col gap-2 anim-fade-in items-end">
              {/* Data Manager Button: Enabled in Void State */}
              <AUIFrame className="p-0 pointer-events-auto">
                  <button onClick={() => setShowManager(true)} className="w-10 h-10 flex items-center justify-center text-white/70 hover:text-lime hover:bg-white/5 transition-all" title={t.batchEdit}>
                      <LayoutGrid size={18} />
                  </button>
              </AUIFrame>

              <AUIFrame className="p-0 pointer-events-auto">
                  <label className="w-10 h-10 flex items-center justify-center cursor-pointer text-white/70 hover:text-lime hover:bg-white/5 transition-all" title={t.uploadData}>
                      <Upload size={18} />
                      <input type="file" accept="image/*" multiple onChange={(e) => e.target.files && onAddScene(e.target.files)} className="hidden" />
                  </label>
              </AUIFrame>
          </div>
      )}

      {/* Void State Message */}
      {isVoidState && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none text-center">
              <div className="text-white/20 font-rajdhani font-bold text-2xl tracking-[0.3em] animate-pulse mb-2">SYSTEM STANDBY</div>
              <div className="text-white/10 font-mono text-xs uppercase tracking-widest">Awaiting Data Input</div>
          </div>
      )}

      {/* Info Panel - Only show if NOT void */}
      {!isVoidState && (
          <div className="absolute bottom-6 right-6 pointer-events-none z-[96] flex flex-col items-end gap-2 anim-fade-in delay-300">
              {!isInfoPanelExpanded && activeScene && (
                  <div onClick={() => setIsInfoPanelExpanded(true)} className="pointer-events-auto cursor-pointer group flex flex-col items-end justify-center gap-0.5 p-4 pr-4 transition-all duration-300">
                       <div className="flex flex-col items-end transition-all duration-300 group-hover:-translate-x-2">
                           {/* 1. GPS Coordinates */}
                           <span className="text-[11px] font-mono font-bold text-white/40 group-hover:text-white transition-colors tracking-widest drop-shadow-sm">
                               {activeScene.location ? `${activeScene.location.lat.toFixed(5)}, ${activeScene.location.lng.toFixed(5)}` : `NO GPS`}
                           </span>
                           
                           {/* 2. Capture Time (Restored) */}
                           <span className="text-[9px] font-mono text-white/20 group-hover:text-white/60 transition-colors tracking-widest uppercase">
                               {activeScene.captureTime ? new Date(activeScene.captureTime).toLocaleString() : 'N/A'}
                           </span>

                           {/* 3. Visitor ID (Moved to 3rd, Raw, no label, Cryptic style) */}
                           <span className="text-[9px] font-mono text-lime/40 group-hover:text-lime/80 transition-colors tracking-[0.2em] uppercase">
                               {visitorId || '---'}
                           </span>
                       </div>
                       
                       {/* Expanded vertical bar on hover to match increased height */}
                       <div className="absolute right-0 top-1/2 -translate-y-1/2 h-6 w-[1px] bg-white/10 group-hover:bg-white/50 group-hover:h-12 transition-all duration-300"></div>
                  </div>
              )}

              {isInfoPanelExpanded && activeScene && (
                 <SceneDetailPanel 
                     scene={activeScene} mode={mode} language={language} t={t}
                     visitorId={visitorId} 
                     onClose={() => setIsInfoPanelExpanded(false)}
                     onRename={(val) => onRenameScene(activeScene.id, val)} onDelete={() => onDeleteScene(activeScene.id)} onReplace={() => handleTriggerReplace(activeScene.id)}
                     currentHeading={currentHeading} userLocation={userLocation} mapPos={undefined} fallbackCoords={{x:0,y:0}}
                     onSetNorth={onSetCurrentViewAsNorth} onUpdateRotation={(deg) => onUpdateSceneRotation(activeScene.id, deg)}
                     onAutoAlign={onAutoAlignNorth} canAutoAlign={!!canAutoAlign} gpsStatus={userLocation ? 'locked' : 'searching'}
                     onAddLayer={handleTriggerAddLayer} 
                     onSwitchLayer={(vid) => onSwitchLayer(activeScene.id, vid)}
                     onDeleteLayer={(vid) => onDeleteLayer(activeScene.id, vid)}
                     onRenameLayer={(vid, val) => onRenameLayer(activeScene.id, vid, val)}
                 />
              )}
          </div>
      )}

      {movingHotspotId && !isVoidState && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none anim-fade-in z-50 mt-16">
          <div className="tech-box-active px-4 py-2 text-xs font-mono flex items-center gap-2"><Activity size={14} className="animate-pulse"/> {t.movingHotspot}</div>
        </div>
      )}

      {/* --- SCENE MANAGER MODAL --- */}
      {/* Enabled in Void State so user can manage/import scenes */}
      {showManager && mode === 'edit' && (
         <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-8 anim-fade-in">
            <AUI
                title={t.sceneManager}
                icon={<Database size={20} />}
                label={t.systemCore}
                onClose={() => setShowManager(false)}
                className="w-full h-full max-w-7xl max-h-[90vh] shadow-[0_0_50px_rgba(0,0,0,0.8)]"
                bodyClassName="p-6 overflow-hidden flex flex-col bg-gradient-to-br from-[#0a0a0a] to-[#050505]"
                subtitle={
                    <div className="w-full flex flex-col md:flex-row items-center justify-between gap-6 pt-2">
                        {/* High-Tech Dashboard Header */}
                        <div className="flex gap-8">
                            <div className="flex flex-col">
                                <span className="text-[9px] text-lime/50 font-mono mb-1 uppercase tracking-widest flex items-center gap-2"><FileDigit size={10}/> {t.indexSize}</span>
                                <div className="text-2xl font-rajdhani font-bold text-white flex items-baseline gap-1">
                                    {realScenes.length} <span className="text-[10px] text-white/20 font-normal">UNITS</span>
                                </div>
                            </div>
                            
                            {props.importProgress && (
                                <div className="flex items-center gap-2">
                                     <div className="w-24 h-0.5 bg-white/10 rounded-full overflow-hidden">
                                         <div className="h-full bg-lime transition-all duration-300" style={{ width: `${(props.importProgress.current / props.importProgress.total) * 100}%` }}></div>
                                     </div>
                                </div>
                            )}
                        </div>

                        {/* Action Modules */}
                        <div className="flex items-center gap-4">
                            <button 
                                onClick={onExportData} 
                                className="group relative overflow-hidden bg-black/40 border border-white/10 hover:border-lime/50 px-5 py-2 transition-all"
                            >
                                <div className="flex items-center gap-2 text-xs font-mono font-bold text-white/70 group-hover:text-white uppercase tracking-wider z-10 relative">
                                    <Download size={14} /> {t.exportData}
                                </div>
                                <div className="absolute inset-0 bg-lime/5 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                            </button>

                            <label className="group relative overflow-hidden bg-black/40 border border-white/10 hover:border-lime/50 px-5 py-2 transition-all cursor-pointer">
                                <div className="flex items-center gap-2 text-xs font-mono font-bold text-white/70 group-hover:text-white uppercase tracking-wider z-10 relative">
                                    <Upload size={14} /> {t.importData}
                                </div>
                                <div className="absolute inset-0 bg-lime/5 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                                <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && onImportData(e.target.files[0])} className="hidden" />
                            </label>
                        </div>
                    </div>
                }
            >
                <div className="flex-1 min-h-0 relative border border-white/5 bg-black/20">
                    <VirtualSceneGrid 
                        scenes={scenes}
                        homeSceneId={homeSceneId}
                        onAction={handleGridAction}
                        t={t}
                    />
                </div>
            </AUI>
         </div>
      )}
      
      {/* Auth Modal */}
      {isAuthOpen && (
          <div className="fixed inset-0 z-[110] bg-black/95 backdrop-blur-md flex items-center justify-center anim-fade-in p-4">
              <AUIFrame className={`w-full max-w-sm p-8 flex flex-col gap-6 items-center ${isSetupMode ? 'border-amber-500 shadow-[0_0_30px_rgba(245,158,11,0.2)]' : ''}`}>
                  <div className="flex flex-col items-center gap-2">
                      <div className={`w-12 h-12 rounded-full border flex items-center justify-center shadow-[0_0_15px_currentColor] ${isSetupMode ? 'border-amber-500 text-amber-500 bg-amber-500/10' : 'border-lime text-lime bg-lime/10'}`}>
                          {isSetupMode ? <AlertTriangle size={24} /> : <Shield size={24} />}
                      </div>
                      <h2 className={`text-xl font-bold font-rajdhani tracking-widest uppercase ${isSetupMode ? 'text-amber-500 animate-pulse' : 'text-white'}`}>
                          {isSetupMode ? "SYSTEM INITIALIZATION" : "IDENTITY VERIFICATION"}
                      </h2>
                      {isSetupMode && <div className="text-[10px] text-amber-500/80 font-mono text-center max-w-[200px]">CRITICAL: Root access required for system activation.</div>}
                  </div>
                  <form onSubmit={submitAuth} className="w-full flex flex-col gap-4">
                      <div className="relative">
                          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"><User size={14} /></div>
                          <input 
                              type="text" autoFocus value={inputUser} onChange={(e) => { setInputUser(e.target.value); setAuthError(false); }}
                              placeholder="USERNAME" className={`w-full bg-black/50 border border-white/10 focus:outline-none text-white font-mono text-center py-3 pl-8 pr-4 tracking-[0.2em] transition-all rounded-sm ${isSetupMode ? 'focus:border-amber-500' : 'focus:border-lime'}`}
                          />
                      </div>
                      <div className="relative">
                          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40"><Key size={14} /></div>
                          <input 
                              type="password" value={inputPass} onChange={(e) => { setInputPass(e.target.value); setAuthError(false); }}
                              placeholder={isSetupMode ? "CREATE PASSWORD" : t.accessCode} className={`w-full bg-black/50 border border-white/10 focus:outline-none text-white font-mono text-center py-3 pl-8 pr-4 tracking-[0.3em] transition-all rounded-sm ${isSetupMode ? 'focus:border-amber-500' : 'focus:border-lime'}`}
                          />
                      </div>
                      {(authError || authMsg) && (
                         <div className={`text-[10px] font-mono text-center uppercase tracking-wider animate-pulse ${authError ? 'text-red-500' : 'text-white/60'}`}>
                             {authMsg || t.accessDenied}
                         </div>
                      )}
                      <div className="flex gap-2 mt-2">
                          {!isSetupMode && <button type="button" onClick={() => setIsAuthOpen(false)} className="flex-1 py-2 text-xs font-mono border border-white/10 text-white/50 hover:bg-white/5 hover:text-white transition-all uppercase">{t.cancel}</button>}
                          <button type="submit" className={`flex-1 py-2 text-xs font-mono text-black font-bold transition-all uppercase shadow-[0_0_10px_currentColor] ${isSetupMode ? 'bg-amber-500 hover:bg-amber-400 text-black w-full' : 'bg-lime hover:bg-[#b3ff00]'}`}>
                              {isSetupMode ? "INITIALIZE CORE" : t.authorize}
                          </button>
                      </div>
                  </form>
              </AUIFrame>
          </div>
      )}

      {/* Linking Modal */}
      {pendingHotspotId && !isVoidState && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-md z-[98] flex items-center justify-center anim-fade-in p-4">
             <AUI 
                title={t.linkEstablishment}
                icon={<Cpu size={16}/>}
                onClose={() => setPendingHotspotId(null)}
                className="w-full max-w-5xl h-[600px]"
                bodyClassName="h-full p-0 flex flex-col md:flex-row overflow-hidden"
             >
                 <div className="w-full md:w-1/3 border-r border-white/10 flex flex-col bg-black/40">
                      <div className="p-3 text-[9px] text-white/50 font-mono uppercase border-b border-white/10 bg-white/5">{t.targetSelection}</div>
                      <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                         {realScenes.filter(s => s.id !== activeSceneId).map(scene => (
                             <button key={scene.id} onMouseEnter={() => setPreviewSceneId(scene.id)} onClick={() => onLinkHotspot(pendingHotspotId, scene.id)} className={`w-full text-left p-2 border text-xs font-mono transition-all flex justify-between items-center ${previewSceneId === scene.id ? 'bg-lime text-black border-lime font-bold' : 'border-transparent text-white/60 hover:text-lime hover:border-lime/50'}`}>
                             <span className="truncate">{scene.name}</span>{previewSceneId === scene.id && <ChevronRight size={12} />}
                             </button>
                         ))}
                      </div>
                 </div>
                 <div className="flex-1 bg-black/20 relative flex flex-col justify-center items-center overflow-hidden">
                     {previewScene ? (
                         <div className="w-full h-full relative group">
                             {(() => {
                                 const pThumb = previewScene.thumbnails ? previewScene.thumbnails.thumb1x : (previewScene.thumbnailData || previewScene.imageData);
                                 const pSrcSet = previewScene.thumbnails ? `${previewScene.thumbnails.thumb1x} 1x, ${previewScene.thumbnails.thumb2x} 2x` : undefined;
                                 return <img src={pThumb} srcSet={pSrcSet} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-all duration-500" />;
                             })()}
                             <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent"></div>
                             <div className="absolute bottom-6 left-6"><DataHeader title={previewScene.name} subtitle={`ID: ${previewScene.id}`} active={true} /></div>
                             <button onClick={() => onLinkHotspot(pendingHotspotId, previewScene.id)} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 fui-btn px-8 py-4 text-sm hover:bg-lime hover:text-black border-lime backdrop-blur-md">{t.confirmLink}</button>
                         </div>
                     ) : (
                          <div className="text-white/40 flex flex-col items-center gap-2"><Radio size={48} className="animate-pulse"/><span className="font-mono text-xs">{t.awaitingSelection}</span></div>
                     )}
                 </div>
             </AUI>
        </div>
      )}
    </>
  );
};

export default UIOverlay;