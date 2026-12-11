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
  Gamepad2,
  Image as ImageIcon,
} from "lucide-react";
import {
  APP_NOTIFICATION_PROFILES,
  sendNotificationCampaign,
  subscribeToNotificationCampaigns,
  type NotificationCampaignDoc,
  type SupportedNotificationAppId,
} from "@/data/notificationsService";
import { saveAppConfig, subscribeToAppConfigs } from "@/data/appConfigService";
import { DEFAULT_APP_CONFIG_PRESETS, type AppConfigDoc } from "@/types/appConfig";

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

function buildEffectiveRoute(baseRoute: string, paramValue: string): string {
  if (baseRoute === "wallpaper:" || baseRoute === "category:") {
    return `${baseRoute}${paramValue.trim()}`;
  }
  return baseRoute;
}

export default function Notifications() {
  const [selectedAppId, setSelectedAppId] =
    React.useState<SupportedNotificationAppId>("wallpapers");
  const profile = APP_NOTIFICATION_PROFILES[selectedAppId];

  const [topic, setTopic] = React.useState(profile.testTopic);
  const [route, setRoute] = React.useState(profile.defaultRoute);
  const [routeParam, setRouteParam] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const [campaigns, setCampaigns] = React.useState<NotificationCampaignDoc[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(true);
  const [historyFilter, setHistoryFilter] = React.useState<"current" | "all">("current");

  // All App Configs keyed by appId, plus daily cron state for active app
  const [appConfigsMap, setAppConfigsMap] = React.useState<Record<string, AppConfigDoc>>({});
  const [dailyEnabled, setDailyEnabled] = React.useState(false);
  const [dailyTitle, setDailyTitle] = React.useState(profile.dailyDefaults.title);
  const [dailyBody, setDailyBody] = React.useState(profile.dailyDefaults.body);
  const [dailyRoute, setDailyRoute] = React.useState(profile.dailyDefaults.route);
  const [dailyAutoPickNewest, setDailyAutoPickNewest] = React.useState(
    Boolean(profile.dailyDefaults.autoPickNewest)
  );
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
      const next: Record<string, AppConfigDoc> = {};
      for (const item of items) {
        next[item.appId] = item;
      }
      setAppConfigsMap(next);
    });
    return () => unsub();
  }, []);

  // Sync Daily Reminder form whenever selectedAppId or appConfigsMap updates
  React.useEffect(() => {
    const activeProfile = APP_NOTIFICATION_PROFILES[selectedAppId];
    const cfg = appConfigsMap[selectedAppId];
    const custom = cfg?.customConfig || {};

    setDailyEnabled(custom.dailyNotificationEnabled === true);
    setDailyTitle(
      typeof custom.dailyNotificationTitle === "string" && custom.dailyNotificationTitle
        ? custom.dailyNotificationTitle
        : activeProfile.dailyDefaults.title
    );
    setDailyBody(
      typeof custom.dailyNotificationBody === "string" && custom.dailyNotificationBody
        ? custom.dailyNotificationBody
        : activeProfile.dailyDefaults.body
    );
    setDailyRoute(
      typeof custom.dailyNotificationRoute === "string" && custom.dailyNotificationRoute
        ? custom.dailyNotificationRoute
        : activeProfile.dailyDefaults.route
    );
    setDailyAutoPickNewest(
      typeof custom.dailyNotificationAutoPickNewest === "boolean"
        ? custom.dailyNotificationAutoPickNewest
        : Boolean(activeProfile.dailyDefaults.autoPickNewest)
    );
  }, [selectedAppId, appConfigsMap]);

  const handleSelectApp = (nextAppId: SupportedNotificationAppId) => {
    if (nextAppId === selectedAppId) return;
    const nextProfile = APP_NOTIFICATION_PROFILES[nextAppId];
    setSelectedAppId(nextAppId);
    setTopic(nextProfile.testTopic);
    setRoute(nextProfile.defaultRoute);
    setRouteParam("");
    setTitle("");
    setBody("");
    setImageUrl("");
  };

  const applyPreset = (preset: {
    topic: string;
    route: string;
    title: string;
    body: string;
  }) => {
    setTopic(preset.topic);
    if (preset.route.startsWith("category:")) {
      setRoute("category:");
      setRouteParam(preset.route.slice("category:".length));
    } else if (preset.route.startsWith("wallpaper:")) {
      setRoute("wallpaper:");
      setRouteParam(preset.route.slice("wallpaper:".length));
    } else {
      setRoute(preset.route);
      setRouteParam("");
    }
    setTitle(preset.title);
    setBody(preset.body);
  };

  const effectiveRoute = buildEffectiveRoute(route, routeParam);

  const handleSend = async (dryRun: boolean) => {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle || !cleanBody) {
      toast.error("Enter both a notification title and message body.");
      return;
    }

    if ((route === "wallpaper:" || route === "category:") && !routeParam.trim()) {
      toast.error(
        route === "wallpaper:"
          ? "Enter a Wallpaper ID or slug for the deep link."
          : "Enter a Category name for the deep link."
      );
      return;
    }

    if (!dryRun && !topic.endsWith("_test")) {
      const ok = window.confirm(
        `Send a LIVE push notification to [${profile.label}] topic "${topic}"?\n\n"${cleanTitle}"\n${cleanBody}`
      );
      if (!ok) return;
    }

    setSending(true);
    try {
      const res = await sendNotificationCampaign({
        appId: selectedAppId,
        topic,
        title: cleanTitle,
        body: cleanBody,
        route: effectiveRoute,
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
    const existingOrPreset =
      appConfigsMap[selectedAppId] ||
      DEFAULT_APP_CONFIG_PRESETS.find((p) => p.appId === selectedAppId);

    if (!existingOrPreset) {
      toast.error(`Missing app config seed for ${selectedAppId}.`);
      return;
    }

    setSavingCron(true);
    try {
      await saveAppConfig({
        ...existingOrPreset,
        customConfig: {
          ...(existingOrPreset.customConfig || {}),
          dailyNotificationEnabled: dailyEnabled,
          dailyNotificationTitle: dailyTitle.trim(),
          dailyNotificationBody: dailyBody.trim(),
          dailyNotificationRoute: dailyRoute,
          ...(selectedAppId === "wallpapers"
            ? { dailyNotificationAutoPickNewest: dailyAutoPickNewest }
            : {}),
        },
      });
      toast.success(`Saved 9:00 AM IST daily reminder for ${profile.label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save daily settings");
    } finally {
      setSavingCron(false);
    }
  };

  const visibleCampaigns = React.useMemo(() => {
    if (historyFilter === "all") return campaigns;
    return campaigns.filter((c) => c.appId === selectedAppId);
  }, [campaigns, historyFilter, selectedAppId]);

  const dailyRouteOptions = profile.routes.filter(
    (r) => r.value !== "wallpaper:" && r.value !== "category:"
  );

  return (
    <PageContainer>
      <PageHeader
        title="Push Notifications"
        description={profile.description}
        badge={
          <Badge variant="indigo" size="sm">
            FCM · {selectedAppId}
          </Badge>
        }
      />

      {/* App Switcher */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <Button
          type="button"
          size="sm"
          variant={selectedAppId === "wallpapers" ? "default" : "outline"}
          onClick={() => handleSelectApp("wallpapers")}
        >
          <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
          Xweet Wallpapers
        </Button>
        <Button
          type="button"
          size="sm"
          variant={selectedAppId === "xweetgames" ? "default" : "outline"}
          onClick={() => handleSelectApp("xweetgames")}
        >
          <Gamepad2 className="w-3.5 h-3.5 mr-1.5" />
          Xweet Games
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Composer & Daily Cron */}
        <div className="lg:col-span-7 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-primary" />
                Compose Campaign · {profile.label}
              </CardTitle>
              <CardDescription>
                Dispatches via Firebase Cloud Messaging through <code>/v1/notifications/send</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {profile.presets.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.highlight && <Sparkles className="w-3.5 h-3.5 mr-1" />}
                    {preset.label}
                  </Button>
                ))}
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
                    {profile.topics.map((t) => (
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
                    onChange={(e) => {
                      setRoute(e.target.value);
                      setRouteParam("");
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {profile.routes.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(route === "wallpaper:" || route === "category:") && (
                <div className="space-y-1.5">
                  <Label htmlFor="notif-route-param">
                    {route === "wallpaper:" ? "Wallpaper ID or Slug" : "Category Name"}
                  </Label>
                  <Input
                    id="notif-route-param"
                    placeholder={
                      route === "wallpaper:"
                        ? "e.g. obsidian-wave or firestore doc id"
                        : "e.g. AMOLED, Minimal, Flowers"
                    }
                    value={routeParam}
                    onChange={(e) => setRouteParam(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="notif-title">Notification Title</Label>
                <Input
                  id="notif-title"
                  maxLength={120}
                  placeholder={profile.dailyDefaults.title}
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
                  placeholder="Short, clear message users see in the notification shade..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notif-image">Image URL (optional, https://)</Label>
                <Input
                  id="notif-image"
                  placeholder="https://cdn.xweet.in/wallpapers/thumbnails/..."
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

          {/* Scheduled Daily Reminder Cron Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    Automated 9:00 AM IST Daily Reminder
                  </CardTitle>
                  <CardDescription>
                    Controls <code>{profile.cronFunctionName}</code> via{" "}
                    <code>app_configs/{selectedAppId}</code>.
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
                    {dailyRouteOptions.map((r) => (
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

              {selectedAppId === "wallpapers" && (
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 bg-muted/30">
                  <div>
                    <p className="text-xs font-medium">Auto-pick newest wallpaper</p>
                    <p className="text-[11px] text-muted-foreground">
                      Attaches the latest wallpaper thumbnail &amp; direct{" "}
                      <code>wallpaper:&lt;id&gt;</code> deep link at 9:00 AM IST.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={dailyAutoPickNewest ? "default" : "outline"}
                    onClick={() => setDailyAutoPickNewest((prev) => !prev)}
                  >
                    {dailyAutoPickNewest ? "Enabled" : "Off"}
                  </Button>
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={savingCron}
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
              <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">{profile.label}</span>
                  <span>now · /{effectiveRoute}</span>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-foreground">
                      {title.trim() || "Notification title preview"}
                    </div>
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      {body.trim() || "Your message body will appear here on user devices."}
                    </div>
                  </div>
                  {/^https:\/\/.+/i.test(imageUrl.trim()) && (
                    <img
                      src={imageUrl.trim()}
                      alt="Notification preview"
                      className="w-12 h-12 rounded-lg object-cover border border-border shrink-0"
                    />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm">Recent Campaigns</CardTitle>
                  <CardDescription>
                    Live Firestore audit log from <code>notification_campaigns</code>.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={historyFilter === "current" ? "default" : "outline"}
                    onClick={() => setHistoryFilter("current")}
                  >
                    {selectedAppId}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={historyFilter === "all" ? "default" : "outline"}
                    onClick={() => setHistoryFilter("all")}
                  >
                    All
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loadingHistory ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  Loading campaign history...
                </p>
              ) : visibleCampaigns.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No notifications sent yet for this view. Use Dry Run or Test Topic to send your first push.
                </p>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {visibleCampaigns.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-border p-3 space-y-1.5 bg-card"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs truncate">{c.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant="neutral" size="sm">
                            {c.appId}
                          </Badge>
                          <Badge
                            variant={c.dryRun ? "neutral" : "success"}
                            size="sm"
                          >
                            {c.dryRun ? (
                              "Dry Run"
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Sent
                              </span>
                            )}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground line-clamp-2">
                        {c.body}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-muted-foreground font-mono">
                        <span>
                          {c.topic} → {c.route}
                        </span>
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
