import React, { useState } from 'react';
import { Minimize2, MapPin, Layers, Plus, Clock, Navigation, Compass, RefreshCcw, Trash2, Edit2, Check, Fingerprint } from 'lucide-react';
import { Scene, Language } from '../types';

interface AUIProps {
  title: React.ReactNode; 
  icon?: React.ReactNode; 
  label?: string;         
  subtitle?: React.ReactNode; 
  onClose?: () => void;   
  className?: string;     
  bodyClassName?: string;
  children: React.ReactNode;
}

// --- Internal Visual Assets for AUICard ---
const CornerBracket: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={`absolute pointer-events-none ${className}`} width="10" height="10" viewBox="0 0 10 10" fill="none">
        <path d="M1 9V1H9" stroke="currentColor" strokeWidth="1.5"/>
    </svg>
);

const ChamferDeco: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={`absolute pointer-events-none ${className}`} width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M0 0L12 12" stroke="currentColor" strokeWidth="1" opacity="0.6"/>
        <path d="M4 0L12 8" stroke="currentColor" strokeWidth="1" opacity="0.3"/>
    </svg>
);

/**
 * AUICard: High-fidelity "Window-in-Window" component.
 * Uses a multi-layer approach: Glass base -> Scanline Texture -> Structural Border -> Glow effects.
 */
export const AUICard: React.FC<{ 
    className?: string; 
    active?: boolean; 
    children: React.ReactNode;
    onClick?: (e: React.MouseEvent) => void;
    onMouseEnter?: () => void;
    onMouseLeave?: () => void;
    noPadding?: boolean;
}> = ({ className = "", active, children, onClick, onMouseEnter, onMouseLeave, noPadding = false }) => {
    return (
        <div 
            className={`relative group transition-all duration-500 ${className}`}
            onClick={onClick}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
        >
            {/* 1. The Physical Shape (Glass Layer) */}
            <div 
                className={`absolute inset-0 backdrop-blur-xl transition-all duration-300
                    ${active ? 'bg-[#0a0a0a]/90 shadow-[0_0_20px_rgba(204,255,0,0.15)]' : 'bg-[#050505]/80 group-hover:bg-[#080808]/90'}
                `}
                style={{ 
                    clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%)',
                }}
            >
                {/* Internal Grid Texture (Subtle) */}
                <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[linear-gradient(90deg,white_1px,transparent_1px),linear-gradient(white_1px,transparent_1px)] bg-[size:20px_20px]"></div>
                
                {/* Active Glow Gradient */}
                <div className={`absolute inset-0 bg-gradient-to-br from-lime/5 via-transparent to-transparent transition-opacity duration-500 ${active ? 'opacity-100' : 'opacity-0'}`}></div>
            </div>

            {/* 2. Structural Frame (Constructed from lines to handle the clip-path visually) */}
            <div className="absolute inset-0 pointer-events-none">
                {/* Top Border */}
                <div className={`absolute top-0 left-0 w-full h-[1px] transition-colors duration-300 ${active ? 'bg-lime' : 'bg-white/20 group-hover:bg-white/40'}`}></div>
                {/* Top-Right Accent Block */}
                <div className={`absolute top-0 right-0 w-8 h-[2px] transition-colors duration-300 ${active ? 'bg-lime shadow-[0_0_5px_var(--color-lime)]' : 'bg-white/30'}`}></div>
                
                {/* Left Border */}
                <div className={`absolute top-0 left-0 w-[1px] h-full transition-colors duration-300 ${active ? 'bg-lime/50' : 'bg-white/10'}`}></div>
                
                {/* Right Border (Stops before cut) */}
                <div className={`absolute top-0 right-0 w-[1px] h-[calc(100%-12px)] transition-colors duration-300 ${active ? 'bg-lime/50' : 'bg-white/10'}`}></div>
                
                {/* Bottom Border (Stops before cut) */}
                <div className={`absolute bottom-0 left-0 w-[calc(100%-12px)] h-[1px] transition-colors duration-300 ${active ? 'bg-lime/50' : 'bg-white/10'}`}></div>
                
                {/* The Diagonal Cut Line (Chamfer) */}
                <div 
                    className={`absolute bottom-[5px] right-[-3px] w-[18px] h-[1px] origin-center -rotate-45 transition-colors duration-300 ${active ? 'bg-lime' : 'bg-white/30'}`}
                ></div>
            </div>

            {/* 3. Precision Decorations */}
            {/* Top Left Bracket */}
            <CornerBracket className={`top-[-1px] left-[-1px] transition-colors duration-300 ${active ? 'text-lime' : 'text-white/30'}`} />
            
            {/* Decorative Data Tick on Left */}
            <div className={`absolute left-0 top-4 w-[2px] h-3 transition-colors duration-300 ${active ? 'bg-lime' : 'bg-white/20'}`}></div>

            {/* Bottom Right Chamfer Detail */}
            <div className="absolute bottom-0 right-0 w-3 h-3 pointer-events-none">
                <ChamferDeco className={`bottom-[1px] right-[1px] ${active ? 'text-lime' : 'text-white/20'}`} />
            </div>

            {/* 4. Content Area */}
            <div className={`relative z-10 ${noPadding ? '' : 'p-2'}`}>
                {children}
            </div>
        </div>
    );
};

