import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  DEFAULT_APP_CONFIG_PRESETS,
  type AppConfigDoc,
} from "@/types/appConfig";

const COLLECTION_NAME = "app_configs";

export function normalizeAppSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  if (cleaned === "xweet-games") return "xweetgames";
  return cleaned;
}

export function getPublicConfigUrl(appId: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL || "https://api.xweet.in").replace(/\/$/, "");
  return `${base}/v1/apps/${normalizeAppSlug(appId)}/config`;
}

function hydrateDoc(id: string, data: Record<string, unknown>): AppConfigDoc {
  const rawUpdate = (data.update as Record<string, unknown>) || {};
  const rawMaint = (data.maintenance as Record<string, unknown>) || {};
  const rawAnn = (data.announcement as Record<string, unknown>) || {};

  return {
    schemaVersion: 1,
    appId: normalizeAppSlug(String(data.appId || id)),
    appName: String(data.appName || rawUpdate.title || id),
    packageName: String(data.packageName || ""),
    storeUrl: String(rawUpdate.storeUrl || data.storeUrl || ""),
    update: {
      latestVersion: String(rawUpdate.latestVersion || "1.0.0"),
      latestBuild: Math.max(1, Number(rawUpdate.latestBuild) || 1),
      minimumBuild: Math.max(1, Number(rawUpdate.minimumBuild) || 1),
      title: String(rawUpdate.title || data.appName || id),
      changelog: Array.isArray(rawUpdate.changelog)
        ? rawUpdate.changelog.map((item) => String(item ?? "")).filter(Boolean)
        : [],
      storeUrl: String(rawUpdate.storeUrl || data.storeUrl || ""),
    },
    maintenance: {
      enabled: Boolean(rawMaint.enabled),
      message: String(rawMaint.message || ""),
    },
    announcement: {
      enabled: Boolean(rawAnn.enabled),
      message: String(rawAnn.message || ""),
    },
    customConfig:
      data.customConfig && typeof data.customConfig === "object" && !Array.isArray(data.customConfig)
        ? (data.customConfig as Record<string, unknown>)
        : {},
    updatedAt: data.updatedAt ?? null,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : null,
  };
}

export function subscribeToAppConfigs(
  onData: (items: AppConfigDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTION_NAME));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => hydrateDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.appName.localeCompare(b.appName));
      onData(items);
    },
    (err) => {
      console.error("Failed to subscribe to app_configs:", err);
      onError?.(err);
    }
  );
}

export async function saveAppConfig(config: AppConfigDoc): Promise<void> {
  const appId = normalizeAppSlug(config.appId);
  if (!appId) {
    throw new Error("App ID slug is required.");
  }

  const ref = doc(db, COLLECTION_NAME, appId);
  const storeUrl = (config.update.storeUrl || config.storeUrl || "").trim();
  const payload = {
    schemaVersion: 1,
    appId,
    appName: config.appName.trim() || appId,
    packageName: config.packageName.trim(),
    storeUrl,
    update: {
      latestVersion: config.update.latestVersion.trim() || "1.0.0",
      latestBuild: Math.max(1, Math.floor(Number(config.update.latestBuild) || 1)),
      minimumBuild: Math.max(1, Math.floor(Number(config.update.minimumBuild) || 1)),
      title: config.update.title.trim() || config.appName.trim() || appId,
      changelog: config.update.changelog.map((c) => c.trim()).filter(Boolean),
      storeUrl,
    },
    maintenance: {
      enabled: Boolean(config.maintenance.enabled),
      message: config.maintenance.message.trim(),
    },
    announcement: {
      enabled: Boolean(config.announcement.enabled),
      message: config.announcement.message.trim(),
    },
    customConfig: config.customConfig || {},
    updatedAt: serverTimestamp(),
    updatedBy: auth.currentUser?.email || auth.currentUser?.uid || "suite-admin",
  };

  await setDoc(ref, payload, { merge: true });
}

export async function seedPresetAppConfig(appId = "xweetgames"): Promise<void> {
  const preset =
    DEFAULT_APP_CONFIG_PRESETS.find((p) => p.appId === appId) ||
    DEFAULT_APP_CONFIG_PRESETS[0];
  await saveAppConfig(preset);
}

export async function deleteAppConfig(appId: string): Promise<void> {
  const ref = doc(db, COLLECTION_NAME, normalizeAppSlug(appId));
  await deleteDoc(ref);
}
