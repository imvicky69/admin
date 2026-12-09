import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { getStoredApiBase, getStoredApiKey } from "@/data/wallpaperStudioService";

export interface NotificationCampaignDoc {
  id: string;
  appId: string;
  topic: string;
  title: string;
  body: string;
  route: string;
  imageUrl?: string | null;
  dryRun: boolean;
  status: "sent" | "dry_run" | string;
  messageId?: string;
  sentBy?: string;
  sentAt?: unknown;
}

export interface SendNotificationPayload {
  appId: string;
  topic: string;
  title: string;
  body: string;
  route: string;
  imageUrl?: string;
  dryRun?: boolean;
}

export interface SendNotificationResponse {
  ok: boolean;
  campaignId: string;
  messageId: string;
  dryRun: boolean;
  topic: string;
  error?: string;
}

export const NOTIFICATION_TOPICS = [
  {
    value: "xweetgames_test",
    label: "Test Topic (xweetgames_test)",
    description: "Safe test channel for QA devices before live broadcast.",
  },
  {
    value: "xweetgames_all",
    label: "All Players (xweetgames_all)",
    description: "Broadcast to all players with general notifications enabled.",
  },
  {
    value: "xweetgames_daily",
    label: "Daily Challenge Subscribers (xweetgames_daily)",
    description: "Players opted in to daily Wordle & Word Ladder nudges.",
  },
  {
    value: "xweetgames_updates",
    label: "Release Updates (xweetgames_updates)",
    description: "New app version or major game drop announcements.",
  },
];

export const DEEP_LINK_ROUTES = [
  { value: "hub", label: "Game Hub (Home)" },
  { value: "wordle_daily", label: "Daily Wordle" },
  { value: "wordle", label: "Wordle Lobby" },
  { value: "word_ladder_daily", label: "Daily Word Ladder" },
  { value: "word_ladder", label: "Word Ladder Lobby" },
  { value: "arrow_escape", label: "Arrow Escape" },
  { value: "tilt", label: "TILT." },
  { value: "bingo", label: "BINGO" },
  { value: "store_update", label: "Play Store Update Page" },
];

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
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

export async function sendNotificationCampaign(
  payload: SendNotificationPayload
): Promise<SendNotificationResponse> {
  const base = getStoredApiBase();
  const headers = await buildAuthHeaders();
  const res = await fetch(`${base}/v1/notifications/send`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<SendNotificationResponse>;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Failed to send notification (${res.status})`);
  }
  return data as SendNotificationResponse;
}

export function subscribeToNotificationCampaigns(
  onData: (items: NotificationCampaignDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, "notification_campaigns"),
    orderBy("sentAt", "desc"),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          appId: String(raw.appId || "xweetgames"),
          topic: String(raw.topic || ""),
          title: String(raw.title || ""),
          body: String(raw.body || ""),
          route: String(raw.route || "hub"),
          imageUrl: typeof raw.imageUrl === "string" ? raw.imageUrl : null,
          dryRun: Boolean(raw.dryRun),
          status: String(raw.status || "sent"),
          messageId: typeof raw.messageId === "string" ? raw.messageId : undefined,
          sentBy: typeof raw.sentBy === "string" ? raw.sentBy : undefined,
          sentAt: raw.sentAt ?? null,
        } satisfies NotificationCampaignDoc;
      });
      onData(items);
    },
    (err) => {
      console.error("Failed to subscribe to notification_campaigns:", err);
      onError?.(err);
    }
  );
}
