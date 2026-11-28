import { auth } from "@/lib/firebase";

const DEFAULT_API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://api.xweet.in").replace(/\/$/, "");
const STORAGE_API_BASE_KEY = "xweet_studio_api_base";
const STORAGE_API_KEY_KEY = "xweet_studio_api_key";

export const FRESHWALLS_API = "https://premium-freshwalls.techburner.in/api/";

export const QUICK_TAGS = [
  "minimal",
  "4k",
  "dark",
  "abstract",
  "lockscreen",
  "amoled",
  "editorial",
  "desktop",
  "phone",
  "nature",
  "flower",
];

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "over", "into", "from", "that", "this",
  "your", "are", "was", "in", "on", "at", "to", "of", "by", "a", "an", "or",
]);

export type StudioMode = "dual" | "desktop" | "mobile";

export interface StudioStatusResponse {
  ok: boolean;
  suiteProjectId: string;
  projectId: string;
  clientEmail: string;
  bucketName: string;
  cdnDomain: string;
  desktopCategories: string[];
  mobileCategories: string[];
  authMethod?: string;
}

export interface WallpaperDoc {
  id: string;
  slug: string;
  title: string;
  description?: string;
  classification?: {
    category?: string;
    collection?: string;
    aspectRatio?: string;
    resolution?: string;
  };
  styling?: {
    dominantColor?: string;
    paletteHex?: string;
    palette?: string[];
    tags?: string[];
  };
  flags?: {
    isFeatured?: boolean;
    isNew?: boolean;
    hasPhoneCrop?: boolean;
    hasDedicatedPhone?: boolean;
  };
  storage?: {
    r2Key?: string;
    format?: string;
    phoneCropCoords?: { x: number; y: number; width: number; height: number };
  };
  urls?: {
    phone?: string;
    phoneThumbnail?: string;
    desktop?: string;
    desktopThumbnail?: string;
  };
  metadata?: {
    publishedAt?: string;
    createdAt?: number;
    source?: string;
    freshwallsId?: number;
  };
  _mode?: StudioMode;
  _r2Audit?: {
    desktop?: boolean | null;
    desktopThumbnail?: boolean | null;
    phone?: boolean | null;
    phoneThumbnail?: boolean | null;
  };
}

export interface StudioListingsResponse {
  ok: boolean;
  firestoreCount: number;
  r2Count: number;
  wallpapers: WallpaperDoc[];
  r2Objects: Array<{ key: string; size: number; lastModified: string | null }>;
}

export interface BridgeConfig {
  enabled: boolean;
  frequencyMinutes: number;
  limit: number;
  minShortSide: number;
  minBytes?: number;
  categoryId: string;
  colorId: string;
  query: string;
  modeOverride: "auto" | "mobile" | "dual" | "desktop";
  isNew: boolean;
  isFeatured: boolean;
  lastRunAt: number | null;
  lastRunStatus: string | null;
  lastRunUploaded?: number;
}

export interface BridgeRunRecord {
  id?: string;
  trigger: string;
  triggeredBy: string;
  dryRun: boolean;
  requestedLimit: number;
  uploadedCount: number;
  skippedExisting: number;
  skippedLowQuality: number;
  failedCount: number;
  pagesScanned: number;
  durationMs: number;
  status: string;
  startedAtMs: number;
  finishedAtMs: number;
  createdAt: string;
  sampleItems?: Array<Record<string, unknown>>;
}

export interface BridgeSyncedItem {
  id: string;
  identifier: number | string;
  title: string;
  slug: string;
  docId: string;
  mode: string;
  category: string;
  resolution: string;
  sourceUrl: string;
  thumbnailUrl?: string;
  uploadedAt: string;
  createdAtMs: number;
  trigger: string;
}

export interface BridgeStatusResponse {
  ok: boolean;
  config: BridgeConfig;
  nextRunAt: number | null;
  totalSynced: number;
  runs: BridgeRunRecord[];
  items: BridgeSyncedItem[];
}

export function getStoredApiBase(): string {
  try {
    return (localStorage.getItem(STORAGE_API_BASE_KEY) || DEFAULT_API_BASE).replace(/\/$/, "");
  } catch {
    return DEFAULT_API_BASE;
  }
}

