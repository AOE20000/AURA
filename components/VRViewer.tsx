import React, { useRef, useState, useEffect, useMemo, useLayoutEffect, Component } from 'react';
import { Canvas, useThree, useLoader, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, useProgress } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Scene, Hotspot, Vector3 as IVector3, Language } from '../types';
import { COLOR_Lime, COLOR_White, TRANSLATIONS, VOID_IMAGE_DATA } from '../constants';
import { Move, Edit2, Trash2, Check, ArrowRight, Hash, Navigation, MousePointer2, Link as LinkIcon, AlertTriangle } from 'lucide-react';

interface VRViewerProps {
  activeScene: Scene;
  mode: 'view' | 'edit';
  language: Language;
  scenes: Scene[];
  movingHotspotId: string | null;
  onAddHotspot: (position: IVector3) => void;
  onHotspotClick: (hotspot: Hotspot) => void;
  onDeleteHotspot: (hotspotId: string) => void;
  onStartMoveHotspot: (hotspotId: string) => void;
  onRenameHotspot: (hotspotId: string, newLabel: string) => void;
  onToggleHotspotMark: (hotspotId: string) => void;
  onLinkHotspot: (hotspotId: string) => void;
  onCameraRotate: (degrees: number) => void;
}

// --- ERROR BOUNDARY ---
interface VRErrorBoundaryProps {
  children?: React.ReactNode;
}

interface VRErrorBoundaryState {
  hasError: boolean;
}

class VRErrorBoundary extends Component<VRErrorBoundaryProps, VRErrorBoundaryState> {
  state: VRErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: any, errorInfo: any) {
    console.error("VRViewer Context Error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <Html center>
           <div className="flex flex-col items-center justify-center p-6 bg-black/90 border border-red-500/50 backdrop-blur-md rounded-sm shadow-[0_0_30px_rgba(255,0,0,0.2)]">
              <AlertTriangle size={32} className="text-red-500 mb-2 animate-pulse" />
              <div className="text-xs font-mono text-red-400 font-bold tracking-widest uppercase">VISUAL SYSTEM ERROR</div>
              <div className="text-[9px] font-mono text-red-500/50 mt-1">TEXTURE/DATA CORRUPTION DETECTED</div>
           </div>
        </Html>
      );
    }
    return this.props.children;
  }
}

// --- LOADING OVERLAY ---
const LoadingOverlay: React.FC = () => {
    const { progress } = useProgress();
    // Clamp progress to prevent visual glitches
    const safeProgress = Math.min(Math.max(progress, 0), 100);
    return (
        <div className="absolute inset-0 z-50 bg-[#050505] flex flex-col justify-start pointer-events-none">
             <div className="w-full h-[2px] bg-white/10">
                 <div 
                    className="h-full bg-lime shadow-[0_0_15px_var(--color-lime)] transition-all duration-200 ease-out" 
                    style={{ width: `${safeProgress}%` }}
                 ></div>
             </div>
        </div>
    );
};

// --- 3D ANCHOR ---
const HotspotAnchor: React.FC<{
  hotspot: Hotspot;
  isMoving: boolean;
  isLinked: boolean;
  mainColor: string;
  onClick: (e: any) => void;
}> = ({ hotspot, isMoving, isLinked, mainColor, onClick }) => {
    const groupRef = useRef<THREE.Group>(null);
    const visualsRef = useRef<THREE.Group>(null);
    const ringRef = useRef<THREE.Mesh>(null);

    // Imperatively make the inner visual group face center (0,0,0)
    useLayoutEffect(() => {
        if (visualsRef.current) {
            visualsRef.current.lookAt(0, 0, 0);
        }
    }, []);

    useFrame(({ clock }) => {
        if (!isMoving && groupRef.current && ringRef.current && hotspot.position) {
            const t = clock.getElapsedTime();
            groupRef.current.position.y = hotspot.position.y + Math.sin(t * 1.5) * 0.5; 
            ringRef.current.rotation.z = t * 0.2;
            ringRef.current.rotation.x = Math.sin(t * 0.5) * 0.1;
        }
    });

    // Safety check for position
    if (!hotspot.position || typeof hotspot.position.x !== 'number') return null;

    return (
        <group position={[hotspot.position.x, hotspot.position.y, hotspot.position.z]} ref={groupRef}>
            <mesh onClick={onClick} visible={false}>
                 <sphereGeometry args={[8]} />
                 <meshBasicMaterial />
            </mesh>
            <group ref={visualsRef} visible={!isMoving}>
                <mesh>
                    <circleGeometry args={[1.5, 32]} />
                    <meshBasicMaterial color={mainColor} transparent opacity={0.2} depthTest={false} />
                </mesh>
                <mesh>
                    <ringGeometry args={[1.4, 1.6, 32]} />
                    <meshBasicMaterial color={mainColor} transparent opacity={0.8} depthTest={false} />
                </mesh>
                <mesh ref={ringRef}>
                    <ringGeometry args={[2.0, 2.1, 4]} />
                    <meshBasicMaterial color={mainColor} transparent opacity={0.4} depthTest={false} wireframe />
                </mesh>
                 <mesh position={[0, -20, 0]} rotation={[Math.PI/2, 0, 0]}>
                    <cylinderGeometry args={[0.05, 0.05, 40]} />
                    <meshBasicMaterial color={mainColor} transparent opacity={0.2} />
                </mesh>
            </group>
        </group>
    );
};

