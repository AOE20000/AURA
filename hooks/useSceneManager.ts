import { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import exifr from 'exifr';
import { Scene, Hotspot, Vector3, SceneVariant, SceneThumbnails } from '../types';
import { DEFAULT_SCENE_ID, PLACEHOLDER_IMAGE, TRANSLATIONS, VOID_SCENE_ID, VOID_IMAGE_DATA, AUTH_TOKEN_KEY } from '../constants';

// Helper: Calculate Bearing
export const calculateBearing = (startLat: number, startLng: number, destLat: number, destLng: number): number => {
    const startLatRad = (startLat * Math.PI) / 180;
    const startLngRad = (startLng * Math.PI) / 180;
    const destLatRad = (destLat * Math.PI) / 180;
    const destLngRad = (destLng * Math.PI) / 180;

    const y = Math.sin(destLngRad - startLngRad) * Math.cos(destLatRad);
    const x = Math.cos(startLatRad) * Math.sin(destLatRad) -
              Math.sin(startLatRad) * Math.cos(destLatRad) * Math.cos(destLngRad - startLngRad);
    
    let brng = Math.atan2(y, x);
    let deg = (brng * 180) / Math.PI;
    return (deg + 360) % 360;
};

// Helper: Generate Thumbnail from File or URL
const createThumbnail = async (source: File | string, maxWidth: number = 320): Promise<string> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = maxWidth / img.width;
            canvas.width = maxWidth;
            canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                // Compress quality to 0.7 JPEG
                resolve(canvas.toDataURL('image/jpeg', 0.7)); 
            } else {
                resolve(""); 
            }
        };
        img.onerror = () => resolve(""); // Fail silently
        if (typeof source === 'string') {
            img.src = source;
        } else {
            img.src = URL.createObjectURL(source);
        }
    });
};

// Debounce helper for saving
const useDebounce = (value: any, delay: number) => {
    const [debouncedValue, setDebouncedValue] = useState(value);
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        return () => clearTimeout(handler);
    }, [value, delay]);
    return debouncedValue;
};

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline';