/**
 * AUIFrame: The standard panel container (Unchanged logic, just ensure export).
 */
export const AUIFrame: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = "", children }) => {
  return (
    <div className={`relative group transition-all duration-300 bg-[#050505]/90 backdrop-blur-md border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.5)] ${className}`}>
        {/* Tech Decorative Corners */}
        <div className="absolute -top-[1px] -left-[1px] w-2 h-2 border-l-2 border-t-2 border-lime opacity-100 shadow-[0_0_5px_var(--color-lime)] pointer-events-none"></div>
        <div className="absolute -top-[1px] -right-[1px] w-2 h-2 border-r-2 border-t-2 border-lime opacity-100 shadow-[0_0_5px_var(--color-lime)] pointer-events-none"></div>
        <div className="absolute -bottom-[1px] -left-[1px] w-2 h-2 border-l-2 border-b-2 border-lime opacity-100 shadow-[0_0_5px_var(--color-lime)] pointer-events-none"></div>
        <div className="absolute -bottom-[1px] -right-[1px] w-2 h-2 border-r-2 border-b-2 border-lime opacity-100 shadow-[0_0_5px_var(--color-lime)] pointer-events-none"></div>
        
        {/* Subtle Scanline Texture Overlay */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(255,255,255,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.1)_1px,transparent_1px)] bg-[size:20px_20px]"></div>

        {children}
    </div>
  );
};

/**
 * AUI (Advanced User Interface): A standardized panel with Header and Body.
 */
export const AUI: React.FC<AUIProps> = ({ title, icon, label, subtitle, onClose, className = "", bodyClassName = "", children }) => {
  return (
      <AUIFrame className={`pointer-events-auto flex flex-col anim-fade-in ${className}`}>
          {/* Top Active Line */}
          <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-lime to-transparent opacity-80 shadow-[0_0_8px_var(--color-lime)]"></div>
          
          {/* Header */}
          <div className="relative p-5 border-b border-white/10 bg-white/[0.02] shrink-0">
              <div className="flex justify-between items-start mb-1">
                  <div className="flex flex-col w-full pr-8 overflow-hidden"> 
                      {(label || icon) && (
                        <div className="flex items-center gap-2 mb-2">
                            {icon && <span className="text-lime drop-shadow-[0_0_5px_rgba(204,255,0,0.5)]">{icon}</span>}
                            {label && <span className="text-[10px] text-lime font-mono font-bold uppercase tracking-[0.2em]">{label}</span>}
                        </div>
                      )}
                      <div className="w-full text-white font-rajdhani font-bold text-xl leading-tight drop-shadow-md truncate">
                        {title}
                      </div>
                  </div>
                  {onClose && (
                    <button 
                        onClick={onClose} 
                        className="absolute top-4 right-4 p-1.5 text-white/40 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/20 transition-all rounded-sm"
                        aria-label="Close Panel"
                    >
                        <Minimize2 size={18} />
                    </button>
                  )}
              </div>
              {subtitle && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-mono text-zinc-400 border-t border-white/5 pt-2 mt-2">
                      {subtitle}
                  </div>
              )}
          </div>

          {/* Content Body */}
          <div className={`relative custom-scrollbar text-sm text-slate-300 ${bodyClassName || 'p-5 space-y-6 overflow-y-auto'}`}>
              {children}
          </div>
      </AUIFrame>
  );
};

interface SceneDetailPanelProps {
  scene: Scene;
  mode: 'view' | 'edit';
  language: Language;
  t: any;
  visitorId?: string | null; // NEW PROP
  onClose: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onReplace: () => void;
  currentHeading: number;
  userLocation: { lat: number, lng: number } | null;
  mapPos: any;
  fallbackCoords: { x: number, y: number };
  onSetNorth: () => void;
  onUpdateRotation: (deg: number) => void;
  onAutoAlign: () => void;
  canAutoAlign: boolean;
  gpsStatus: string;
  onAddLayer: () => void;
  onSwitchLayer: (variantId: string) => void;
  onDeleteLayer?: (variantId: string) => void;
  onRenameLayer: (variantId: string, name: string) => void;
}

