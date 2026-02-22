import { useState, useEffect, useRef } from 'react';

export const useGPS = () => {
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
  const errorCount = useRef(0);

  useEffect(() => {
    if ('geolocation' in navigator) {
       const onError = (err: GeolocationPositionError) => {
           console.warn("GPS Access Warning:", err.message);
           errorCount.current += 1;
           // Stop watching if we encounter persistent errors (e.g. Rate Limits or Timeouts) to prevent console flooding
           if (errorCount.current > 10) {
               navigator.geolocation.clearWatch(watchId);
               console.error("GPS Watch stopped due to excessive errors (429/Timeout).");
           }
       };

       const watchId = navigator.geolocation.watchPosition(
          (pos) => {
              setUserLocation({ 
                  lat: pos.coords.latitude, 
                  lng: pos.coords.longitude 
              });
              errorCount.current = 0; // Reset error count on success
          },
          onError,
          { 
              enableHighAccuracy: true, // Enabled High Accuracy as requested
              maximumAge: 5000, // Reduced max age to 5s for fresher data
              timeout: 20000 // Increased timeout to 20s to allow GPS lock
          }
       );
       return () => navigator.geolocation.clearWatch(watchId);
    }
  }, []);

  return { userLocation };
};