// --- 2D OVERLAY TAGS ---
const TagsOverlay: React.FC<{
  hotspots: Hotspot[];
  scenes: Scene[];
  mode: 'view' | 'edit';
  movingHotspotId: string | null;
  onHotspotClick: (h: Hotspot) => void;
  onDeleteHotspot: (id: string) => void;
  onStartMoveHotspot: (id: string) => void;
  onRenameHotspot: (id: string, name: string) => void;
  onLinkHotspot: (id: string) => void;
  t: any;
}> = ({ hotspots, scenes, mode, movingHotspotId, onHotspotClick, onDeleteHotspot, onStartMoveHotspot, onRenameHotspot, onLinkHotspot, t }) => {
    const { camera, size } = useThree();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');

    const containerRef = useRef<HTMLDivElement>(null);
    const tagRefs = useRef<Map<string, HTMLDivElement>>(new Map());

    useFrame(() => {
        if (!containerRef.current || !hotspots) return;
        const widthHalf = size.width / 2;
        const heightHalf = size.height / 2;

        hotspots.forEach(h => {
            if (!h.position) return;
            const el = tagRefs.current.get(h.id);
            if (!el) return;
            
            const pos = new THREE.Vector3(h.position.x, h.position.y, h.position.z);
            pos.project(camera);
            
            // Check for NaN or Infinity which happens if camera is initializing
            if (isNaN(pos.x) || isNaN(pos.y)) return;

            const isVisible = pos.z < 1 && Math.abs(pos.x) < 0.9 && Math.abs(pos.y) < 0.9;

            if (isVisible) {
                const x = (pos.x * widthHalf) + widthHalf;
                const y = -(pos.y * heightHalf) + heightHalf;
                el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                el.style.opacity = '1';
                el.style.pointerEvents = 'auto';
            } else {
                el.style.opacity = '0';
                el.style.pointerEvents = 'none';
            }
        });
    });

    const startEditing = (h: Hotspot) => {
        setEditingId(h.id);
        setEditValue(h.label);
    };

    const saveEditing = (id: string) => {
        if (editValue.trim()) onRenameHotspot(id, editValue);
        setEditingId(null);
    };

    return (
        <Html fullscreen style={{ pointerEvents: 'none', zIndex: 10 }}>
            <div ref={containerRef} className="w-full h-full relative overflow-hidden">
                {hotspots && hotspots.map(h => {
                    const targetScene = scenes.find(s => s.id === h.targetSceneId);
                    const isLinked = !!h.targetSceneId;
                    const mainColor = h.variant === 'warning' ? '#FF4444' : (isLinked ? COLOR_Lime : COLOR_White);
                    const isEditing = editingId === h.id;

                    return (
                        <div 
                            key={h.id}
                            ref={(el) => { if(el) tagRefs.current.set(h.id, el); else tagRefs.current.delete(h.id); }}
                            className="absolute top-0 left-0 will-change-transform flex items-center group"
                            style={{ opacity: 0, transition: 'opacity 0.2s ease-out' }}
                        >
                            <div className="w-8 h-[1px] bg-current origin-left rotate-[-45deg] translate-y-4 translate-x-1 opacity-50" style={{ color: mainColor }}></div>
                            <div 
                                className={`ml-6 -mt-8 pointer-events-auto cursor-pointer bg-black/90 backdrop-blur-md border border-white/10 transition-all duration-300 flex flex-col min-w-[160px] hover:border-[color:var(--c)] hover:shadow-[0_0_15px_rgba(0,0,0,0.5)] ${mode === 'edit' ? 'border-l-4 border-l-[var(--c)]' : ''}`}
                                style={{ '--c': mainColor, clipPath: 'polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)' } as React.CSSProperties}
                                onClick={(e) => { e.stopPropagation(); if (mode === 'view') onHotspotClick(h); }}
                            >
                                <div className="h-0.5 w-full bg-white/10 overflow-hidden flex"><div className="h-full bg-[var(--c)] w-1/3 transition-all group-hover:w-full"></div></div>
                                <div className="p-3">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-[var(--c)] opacity-70">{isLinked ? <Navigation size={12} /> : <Hash size={12} />}</span>
                                        <span className="text-[10px] font-mono text-white/40 tracking-widest uppercase">{isLinked ? t.waypointLabel : t.markerLabel}</span>
                                    </div>
                                    {isEditing ? (
                                        <div className="flex items-center gap-1 border-b border-[var(--c)] pointer-events-auto pb-1">
                                            <input value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full bg-transparent text-sm font-bold text-white uppercase focus:outline-none font-mono" autoFocus onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Enter' && saveEditing(h.id)} />
                                            <button onClick={(e) => { e.stopPropagation(); saveEditing(h.id); }} className="text-[var(--c)] p-1 hover:bg-white/10 rounded"><Check size={14}/></button>
                                        </div>
                                    ) : (
                                        <div className="text-sm font-bold text-white font-mono uppercase truncate max-w-[180px]">{h.label || targetScene?.name || 'UNNAMED'}</div>
                                    )}
                                    {isLinked && mode === 'view' && (
                                        <div className="mt-1 flex justify-end">
                                            <span className="text-[9px] text-[var(--c)] font-mono flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">{t.initiateJump} <ArrowRight size={10} /></span>
                                        </div>
                                    )}
                                </div>
                                {mode === 'edit' && !isEditing && (
                                    <div className="border-t border-white/10 bg-white/5 p-0 flex divide-x divide-white/10">
                                        <button onClick={(e) => { e.stopPropagation(); onStartMoveHotspot(h.id); }} className="flex-1 py-3 text-white/40 hover:text-[var(--c)] hover:bg-white/5 flex items-center justify-center transition-colors" title="Move Position"><Move size={16}/></button>
                                        <button onClick={(e) => { e.stopPropagation(); onLinkHotspot(h.id); }} className="flex-1 py-3 text-white/40 hover:text-[var(--c)] hover:bg-white/5 flex items-center justify-center transition-colors" title="Link Scene"><LinkIcon size={16}/></button>
                                        <button onClick={(e) => { e.stopPropagation(); startEditing(h); }} className="flex-1 py-3 text-white/40 hover:text-[var(--c)] hover:bg-white/5 flex items-center justify-center transition-colors" title="Rename"><Edit2 size={16}/></button>
                                        <button onClick={(e) => { e.stopPropagation(); onDeleteHotspot(h.id); }} className="flex-1 py-3 text-white/40 hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center transition-colors" title="Delete"><Trash2 size={16}/></button>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </Html>
    );
};

// --- SCENE CONTENT ---
const SceneContent: React.FC<VRViewerProps> = (props) => {
  const { activeScene, mode, scenes, onAddHotspot, language } = props;
  
  // Robustness: Ensure imageData exists or fallback to VOID
  const imageData = useMemo(() => {
      if (!activeScene || !activeScene.imageData) return VOID_IMAGE_DATA;
      return activeScene.imageData;
  }, [activeScene]);

  // Preload Logic
  useEffect(() => {
    if (!activeScene || !scenes) return;

    const neighborScenes = activeScene.hotspots
        .map(h => h.targetSceneId)
        .filter(id => id !== null)
        .map(id => scenes.find(s => s.id === id))
        .filter((s): s is Scene => !!s && !!s.imageData);

    neighborScenes.forEach(scene => {
        try {
            if (scene.imageData) {
                useLoader.preload(THREE.TextureLoader, scene.imageData);
            }
        } catch (e) {
            console.warn("Preload failed for neighbor:", scene.id);
        }
    });

  }, [activeScene, scenes]);

  const texture = useLoader(THREE.TextureLoader, imageData);
  const t = TRANSLATIONS[language];
  const dragStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (texture) {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      // Force update to prevent black screen on some GPUs
      texture.needsUpdate = true;
    }
  }, [texture]);
  
  const handlePointerDown = (e: any) => { dragStart.current = { x: e.clientX, y: e.clientY }; };
  const handleSphereClick = (e: any) => {
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    if (dist < 5 && mode === 'edit' && e.object.name === 'pano-sphere') onAddHotspot(e.point);
  };

  const hotspots = activeScene?.hotspots || [];

  return (
    <>
      <mesh name="pano-sphere" scale={[-1, 1, 1]} onPointerDown={handlePointerDown} onClick={handleSphereClick}>
        <sphereGeometry args={[500, 60, 40]} />
        <meshBasicMaterial map={texture} side={THREE.BackSide} />
      </mesh>
      {hotspots.map((hotspot) => {
        const isLinked = !!hotspot.targetSceneId;
        const mainColor = hotspot.variant === 'warning' ? '#FF4444' : (isLinked ? COLOR_Lime : COLOR_White);
        return (
          <HotspotAnchor 
             key={hotspot.id} hotspot={hotspot} isMoving={props.movingHotspotId === hotspot.id} isLinked={isLinked} mainColor={mainColor}
             onClick={(e) => { e.stopPropagation(); if (mode === 'view') props.onHotspotClick(hotspot); }}
          />
        );
      })}
      <TagsOverlay hotspots={hotspots} scenes={scenes} mode={mode} movingHotspotId={props.movingHotspotId} onHotspotClick={props.onHotspotClick} onDeleteHotspot={props.onDeleteHotspot} onStartMoveHotspot={props.onStartMoveHotspot} onRenameHotspot={props.onRenameHotspot} onLinkHotspot={props.onLinkHotspot} t={t} />
      <CameraController onCameraRotate={props.onCameraRotate} />
    </>
  );
};

const CameraController: React.FC<{ onCameraRotate: (deg: number) => void }> = ({ onCameraRotate }) => {
    const { camera } = useThree();
    const controlsRef = useRef<OrbitControlsImpl>(null);
    const lastReported = useRef<number>(0);
    
    // Throttled camera report to prevent excessive re-renders in App
    useFrame(() => {
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        const angleRad = Math.atan2(dir.x, -dir.z); 
        let degrees = (angleRad * 180) / Math.PI;
        if (degrees < 0) degrees += 360;
        
        // Only update if changed significantly (throttle)
        if (Math.abs(degrees - lastReported.current) > 1.0) { 
            lastReported.current = degrees; 
            onCameraRotate(Math.round(degrees)); 
        }
    });

    // Use standard OrbitControls from drei with proper typing
    return (
        <OrbitControls 
            ref={controlsRef} 
            enableZoom={true} 
            enablePan={false} 
            enableDamping 
            dampingFactor={0.05} 
            rotateSpeed={-0.5} 
            mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }}
        />
    );
};

const VRViewer: React.FC<VRViewerProps> = (props) => {
  return (
    // Explicit background color to prevent white flash during Canvas mount/unmount
    <div className="w-full h-full relative bg-[#050505]">
      <Canvas 
          camera={{ position: [0, 0, 0.1], fov: 75 }}
          dpr={[1, 2]} // Limit pixel ratio to max 2 to avoid memory issues on high-DPI screens
          gl={{ 
              preserveDrawingBuffer: true,
              powerPreference: "high-performance",
              antialias: false,
              depth: true
          }}
      >
        <VRErrorBoundary>
            {/* React Suspense handles the async loading of the texture */}
            <React.Suspense fallback={<Html fullscreen><LoadingOverlay /></Html>}>
                {props.activeScene ? <SceneContent {...props} /> : null}
            </React.Suspense>
        </VRErrorBoundary>
      </Canvas>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-20 text-white"><MousePointer2 size={16} strokeWidth={1} /></div>
    </div>
  );
};

export default VRViewer;