import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Search, RefreshCw, Edit2, Trash2 } from "lucide-react";
import { studioApi, type WallpaperDoc } from "@/data/wallpaperStudioService";

interface ListingsEditorTabProps {
  wallpapers: WallpaperDoc[];
  firestoreCount: number;
  r2Count: number;
  loading: boolean;
  desktopCategories: string[];
  mobileCategories: string[];
  onRefresh: () => Promise<void>;
}

export function ListingsEditorTab({
  wallpapers,
  firestoreCount,
  r2Count,
  loading,
  desktopCategories,
  mobileCategories,
  onRefresh,
}: ListingsEditorTabProps) {
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "dual" | "mobile" | "desktop">("all");

  // Edit modal state
  const [editTarget, setEditTarget] = React.useState<WallpaperDoc | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editCategory, setEditCategory] = React.useState("Dark Abstract");
  const [editCollection, setEditCollection] = React.useState("Minimal Abstracts");
  const [editAspectRatio, setEditAspectRatio] = React.useState("16:9");
  const [editTags, setEditTags] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editPalette, setEditPalette] = React.useState<string[]>(["#111B2A"]);
  const [editIsNew, setEditIsNew] = React.useState(true);
  const [editIsFeatured, setEditIsFeatured] = React.useState(false);

  // Re-crop state for PC master
  const [hasPcMaster, setHasPcMaster] = React.useState(false);
  const [recropPhone, setRecropPhone] = React.useState(false);
  const [cropPos, setCropPos] = React.useState(50);
  const [masterImgUrl, setMasterImgUrl] = React.useState("");
  const [masterDims, setMasterDims] = React.useState({ w: 3840, h: 2160 });
  const [saving, setSaving] = React.useState(false);
  const editCropStageRef = React.useRef<HTMLDivElement | null>(null);
  const draggingRef = React.useRef(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return wallpapers.filter((wp) => {
      if (typeFilter !== "all" && wp._mode !== typeFilter) return false;
      if (!q) return true;
      return (
        (wp.title || "").toLowerCase().includes(q) ||
        (wp.slug || "").toLowerCase().includes(q) ||
        (wp.classification?.category || "").toLowerCase().includes(q)
      );
    });
  }, [wallpapers, search, typeFilter]);

  const openEdit = async (wp: WallpaperDoc) => {
    setEditTarget(wp);
    setEditTitle(wp.title || "");
    setEditCategory(wp.classification?.category || "Dark Abstract");
    setEditCollection(wp.classification?.collection || "Minimal Abstracts");
    setEditAspectRatio(wp.classification?.aspectRatio || "16:9");
    setEditTags((wp.styling?.tags || []).join(", "));
    setEditDescription(wp.description || "");
    setEditPalette([...(wp.styling?.palette || [wp.styling?.dominantColor || "#111B2A"])]);
    setEditIsNew(Boolean(wp.flags?.isNew));
    setEditIsFeatured(Boolean(wp.flags?.isFeatured));
    setRecropPhone(false);

    const r2Key = wp.storage?.r2Key || `wallpapers/${wp.slug}.webp`;
    const isMobileOnly = wp._mode === "mobile" || r2Key.startsWith("wallpapers/phone/");
    setHasPcMaster(!isMobileOnly);

    if (masterImgUrl) {
      URL.revokeObjectURL(masterImgUrl);
      setMasterImgUrl("");
    }

    if (!isMobileOnly) {
      try {
        const objUrl = await studioApi.fetchR2ImageObjectUrl(r2Key);
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth || 3840;
          const h = img.naturalHeight || 2160;
          setMasterDims({ w, h });
          const saved = wp.storage?.phoneCropCoords;
          if (saved && typeof saved.x === "number" && saved.width) {
            const maxOff = Math.max(1, w - saved.width);
            setCropPos(Math.max(0, Math.min(100, (saved.x / maxOff) * 100)));
          } else {
            setCropPos(50);
          }
        };
        img.src = objUrl;
        setMasterImgUrl(objUrl);
      } catch (err) {
        toast.warning(err instanceof Error ? err.message : "Could not load PC master from R2");
      }
    }
  };

  const closeEdit = () => {
    if (masterImgUrl) {
      URL.revokeObjectURL(masterImgUrl);
      setMasterImgUrl("");
    }
    setEditTarget(null);
  };

  const editCropCoords = React.useMemo(() => {
    const W = masterDims.w || 3840;
    const H = masterDims.h || 2160;
    const cropH = H;
    const cropW = Math.min(W, Math.round(H * (9 / 19.5)));
    const maxX = Math.max(0, W - cropW);
    const cropX = Math.round((cropPos / 100) * maxX);
    return { x: cropX, y: 0, width: cropW, height: cropH };
  }, [masterDims, cropPos]);

  const updateEditPointer = (clientX: number) => {
    if (!editCropStageRef.current) return;
    const rect = editCropStageRef.current.getBoundingClientRect();
    const boxW = rect.width * (editCropCoords.width / (masterDims.w || 3840));
    const usable = Math.max(1, rect.width - boxW);
    const left = Math.max(0, Math.min(usable, clientX - rect.left - boxW / 2));
    setCropPos(Math.round((left / usable) * 1000) / 10);
    setRecropPhone(true);
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setSaving(true);
    try {
      await studioApi.update({
        id: editTarget.id,
        title: editTitle.trim(),
        category: editCategory,
        collection: editCollection.trim(),
        aspectRatio: editAspectRatio,
        tags: editTags,
        description: editDescription.trim(),
        palette: editPalette,
        isNew: editIsNew,
        isFeatured: editIsFeatured,
        recropPhone: hasPcMaster && recropPhone,
        phoneCropCoords: hasPcMaster && recropPhone ? editCropCoords : undefined,
      });
      toast.success(`Updated "${editTitle.trim()}" in xweet-wallpaper Firestore!`);
      await onRefresh();
      closeEdit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFlag = async (wp: WallpaperDoc, flag: "isNew" | "isFeatured", value: boolean) => {
    try {
      await studioApi.toggleFlag(wp.id, flag, value);
      toast.success(`Updated ${flag} on ${wp.slug}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toggle failed");
    }
  };

  const handleDelete = async (wp: WallpaperDoc) => {
    if (!window.confirm(`Delete "${wp.slug}" (${wp.id}) from xweet-wallpaper Firestore AND purge its R2 objects?`)) {
      return;
    }
    try {
      await studioApi.deleteWallpaper(wp.id, wp.slug, true);
      toast.success(`Deleted "${wp.slug}" and purged R2 assets`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const allCategories = Array.from(
    new Set([editCategory, ...desktopCategories, ...mobileCategories].filter(Boolean))
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, slug, category..."
                className="pl-9"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
            >
              <option value="all">All Types</option>
              <option value="dual">Both (Dual)</option>
              <option value="mobile">Phone Only</option>
              <option value="desktop">Desktop Only</option>
            </select>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh Firestore &amp; R2
            </Button>
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            Showing {filtered.length} of {firestoreCount} docs • {r2Count} R2 objects
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {loading && wallpapers.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Loading live listings from xweet-wallpaper Firestore &amp; Cloudflare R2...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No wallpapers match your filter.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="border-b bg-muted/30 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Preview</th>
                  <th className="px-4 py-3 font-medium">Title / Slug / ID</th>
                  <th className="px-4 py-3 font-medium">Type &amp; Ratio</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">R2 Audit</th>
                  <th className="px-4 py-3 font-medium">Flags</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((wp) => {
                  const dThumb = wp.urls?.desktopThumbnail || wp.urls?.desktop || "";
                  const pThumb = wp.urls?.phoneThumbnail || wp.urls?.phone || "";
                  const audit = wp._r2Audit || {};
                  const isNew = Boolean(wp.flags?.isNew);
                  const isFeat = Boolean(wp.flags?.isFeatured);

                  const pills: Array<{ label: string; ok: boolean | null | undefined }> = [
                    { label: "D", ok: audit.desktop },
                    { label: "DT", ok: audit.desktopThumbnail },
                    { label: "P", ok: audit.phone },
                    { label: "PT", ok: audit.phoneThumbnail },
                  ].filter((p) => p.ok !== null && p.ok !== undefined);

                  return (
                    <tr key={wp.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {dThumb && wp._mode !== "mobile" && (
                            <img
                              src={dThumb}
                              alt="desktop"
                              loading="lazy"
                              className="w-16 h-10 object-cover rounded border border-border bg-black"
                            />
                          )}
                          {pThumb && (
                            <img
                              src={pThumb}
                              alt="phone"
                              loading="lazy"
                              className="w-7 h-12 object-cover rounded border border-border bg-black"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{wp.title || wp.slug}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {wp.slug} • {wp.id}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={wp._mode === "dual" ? "indigo" : "outline"} size="sm">
                          {wp._mode === "dual" ? "BOTH" : wp._mode === "mobile" ? "PHONE" : "DESKTOP"}
                        </Badge>
                        <div className="font-mono text-[11px] text-muted-foreground mt-1">
                          {wp.classification?.aspectRatio || "—"} • {wp.classification?.resolution || ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{wp.classification?.category || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {pills.map((p) => (
                            <span
                              key={p.label}
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                                p.ok
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                              }`}
                            >
                              {p.label}:{p.ok ? "OK" : "MISS"}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button
                            size="xs"
                            variant={isNew ? "default" : "outline"}
                            onClick={() => handleToggleFlag(wp, "isNew", !isNew)}
                          >
                            NEW
                          </Button>
                          <Button
                            size="xs"
                            variant={isFeat ? "default" : "outline"}
                            onClick={() => handleToggleFlag(wp, "isFeatured", !isFeat)}
                          >
                            FEAT
                          </Button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <Button size="xs" variant="outline" onClick={() => openEdit(wp)}>
                            <Edit2 className="w-3 h-3 mr-1" /> Edit
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleDelete(wp)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Edit & Re-crop Modal */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(open) => !open && closeEdit()}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Wallpaper &amp; Re-Crop from PC Master</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {editTarget?.id} • slug: {editTarget?.slug}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 py-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label className="text-xs">Title</Label>
                  <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Category</Label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs mt-1"
                  >
                    {allCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label className="text-xs">Collection</Label>
                  <Input value={editCollection} onChange={(e) => setEditCollection(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Aspect Ratio</Label>
                  <select
                    value={editAspectRatio}
                    onChange={(e) => setEditAspectRatio(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs mt-1"
                  >
                    {["16:9", "16:10", "21:9", "9:16", "9:19.5"].map((ar) => (
                      <option key={ar} value={ar}>
                        {ar}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label className="text-xs">Tags (Comma Separated)</Label>
                <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} className="mt-1" />
              </div>

              <div>
                <Label className="text-xs">Description</Label>
                <Textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label className="text-xs">Palette Swatches</Label>
                <div className="flex flex-wrap gap-2 mt-1">
                  {editPalette.map((hex, idx) => (
                    <label
                      key={idx}
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-mono cursor-pointer"
                    >
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) => {
                          const v = e.target.value.toUpperCase();
                          setEditPalette((p) => p.map((c, i) => (i === idx ? v : c)));
                        }}
                        className="w-4 h-4 p-0 border-0 cursor-pointer"
                      />
                      {hex}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex gap-4 text-xs pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={editIsNew} onChange={(e) => setEditIsNew(e.target.checked)} />
                  isNew
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsFeatured}
                    onChange={(e) => setEditIsFeatured(e.target.checked)}
                  />
                  isFeatured
                </label>
              </div>
            </div>

            <div>
              {hasPcMaster ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={recropPhone}
                        onChange={(e) => setRecropPhone(e.target.checked)}
                      />
                      Re-crop Phone (1290×2796)
                    </label>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      X:{editCropCoords.x} • {editCropCoords.width}×{editCropCoords.height}
                    </span>
                  </div>
                  <div
                    ref={editCropStageRef}
                    onPointerDown={(e) => {
                      draggingRef.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      updateEditPointer(e.clientX);
                    }}
                    onPointerMove={(e) => {
                      if (draggingRef.current) updateEditPointer(e.clientX);
                    }}
                    onPointerUp={() => {
                      draggingRef.current = false;
                    }}
                    className="relative overflow-hidden rounded-lg border border-border bg-black select-none cursor-ew-resize"
                  >
                    {masterImgUrl ? (
                      <img src={masterImgUrl} alt="PC Master" className="w-full block pointer-events-none" />
                    ) : (
                      <div className="h-48 flex items-center justify-center text-xs text-muted-foreground">
                        Loading PC master from R2...
                      </div>
                    )}
                    <div
                      className="absolute top-0 bottom-0 border-2 border-emerald-400 bg-emerald-400/10 pointer-events-none"
                      style={{
                        left: `${(editCropCoords.x / (masterDims.w || 3840)) * 100}%`,
                        width: `${(editCropCoords.width / (masterDims.w || 3840)) * 100}%`,
                      }}
                    >
                      <span className="absolute top-1 left-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                        9:19.5 • {Math.round(cropPos)}%
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={0.5}
                    value={cropPos}
                    onChange={(e) => {
                      setCropPos(parseFloat(e.target.value));
                      setRecropPhone(true);
                    }}
                    className="w-full"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
                  This wallpaper is Mobile-only (no 16:9 PC master in R2). Metadata, tags, palette, and flags can still be
                  edited.
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeEdit}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveEdit} disabled={saving}>
              {saving ? "Saving to Firestore & R2..." : "Save Changes to Firestore & R2"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