export function setStoredApiBase(url: string) {
  try {
    const clean = url.trim().replace(/\/$/, "");
    if (clean) localStorage.setItem(STORAGE_API_BASE_KEY, clean);
    else localStorage.removeItem(STORAGE_API_BASE_KEY);
  } catch {}
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_API_KEY_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredApiKey(key: string) {
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(STORAGE_API_KEY_KEY, clean);
    else localStorage.removeItem(STORAGE_API_KEY_KEY);
  } catch {}
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      headers["Authorization"] = `Bearer ${token}`;
    } catch {}
  }
  const apiKey = getStoredApiKey();
  if (apiKey) {
    headers["x-api-key"] = apiKey;
  }
  return headers;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = getStoredApiBase();
  const authHeaders = await buildAuthHeaders();
  const mergedHeaders = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(authHeaders)) {
    if (!mergedHeaders.has(k)) mergedHeaders.set(k, v);
  }

  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: mergedHeaders,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 180)}`);
  }

  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || `Request failed with HTTP ${res.status}`));
  }

  return json as T;
}

export const studioApi = {
  getStatus: () => apiFetch<StudioStatusResponse>("/studio/status"),
  getListings: () => apiFetch<StudioListingsResponse>("/studio/listings"),
  publish: (formData: FormData) =>
    apiFetch<{
      ok: boolean;
      docId: string;
      slug: string;
      mode: string;
      uploadedAssets: Array<{ label: string; key: string; url: string; bytes: number; dims: string }>;
      document: WallpaperDoc;
    }>("/studio/publish", {
      method: "POST",
      body: formData,
    }),
  update: (payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; id: string; document: WallpaperDoc }>("/studio/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  toggleFlag: (id: string, flag: "isNew" | "isFeatured", value: boolean) =>
    apiFetch<{ ok: boolean }>("/studio/toggle-flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, flag, value }),
    }),
  deleteWallpaper: (id: string, slug: string, deleteR2 = true) =>
    apiFetch<{ ok: boolean; id: string; deletedKeys: string[] }>("/studio/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, slug, deleteR2 }),
    }),
  fetchR2ImageObjectUrl: async (key: string): Promise<string> => {
    const base = getStoredApiBase();
    const headers = await buildAuthHeaders();
    const res = await fetch(`${base}/studio/r2-image?key=${encodeURIComponent(key)}`, { headers });
    if (!res.ok) throw new Error(`Failed to load R2 master (${res.status})`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};

export const bridgeApi = {
  getStatus: () => apiFetch<BridgeStatusResponse>("/bridge/status"),
  saveConfig: (config: Partial<BridgeConfig>) =>
    apiFetch<{ ok: boolean; config: BridgeConfig }>("/bridge/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    }),
  runNow: (opts: { limit?: number; dryRun?: boolean } = {}) =>
    apiFetch<BridgeRunRecord & { ok: boolean; results: Array<Record<string, unknown>> }>("/bridge/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(opts),
    }),
};

// Shared metadata & canvas utilities (ported from local-studio)
export function slugify(str: string): string {
  return (str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function formatTitleFromFilename(filename: string): string {
  const noExt = filename.replace(/\.[^/.]+$/, "");
  const cleaned = noExt
    .replace(/[-_](4k|5k|8k|uhd|hd|wallpaper|lockscreen|mobile|desktop|companion|phone|\d+x\d+)/gi, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned
    .split(" ")
    .map((w, i) => {
      if (!w) return "";
      const l = w.toLowerCase();
      if (l === "oled" || l === "amoled") return l.toUpperCase();
      if (i > 0 && ["in", "the", "a", "an", "and", "or", "of", "for", "on", "at", "to", "with"].includes(l)) return l;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export function detectCategoryFromTitle(title: string, mode: StudioMode): string {
  const l = (title || "").toLowerCase();
  if (l.includes("oled") || l.includes("amoled") || l.includes("moonlit") || l.includes("night")) {
    return mode === "mobile" ? "AMOLED Mobile" : "Dark Abstract";
  }
  if (
    l.includes("flower") || l.includes("lily") || l.includes("rose") ||
    l.includes("lotus") || l.includes("tulip") || l.includes("daisy") ||
    l.includes("blossom") || l.includes("bloom")
  ) {
    return "flower";
  }
  if (l.includes("japan") || l.includes("anime") || l.includes("pagoda") || l.includes("ukiyo") || l.includes("koi")) {
    return "Anime Vertical";
  }
  if (l.includes("cat") || l.includes("dog") || l.includes("bird") || l.includes("portrait")) {
    return "Aesthetic Portrait";
  }
  if (
    l.includes("valley") || l.includes("mountain") || l.includes("hills") ||
    l.includes("sunset") || l.includes("sunrise") || l.includes("forest") ||
    l.includes("road") || l.includes("ocean") || l.includes("mist")
  ) {
    return mode === "mobile" ? "Nature Vertical" : "Cool Minimal";
  }
  if (l.includes("minimal")) return mode === "mobile" ? "Minimal Mobile" : "Warm Minimal";
  if (l.includes("pastel")) return "Pastel Abstract";
  if (l.includes("dark") || l.includes("midnight") || l.includes("shadow")) return "Dark Abstract";
  return mode === "mobile" ? "Lockscreen" : "Dark Abstract";
}

export function extractTagsFromTitle(title: string, category: string, mode: StudioMode): string[] {
  const titleWords = (title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const modeTags =
    mode === "mobile"
      ? ["mobile", "lockscreen", "phone"]
      : mode === "desktop"
      ? ["desktop", "4k", "minimal"]
      : ["desktop", "mobile", "lockscreen", "4k"];
  const catTag = (category || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return Array.from(new Set([...titleWords, catTag, ...modeTags].filter(Boolean))).slice(0, 10);
}

export function buildDescriptionFromTitle(title: string, category: string, mode: StudioMode): string {
  const target =
    mode === "mobile"
      ? "mobile lockscreens"
      : mode === "desktop"
      ? "wide 4K desktop displays"
      : "4K desktop displays and cropped mobile lockscreens";
  return `${title} — curated ${category.toLowerCase()} wallpaper crafted for ${target}.`;
}

export function extractPaletteFromImage(img: HTMLImageElement): string[] {
  const canvas = document.createElement("canvas");
  const size = 96;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return ["#111B2A", "#D99562", "#344153", "#F0E5D2"];
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  const step = 20;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = `${Math.floor(r / step) * step},${Math.floor(g / step) * step},${Math.floor(b / step) * step}`;
    const cur = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
    cur.r += r;
    cur.g += g;
    cur.b += b;
    cur.count += 1;
    buckets.set(key, cur);
  }

  const list = Array.from(buckets.values()).map((b) => {
    const r = Math.round(b.r / b.count);
    const g = Math.round(b.g / b.count);
    const bVal = Math.round(b.b / b.count);
    const mx = Math.max(r, g, bVal);
    const mn = Math.min(r, g, bVal);
    return { r, g, b: bVal, count: b.count, sat: mx === 0 ? 0 : (mx - mn) / mx };
  });

  if (!list.length) return ["#111B2A", "#D99562", "#344153", "#F0E5D2"];
  list.sort((a, b) => b.count - a.count);

  const dist = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) =>
    Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  const chosen = [list[0]];
  const vibrant = list
    .filter((x) => dist(list[0], x) >= 45)
    .sort((a, b) => b.sat * Math.log2(b.count + 2) - a.sat * Math.log2(a.count + 2));
  if (vibrant[0] && vibrant[0].sat > 0.15) chosen.push(vibrant[0]);

  for (const item of list) {
    if (chosen.length >= 5) break;
    if (chosen.every((c) => dist(c, item) >= 45)) chosen.push(item);
  }
  if (chosen.length < 4) {
    for (const item of list) {
      if (chosen.length >= 4) break;
      if (chosen.every((c) => dist(c, item) >= 20)) chosen.push(item);
    }
  }
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0").toUpperCase();
  return chosen.map((c) => `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`);
}

export function computeCropCoordsForImage(
  w: number,
  h: number,
  cropPosPct: number,
  cropAspect: "9:16" | "9:19.5"
): { x: number; y: number; width: number; height: number; horizontal: boolean; naturalW: number; naturalH: number } {
  const targetRatio = cropAspect === "9:16" ? 9 / 16 : 9 / 19.5;
  const currentRatio = w / h;
  if (currentRatio >= targetRatio) {
    const cropH = h;
    const cropW = Math.min(w, Math.round(h * targetRatio));
    const cropX = Math.round((cropPosPct / 100) * Math.max(0, w - cropW));
    return { x: cropX, y: 0, width: cropW, height: cropH, horizontal: true, naturalW: w, naturalH: h };
  }
  const cropW = w;
  const cropH = Math.min(h, Math.round(w / targetRatio));
  const cropY = Math.round((cropPosPct / 100) * Math.max(0, h - cropH));
  return { x: 0, y: cropY, width: cropW, height: cropH, horizontal: false, naturalW: w, naturalH: h };
}
