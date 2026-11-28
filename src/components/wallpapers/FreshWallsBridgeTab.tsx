import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  RefreshCw,
  Play,
  Save,
  Clock,
  CheckCircle2,
  Database,
  Search,
  FlaskConical,
  ExternalLink,
} from "lucide-react";
import {
  bridgeApi,
  FRESHWALLS_API,
  type BridgeConfig,
  type BridgeStatusResponse,
} from "@/data/wallpaperStudioService";

interface FreshWallsBridgeTabProps {
  onBridgeMutated: () => Promise<void>;
}

const FREQUENCY_OPTIONS = [
  { label: "Every 30 minutes", value: 30 },
  { label: "Every 1 hour", value: 60 },
  { label: "Every 3 hours", value: 180 },
  { label: "Every 6 hours", value: 360 },
  { label: "Every 12 hours", value: 720 },
  { label: "Daily (24 hours)", value: 1440 },
];

function formatDate(msOrIso?: number | string | null): string {
  if (!msOrIso) return "Never";
  const d = new Date(msOrIso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function FreshWallsBridgeTab({ onBridgeMutated }: FreshWallsBridgeTabProps) {
  const [statusData, setStatusData] = React.useState<BridgeStatusResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [itemSearch, setItemSearch] = React.useState("");

  const [fwCategories, setFwCategories] = React.useState<Array<{ identifier: number; categoryTitle: string }>>([]);
  const [fwColors, setFwColors] = React.useState<Array<{ identifier: number; colorName: string }>>([]);

  const [draft, setDraft] = React.useState<BridgeConfig>({
    enabled: false,
    frequencyMinutes: 360,
    limit: 25,
    minShortSide: 720,
    categoryId: "",
    colorId: "",
    query: "",
    modeOverride: "auto",
    isNew: true,
    isFeatured: false,
    lastRunAt: null,
    lastRunStatus: null,
  });

  const [lastManualResults, setLastManualResults] = React.useState<Array<Record<string, unknown>>>([]);

  const loadBridgeStatus = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await bridgeApi.getStatus();
      setStatusData(data);
      setDraft(data.config);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load FreshWalls bridge status");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadBridgeStatus();
    Promise.all([
      fetch(`${FRESHWALLS_API}category/getAllCategories`).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch(`${FRESHWALLS_API}color/getColors`).then((r) => r.json()).catch(() => ({ data: [] })),
    ]).then(([cats, cols]) => {
      setFwCategories(Array.isArray(cats.data) ? cats.data : []);
      setFwColors(Array.isArray(cols.data) ? cols.data : []);
    });
  }, [loadBridgeStatus]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await bridgeApi.saveConfig({
        enabled: draft.enabled,
        frequencyMinutes: Number(draft.frequencyMinutes),
        limit: Number(draft.limit),
        minShortSide: Number(draft.minShortSide),
        categoryId: draft.categoryId,
        colorId: draft.colorId,
        query: draft.query,
        modeOverride: draft.modeOverride,
        isNew: draft.isNew,
        isFeatured: draft.isFeatured,
      });
      setDraft(res.config);
      toast.success("FreshWalls auto-bridge schedule & limits saved!");
      await loadBridgeStatus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save config");
    } finally {
      setSaving(false);
    }
  };

  const handleRunBatch = async (dryRun: boolean) => {
    setRunning(true);
    setLastManualResults([]);
    try {
      const res = await bridgeApi.runNow({ limit: Number(draft.limit), dryRun });
      setLastManualResults(res.results || []);
      toast.success(
        dryRun
          ? `Dry run checked ${res.uploadedCount} candidate(s) (skipped ${res.skippedExisting} already uploaded)`
          : `Uploaded ${res.uploadedCount} new wallpaper(s), skipped ${res.skippedExisting} already uploaded!`
      );
      await loadBridgeStatus();
      if (!dryRun && res.uploadedCount > 0) {
        await onBridgeMutated();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bridge run failed");
    } finally {
      setRunning(false);
    }
  };

  const filteredItems = React.useMemo(() => {
    const items = statusData?.items || [];
    const q = itemSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        String(i.identifier).includes(q) ||
        (i.title || "").toLowerCase().includes(q) ||
        (i.slug || "").toLowerCase().includes(q) ||
        (i.category || "").toLowerCase().includes(q)
    );
  }, [statusData, itemSearch]);

  return (
    <div className="space-y-6">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Auto-Sync Status</p>
              <p className="text-lg font-bold mt-1 flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    draft.enabled ? "bg-emerald-500 animate-pulse" : "bg-zinc-400"
                  }`}
                />
                {draft.enabled ? "Active" : "Paused"}
              </p>
            </div>
            <Clock className="w-5 h-5 text-muted-foreground" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Synced (Skipped Next)</p>
              <p className="text-2xl font-bold mt-1">{statusData?.totalSynced ?? 0}</p>
            </div>
            <Database className="w-5 h-5 text-indigo-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Batch Limit / Frequency</p>
              <p className="text-lg font-bold mt-1">
                {draft.limit} / {draft.frequencyMinutes >= 60 ? `${draft.frequencyMinutes / 60}h` : `${draft.frequencyMinutes}m`}
              </p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-medium">Last Run / Next Run</p>
            <p className="text-xs font-semibold mt-1">{formatDate(statusData?.config?.lastRunAt)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Next: {draft.enabled ? formatDate(statusData?.nextRunAt) : "Paused"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Config & Manual Trigger */}
      <Card>
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold">FreshWalls Auto-Bridge Configuration</CardTitle>
            <CardDescription className="text-xs">
              Scheduled Cloud Function in <code>xweet-in</code> (<code>freshwallsBridgeCron</code>) fetches new
              high-resolution wallpapers, deduplicates against synced IDs, converts to WebP in R2, and writes to{" "}
              <code>xweet-wallpaper</code>.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={loadBridgeStatus} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <Label className="text-xs">Auto-Sync Schedule</Label>
                <div className="mt-1.5 flex items-center gap-2 h-9 px-3 rounded-md border border-input bg-background">
                  <input
                    id="bridgeEnabled"
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  />
                  <label htmlFor="bridgeEnabled" className="text-xs font-medium cursor-pointer">
                    Enable Cron Auto-Upload
                  </label>
                </div>
              </div>

              <div>
                <Label className="text-xs">Upload Frequency</Label>
                <select
                  value={draft.frequencyMinutes}
                  onChange={(e) => setDraft((p) => ({ ...p, frequencyMinutes: Number(e.target.value) }))}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs mt-1.5"
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs">Wallpapers Limit per Run (1–100)</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.limit}
                  onChange={(e) => setDraft((p) => ({ ...p, limit: Number(e.target.value) || 25 }))}
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label className="text-xs">Min Short Side (px)</Label>
                <Input
                  type="number"
                  min={0}
                  max={4000}
                  value={draft.minShortSide}
                  onChange={(e) => setDraft((p) => ({ ...p, minShortSide: Number(e.target.value) || 720 }))}
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label className="text-xs">FreshWalls Category Filter</Label>
                <select
                  value={draft.categoryId}
                  onChange={(e) => setDraft((p) => ({ ...p, categoryId: e.target.value }))}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs mt-1.5"
                >
                  <option value="">All Categories (Latest Feed)</option>
                  {fwCategories.map((c) => (
                    <option key={c.identifier} value={String(c.identifier)}>
                      {c.categoryTitle} (#{c.identifier})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs">FreshWalls Color Filter</Label>
                <select
                  value={draft.colorId}
                  onChange={(e) => setDraft((p) => ({ ...p, colorId: e.target.value }))}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs mt-1.5"
                >
                  <option value="">Any Color</option>
                  {fwColors.map((c) => (
                    <option key={c.identifier} value={String(c.identifier)}>
                      {c.colorName} (#{c.identifier})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label className="text-xs">Keyword Query (Optional)</Label>
                <Input
                  value={draft.query}
                  onChange={(e) => setDraft((p) => ({ ...p, query: e.target.value }))}
                  placeholder="e.g. amoled, minimal"
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label className="text-xs">Target Mode</Label>
                <select
                  value={draft.modeOverride}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, modeOverride: e.target.value as BridgeConfig["modeOverride"] }))
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs mt-1.5"
                >
                  <option value="auto">Auto (Portrait→Mobile, Landscape→Dual)</option>
                  <option value="mobile">Force Mobile Only</option>
                  <option value="dual">Force Dual (Desktop + Crop)</option>
                  <option value="desktop">Force Desktop Only</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isNew}
                    onChange={(e) => setDraft((p) => ({ ...p, isNew: e.target.checked }))}
                  />
                  Mark synced as isNew
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isFeatured}
                    onChange={(e) => setDraft((p) => ({ ...p, isFeatured: e.target.checked }))}
                  />
                  Mark synced as isFeatured
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => handleRunBatch(true)} disabled={running}>
                  <FlaskConical className="w-3.5 h-3.5 mr-1.5" />
                  {running ? "Running..." : `Dry Run (${draft.limit})`}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleRunBatch(false)} disabled={running}>
                  <Play className="w-3.5 h-3.5 mr-1.5" />
                  {running ? "Syncing..." : `Run Sync Now (${draft.limit})`}
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {saving ? "Saving..." : "Save Schedule & Limits"}
                </Button>
              </div>
            </div>
          </form>

          {lastManualResults.length > 0 && (
            <div className="mt-4 rounded-xl border border-border bg-muted/20 p-3 space-y-2">
              <div className="text-xs font-semibold">Latest Trigger Result ({lastManualResults.length} items)</div>
              <div className="max-h-48 overflow-y-auto text-xs font-mono space-y-1">
                {lastManualResults.map((r, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 border-b border-border/40 pb-1">
                    <span>
                      #{String(r.identifier)} • {String(r.title || "")} ({String(r.resolution || "")})
                    </span>
                    <Badge variant={r.status === "failed" ? "destructive" : "outline"} size="sm">
                      {String(r.status)}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Runs History */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Scheduled &amp; Manual Run History</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {!statusData?.runs?.length ? (
            <div className="p-6 text-center text-xs text-muted-foreground">No bridge runs recorded yet.</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="border-b bg-muted/30 uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Trigger</th>
                  <th className="px-4 py-2.5">Uploaded</th>
                  <th className="px-4 py-2.5">Skipped (Already)</th>
                  <th className="px-4 py-2.5">Skipped (Low-Res)</th>
                  <th className="px-4 py-2.5">Failed</th>
                  <th className="px-4 py-2.5">Duration</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {statusData.runs.map((run, idx) => (
                  <tr key={run.id || idx} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">{formatDate(run.finishedAtMs || run.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" size="sm">
                        {run.trigger}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-emerald-600 dark:text-emerald-400">
                      {run.uploadedCount} / {run.requestedLimit}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{run.skippedExisting}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{run.skippedLowQuality}</td>
                    <td className="px-4 py-2.5 text-red-500">{run.failedCount}</td>
                    <td className="px-4 py-2.5 font-mono">{(run.durationMs / 1000).toFixed(1)}s</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={run.status === "error" ? "destructive" : "default"} size="sm">
                        {run.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Synced FreshWalls Items Inspector */}
      <Card>
        <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold">Synced FreshWalls Items (Deduplication Index)</CardTitle>
            <CardDescription className="text-xs">
              These FreshWalls IDs are stored in <code>xweet-in</code> Firestore and automatically skipped on future runs.
            </CardDescription>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Filter synced IDs or titles..."
              className="pl-8 h-8 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {filteredItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">No synced FreshWalls items yet.</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="border-b bg-muted/30 uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Preview</th>
                  <th className="px-4 py-2.5">FreshWalls ID &amp; Title</th>
                  <th className="px-4 py-2.5">Xweet Target Slug / Doc</th>
                  <th className="px-4 py-2.5">Mode &amp; Res</th>
                  <th className="px-4 py-2.5">Synced At</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredItems.map((it) => (
                  <tr key={it.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2">
                      {it.thumbnailUrl ? (
                        <img
                          src={it.thumbnailUrl}
                          alt={it.title}
                          loading="lazy"
                          className="w-8 h-12 object-cover rounded border border-border bg-black"
                        />
                      ) : (
                        <div className="w-8 h-12 rounded bg-muted" />
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="font-medium text-foreground">{it.title}</div>
                      <div className="font-mono text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <span>FW #{it.identifier}</span>
                        {it.sourceUrl && (
                          <a
                            href={it.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline inline-flex items-center gap-0.5"
                          >
                            source <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px]">
                      <div>{it.slug}</div>
                      <div className="text-muted-foreground">{it.docId}</div>
                    </td>
                    <td className="px-4 py-2">
                      <Badge variant="outline" size="sm">
                        {it.mode}
                      </Badge>
                      <span className="ml-1.5 font-mono text-muted-foreground">{it.resolution}</span>
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{formatDate(it.uploadedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
