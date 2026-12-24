// Public, non-secret configuration, generated per campus (white-label) from campus/<id>.json.
// Secrets (AI key, routing key, DB password) live only in the server function's environment.
import { CAMPUS } from './campus.gen';
declare const __UGNAV_CONFIG__: Partial<typeof defaults> | undefined;

const defaults = {
  DATA_API_URL: CAMPUS.api.dataApiUrl as string,
  API_URL: CAMPUS.api.apiUrl as string,
  VAPID_PUBLIC_KEY: CAMPUS.api.vapidPublicKey as string,
  // Vector basemaps (OpenFreeMap, OpenMapTiles schema, OSM data) and Esri World Imagery for satellite.
  STYLE_STREETS: 'https://tiles.openfreemap.org/styles/liberty',
  STYLE_DARK: 'https://tiles.openfreemap.org/styles/dark',
  SATELLITE_TILES: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  SATELLITE_ATTRIBUTION: 'Imagery © Esri, Maxar, Earthstar Geographics',
};

export const CONFIG = { ...defaults, ...(typeof __UGNAV_CONFIG__ !== 'undefined' ? __UGNAV_CONFIG__ : {}) };
export { CAMPUS };
declare const __ARCH3D__: boolean | undefined;
/** Draw architectural buildings instead of grey blocks (UG). */
export const ARCH3D: boolean = typeof __ARCH3D__ !== 'undefined' && !!__ARCH3D__;
declare const __PREVIEW__: boolean | undefined;
/** Separate test copy: no service worker, and a label on the map. */
export const PREVIEW: boolean = typeof __PREVIEW__ !== 'undefined' && !!__PREVIEW__;
export const APP_NAME = CAMPUS.appName;

// Campus frame ([lng, lat] order for MapLibre).
export const CAMPUS_CENTER = CAMPUS.center as unknown as [number, number];
export const CAMPUS_ZOOM = CAMPUS.zoom;
export const CAMPUS_BOUNDS = CAMPUS.bounds as unknown as [[number, number], [number, number]];
export const MAX_BOUNDS = CAMPUS.maxBounds as unknown as [[number, number], [number, number]];
export const SERVICE_AREA = CAMPUS.serviceArea;

// Features switched on per campus while they are piloted (UG first; KNUST, UCC and UHAS later).
// Each needs its campus database on migration 010.
const PILOT = ['ug'] as string[];
export const FEATURES = {
  campusPuzzle: PILOT.includes(CAMPUS.id),
  placeColors: PILOT.includes(CAMPUS.id),
};

/** A campus can have more than one site (UG: Legon and Korle Bu). One site means no switch is shown. */
export interface Site { id: string; label: string; anchor?: string; halfLat?: number; halfLng?: number; center?: [number, number]; zoom?: number }
export const SITES: Site[] = ((CAMPUS as any).sites as Site[] | undefined) ?? [];
