import React from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { Hotspot } from '../types';

interface CompassBarProps {
  heading: number;
  offset: number;
  hotspots: Hotspot[];
}

export const CompassBar: React.FC<CompassBarProps> = ({ heading, offset, hotspots }) => {
  const trueHeading = (heading + offset) % 360;
  const range = 180;
  const startDeg = Math.floor((trueHeading - range / 2) / 5) * 5;
  const endDeg = Math.floor((trueHeading + range / 2) / 5) * 5;
  
  const PIXELS_PER_DEG = 4;
  
  const ticks = [];
  for (let i = startDeg; i <= endDeg; i += 5) {
      let d = i % 360;
      if (d < 0) d += 360;
      let label = '';
      let isMajor = false;
      if (d === 0) { label = 'N'; isMajor = true; }
      else if (d === 90) { label = 'E'; isMajor = true; }
      else if (d === 180) { label = 'S'; isMajor = true; }
      else if (d === 270) { label = 'W'; isMajor = true; }
      else if (i % 15 === 0) { label = `${d}`; }
      
      const displayOffset = (i - trueHeading) * PIXELS_PER_DEG;
      
      ticks.push(
          <div key={i} className="absolute top-0 bottom-0 flex flex-col items-center justify-end will-change-transform" style={{ left: '50%', transform: `translateX(${displayOffset}px)` }}>
              {label && (
                 <span className={`text-[9px] mb-1 font-mono tracking-widest ${isMajor ? 'text-lime font-bold' : 'text-white/50'}`}>
                     {label}
                 </span>
              )}
              <div className={`w-[1px] ${isMajor ? 'h-3 bg-lime' : (label ? 'h-2 bg-white/40' : 'h-1 bg-white/20')}`}></div>
          </div>
      );
  }
  
  const BAR_WIDTH = 320;
  const HALF_WIDTH = BAR_WIDTH / 2;
  const MARKER_PADDING = 16;
  const VISIBLE_RANGE_DEG = (HALF_WIDTH - MARKER_PADDING) / PIXELS_PER_DEG;

  const markers = hotspots.map(h => {
     const angleRad = Math.atan2(h.position.x, -h.position.z);
     let angleDeg = (angleRad * 180 / Math.PI);
     if (angleDeg < 0) angleDeg += 360;

     let diff = angleDeg - heading;
     if (diff > 180) diff -= 360;
     if (diff < -180) diff += 360;

     const isVisible = Math.abs(diff) <= VISIBLE_RANGE_DEG;
     const isLinked = !!h.targetSceneId;
     
     let xPos = diff * PIXELS_PER_DEG;
     let isClamped = false;

     if (!isVisible) {
         xPos = (diff > 0 ? 1 : -1) * (HALF_WIDTH - MARKER_PADDING);
         isClamped = true;
     }

     return (
        <div 
             key={h.id} 
             className={`absolute top-0 h-full flex items-end justify-center transition-transform duration-200 z-50 pointer-events-none pb-1`}
             style={{ left: '50%', transform: `translateX(${xPos}px) translateX(-50%)` }}
        >
             {isClamped ? (
                 <div className={`flex flex-col items-center justify-center animate-pulse mb-1 ${isLinked ? 'text-lime drop-shadow-[0_0_5px_var(--color-lime)]' : 'text-white/30'}`}>
                     {diff > 0 ? <ChevronRight size={16} strokeWidth={3} /> : <ChevronLeft size={16} strokeWidth={3} />}
                 </div>
             ) : (
                 <div className="flex flex-col items-center mb-0.5">
                     <div className={`w-2 h-2 rotate-45 border ${isLinked ? 'bg-lime border-lime shadow-[0_0_5px_var(--color-lime)]' : 'bg-black border-white/50'}`}></div>
                 </div>
             )}
        </div>
     );
  });

  return (
    <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-80 h-16 z-[95] select-none">
        <div className="absolute inset-0 overflow-hidden mask-image-fade z-20 flex items-end pb-1">{ticks}</div>
        <div className="absolute inset-0 z-40 overflow-visible">{markers}</div>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-30 translate-y-[4px]">
            <div className="w-0 h-0 border-l-[4px] border-r-[4px] border-b-[6px] border-l-transparent border-r-transparent border-b-lime"></div>
        </div>
        <style>{`.mask-image-fade { mask-image: linear-gradient(to right, transparent, black 15%, black 85%, transparent); -webkit-mask-image: linear-gradient(to right, transparent, black 15%, black 85%, transparent); }`}</style>
    </div>
  );
};
