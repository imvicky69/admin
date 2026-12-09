import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/PageContainer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Bell,
  Send,
  FlaskConical,
  Clock,
  Sparkles,
  CheckCircle2,
  Smartphone,
  Save,
} from "lucide-react";
import {
  DEEP_LINK_ROUTES,
  NOTIFICATION_TOPICS,
  sendNotificationCampaign,
  subscribeToNotificationCampaigns,
  type NotificationCampaignDoc,
} from "@/data/notificationsService";
import { saveAppConfig, subscribeToAppConfigs } from "@/data/appConfigService";
import type { AppConfigDoc } from "@/types/appConfig";

function formatSentAt(val: unknown): string {
  if (!val) return "Just now";
  try {
    if (typeof (val as { toDate?: () => Date }).toDate === "function") {
      return (val as { toDate: () => Date }).toDate().toLocaleString();
    }
    if (typeof val === "string") {
      return new Date(val).toLocaleString();
    }
  } catch {}
  return "Recent";
}

export default function Notifications() {
  const [topic, setTopic] = React.useState("xweetgames_test");
  const [route, setRoute] = React.useState("wordle_daily");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const [campaigns, setCampaigns] = React.useState<NotificationCampaignDoc[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(true);

  // Daily cron settings synced to app_configs/xweetgames.customConfig
  const [gamesConfig, setGamesConfig] = React.useState<AppConfigDoc | null>(null);
  const [dailyEnabled, setDailyEnabled] = React.useState(false);
  const [dailyTitle, setDailyTitle] = React.useState("Today's Daily Puzzles Are Live");
  const [dailyBody, setDailyBody] = React.useState(
    "Fresh Wordle & Word Ladder challenges are ready — keep your streak alive!"
  );
  const [dailyRoute, setDailyRoute] = React.useState("wordle_daily");
  const [savingCron, setSavingCron] = React.useState(false);

  React.useEffect(() => {
    const unsub = subscribeToNotificationCampaigns(
      (items) => {
        setCampaigns(items);
        setLoadingHistory(false);
      },
      (err) => {
        setLoadingHistory(false);
        toast.error(`Failed to load campaigns: ${err.message}`);
      }
    );
    return () => unsub();
  }, []);

  React.useEffect(() => {
    const unsub = subscribeToAppConfigs((items) => {
      const found = items.find((a) => a.appId === "xweetgames");
      if (found) {
        setGamesConfig(found);
        const custom = found.customConfig || {};
        setDailyEnabled(custom.dailyNotificationEnabled === true);
        if (typeof custom.dailyNotificationTitle === "string" && custom.dailyNotificationTitle) {
          setDailyTitle(custom.dailyNotificationTitle);
        }
        if (typeof custom.dailyNotificationBody === "string" && custom.dailyNotificationBody) {
          setDailyBody(custom.dailyNotificationBody);
        }
        if (typeof custom.dailyNotificationRoute === "string" && custom.dailyNotificationRoute) {
          setDailyRoute(custom.dailyNotificationRoute);
        }
      }
    });
    return () => unsub();
  }, []);

  const applyPreset = (preset: {
    topic: string;
    route: string;
    title: string;
    body: string;
  }) => {
    setTopic(preset.topic);
    setRoute(preset.route);
    setTitle(preset.title);
    setBody(preset.body);
  };

  const handleSend = async (dryRun: boolean) => {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle || !cleanBody) {
      toast.error("Enter both a notification title and message body.");
      return;
    }

    if (!dryRun && topic !== "xweetgames_test") {
      const ok = window.confirm(
        `Send a LIVE push notification to topic "${topic}"?\n\n"${cleanTitle}"\n${cleanBody}`
      );
      if (!ok) return;
    }

    setSending(true);
    try {
      const res = await sendNotificationCampaign({
        appId: "xweetgames",
        topic,
        title: cleanTitle,
        body: cleanBody,
        route,
        imageUrl: imageUrl.trim() || undefined,
        dryRun,
      });
      toast.success(
        dryRun
          ? `Dry-run validated by FCM (${res.messageId})`
          : `Sent push notification to ${res.topic}!`
      );
      if (!dryRun) {
        setTitle("");
        setBody("");
        setImageUrl("");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send push notification");
    } finally {
      setSending(false);
    }
  };

  const handleSaveDailyCron = async () => {
    if (!gamesConfig) {
      toast.error("Seed Xweet Games in App Configs first.");
      return;
    }
    setSavingCron(true);
    try {
      await saveAppConfig({
        ...gamesConfig,
        customConfig: {
          ...(gamesConfig.customConfig || {}),
          dailyNotificationEnabled: dailyEnabled,
          dailyNotificationTitle: dailyTitle.trim(),
          dailyNotificationBody: dailyBody.trim(),
          dailyNotificationRoute: dailyRoute,
        },
      });
      toast.success("Saved 9:00 AM IST daily reminder settings");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save daily settings");
    } finally {
      setSavingCron(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Push Notifications"
        description="Broadcast FCM topic notifications to Xweet Games players and manage the scheduled 9:00 AM IST daily puzzle reminder."
        badge={
          <Badge variant="indigo" size="sm">
            FCM · xweetgames
          </Badge>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Composer & Daily Cron */}
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-primary" />
                Compose Campaign
              </CardTitle>
              <CardDescription>
                Dispatches via Firebase Cloud Messaging through <code>/v1/notifications/send</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    applyPreset({
                      topic: "xweetgames_daily",
                      route: "wordle_daily",
                      title: "Today's Daily Wordle is Ready",
                      body: "Solve today's 5-letter puzzle and keep your daily streak going!",
                    })
                  }
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1" />
                  Daily Wordle
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    applyPreset({
                      topic: "xweetgames_all",
                      route: "arrow_escape",
                      title: "New Dense Mazes in Arrow Escape",
                      body: "Pinch to zoom, untangle tall 32×20 boards, and earn 3-star clears.",
                    })
                  }
                >
                  Arrow Escape Update
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    applyPreset({
                      topic: "xweetgames_updates",
                      route: "store_update",
                      title: "Xweet Games v1.2.0 is Out",
                      body: "Update on Google Play for the new Game Hub & overhauled Arrow Escape.",
                    })
                  }
                >
                  Play Store Update
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="notif-topic">Target FCM Topic</Label>
                  <select
                    id="notif-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {NOTIFICATION_TOPICS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notif-route">Tap Deep-Link Destination</Label>
                  <select
                    id="notif-route"
                    value={route}
                    onChange={(e) => setRoute(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {DEEP_LINK_ROUTES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notif-title">Notification Title</Label>
                <Input
                  id="notif-title"
                  maxLength={120}
                  placeholder="e.g. Today's Daily Wordle is Live"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notif-body">Message Body</Label>
                <Textarea
                  id="notif-body"
                  rows={3}
                  maxLength={300}
                  placeholder="Short, clear message players see in the notification shade..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notif-image">Image URL (optional, https://)</Label>
                <Input
                  id="notif-image"
                  placeholder="https://..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={sending}
                  onClick={() => handleSend(true)}
                >
                  <FlaskConical className="w-3.5 h-3.5 mr-1.5" />
                  Dry Run Validate
                </Button>
                <Button
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(false)}
                >
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  {sending ? "Sending..." : "Send Push Notification"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Scheduled Daily Challenge Cron Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    Automated 9:00 AM IST Daily Reminder
                  </CardTitle>
                  <CardDescription>
                    Controls <code>dailyChallengeReminderCron</code> via <code>app_configs/xweetgames</code>.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={dailyEnabled ? "default" : "outline"}
                  onClick={() => setDailyEnabled((prev) => !prev)}
                >
                  {dailyEnabled ? "Active" : "Paused"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Daily Title</Label>
                  <Input
                    value={dailyTitle}
                    onChange={(e) => setDailyTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Destination</Label>
                  <select
                    value={dailyRoute}
                    onChange={(e) => setDailyRoute(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {DEEP_LINK_ROUTES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Daily Message</Label>
                <Textarea
                  rows={2}
                  value={dailyBody}
                  onChange={(e) => setDailyBody(e.target.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={savingCron || !gamesConfig}
                  onClick={handleSaveDailyCron}
                >
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {savingCron ? "Saving..." : "Save Daily Schedule"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Preview + Recent Campaigns */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-primary" />
                Android Shade Preview
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Xweet Games</span>
                  <span>now · /{route}</span>
                </div>
                <div className="text-sm font-semibold text-foreground">
                  {title.trim() || "Notification title preview"}
                </div>
                <div className="text-xs text-muted-foreground leading-relaxed">
                  {body.trim() || "Your message body will appear here on player devices."}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Recent Campaigns</CardTitle>
              <CardDescription>Live Firestore audit log from <code>notification_campaigns</code>.</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingHistory ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Loading campaign history...
                </p>
              ) : campaigns.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No notifications sent yet. Use Dry Run or Test Topic to send your first push.
                </p>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {campaigns.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-border p-3 space-y-1.5 bg-card"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs truncate">{c.title}</span>
                        <Badge
                          variant={c.dryRun ? "neutral" : "success"}
                          size="sm"
                        >
                          {c.dryRun ? "Dry Run" : (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Sent
                            </span>
                          )}
                        </Badge>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground line-clamp-2">
                        {c.body}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-muted-foreground font-mono">
                        <span>{c.topic} → {c.route}</span>
                        <span>{formatSentAt(c.sentAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