export const SceneDetailPanel: React.FC<SceneDetailPanelProps> = ({
  scene, mode, language, t, visitorId, onClose, onRename, onDelete, onReplace, 
  currentHeading, userLocation, onSetNorth, onUpdateRotation, 
  onAutoAlign, canAutoAlign, gpsStatus, onAddLayer, onSwitchLayer, onDeleteLayer, onRenameLayer
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editLayerValue, setEditLayerValue] = useState("");
  
  const handleStartRenameLayer = (id: string, currentLabel: string) => {
      setEditingLayerId(id);
      setEditLayerValue(currentLabel);
  };

  const handleSaveRenameLayer = (id: string) => {
      if (editLayerValue.trim()) {
          onRenameLayer(id, editLayerValue);
      }
      setEditingLayerId(null);
  };

  return (
    <AUI 
        className="w-[340px]"
        bodyClassName="p-5 space-y-6 overflow-y-auto max-h-[60vh]"
        title={
             isEditingName && mode === 'edit' ? (
                <input 
                    autoFocus
                    className="bg-transparent border-b border-lime text-white focus:outline-none w-full font-bold"
                    value={scene.name}
                    onChange={(e) => onRename(e.target.value)}
                    onBlur={() => setIsEditingName(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setIsEditingName(false)}
                />
             ) : (
                <span onClick={() => mode === 'edit' && setIsEditingName(true)} className={mode === 'edit' ? "cursor-pointer hover:text-lime transition-colors" : ""}>
                    {scene.name}
                </span>
             )
        }
        icon={<MapPin size={16} />}
        label={t.sceneInfo}
        onClose={onClose}
        subtitle={
            // UPDATED SUBTITLE: Pure ID Code, no icons or labels
            <span className="text-lime/80 tracking-[0.3em] font-bold">
                {visitorId || 'ANONYMOUS'}
            </span>
        }
    >
        {/* GPS Data */}
        <div className="space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-white/50 uppercase tracking-wider border-b border-white/10 pb-1">
               <span>{t.locationCoords}</span>
               <span className={gpsStatus === 'locked' ? 'text-lime' : 'text-amber-500'}>{t.gpsLabel}: {gpsStatus.toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="bg-white/5 p-2 border-l-2 border-white/10">
                    <span className="text-white/40 block text-[9px]">{t.latLabel}</span>
                    <span className="text-lime">{scene.location?.lat.toFixed(6) || 'N/A'}</span>
                </div>
                <div className="bg-white/5 p-2 border-l-2 border-white/10">
                    <span className="text-white/40 block text-[9px]">{t.lngLabel}</span>
                    <span className="text-lime">{scene.location?.lng.toFixed(6) || 'N/A'}</span>
                </div>
                <div className="bg-white/5 p-2 border-l-2 border-white/10">
                    <span className="text-white/40 block text-[9px]">{t.altitude}</span>
                    <span className="text-white">{scene.location?.altitude ? `${scene.location.altitude.toFixed(1)}m` : '0m'}</span>
                </div>
                {userLocation && scene.location && (
                    <div className="bg-white/5 p-2 border-l-2 border-white/10">
                        <span className="text-white/40 block text-[9px]">{t.distLabel}</span>
                        <span className="text-white">
                           {/* Simple Haversine approx for display */}
                           {(() => {
                               const R = 6371e3;
                               const φ1 = userLocation.lat * Math.PI/180;
                               const φ2 = scene.location.lat * Math.PI/180;
                               const Δφ = (scene.location.lat - userLocation.lat) * Math.PI/180;
                               const Δλ = (scene.location.lng - userLocation.lng) * Math.PI/180;
                               const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2) * Math.sin(Δλ/2);
                               const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
                               const d = R * c;
                               return d > 1000 ? `${(d/1000).toFixed(2)}km` : `${Math.round(d)}m`;
                           })()}
                        </span>
                    </div>
                )}
            </div>
        </div>

        {/* Orientation Control */}
        {mode === 'edit' && (
             <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-white/50 uppercase tracking-wider border-b border-white/10 pb-1">
                   <span>{t.direction} & {t.calibration}</span>
                   <Compass size={12} />
                </div>
                
                <div className="flex items-center gap-3">
                     <div className="flex-1">
                         <div className="flex justify-between text-[9px] font-mono mb-1 text-white/60">
                             <span>{t.northOffsetLabel}</span>
                             <span className="text-lime">{scene.northOffset || 0}°</span>
                         </div>
                         <input 
                             type="range" 
                             min="0" max="360" 
                             value={scene.northOffset || 0} 
                             onChange={(e) => onUpdateRotation(parseInt(e.target.value))}
                             className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-lime"
                         />
                     </div>
                     <button onClick={onSetNorth} className="p-2 border border-white/20 text-white/60 hover:text-lime hover:border-lime transition-colors" title={t.setNorthTitle}>
                         <Navigation size={14} className="rotate-45" />
                     </button>
                </div>
                
                <button 
                    onClick={onAutoAlign}
                    disabled={!canAutoAlign}
                    className={`w-full py-1.5 text-[10px] font-mono border flex items-center justify-center gap-2 transition-all ${canAutoAlign ? 'border-lime/50 text-lime hover:bg-lime/10' : 'border-white/10 text-white/20 cursor-not-allowed'}`}
                >
                    <RefreshCcw size={10} className={canAutoAlign ? "" : "opacity-50"} />
                    {t.autoAlign} {t.autoAlignReq}
                </button>
             </div>
        )}

        {/* Layers / Variants */}
        <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-white/50 uppercase tracking-wider border-b border-white/10 pb-1">
               <span>{t.temporalLayers}</span>
               <Layers size={12} />
            </div>
            <div className="space-y-1">
                 {(() => {
                     const hasVariants = scene.variants && scene.variants.length > 0;
                     // If no variants, show current state as a single item
                     const list = hasVariants ? scene.variants! : [{
                         id: 'single-view',
                         label: scene.name,
                         imageData: scene.imageData,
                         captureTime: scene.captureTime
                     }];

                     return list.map((variant) => {
                         const isActive = scene.imageData === variant.imageData;
                         const isEditing = editingLayerId === variant.id;
                         
                         return (
                            <div key={variant.id} className={`w-full flex items-center gap-2 p-2 text-xs border-l-2 transition-all group/layer ${isActive ? 'border-lime bg-lime/5 text-white' : 'border-transparent text-white/50 hover:bg-white/5'}`}>
                                {isEditing ? (
                                    <div className="flex-1 min-w-0 flex items-center gap-1">
                                        <input 
                                            value={editLayerValue}
                                            onChange={(e) => setEditLayerValue(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSaveRenameLayer(variant.id)}
                                            autoFocus
                                            className="w-full bg-black/50 border-b border-lime text-lime focus:outline-none"
                                        />
                                        <button onClick={() => handleSaveRenameLayer(variant.id)} className="text-lime"><Check size={12} /></button>
                                    </div>
                                ) : (
                                    <button onClick={() => hasVariants && onSwitchLayer(variant.id)} className={`flex-1 min-w-0 text-left flex flex-col ${!hasVariants ? 'cursor-default' : ''}`}>
                                        <span className="truncate pr-2 font-bold block w-full">{variant.label}</span>
                                        <span className="text-[9px] font-mono opacity-50 block">{variant.captureTime ? new Date(variant.captureTime).toLocaleString([], {year: 'numeric', month:'2-digit', day:'2-digit', hour: '2-digit', minute:'2-digit'}) : 'RAW'}</span>
                                    </button>
                                )}
                                
                                {mode === 'edit' && !isEditing && (
                                    <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover/layer:opacity-100 transition-opacity">
                                        <button onClick={(e) => { e.stopPropagation(); handleStartRenameLayer(variant.id, variant.label); }} className="p-1 hover:text-lime transition-all" title={t.renameTag}>
                                            <Edit2 size={12} />
                                        </button>
                                        {hasVariants && onDeleteLayer && (
                                            <button onClick={(e) => { e.stopPropagation(); onDeleteLayer(variant.id); }} className="p-1 hover:text-red-500 transition-all" title={t.deleteTag}>
                                                <Trash2 size={12} />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                         );
                     });
                 })()}

                 {mode === 'edit' && (
                     <button onClick={onAddLayer} className="w-full py-1.5 border border-dashed border-white/20 text-white/40 text-[10px] hover:border-lime hover:text-lime transition-all flex items-center justify-center gap-1">
                         <Plus size={10} /> {t.addLayer}
                     </button>
                 )}
            </div>
        </div>

        {/* Action Footer */}
        {mode === 'edit' && (
            <div className="pt-4 mt-2 border-t border-white/10 flex gap-2">
                <button onClick={onReplace} className="flex-1 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white/70 hover:text-white transition-all flex items-center justify-center gap-2">
                    <RefreshCcw size={14} /> {t.importButton}
                </button>
                <button onClick={onDelete} className="flex-1 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs text-red-400 hover:text-red-300 transition-all flex items-center justify-center gap-2">
                    <Trash2 size={14} /> {t.deleteTag}
                </button>
            </div>
        )}
    </AUI>
  );
};