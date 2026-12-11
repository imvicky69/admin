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

export type SupportedNotificationAppId = "xweetgames" | "wallpapers";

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

export interface NotificationOption {
  value: string;
  label: string;
  description?: string;
}

export interface NotificationPreset {
  label: string;
  topic: string;
  route: string;
  title: string;
  body: string;
  highlight?: boolean;
}

export interface AppNotificationProfile {
  appId: SupportedNotificationAppId;
  label: string;
  description: string;
  testTopic: string;
  dailyTopic: string;
  cronFunctionName: string;
  defaultRoute: string;
  topics: NotificationOption[];
  routes: NotificationOption[];
  presets: NotificationPreset[];
  dailyDefaults: {
    title: string;
    body: string;
    route: string;
    autoPickNewest?: boolean;
  };
}

export const APP_NOTIFICATION_PROFILES: Record<
  SupportedNotificationAppId,
  AppNotificationProfile
> = {
  xweetgames: {
    appId: "xweetgames",
    label: "Xweet Games",
    description:
      "Broadcast FCM topic notifications to Xweet Games players and manage the scheduled 9:00 AM IST daily puzzle reminder.",
    testTopic: "xweetgames_test",
    dailyTopic: "xweetgames_daily",
    cronFunctionName: "dailyChallengeReminderCron",
    defaultRoute: "wordle_daily",
    topics: [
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
    ],
    routes: [
      { value: "hub", label: "Game Hub (Home)" },
      { value: "wordle_daily", label: "Daily Wordle" },
      { value: "wordle", label: "Wordle Lobby" },
      { value: "word_ladder_daily", label: "Daily Word Ladder" },
      { value: "word_ladder", label: "Word Ladder Lobby" },
      { value: "arrow_escape", label: "Arrow Escape" },
      { value: "tilt", label: "TILT." },
      { value: "bingo", label: "BINGO" },
      { value: "store_update", label: "Play Store Update Page" },
    ],
    presets: [
      {
        label: "Daily Wordle",
        highlight: true,
        topic: "xweetgames_daily",
        route: "wordle_daily",
        title: "Today's Daily Wordle is Ready",
        body: "Solve today's 5-letter puzzle and keep your daily streak going!",
      },
      {
        label: "Arrow Escape Update",
        topic: "xweetgames_all",
        route: "arrow_escape",
        title: "New Dense Mazes in Arrow Escape",
        body: "Pinch to zoom, untangle tall 32×20 boards, and earn 3-star clears.",
      },
      {
        label: "Play Store Update",
        topic: "xweetgames_updates",
        route: "store_update",
        title: "Xweet Games v1.2.0 is Out",
        body: "Update on Google Play for the new Game Hub & overhauled Arrow Escape.",
      },
    ],
    dailyDefaults: {
      title: "Today's Daily Puzzles Are Live",
      body: "Fresh Wordle & Word Ladder challenges are ready — keep your streak alive!",
      route: "wordle_daily",
    },
  },
  wallpapers: {
    appId: "wallpapers",
    label: "Xweet Wallpapers",
    description:
      "Broadcast FCM topic drops to Xweet Wallpapers users and configure the scheduled 9:00 AM IST daily wallpaper pick.",
    testTopic: "wallpapers_test",
    dailyTopic: "wallpapers_daily",
    cronFunctionName: "dailyWallpaperReminderCron",
    defaultRoute: "new_drops",
    topics: [
      {
        value: "wallpapers_test",
        label: "Test Topic (wallpapers_test)",
        description: "Safe QA channel for debug builds before live broadcast.",
      },
      {
        value: "wallpapers_all",
        label: "All Users (wallpapers_all)",
        description: "Broadcast to users with New Drops & Updates enabled.",
      },
      {
        value: "wallpapers_daily",
        label: "Daily Picks Subscribers (wallpapers_daily)",
        description: "Users opted in to daily curated wallpaper reminders.",
      },
      {
        value: "wallpapers_updates",
        label: "Release Updates (wallpapers_updates)",
        description: "App version drops, Clock Studio, and widget updates.",
      },
    ],
    routes: [
      { value: "home", label: "Wallpapers Feed (Home)" },
      { value: "new_drops", label: "Fresh Drops (ALL + New Top)" },
      { value: "featured", label: "Featured Feed" },
      { value: "wallpaper:", label: "Specific Wallpaper Preview (wallpaper:<id>)" },
      { value: "category:", label: "Category Filter (category:<name>)" },
      { value: "favorites", label: "Favorites Screen" },
      { value: "clock_studio", label: "Clock Widget Studio" },
      { value: "flip_clock", label: "Flip Clock Studio" },
      { value: "store_update", label: "Play Store Update Page" },
    ],
    presets: [
      {
        label: "Daily Wallpaper Drop",
        highlight: true,
        topic: "wallpapers_daily",
        route: "new_drops",
        title: "Today's Fresh Wallpaper Pick",
        body: "A crisp new minimal wallpaper just landed — tap to preview & apply.",
      },
      {
        label: "New AMOLED Pack",
        topic: "wallpapers_all",
        route: "category:AMOLED",
        title: "New Dark & AMOLED Drops",
        body: "Deep blacks and high-contrast abstracts crafted for OLED lockscreens.",
      },
      {
        label: "Clock Studio",
        topic: "wallpapers_all",
        route: "clock_studio",
        title: "Style Your Home Screen Clock",
        body: "Pair your favorite wallpaper with custom Apple & Flip Clock widgets.",
      },
      {
        label: "Play Store Update",
        topic: "wallpapers_updates",
        route: "store_update",
        title: "Xweet Wallpapers Update Available",
        body: "Update on Google Play for faster previews, widgets & curated drops.",
      },
    ],
    dailyDefaults: {
      title: "Today's Fresh Wallpaper Pick",
      body: "A new minimal drop is ready for your home & lock screen.",
      route: "new_drops",
      autoPickNewest: true,
    },
  },
};

export const NOTIFICATION_TOPICS = APP_NOTIFICATION_PROFILES.xweetgames.topics;
export const DEEP_LINK_ROUTES = APP_NOTIFICATION_PROFILES.xweetgames.routes;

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
    limit(50)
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
