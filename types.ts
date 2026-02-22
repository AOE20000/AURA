export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export interface Hotspot {
  id: string;
  position: Vector3;
  targetSceneId: string | null; // null if not yet linked
  label: string;
  variant?: 'default' | 'warning' | 'info'; // Special marking for hotspots
}

export interface SceneThumbnails {
  thumb1x: string;
  thumb2x: string;
}

export interface SceneVariant {
  id: string;
  label: string; // e.g., "2023-10-01", "Morning"
  imageData: string;
  thumbnailData?: string; // Client-side optimized small image (Base64)
  thumbnails?: SceneThumbnails; // Server-side responsive thumbnails
  captureTime?: string;
}

export interface Scene {
  id: string;
  name: string;
  imageData: string; // Base64 or URL (This is the CURRENTLY ACTIVE image)
  thumbnailData?: string; // Client-side optimized small image (Base64)
  thumbnails?: SceneThumbnails; // Server-side responsive thumbnails
  description?: string;
  hotspots: Hotspot[];
  marked?: boolean; // Special marking for scenes (e.g. Key Location)
  northOffset?: number; // Orientation correction in degrees (0-360)
  captureTime?: string; // ISO Timestamp of currently active image
  location?: {
    lat: number;
    lng: number;
    altitude?: number; // Altitude in meters
  };
  variants?: SceneVariant[]; // Array of time/version layers
}

export interface AppState {
  scenes: Scene[];
  activeSceneId: string | null;
  mode: 'view' | 'edit';
  isSidebarOpen: boolean;
}

export type Language = 'zh' | 'en';