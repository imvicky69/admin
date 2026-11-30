import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/PageContainer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Smartphone,
  Plus,
  Save,
  Copy,
  Check,
  Trash2,
  Rocket,
  AlertTriangle,
  Megaphone,
  Code2,
  ExternalLink,
  X,
  Sparkles,
} from "lucide-react";
import {
  DEFAULT_APP_CONFIG_PRESETS,
  type AppConfigDoc,
} from "@/types/appConfig";
import {
  subscribeToAppConfigs,
  saveAppConfig,
  seedPresetAppConfig,
  deleteAppConfig,
  getPublicConfigUrl,
  normalizeAppSlug,
} from "@/data/appConfigService";

export default function AppConfigs() {
  const [apps, setApps] = React.useState<AppConfigDoc[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedId, setSelectedId] = React.useState<string>("");
  const [draft, setDraft] = React.useState<AppConfigDoc | null>(null);
  const [customJsonText, setCustomJsonText] = React.useState("{}");
  const [customJsonError, setCustomJsonError] = React.useState("");
  const [newChangelogLine, setNewChangelogLine] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [copiedUrl, setCopiedUrl] = React.useState(false);

  // Add App Modal state
  const [addOpen, setAddOpen] = React.useState(false);
  const [newAppId, setNewAppId] = React.useState("");
  const [newAppName, setNewAppName] = React.useState("");
  const [newPackageName, setNewPackageName] = React.useState("");
  const [newStoreUrl, setNewStoreUrl] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    const unsub = subscribeToAppConfigs(
      (items) => {
        setApps(items);
        setLoading(false);
        setSelectedId((prev) => {
          if (prev && items.some((a) => a.appId === prev)) return prev;
          return items[0]?.appId || "";
        });
      },
      (err) => {
        setLoading(false);
        toast.error(`Failed to load app configs: ${err.message}`);
      }
    );
    return () => unsub();
  }, []);

  React.useEffect(() => {
    if (!selectedId) {
      setDraft(null);
      return;
    }
    const found = apps.find((a) => a.appId === selectedId);
    if (found) {
      setDraft(structuredClone(found));
      setCustomJsonText(JSON.stringify(found.customConfig || {}, null, 2));
      setCustomJsonError("");
    }
  }, [selectedId, apps]);

  const handleCustomJsonChange = (text: string) => {
    setCustomJsonText(text);
    try {
      const parsed = JSON.parse(text || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setCustomJsonError("Custom config must be a JSON object.");
        return;
      }
      setCustomJsonError("");
      setDraft((prev) => (prev ? { ...prev, customConfig: parsed } : prev));
    } catch {
      setCustomJsonError("Invalid JSON syntax.");
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    if (customJsonError) {
      toast.error("Fix custom config JSON before saving.");
      return;
    }

    setSaving(true);
    try {
      await saveAppConfig(draft);
      toast.success(`Saved remote config for ${draft.appName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save config");
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDefault = async (appId = "xweetgames") => {
    try {
      await seedPresetAppConfig(appId);
      setSelectedId(appId);
      toast.success(`Seeded ${appId} config in Firestore`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to seed preset");
    }
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = normalizeAppSlug(newAppId);
    if (!slug || slug.length < 2) {
      toast.error("Enter a valid app slug (e.g. xweetgames or wallpapers).");
      return;
    }

    setCreating(true);
    try {
      const preset = DEFAULT_APP_CONFIG_PRESETS.find((p) => p.appId === slug);
      const nextApp: AppConfigDoc = preset
        ? {
            ...preset,
            appName: newAppName.trim() || preset.appName,
            packageName: newPackageName.trim() || preset.packageName,
            storeUrl: newStoreUrl.trim() || preset.storeUrl,
            update: {
              ...preset.update,
              title: newAppName.trim() || preset.update.title,
              storeUrl: newStoreUrl.trim() || preset.update.storeUrl,
            },
          }
        : {
            schemaVersion: 1,
            appId: slug,
            appName: newAppName.trim() || slug,
            packageName: newPackageName.trim(),
            storeUrl: newStoreUrl.trim(),
            update: {
              latestVersion: "1.0.0",
              latestBuild: 1,
              minimumBuild: 1,
              title: newAppName.trim() || slug,
              changelog: ["Initial release"],
              storeUrl: newStoreUrl.trim(),
            },
            maintenance: { enabled: false, message: "" },
            announcement: { enabled: false, message: "" },
            customConfig: {},
          };

      await saveAppConfig(nextApp);
      setSelectedId(slug);
      setAddOpen(false);
      setNewAppId("");
      setNewAppName("");
      setNewPackageName("");
      setNewStoreUrl("");
      toast.success(`Created config for ${nextApp.appName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create app");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (appId: string) => {
    if (!window.confirm(`Delete remote config for '${appId}'?`)) return;
    try {
      await deleteAppConfig(appId);
      toast.success(`Deleted ${appId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleAddChangelog = () => {
    const trimmed = newChangelogLine.trim();
    if (!trimmed || !draft) return;
    setDraft({
      ...draft,
      update: {
        ...draft.update,
        changelog: [...draft.update.changelog, trimmed],
      },
    });
    setNewChangelogLine("");
  };

  const handleCopyEndpoint = async (appId: string) => {
    const url = getPublicConfigUrl(appId);
    await navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    toast.success("Copied public endpoint URL");
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const previewPayload = React.useMemo(() => {
    if (!draft) return "";
    return JSON.stringify(
      {
        schemaVersion: 1,
        appId: draft.appId,
        update: {
          latestVersion: draft.update.latestVersion,
          latestBuild: Number(draft.update.latestBuild) || 1,
          minimumBuild: Number(draft.update.minimumBuild) || 1,
          title: draft.update.title,
          changelog: draft.update.changelog,
          storeUrl: draft.update.storeUrl || draft.storeUrl,
        },
        maintenance: draft.maintenance,
        announcement: draft.announcement,
        ...(Object.keys(draft.customConfig || {}).length > 0
          ? { customConfig: draft.customConfig }
          : {}),
      },
      null,
      2
    );
  }, [draft]);

  return (
    <PageContainer>
      <PageHeader
        title="App Remote Configs"
        description="Uniform Firestore-backed release, maintenance, announcement, and extensible app configs served at api.xweet.in/v1/apps/:appId/config."
        badge={
          <Badge variant="indigo" size="sm">
            schemaVersion: 1
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            {!apps.some((a) => a.appId === "xweetgames") && (
              <Button variant="outline" size="sm" onClick={() => handleSeedDefault("xweetgames")}>
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                Seed Xweet Games
              </Button>
            )}
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add App
            </Button>
          </div>
        }
      />

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Loading app configs from Firestore...
          </CardContent>
        </Card>
      ) : apps.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <Smartphone className="w-10 h-10 mx-auto text-muted-foreground/60" />
            <div>
              <p className="text-base font-semibold">No apps configured yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Seed Xweet Games or add a new app slug to publish its remote config endpoint.
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <Button onClick={() => handleSeedDefault("xweetgames")}>
                <Sparkles className="w-4 h-4 mr-1.5" />
                Seed Xweet Games (v1.1.0)
              </Button>
              <Button variant="outline" onClick={() => setAddOpen(true)}>
                <Plus className="w-4 h-4 mr-1.5" />
                Custom App
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* App Selector Sidebar */}
          <div className="lg:col-span-4 space-y-3">
            {apps.map((appItem) => {
              const isSelected = appItem.appId === selectedId;
              const isForceRule = appItem.update.minimumBuild >= appItem.update.latestBuild;
              return (
                <button
                  key={appItem.appId}
                  type="button"
                  onClick={() => setSelectedId(appItem.appId)}
                  className={`w-full text-left rounded-xl border p-4 transition-all ${
                    isSelected
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm">{appItem.appName}</div>
                      <div className="text-xs text-muted-foreground font-mono mt-0.5">
                        /v1/apps/{appItem.appId}/config
                      </div>
                    </div>
                    <Badge variant={isSelected ? "indigo" : "neutral"} size="sm">
                      v{appItem.update.latestVersion} ({appItem.update.latestBuild})
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    <Badge variant={isForceRule ? "warning" : "success"} size="sm">
                      Min build {appItem.update.minimumBuild}
                    </Badge>
                    {appItem.maintenance.enabled && (
                      <Badge variant="destructive" size="sm">
                        Maintenance
                      </Badge>
                    )}
                    {appItem.announcement.enabled && (
                      <Badge variant="accent" size="sm">
                        Announcement
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* App Config Editor */}
          {draft && (
            <div className="lg:col-span-8 space-y-5">
              {/* Endpoint Bar & Save Action */}
              <Card>
                <CardContent className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-muted-foreground">
                      Public Config Endpoint
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <code className="text-xs font-mono bg-muted px-2.5 py-1 rounded-md truncate">
                        {getPublicConfigUrl(draft.appId)}
                      </code>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyEndpoint(draft.appId)}
                      >
                        {copiedUrl ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </Button>
                      <a
                        href={getPublicConfigUrl(draft.appId)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground"
                        title="Open endpoint"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(draft.appId)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-destructive" />
                    </Button>
                    <Button size="sm" onClick={handleSave} disabled={saving}>
                      <Save className="w-3.5 h-3.5 mr-1.5" />
                      {saving ? "Saving..." : "Publish Config"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Update Section */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Rocket className="w-4 h-4 text-primary" />
                        App Update & Versioning
                      </CardTitle>
                      <CardDescription>
                        Builds below <code>minimumBuild</code> show a force update when online; builds below <code>latestBuild</code> show an optional once-a-day update prompt.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>App Title</Label>
                      <Input
                        value={draft.update.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            appName: e.target.value,
                            update: { ...draft.update, title: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Package / Bundle ID</Label>
                      <Input
                        value={draft.packageName}
                        placeholder="in.xweet.games"
                        onChange={(e) =>
                          setDraft({ ...draft, packageName: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label>Latest Version</Label>
                      <Input
                        value={draft.update.latestVersion}
                        placeholder="1.1.0"
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            update: { ...draft.update, latestVersion: e.target.value },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Latest Build</Label>
                      <Input
                        type="number"
                        min={1}
                        value={draft.update.latestBuild}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            update: {
                              ...draft.update,
                              latestBuild: Number(e.target.value) || 1,
                            },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Minimum Required Build</Label>
                      <Input
                        type="number"
                        min={1}
                        value={draft.update.minimumBuild}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            update: {
                              ...draft.update,
                              minimumBuild: Number(e.target.value) || 1,
                            },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Store / Download URL</Label>
                    <Input
                      value={draft.update.storeUrl || draft.storeUrl}
                      placeholder="https://play.google.com/store/apps/details?id=in.xweet.games"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          storeUrl: e.target.value,
                          update: { ...draft.update, storeUrl: e.target.value },
                        })
                      }
                    />
                  </div>

                  {/* Changelog List Editor */}
                  <div className="space-y-2">
                    <Label>Changelog Bullets</Label>
                    <div className="space-y-2">
                      {draft.update.changelog.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            value={item}
                            onChange={(e) => {
                              const next = [...draft.update.changelog];
                              next[idx] = e.target.value;
                              setDraft({
                                ...draft,
                                update: { ...draft.update, changelog: next },
                              });
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const next = draft.update.changelog.filter((_, i) => i !== idx);
                              setDraft({
                                ...draft,
                                update: { ...draft.update, changelog: next },
                              });
                            }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Input
                        value={newChangelogLine}
                        placeholder="Add changelog note (e.g. Added Arrow Escape puzzle game)"
                        onChange={(e) => setNewChangelogLine(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddChangelog();
                          }
                        }}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={handleAddChangelog}>
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Add
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Maintenance & Announcement */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                        Maintenance
                      </CardTitle>
                      <Button
                        type="button"
                        size="sm"
                        variant={draft.maintenance.enabled ? "destructive" : "outline"}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            maintenance: {
                              ...draft.maintenance,
                              enabled: !draft.maintenance.enabled,
                            },
                          })
                        }
                      >
                        {draft.maintenance.enabled ? "Enabled" : "Disabled"}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Textarea
                      rows={3}
                      placeholder="Optional maintenance notice..."
                      value={draft.maintenance.message}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          maintenance: {
                            ...draft.maintenance,
                            message: e.target.value,
                          },
                        })
                      }
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-primary" />
                        Announcement
                      </CardTitle>
                      <Button
                        type="button"
                        size="sm"
                        variant={draft.announcement.enabled ? "default" : "outline"}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            announcement: {
                              ...draft.announcement,
                              enabled: !draft.announcement.enabled,
                            },
                          })
                        }
                      >
                        {draft.announcement.enabled ? "Enabled" : "Disabled"}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Textarea
                      rows={3}
                      placeholder="Optional announcement banner..."
                      value={draft.announcement.message}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          announcement: {
                            ...draft.announcement,
                            message: e.target.value,
                          },
                        })
                      }
                    />
                  </CardContent>
                </Card>
              </div>

              {/* Extensible Custom Config + Live JSON Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-primary" />
                      Extensible Custom Config (JSON)
                    </CardTitle>
                    <CardDescription>
                      Add app-specific flags or metadata for future apps without changing the core schema.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Textarea
                      rows={6}
                      className="font-mono text-xs"
                      value={customJsonText}
                      onChange={(e) => handleCustomJsonChange(e.target.value)}
                    />
                    {customJsonError && (
                      <p className="text-xs text-destructive">{customJsonError}</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">Live Payload Preview</CardTitle>
                    <CardDescription>
                      Exact JSON shape served by <code>GET /v1/apps/{draft.appId}/config</code>.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <pre className="text-[11px] font-mono bg-muted/70 border border-border rounded-lg p-3 overflow-auto max-h-48">
                      {previewPayload}
                    </pre>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add New App Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register App Remote Config</DialogTitle>
            <DialogDescription>
              Create a uniform remote config document in Firestore for any Xweet app.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateApp} className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_APP_CONFIG_PRESETS.map((preset) => (
                <Button
                  key={preset.appId}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setNewAppId(preset.appId);
                    setNewAppName(preset.appName);
                    setNewPackageName(preset.packageName);
                    setNewStoreUrl(preset.storeUrl);
                  }}
                >
                  {preset.appName}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>App ID Slug (URL segment)</Label>
              <Input
                required
                placeholder="e.g. xweetgames, wallpapers, smileypdf"
                value={newAppId}
                onChange={(e) => setNewAppId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>App Title</Label>
              <Input
                required
                placeholder="Xweet Games"
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Package Name (optional)</Label>
              <Input
                placeholder="in.xweet.games"
                value={newPackageName}
                onChange={(e) => setNewPackageName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Store URL (optional)</Label>
              <Input
                placeholder="https://play.google.com/store/apps/details?id=in.xweet.games"
                value={newStoreUrl}
                onChange={(e) => setNewStoreUrl(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Creating..." : "Create App Config"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
