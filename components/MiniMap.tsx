import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Scene } from '../types';
import { AUICard } from './AUI';
import { Activity } from 'lucide-react';

interface MiniMapProps {
  scenes: Scene[];
  activeSceneId: string | null;
  homeSceneId: string | null;
  userLocation: { lat: number, lng: number } | null;
  currentHeading: number;
  onSceneSelect: (id: string) => void;
  isSidebarOpen: boolean;
  t: any;
  setHoveredNodeId: (id: string | null) => void;
  hoveredNodeId: string | null;
  setIsMapHovered: (v: boolean) => void;
  isMapHovered: boolean;
  is3DMode: boolean; // Received from parent UIOverlay
}

// Visual Configuration
const COLOR_LIME = '#CCFF00';
const COLOR_CYAN = '#00F0FF';
const COLOR_GRID_2D = 'rgba(255, 255, 255, 0.05)';
const COLOR_GRID_3D = 'rgba(204, 255, 0, 0.08)';
const NODE_RADIUS = 3;
const NODE_HIT_RADIUS = 12;
const LABEL_OFFSET_X = 25; // Increased for better connection aesthetic
const LABEL_OFFSET_Y = 25; 

export const MiniMap: React.FC<MiniMapProps> = ({
  scenes, activeSceneId, homeSceneId, userLocation, currentHeading,
  onSceneSelect, isSidebarOpen, t, setHoveredNodeId, hoveredNodeId, setIsMapHovered, isMapHovered, is3DMode
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const activeScene = scenes.find(s => s.id === activeSceneId);
  
  // View State
  const viewState = useRef({ x: 0, y: 0, scale: 2.5, rotation: 0, tilt: 60 }); 
  const targetViewState = useRef({ x: 0, y: 0, scale: 2.5, rotation: 0, tilt: 60 });
  const isDragging = useRef(false);
  const hasDragged = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const isGlobalView = useRef(false); 

  // --- 1. Data Processing ---
  const { coords: mapData, bounds } = useMemo(() => {
    const coords: Record<string, {x: number, y: number, z: number}> = {};
    const processed = new Set<string>();
    const queue: string[] = [];
    const GPS_SCALE = 111000; 

    // Handle case where homeSceneId might be null
    const homeScene = homeSceneId ? scenes.find(s => s.id === homeSceneId) : null;
    // Fallback if homeScene is not found or not set
    const effectiveHomeSceneId = homeScene ? homeScene.id : (scenes.length > 0 ? scenes[0].id : 'void');

    const gpsAnchor = (homeScene?.location) ? homeScene : scenes.find(s => s.location);
    
    let anchorLat = 0, anchorLng = 0, anchorAlt = 0, cosLat = 1;

    if (gpsAnchor && gpsAnchor.location) {
        anchorLat = gpsAnchor.location.lat;
        anchorLng = gpsAnchor.location.lng;
        anchorAlt = gpsAnchor.location.altitude || 0;
        cosLat = Math.cos(anchorLat * Math.PI / 180);
        
        scenes.forEach(s => {
            if (s.location) {
                const dLat = s.location.lat - anchorLat;
                const dLng = s.location.lng - anchorLng;
                const alt = s.location.altitude || 0;
                coords[s.id] = { x: dLng * GPS_SCALE * cosLat, y: dLat * GPS_SCALE, z: alt - anchorAlt };
                processed.add(s.id);
                queue.push(s.id); 
            }
        });
        if (!processed.has(effectiveHomeSceneId)) { coords[effectiveHomeSceneId] = { x: 0, y: 0, z: 0 }; processed.add(effectiveHomeSceneId); queue.push(effectiveHomeSceneId); }
    } else {
        coords[effectiveHomeSceneId] = { x: 0, y: 0, z: 0 }; processed.add(effectiveHomeSceneId); queue.push(effectiveHomeSceneId);
    }

    const processQueue = () => {
        while(queue.length > 0) {
            const currId = queue.shift()!;
            const currPos = coords[currId];
            const scene = scenes.find(s => s.id === currId);
            if (!scene) continue;
            
            const rotationRad = (scene.northOffset || 0) * (Math.PI / 180);
            const cos = Math.cos(rotationRad);
            const sin = Math.sin(rotationRad);
            
            scene.hotspots.forEach(h => {
                if (h.targetSceneId && !processed.has(h.targetSceneId)) {
                    const localX = h.position.x; 
                    const localZ = -h.position.z; 
                    const globalDX = localX * cos - localZ * sin; 
                    const globalDY = localX * sin + localZ * cos; 
                    coords[h.targetSceneId] = { x: currPos.x + globalDX, y: currPos.y + globalDY, z: currPos.z };
                    processed.add(h.targetSceneId);
                    queue.push(h.targetSceneId);
                }
            });
        }
    };
    processQueue();
    
    scenes.forEach(s => {
        if (!processed.has(s.id)) { 
            coords[s.id] = { x: (Math.random() - 0.5) * 50, y: (Math.random() - 0.5) * 50, z: 0 }; 
            processed.add(s.id); 
        }
    });

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    Object.values(coords).forEach(p => { 
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); 
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); 
    });
    
    if (minX === Infinity) { minX = -10; maxX = 10; minY = -10; maxY = 10; }
    return { coords, bounds: { cx: (minX + maxX)/2, cy: (minY + maxY)/2, w: Math.max(maxX - minX, 20), h: Math.max(maxY - minY, 20) } };
  }, [scenes, homeSceneId]);

  // --- 2. View Control Helpers ---
  const fitView = useCallback(() => {
      if (!containerRef.current) return;
      const { width, height } = containerRef.current.getBoundingClientRect();
      const padding = 60;
      const scaleX = (width - padding) / bounds.w;
      const scaleY = (height - padding) / bounds.h;
      const scale = Math.min(Math.max(scaleX, scaleY), 5); 
      
      targetViewState.current = {
          x: -bounds.cx,
          y: -bounds.cy, 
          scale: scale || 1,
          rotation: 0,
          tilt: is3DMode ? 60 : 0
      };
      isGlobalView.current = true;
  }, [bounds, is3DMode]);

  const centerActive = useCallback(() => {
      if (activeSceneId && mapData[activeSceneId]) {
          const p = mapData[activeSceneId];
          targetViewState.current = {
              x: -p.x,
              y: -p.y,
              scale: 2.5,
              rotation: 0,
              tilt: is3DMode ? 60 : 0
          };
      }
  }, [activeSceneId, mapData, is3DMode]);

  // Initial center
  useEffect(() => {
      if (activeSceneId && mapData[activeSceneId]) {
          const p = mapData[activeSceneId];
          targetViewState.current = { x: -p.x, y: -p.y, scale: 2.5, rotation: 0, tilt: is3DMode ? 60 : 0 };
          viewState.current = { ...targetViewState.current };
          isGlobalView.current = false;
      } else {
          centerActive();
      }
  }, []); 

  // Center when active scene changes
  useEffect(() => {
      if (!isDragging.current && !hasDragged.current) {
          isGlobalView.current = false;
          centerActive();
      }
  }, [activeSceneId, centerActive]);


  // --- 3. Render Loop ---
  useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      let animationId: number;
      
      const render = () => {
          if (!containerRef.current || !canvas) return;
          const now = performance.now(); 

          const { width, height } = containerRef.current.getBoundingClientRect();
          const dpr = window.devicePixelRatio || 1;
          if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
              canvas.width = width * dpr;
              canvas.height = height * dpr;
              ctx.scale(dpr, dpr);
          }

          const lerp = 0.15; 
          if (!isDragging.current) {
            viewState.current.x += (targetViewState.current.x - viewState.current.x) * lerp;
            viewState.current.y += (targetViewState.current.y - viewState.current.y) * lerp;
            viewState.current.scale += (targetViewState.current.scale - viewState.current.scale) * lerp;
            viewState.current.tilt += (targetViewState.current.tilt - viewState.current.tilt) * lerp;
          }
          
          const cx = width / 2;
          const cy = height / 2;

          const rotationRad = -(currentHeading + (activeScene?.northOffset || 0)) * Math.PI / 180;
          const cos = Math.cos(rotationRad);
          const sin = Math.sin(rotationRad);

          const tiltRad = (viewState.current.tilt * Math.PI) / 180;
          const cosTilt = Math.cos(tiltRad);
          const sinTilt = Math.sin(tiltRad);

          // Project World -> Screen
          const project = (x: number, y: number, z: number) => {
              let tx = x + viewState.current.x;
              let ty = y + viewState.current.y;
              let tz = z;
              let rx = tx * cos - ty * sin;
              let ry = tx * sin + ty * cos; 
              rx *= viewState.current.scale;
              ry *= viewState.current.scale;
              let rz = tz * viewState.current.scale;
              const screenX = cx + rx;
              const screenY = cy - (ry * cosTilt) - (rz * cosTilt) + (ry * sinTilt * 0.1); 
              return { x: screenX, y: screenY, z: rz };
          };

          ctx.clearRect(0, 0, width, height);

          // 1. Grid
          const gridSize = 50; 
          const gridCount = 20; 
          ctx.lineWidth = 1;
          if (is3DMode) {
              ctx.strokeStyle = COLOR_GRID_3D;
              ctx.beginPath();
              const startX = Math.floor(-viewState.current.x / gridSize) * gridSize;
              const startY = Math.floor(-viewState.current.y / gridSize) * gridSize;
              for (let i = -gridCount; i <= gridCount; i++) {
                  const x = startX + i * gridSize;
                  const p1 = project(x, startY - gridCount * gridSize, -10);
                  const p2 = project(x, startY + gridCount * gridSize, -10);
                  ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
                  const y = startY + i * gridSize;
                  const p3 = project(startX - gridCount * gridSize, y, -10);
                  const p4 = project(startX + gridCount * gridSize, y, -10);
                  ctx.moveTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
              }
              ctx.stroke();
          } else {
              ctx.fillStyle = COLOR_GRID_2D;
              const startX = Math.floor(-viewState.current.x / 50) * 50;
              const startY = Math.floor(-viewState.current.y / 50) * 50;
              const range = 10;
              for(let i = -range; i <= range; i++){
                  for(let j = -range; j <= range; j++){
                       const p = project(startX + i * 50, startY + j * 50, 0);
                       if (p.x > 0 && p.x < width && p.y > 0 && p.y < height) {
                           ctx.fillRect(p.x, p.y, 1.5, 1.5);
                       }
                  }
              }
          }

          // 2. Connections
          scenes.forEach(scene => {
              const start = mapData[scene.id];
              if (!start) return;
              const pStart = project(start.x, start.y, start.z);
              scene.hotspots.forEach(h => {
                  if (h.targetSceneId && mapData[h.targetSceneId]) {
                      const end = mapData[h.targetSceneId];
                      const pEnd = project(end.x, end.y, end.z);
                      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                      ctx.lineWidth = 1;
                      ctx.beginPath();
                      ctx.moveTo(pStart.x, pStart.y);
                      ctx.lineTo(pEnd.x, pEnd.y);
                      ctx.stroke();

                      const loopTime = 2000;
                      const progress = (now % loopTime) / loopTime;
                      const pktX = pStart.x + (pEnd.x - pStart.x) * progress;
                      const pktY = pStart.y + (pEnd.y - pStart.y) * progress;
                      if (pktX > -10 && pktX < width + 10 && pktY > -10 && pktY < height + 10) {
                          ctx.shadowBlur = 6;
                          ctx.shadowColor = COLOR_CYAN;
                          ctx.fillStyle = COLOR_CYAN;
                          ctx.beginPath();
                          ctx.arc(pktX, pktY, 1.5, 0, Math.PI*2);
                          ctx.fill();
                          ctx.shadowBlur = 0;
                      }
                  }
              });
          });

          // 3. Nodes & Labels Synchronization
          const renderList = scenes.map(s => {
              const pos = mapData[s.id];
              if (!pos) return null;
              const proj = project(pos.x, pos.y, pos.z);
              const projGround = project(pos.x, pos.y, -10); 
              return { scene: s, proj, projGround, pos };
          }).filter(Boolean) as any[];

          renderList.sort((a, b) => a.proj.y - b.proj.y);

          renderList.forEach(({ scene, proj, projGround }) => {
              // Off-screen culling for safety
              const onScreen = proj.x > -100 && proj.x < width + 100 && proj.y > -100 && proj.y < height + 100;
              const isActive = scene.id === activeSceneId;
              const isHovered = scene.id === hoveredNodeId;

              // --- A. Draw Node on Canvas ---
              if (onScreen) {
                  // Stem (3D mode only)
                  if (is3DMode) {
                      ctx.fillStyle = 'rgba(0,0,0,0.5)';
                      ctx.beginPath();
                      ctx.ellipse(projGround.x, projGround.y, 4 * viewState.current.scale * 0.1, 2 * viewState.current.scale * 0.1, 0, 0, Math.PI*2);
                      ctx.fill();
                      if (Math.abs(proj.y - projGround.y) > 2) {
                          ctx.strokeStyle = isActive ? COLOR_LIME : 'rgba(255,255,255,0.1)';
                          ctx.lineWidth = 1;
                          ctx.setLineDash([2, 2]);
                          ctx.beginPath();
                          ctx.moveTo(projGround.x, projGround.y);
                          ctx.lineTo(proj.x, proj.y);
                          ctx.stroke();
                          ctx.setLineDash([]);
                      }
                  }

                  // Node Body
                  ctx.beginPath();
                  const radius = isActive ? 5 : (isHovered ? 5 : NODE_RADIUS);
                  if (isActive) {
                      const pulse = 1 + Math.sin(now / 200) * 0.2;
                      ctx.strokeStyle = COLOR_LIME;
                      ctx.lineWidth = 1;
                      ctx.globalAlpha = 0.5;
                      ctx.beginPath();
                      ctx.arc(proj.x, proj.y, radius * 1.5 * pulse, 0, Math.PI*2);
                      ctx.stroke();
                      ctx.globalAlpha = 1;
                      ctx.shadowBlur = 10;
                      ctx.shadowColor = COLOR_LIME;
                      ctx.fillStyle = COLOR_LIME;
                  } else if (isHovered) {
                      ctx.shadowBlur = 8;
                      ctx.shadowColor = 'white';
                      ctx.fillStyle = 'white';
                  } else {
                      ctx.shadowBlur = 0;
                      ctx.fillStyle = '#111';
                      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
                      ctx.lineWidth = 1.5;
                  }

                  if (scene.location) {
                     ctx.beginPath();
                     ctx.moveTo(proj.x, proj.y - radius);
                     ctx.lineTo(proj.x + radius, proj.y);
                     ctx.lineTo(proj.x, proj.y + radius);
                     ctx.lineTo(proj.x - radius, proj.y);
                     ctx.closePath();
                  } else {
                     ctx.beginPath();
                     ctx.arc(proj.x, proj.y, radius, 0, Math.PI*2);
                  }
                  ctx.fill();
                  if (!isActive && !isHovered) ctx.stroke();
                  ctx.shadowBlur = 0;

                  // --- B. Draw Leader Line (Canvas) ---
                  // Draws a line from the node center to where the label box starts
                  // Updated visual style for the connecting line to match the new AUICard
                  const labelAnchorX = proj.x + LABEL_OFFSET_X;
                  const labelAnchorY = proj.y - LABEL_OFFSET_Y;
                  
                  ctx.strokeStyle = isActive ? COLOR_LIME : 'rgba(255,255,255,0.2)';
                  ctx.lineWidth = isActive ? 1.5 : 0.5;
                  
                  // Draw Connector Dot on the card side
                  ctx.fillStyle = isActive ? COLOR_LIME : 'rgba(255,255,255,0.4)';
                  ctx.beginPath();
                  ctx.arc(labelAnchorX, labelAnchorY, 1.5, 0, Math.PI*2);
                  ctx.fill();

                  // Draw Line
                  ctx.beginPath();
                  ctx.moveTo(proj.x, proj.y);
                  ctx.lineTo(labelAnchorX, proj.y); 
                  ctx.lineTo(labelAnchorX, labelAnchorY);
                  ctx.stroke();
              }

              // --- C. Sync HTML DOM Element Position ---
              const el = labelRefs.current.get(scene.id);
              if (el) {
                  if (onScreen) {
                      const labelAnchorX = proj.x + LABEL_OFFSET_X;
                      const labelAnchorY = proj.y - LABEL_OFFSET_Y;
                      el.style.display = 'block';
                      el.style.transform = `translate(${labelAnchorX}px, ${labelAnchorY}px)`;
                      // Z-index trick: nodes closer to camera (larger z in proj?) get higher z-index
                      el.style.zIndex = Math.floor(proj.y).toString();
                  } else {
                      el.style.display = 'none';
                  }
              }
          });
          
          animationId = requestAnimationFrame(render);
      };
      
      render();
      return () => cancelAnimationFrame(animationId);
  }, [scenes, mapData, is3DMode, activeSceneId, hoveredNodeId, currentHeading, isMapHovered]);

  // --- 4. Interactions ---
  // Explicitly defined return type to satisfy typescript strictness
  const handleInteract = (e: React.MouseEvent): string | null => {
     if (!canvasRef.current || !containerRef.current) return null;
     const rect = containerRef.current.getBoundingClientRect();
     const cx = rect.width / 2;
     const cy = rect.height / 2;
     const mx = e.clientX - rect.left;
     const my = e.clientY - rect.top;

     const rotationRad = -(currentHeading + (activeScene?.northOffset || 0)) * Math.PI / 180;
     const cos = Math.cos(rotationRad);
     const sin = Math.sin(rotationRad);
     const tiltRad = (viewState.current.tilt * Math.PI) / 180;
     const cosTilt = Math.cos(tiltRad);
     const sinTilt = Math.sin(tiltRad);

     let closestId: string | null = null;
     let minDist = Infinity;

     scenes.forEach(scene => {
        const pos = mapData[scene.id];
        if (!pos) return;
        let tx = pos.x + viewState.current.x;
        let ty = pos.y + viewState.current.y;
        let tz = pos.z;
        let rx = tx * cos - ty * sin;
        let ry = tx * sin + ty * cos; 
        rx *= viewState.current.scale;
        ry *= viewState.current.scale;
        let rz = tz * viewState.current.scale;
        const screenX = cx + rx;
        const screenY = cy - (ry * cosTilt) - (rz * cosTilt) + (ry * sinTilt * 0.1); 
        const dist = Math.sqrt(Math.pow(screenX - mx, 2) + Math.pow(screenY - my, 2));
        if (dist < NODE_HIT_RADIUS && dist < minDist) {
            minDist = dist;
            closestId = scene.id;
        }
     });
     return closestId;
  };

  const onMouseMove = (e: React.MouseEvent) => {
      if (isDragging.current) {
          hasDragged.current = true;
          const dx = e.clientX - lastMousePos.current.x;
          const dy = e.clientY - lastMousePos.current.y;
          const rotationRad = -(currentHeading + (activeScene?.northOffset || 0)) * Math.PI / 180;
          const invRot = -rotationRad;
          const cos = Math.cos(invRot);
          const sin = Math.sin(invRot);
          const scale = viewState.current.scale;
          const dScreenX = dx;
          const dScreenY = -dy; 
          const dMapX = (dScreenX * cos - dScreenY * sin) / scale;
          const dMapY = (dScreenX * sin + dScreenY * cos) / scale;
          targetViewState.current.x += dMapX;
          targetViewState.current.y += dMapY;
          viewState.current.x = targetViewState.current.x;
          viewState.current.y = targetViewState.current.y;
          lastMousePos.current = { x: e.clientX, y: e.clientY };
      } else {
          // Only check interaction if NOT hovering a label (label handles its own events)
          const hitId = handleInteract(e);
          if (hitId !== hoveredNodeId) setHoveredNodeId(hitId);
      }
  };

  const onMouseDown = (e: React.MouseEvent) => {
      isDragging.current = true;
      hasDragged.current = false;
      lastMousePos.current = { x: e.clientX, y: e.clientY };
  };
  
  const onMouseUp = () => { isDragging.current = false; };

  const onClick = (e: React.MouseEvent) => {
      if (hasDragged.current) return; 
      const hitId = handleInteract(e);
      if (hitId) {
          onSceneSelect(hitId);
      } else {
          if (isGlobalView.current) {
              isGlobalView.current = false;
              centerActive();
          } else {
              fitView();
          }
      }
  };

  const onWheel = (e: React.WheelEvent) => {
      const zoomSpeed = 0.001;
      const newScale = targetViewState.current.scale * (1 - e.deltaY * zoomSpeed);
      targetViewState.current.scale = Math.max(0.1, Math.min(newScale, 20));
  };

  return (
    <div className={`fixed top-0 bottom-0 left-0 w-[30%] min-w-[320px] z-[94] transition-all duration-700 ease-out-expo ${isSidebarOpen ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0'}`}>
         {/* Container */}
         {/* UPDATED: Removed backdrop-blur-sm */}
         <div className="w-full h-full flex flex-col group relative overflow-hidden bg-gradient-to-r from-black/50 to-transparent">
             <div 
                ref={containerRef}
                className="flex-1 relative overflow-hidden cursor-crosshair active:cursor-grabbing z-0"
                onMouseEnter={() => setIsMapHovered(true)}
                onMouseLeave={() => { setIsMapHovered(false); isDragging.current = false; setHoveredNodeId(null); }}
                onMouseDown={onMouseDown}
                onMouseMove={onMouseMove}
                onMouseUp={onMouseUp}
                onClick={onClick}
                onWheel={onWheel}
             >
                <canvas ref={canvasRef} className="block w-full h-full" />
                
                {/* DOM Overlay for Labels */}
                <div className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden">
                    {scenes.map(scene => {
                        const isActive = scene.id === activeSceneId;
                        const isHovered = scene.id === hoveredNodeId;
                        const showDetails = isActive || isHovered || isMapHovered;
                        const z = mapData[scene.id]?.z || 0;

                        return (
                            <div 
                                key={scene.id}
                                ref={el => { if(el) labelRefs.current.set(scene.id, el); else labelRefs.current.delete(scene.id); }}
                                className="absolute top-0 left-0 origin-bottom-left will-change-transform pointer-events-auto"
                                style={{ display: 'none' }} // Initial state
                            >
                                <div className={`relative transition-all duration-300 -translate-y-[100%] ${isActive ? 'scale-110 z-50' : (isHovered ? 'scale-105 z-40' : 'scale-100 z-10')}`}>
                                    
                                    {/* USE NEW AUICard COMPONENT */}
                                    <AUICard 
                                        active={isActive}
                                        onClick={(e) => { e.stopPropagation(); onSceneSelect(scene.id); }}
                                        onMouseEnter={() => setHoveredNodeId(scene.id)}
                                        onMouseLeave={() => setHoveredNodeId(null)}
                                        className="cursor-pointer min-w-[140px]"
                                        noPadding={true}
                                    >
                                        <div className="flex flex-col overflow-hidden">
                                            {/* Header Bar */}
                                            <div className={`h-[2px] w-full transition-colors ${isActive ? 'bg-lime' : 'bg-white/10'}`}></div>

                                            {/* Thumbnail Area */}
                                            <div className={`transition-all duration-300 overflow-hidden relative ${showDetails ? 'max-h-[80px]' : 'max-h-0 opacity-0'}`}>
                                                {(scene.thumbnails?.thumb1x || scene.thumbnailData || scene.imageData) && (
                                                    <div className="relative w-full h-20 bg-black">
                                                         <img 
                                                            src={scene.thumbnails?.thumb1x || scene.thumbnailData || scene.imageData} 
                                                            className="w-full h-full object-cover opacity-60 mix-blend-screen" 
                                                            alt="preview"
                                                         />
                                                         {/* Image Grain Overlay */}
                                                         <div className="absolute inset-0 bg-black/50"></div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Content Body */}
                                            <div className="p-3">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                     <div className={`text-[10px] font-bold font-mono uppercase tracking-widest truncate max-w-[100px] ${isActive ? 'text-white' : 'text-white/70'}`}>
                                                        {scene.name}
                                                    </div>
                                                    {isActive && <Activity size={10} className="text-lime animate-pulse" />}
                                                </div>
                                                
                                                {/* Details Row */}
                                                <div className={`text-[9px] font-mono text-white/30 flex justify-between gap-4 transition-all duration-300`}>
                                                    <span className="tracking-wider">ID.{scene.id.slice(0,3).toUpperCase()}</span>
                                                    <span className={`${isActive ? 'text-lime' : ''}`}>ELV {Math.round(z)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </AUICard>

                                </div>
                            </div>
                        );
                    })}
                </div>

             </div>
             {/* Bottom decorative line */}
             <div className="h-1 w-full bg-gradient-to-r from-transparent via-lime/20 to-transparent"></div>
         </div>
      </div>
  );
};