export const useSceneManager = (language: 'zh' | 'en') => {
  // Initialize empty, will load from server
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [homeSceneId, setHomeSceneId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [importProgress, setImportProgress] = useState<{current: number, total: number} | null>(null);
  const [visitorId, setVisitorId] = useState<string | null>(null);
  
  // New state for system initialization status (Default true to prevent premature flicker)
  const [isSystemInitialized, setIsSystemInitialized] = useState<boolean>(true);

  const processedSceneIds = useRef<Set<string>>(new Set());
  const isDataLoaded = useRef(false); // Tracks if initial fetch is complete AND successful
  const loadedDataSignature = useRef<string | null>(null); // Tracks the signature of data loaded from server

  // Helper to create the Void Scene
  const createVoidScene = () => ({
        id: VOID_SCENE_ID,
        name: "SYSTEM STANDBY",
        imageData: VOID_IMAGE_DATA,
        thumbnailData: VOID_IMAGE_DATA,
        hotspots: [],
        description: "No input data detected.",
        marked: false,
        northOffset: 0,
        captureTime: new Date().toISOString(),
        variants: []
  });

  // Upload Helper
  const uploadFile = async (file: File): Promise<{ url: string, thumb1x?: string, thumb2x?: string } | null> => {
      const formData = new FormData();
      formData.append('file', file);
      
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      
      try {
          const res = await fetch('/api/upload', {
              method: 'POST',
              headers: {
                  ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: formData
          });
          if (!res.ok) {
              if (res.status === 401 || res.status === 403) setSaveStatus('error');
              throw new Error("Upload failed");
          }
          const data = await res.json();
          return { 
              url: data.url, 
              thumb1x: data.thumb1x, 
              thumb2x: data.thumb2x 
          }; 
      } catch (err) {
          console.error("Upload Error (Local mode only):", err);
          return null;
      }
  };

  // Shared Optimizer: Processes chunks asynchronously to unblock main thread
  const optimizeScenesList = async (rawScenes: Scene[], shouldUpdateStateIncremental: boolean = false): Promise<Scene[]> => {
      const total = rawScenes.length;
      if (total === 0) return [];

      setImportProgress({ current: 0, total });
      const processedScenes: Scene[] = [];
      const BATCH_SIZE = 5; 

      for (let i = 0; i < total; i += BATCH_SIZE) {
          const batch = rawScenes.slice(i, i + BATCH_SIZE);
          
          const batchResults = await Promise.all(batch.map(async (scene: Scene) => {
              // 1. Optimize Main Image
              let finalImageData = scene.imageData;
              let finalThumbnail = scene.thumbnailData;
              let finalThumbnails = scene.thumbnails;

              // Ensure thumbnail exists if we have image data
              if (!finalThumbnail && finalImageData && scene.id !== VOID_SCENE_ID) {
                  try {
                      finalThumbnail = await createThumbnail(finalImageData);
                  } catch (e) { console.warn("Thumb gen failed", e); }
              }

              if (finalImageData && finalImageData.startsWith('data:')) {
                  try {
                      const res = await fetch(finalImageData);
                      const blob = await res.blob();
                      const file = new File([blob], `img_${uuidv4()}.jpg`, { type: blob.type });
                      const uploadResult = await uploadFile(file);
                      if (uploadResult) {
                          finalImageData = uploadResult.url;
                          if (uploadResult.thumb1x && uploadResult.thumb2x) {
                              finalThumbnails = { thumb1x: uploadResult.thumb1x, thumb2x: uploadResult.thumb2x };
                          }
                      }
                  } catch (e) {
                      console.warn(`Failed to upload base64 image for scene ${scene.id}`, e);
                  }
              }

              // 2. Optimize Variants
              let finalVariants = scene.variants;
              if (finalVariants && finalVariants.length > 0) {
                  finalVariants = await Promise.all(finalVariants.map(async (v) => {
                      let vData = v.imageData;
                      let vThumb = v.thumbnailData;
                      let vThumbnails = v.thumbnails;
                      
                      if (!vThumb && vData) {
                          try { vThumb = await createThumbnail(vData); } catch(e) {}
                      }

                      if (vData && vData.startsWith('data:')) {
                           try {
                               const res = await fetch(vData);
                               const blob = await res.blob();
                               const file = new File([blob], `var_${uuidv4()}.jpg`, { type: blob.type });
                               const uploadResult = await uploadFile(file);
                               if (uploadResult) {
                                   vData = uploadResult.url;
                                   if (uploadResult.thumb1x && uploadResult.thumb2x) {
                                       vThumbnails = { thumb1x: uploadResult.thumb1x, thumb2x: uploadResult.thumb2x };
                                   }
                               }
                           } catch (e) {
                               console.warn(`Failed to upload base64 image for variant ${v.id}`, e);
                           }
                      }
                      return { ...v, imageData: vData, thumbnailData: vThumb, thumbnails: vThumbnails };
                  }));
              }

              return { ...scene, imageData: finalImageData, thumbnailData: finalThumbnail, thumbnails: finalThumbnails, variants: finalVariants };
          }));

          processedScenes.push(...batchResults);
          
          // Optional: Update state incrementally for visual feedback during heavy loads
          if (shouldUpdateStateIncremental) {
              setScenes(prev => {
                  // Merge logic: replace existing by ID or append
                  const next = [...prev];
                  batchResults.forEach(newItem => {
                      const idx = next.findIndex(s => s.id === newItem.id);
                      if (idx >= 0) next[idx] = newItem;
                      else next.push(newItem);
                  });
                  return next;
              });
          }

          setImportProgress({ current: Math.min(i + BATCH_SIZE, total), total: total });
          
          // Yield to main thread to update UI
          await new Promise(resolve => setTimeout(resolve, 10));
      }
      
      setImportProgress(null);
      return processedScenes;
  };

  // 1. Load Data on Mount
  useEffect(() => {
    const fetchData = async () => {
        try {
            const res = await fetch('/api/scenes');
            if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
            const data = await res.json();
            
            // Set Visitor Fingerprint ID if returned
            if (data.visitorId) {
                setVisitorId(data.visitorId);
            }
            
            // Check System Initialization State
            if (typeof data.initialized !== 'undefined') {
                setIsSystemInitialized(data.initialized);
            }

            if (data.scenes && Array.isArray(data.scenes)) {
                // Optimization: If DB has legacy Base64, convert them now.
                const optimizedScenes = await optimizeScenesList(data.scenes, false);
                
                // If only void scene exists in DB (legacy cleanup) or no scenes, enforce Void state logic
                const hasRealScenes = optimizedScenes.length > 0 && optimizedScenes.some(s => s.id !== VOID_SCENE_ID);

                if (hasRealScenes) {
                    // Filter out any lingering Void scenes just in case
                    const cleanScenes = optimizedScenes.filter(s => s.id !== VOID_SCENE_ID);
                    setScenes(cleanScenes);
                    
                    const hid = data.homeSceneId || cleanScenes[0].id;
                    setHomeSceneId(hid);
                    setActiveSceneId(hid);
                    
                    loadedDataSignature.current = JSON.stringify({ scenes: cleanScenes, homeSceneId: hid });
                } else {
                     // Empty state -> Void Scene
                     const voidScene = createVoidScene();
                     setScenes([voidScene]);
                     setActiveSceneId(voidScene.id);
                     setHomeSceneId(voidScene.id);
                     loadedDataSignature.current = JSON.stringify({ scenes: [voidScene], homeSceneId: voidScene.id });
                }

                isDataLoaded.current = true; // Enable auto-save
            } else {
                throw new Error("Invalid data format received");
            }
        } catch (err) {
            console.warn("[AURA] Backend not detected. Starting in offline mode.");
            setSaveStatus('offline');
            
            const voidScene = createVoidScene();
            setScenes([voidScene]);
            setActiveSceneId(voidScene.id);
            setHomeSceneId(voidScene.id);
        }
    };
    fetchData();
  }, []); // Run once on mount


  // Manual Save Function
  const saveSystem = useCallback(async () => {
      if (!isDataLoaded.current) {
          console.warn("Save blocked: No valid data loaded from server.");
          return;
      }
      
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      setSaveStatus('saving');
      
      try {
          // If we are saving the Void Scene, effectively we are saving "empty" state, 
          // but we save it as is so reload works.
          const payload = { scenes, homeSceneId };
          const currentSignature = JSON.stringify(payload);
          
          const res = await fetch('/api/scenes', {
              method: 'POST',
              headers: { 
                  'Content-Type': 'application/json',
                  ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: JSON.stringify(payload)
          });
          
          if (!res.ok) {
              if (res.status === 401 || res.status === 403) {
                  console.error("Save failed: Unauthorized");
              }
              throw new Error(res.statusText);
          }
          
          loadedDataSignature.current = currentSignature;
          
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);
          console.log("[SYSTEM] Manual Save Successful");
      } catch (err) {
          setSaveStatus('error');
      }
  }, [scenes, homeSceneId]);

  // 2. Auto-Save Logic (Debounced)
  const debouncedScenes = useDebounce(scenes, 2000);
  const debouncedHomeId = useDebounce(homeSceneId, 2000);

  useEffect(() => {
      if (!isDataLoaded.current) return;
      
      const currentSignature = JSON.stringify({ scenes: debouncedScenes, homeSceneId: debouncedHomeId });
      
      if (currentSignature === loadedDataSignature.current) {
          return;
      }

      const performAutoSave = async () => {
          setSaveStatus('saving');
          const token = localStorage.getItem(AUTH_TOKEN_KEY);
          try {
              const res = await fetch('/api/scenes', {
                  method: 'POST',
                  headers: { 
                      'Content-Type': 'application/json',
                      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                  },
                  body: JSON.stringify({ scenes: debouncedScenes, homeSceneId: debouncedHomeId })
              });
              
              if (!res.ok) throw new Error(res.statusText);

              loadedDataSignature.current = currentSignature;
              
              setSaveStatus('saved');
              setTimeout(() => setSaveStatus('idle'), 2000);
          } catch (err) {
              console.error("Auto-save failed", err);
              setSaveStatus('error');
          }
      };
      
      performAutoSave();
  }, [debouncedScenes, debouncedHomeId]);


  // Import Data Handler
  const importScenes = async (importedData: any) => {
      setSaveStatus('saving');
      try {
          if (!importedData.scenes || !Array.isArray(importedData.scenes)) throw new Error("Invalid data format");

          // Use shared optimizer
          const processedScenes = await optimizeScenesList(importedData.scenes, false);
          
          // Remove void scene if present in import or replace current
          const realScenes = processedScenes.filter(s => s.id !== VOID_SCENE_ID);
          
          if (realScenes.length === 0) {
              const voidScene = createVoidScene();
              setScenes([voidScene]);
              setHomeSceneId(voidScene.id);
              return { scenes: [voidScene], homeSceneId: voidScene.id };
          }

          processedSceneIds.current.clear();
          setScenes(realScenes);
          
          let newHomeId = importedData.homeSceneId;
          if (!newHomeId && realScenes.length > 0) newHomeId = realScenes[0].id;
          if (newHomeId) setHomeSceneId(newHomeId);
          
          setSaveStatus('saved');
          setTimeout(() => setSaveStatus('idle'), 2000);

          return { scenes: realScenes, homeSceneId: newHomeId };
      } catch (err) {
          console.error("Import failed:", err);
          setSaveStatus('error');
          setImportProgress(null);
          throw err;
      }
  };

  // EXIF Parsing Logic (Existing)
  useEffect(() => {
    const scanMetadata = async () => {
        let hasUpdates = false;
        const updates: Record<string, Partial<Scene>> = {};

        const candidates = scenes.filter(s => !processedSceneIds.current.has(s.id) && s.id !== VOID_SCENE_ID);
        if (candidates.length === 0) return;

        candidates.forEach(s => processedSceneIds.current.add(s.id));

        // Use Promise.allSettled or limit concurrency here if scenes are added rapidly
        await Promise.all(candidates.map(async (scene) => {
            try {
                const output = await exifr.parse(scene.imageData, ['GPSLatitude', 'GPSLongitude', 'GPSAltitude', 'DateTimeOriginal']);
                if (!output) return;

                const sceneUpdates: Partial<Scene> = {};
                let updated = false;

                if (output.GPSLatitude && output.GPSLongitude) {
                    const toDecimal = (val: any) => {
                        if (typeof val === 'number') return val;
                        if (Array.isArray(val) && val.length >= 3) return val[0] + (val[1] / 60) + (val[2] / 3600);
                        return parseFloat(val);
                    };
                    const lat = toDecimal(output.GPSLatitude);
                    const lng = toDecimal(output.GPSLongitude);
                    const alt = output.GPSAltitude ? parseFloat(output.GPSAltitude) : undefined;
                    
                    if (!isNaN(lat) && !isNaN(lng) && (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001)) {
                        sceneUpdates.location = { lat, lng, altitude: alt };
                        updated = true;
                    }
                }
                
                if (output.DateTimeOriginal) {
                    sceneUpdates.captureTime = new Date(output.DateTimeOriginal).toISOString();
                    updated = true;
                }

                if (updated) {
                    updates[scene.id] = sceneUpdates;
                    hasUpdates = true;
                }
            } catch (e) { }
        }));

        if (hasUpdates) {
            setScenes(prev => prev.map(s => updates[s.id] ? { ...s, ...updates[s.id] } : s));
        }
    };

    const timer = setTimeout(scanMetadata, 1000);
    return () => clearTimeout(timer);
  }, [scenes]);

  // Actions
  const addScenes = (files: FileList) => {
    const t = TRANSLATIONS[language];
    const newScenes: Scene[] = [];
    const processors: Promise<void>[] = [];

    Array.from(files).forEach((file) => {
        processors.push(new Promise(async (resolve) => {
            let gpsData: Scene['location'] = undefined;
            let captureTime = new Date().toISOString();
            
            try {
                const output = await exifr.parse(file, ['GPSLatitude', 'GPSLongitude', 'GPSAltitude', 'DateTimeOriginal']);
                if (output) {
                    const toDecimal = (val: any) => {
                        if (typeof val === 'number') return val;
                        if (Array.isArray(val) && val.length >= 3) return val[0] + (val[1] / 60) + (val[2] / 3600);
                        if (typeof val === 'string') return parseFloat(val) || null;
                        return null;
                    };
                    const lat = toDecimal(output.GPSLatitude);
                    const lng = toDecimal(output.GPSLongitude);
                    const alt = output.GPSAltitude ? parseFloat(output.GPSAltitude) : undefined;
                    if (lat !== null && lng !== null) gpsData = { lat, lng, altitude: alt };
                    if (output.DateTimeOriginal) captureTime = new Date(output.DateTimeOriginal).toISOString();
                }
            } catch (err) { console.warn(err); }

            let finalImageUrl = '';
            const localUrl = URL.createObjectURL(file);
            finalImageUrl = localUrl;

            // Generate thumbnail immediately from file (Client fallback)
            const thumbnailData = await createThumbnail(file);
            let thumbnails: SceneThumbnails | undefined = undefined;

            const uploadResult = await uploadFile(file);
            if (uploadResult) {
                finalImageUrl = uploadResult.url;
                if (uploadResult.thumb1x && uploadResult.thumb2x) {
                    thumbnails = { thumb1x: uploadResult.thumb1x, thumb2x: uploadResult.thumb2x };
                }
            }

            newScenes.push({
                id: uuidv4(),
                name: file.name.replace(/\.[^/.]+$/, "") || `${t.newScenePrefix}`,
                imageData: finalImageUrl,
                thumbnailData, // Store the client thumbnail as backup
                thumbnails, // Store server thumbnails if available
                hotspots: [],
                northOffset: 0,
                captureTime,
                location: gpsData,
                variants: []
            });
            
            resolve();
        }));
    });

    Promise.all(processors).then(() => {
        if (newScenes.length > 0) {
            // VOID LOGIC: If we are currently in VOID state, replace it with new scenes.
            // Otherwise, append.
            setScenes(prev => {
                const isVoid = prev.length === 1 && prev[0].id === VOID_SCENE_ID;
                if (isVoid) return newScenes;
                return [...prev, ...newScenes];
            });

            // If we were in void (or empty), switch to the first new scene
            const currentIsVoid = (scenes.length === 1 && scenes[0].id === VOID_SCENE_ID) || scenes.length === 0;
            if (currentIsVoid) {
                 setActiveSceneId(newScenes[0].id);
                 setHomeSceneId(newScenes[0].id);
            }
        }
    });
  };

  const replaceSceneImage = async (sceneId: string, file: File) => {
      // Don't replace void scene image directly, user should add new scene instead, 
      // but if they try to "replace" the void scene, treat it as adding.
      if (sceneId === VOID_SCENE_ID) {
          addScenes(createFileList(file));
          return;
      }

      const localUrl = URL.createObjectURL(file);
      const thumbnailData = await createThumbnail(file);

      // Optimistic update
      setScenes(prev => prev.map(s => s.id === sceneId ? { ...s, imageData: localUrl, thumbnailData, thumbnails: undefined } : s));
      
      const uploadResult = await uploadFile(file);
      if (uploadResult) {
          let newThumbnails: SceneThumbnails | undefined = undefined;
          if (uploadResult.thumb1x && uploadResult.thumb2x) {
              newThumbnails = { thumb1x: uploadResult.thumb1x, thumb2x: uploadResult.thumb2x };
          }

          setScenes(prev => prev.map(s => s.id === sceneId ? { ...s, imageData: uploadResult.url, thumbnails: newThumbnails } : s));
          URL.revokeObjectURL(localUrl);
      }
  };

  // Helper for single file to FileList
  const createFileList = (file: File) => {
      const dt = new DataTransfer();
      dt.items.add(file);
      return dt.files;
  }

  const deleteScene = (id: string) => {
    // If it's the void scene, do nothing
    if (id === VOID_SCENE_ID) return;

    // Filter out the deleted one
    const remaining = scenes.filter(s => s.id !== id);
    // Also filter out Void scene if it somehow exists in the list alongside real ones
    const realScenes = remaining.filter(s => s.id !== VOID_SCENE_ID);

    if (realScenes.length === 0) {
        // No real scenes left. Inject Void.
        const voidScene = createVoidScene();
        setScenes([voidScene]);
        setActiveSceneId(voidScene.id);
        setHomeSceneId(voidScene.id);
    } else {
        setScenes(realScenes);
        // Clean up hotspots pointing to deleted scene
        setScenes(prev => prev.map(s => ({
            ...s,
            hotspots: s.hotspots.filter(h => h.targetSceneId !== id)
        })));
        
        if (activeSceneId === id) setActiveSceneId(realScenes[0].id);
        if (homeSceneId === id) setHomeSceneId(realScenes[0].id);
    }
  };

  const addLayer = async (sceneId: string, files: FileList) => {
    if (sceneId === VOID_SCENE_ID) return; 

    const newVariants: SceneVariant[] = [];
    await Promise.all(Array.from(files).map(async (file) => {
        let captureTime = new Date().toISOString();
        try {
            const output = await exifr.parse(file, ['DateTimeOriginal']);
            if (output?.DateTimeOriginal) captureTime = new Date(output.DateTimeOriginal).toISOString();
        } catch (e) { }

        let url = URL.createObjectURL(file);
        const thumbnailData = await createThumbnail(file);
        let thumbnails: SceneThumbnails | undefined = undefined;

        const uploadResult = await uploadFile(file);
        if (uploadResult) {
            url = uploadResult.url;
            if (uploadResult.thumb1x && uploadResult.thumb2x) {
                thumbnails = { thumb1x: uploadResult.thumb1x, thumb2x: uploadResult.thumb2x };
            }
        }

        newVariants.push({
            id: uuidv4(),
            label: file.name,
            imageData: url,
            thumbnailData,
            thumbnails,
            captureTime
        });
    }));

    setScenes(prev => prev.map(s => {
        if (s.id !== sceneId) return s;
        let currentVariants = s.variants ? [...s.variants] : [];
        if (currentVariants.length === 0) {
            currentVariants.push({
                id: uuidv4(),
                label: s.name,
                imageData: s.imageData,
                thumbnailData: s.thumbnailData,
                thumbnails: s.thumbnails,
                captureTime: s.captureTime
            });
        }
        return { ...s, variants: [...currentVariants, ...newVariants] };
    }));
  };

  const deleteLayer = (sceneId: string, variantId: string) => {
      setScenes(prev => prev.map(s => {
          if (s.id !== sceneId) return s;
          return { ...s, variants: s.variants?.filter(v => v.id !== variantId) || [] };
      }));
  };

  const renameLayer = (sceneId: string, variantId: string, newLabel: string) => {
      setScenes(prev => prev.map(s => {
          if (s.id !== sceneId) return s;
          if (variantId === 'single-view') {
               const newVariant = {
                   id: uuidv4(),
                   label: newLabel,
                   imageData: s.imageData,
                   thumbnailData: s.thumbnailData,
                   thumbnails: s.thumbnails,
                   captureTime: s.captureTime
               };
               return { ...s, variants: [newVariant] };
          }
          return {
              ...s,
              variants: s.variants?.map(v => v.id === variantId ? { ...v, label: newLabel } : v) || []
          };
      }));
  };

  const switchLayer = (sceneId: string, variantId: string) => {
      const scene = scenes.find(s => s.id === sceneId);
      if (!scene || !scene.variants) return;
      const variant = scene.variants.find(v => v.id === variantId);
      if (!variant) return;

      setScenes(prev => prev.map(s => {
          if (s.id !== sceneId) return s;
          return { 
              ...s, 
              imageData: variant.imageData, 
              thumbnailData: variant.thumbnailData, 
              thumbnails: variant.thumbnails,
              captureTime: variant.captureTime 
          };
      }));
  };

  const updateSceneRotation = (id: string, degrees: number) => {
    setScenes(prev => prev.map(s => s.id === id ? { ...s, northOffset: degrees } : s));
  };

  const addHotspot = (sceneId: string, position: Vector3) => {
      if (sceneId === VOID_SCENE_ID) return;
      setScenes(prev => prev.map(s => {
          if (s.id !== sceneId) return s;
          return { ...s, hotspots: [...s.hotspots, { id: uuidv4(), position, targetSceneId: null, label: 'MARKER' }] };
      }));
  };

  const updateHotspotPos = (sceneId: string, hotspotId: string, position: Vector3) => {
      setScenes(prev => prev.map(s => {
          if (s.id !== sceneId) return s;
          return { ...s, hotspots: s.hotspots.map(h => h.id === hotspotId ? { ...h, position } : h) };
      }));
  };

  return {
    scenes, setScenes,
    activeSceneId, setActiveSceneId,
    homeSceneId, setHomeSceneId,
    addScenes, replaceSceneImage, deleteScene,
    addLayer, deleteLayer, renameLayer, switchLayer,
    updateSceneRotation,
    addHotspot, updateHotspotPos,
    processedSceneIds,
    saveSystem, saveStatus,
    importScenes, importProgress,
    visitorId,
    isSystemInitialized // Exported for UI
  };
};