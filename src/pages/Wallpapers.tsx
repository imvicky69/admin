import * as React from "react";
import { PageContainer, PageHeader } from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import {
  Upload,
  ListChecks,
  RefreshCw,
  Settings2,
  Database,
  KeyRound,
  AlertCircle,
} from "lucide-react";
import { auth } from "@/lib/firebase";
import {
  studioApi,
  getStoredApiBase,
  setStoredApiBase,
  getStoredApiKey,
  setStoredApiKey,
  type StudioStatusResponse,
  type WallpaperDoc,
} from "@/data/wallpaperStudioService";
import { UploadStudioTab } from "@/components/wallpapers/UploadStudioTab";
import { ListingsEditorTab } from "@/components/wallpapers/ListingsEditorTab";
import { FreshWallsBridgeTab } from "@/components/wallpapers/FreshWallsBridgeTab";

type ActiveTab = "upload" | "listings" | "bridge";

export default function Wallpapers() {
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("upload");
  const [status, setStatus] = React.useState<StudioStatusResponse | null>(null);
  const [wallpapers, setWallpapers] = React.useState<WallpaperDoc[]>([]);
  const [firestoreCount, setFirestoreCount] = React.useState(0);
  const [r2Count, setR2Count] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState("");

  // API & Key settings popover
  const [showConfig, setShowConfig] = React.useState(false);
  const [apiBaseInput, setApiBaseInput] = React.useState(getStoredApiBase);
  const [apiKeyInput, setApiKeyInput] = React.useState(getStoredApiKey);

  const loadStudioData = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [st, listings] = await Promise.all([studioApi.getStatus(), studioApi.getListings()]);
      setStatus(st);
      setWallpapers(listings.wallpapers || []);
      setFirestoreCount(listings.firestoreCount || 0);
      setR2Count(listings.r2Count || 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect to Wallpaper Studio backend";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadStudioData();
  }, [loadStudioData]);

  const existingSlugs = React.useMemo(() => {
    return new Set(wallpapers.map((w) => w.slug).filter(Boolean));
  }, [wallpapers]);

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoredApiBase(apiBaseInput);
    setStoredApiKey(apiKeyInput);
    setShowConfig(false);
    toast.success("Backend endpoint & key settings saved.");
    await loadStudioData();
  };

  return (
    <PageContainer>
      <PageHeader
        title="Wallpaper Studio & Auto-Bridge"
        description="Unified upload, edit & R2/Firestore management for xweet-wallpaper, plus FreshWalls scheduled sync from xweet-in."
        badge={
          status ? (
            <Badge variant="indigo" size="sm">
              {status.projectId} + {status.suiteProjectId}
            </Badge>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowConfig((v) => !v)}>
              <Settings2 className="w-3.5 h-3.5 mr-1.5" />
              Backend Config
            </Button>
            <Button variant="outline" size="sm" onClick={loadStudioData} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Sync
            </Button>
          </div>
        }
      />

      {/* Dual Firebase + R2 Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className={`h-2 w-2 rounded-full ${status ? "bg-emerald-500" : "bg-amber-500"}`} />
            API: <code className="text-[11px]">{getStoredApiBase()}</code>
          </span>
          {status && (
            <>
              <span className="text-muted-foreground">|</span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Database className="w-3.5 h-3.5 text-primary" />
                Wallpapers DB: <strong className="text-foreground">{status.projectId}</strong> ({firestoreCount} docs)
              </span>
              <span className="text-muted-foreground">|</span>
              <span className="text-muted-foreground">
                R2: <strong className="text-foreground">{status.bucketName}</strong> ({r2Count} objects)
              </span>
            </>
          )}
        </div>
        <div className="text-muted-foreground flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5" />
          <span>
            Auth: {auth.currentUser?.email ? `Firebase (${auth.currentUser.email})` : getStoredApiKey() ? "API Key" : "Not signed in"}
          </span>
        </div>
      </div>

      {showConfig && (
        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSaveConnection} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Backend API Base URL (xweet-backend)
                </label>
                <Input
                  value={apiBaseInput}
                  onChange={(e) => setApiBaseInput(e.target.value)}
                  placeholder="https://api.xweet.in"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Optional Studio API Key (x-api-key fallback)
                </label>
                <Input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Leave blank if signed in via xweet-in Auth"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm">
                  Save &amp; Reconnect
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowConfig(false)}>
                  Close
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button size="xs" variant="outline" onClick={() => setShowConfig(true)}>
            Configure API / Key
          </Button>
        </div>
      )}

      {/* Main 3 Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border/70 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("upload")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === "upload"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Studio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("listings")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === "listings"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
          }`}
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>Firestore &amp; R2 Listings ({firestoreCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("bridge")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === "bridge"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>FreshWalls Auto-Bridge</span>
        </button>
      </div>

      {activeTab === "upload" && (
        <UploadStudioTab
          desktopCategories={status?.desktopCategories || []}
          mobileCategories={status?.mobileCategories || []}
          existingSlugs={existingSlugs}
          onPublished={loadStudioData}
        />
      )}

      {activeTab === "listings" && (
        <ListingsEditorTab
          wallpapers={wallpapers}
          firestoreCount={firestoreCount}
          r2Count={r2Count}
          loading={loading}
          desktopCategories={status?.desktopCategories || []}
          mobileCategories={status?.mobileCategories || []}
          onRefresh={loadStudioData}
        />
      )}

      {activeTab === "bridge" && <FreshWallsBridgeTab onBridgeMutated={loadStudioData} />}
    </PageContainer>
  );
}
