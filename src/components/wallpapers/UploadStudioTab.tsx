import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Upload,
  Smartphone,
  Monitor,
  Layers,
  Sparkles,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  studioApi,
  type StudioMode,
  type WallpaperDoc,
  slugify,
  formatTitleFromFilename,
  detectCategoryFromTitle,
  extractTagsFromTitle,
  buildDescriptionFromTitle,
  extractPaletteFromImage,
  computeCropCoordsForImage,
  QUICK_TAGS,
} from "@/data/wallpaperStudioService";

interface UploadStudioTabProps {
  desktopCategories: string[];
  mobileCategories: string[];
  existingSlugs: Set<string>;
  onPublished: () => Promise<void>;
}

interface BatchItem {
  id: string;
  file: File;
  url: string;
  w: number;
  h: number;
  title: string;
  slug: string;
  category: string;
  collection: string;
  aspectRatio: string;
  palette: string[];
  tagsText: string;
  description: string;
  cropPosition: number;
  isNew: boolean;
  isFeatured: boolean;
  overwrite: boolean;
  status: "pending" | "uploading" | "done" | "error";
  statusMsg: string;
}

export function UploadStudioTab({
  desktopCategories,
  mobileCategories,
  existingSlugs,
  onPublished,
}: UploadStudioTabProps) {
  const [uploadView, setUploadView] = React.useState<"single" | "batch">("single");
  const [mode, setMode] = React.useState<StudioMode>("dual");
  const [dualSource, setDualSource] = React.useState<"crop" | "dedicated">("crop");
  const [phoneCropAspect, setPhoneCropAspect] = React.useState<"9:19.5" | "9:16">("9:19.5");
  const [cropPosition, setCropPosition] = React.useState(50);
  const [showLockUi, setShowLockUi] = React.useState(true);

  const [desktopFile, setDesktopFile] = React.useState<File | null>(null);
  const [desktopUrl, setDesktopUrl] = React.useState("");
  const [desktopDims, setDesktopDims] = React.useState<{ w: number; h: number } | null>(null);
  const desktopImgRef = React.useRef<HTMLImageElement | null>(null);

  const [phoneFile, setPhoneFile] = React.useState<File | null>(null);
  const [phoneUrl, setPhoneUrl] = React.useState("");
  const [phoneDims, setPhoneDims] = React.useState<{ w: number; h: number } | null>(null);
  const phoneImgRef = React.useRef<HTMLImageElement | null>(null);

  const [title, setTitle] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [isCustomCategory, setIsCustomCategory] = React.useState(false);
  const [category, setCategory] = React.useState("Dark Abstract");
  const [customCategory, setCustomCategory] = React.useState("");
  const [collection, setCollection] = React.useState("Minimal Abstracts");
  const [aspectRatio, setAspectRatio] = React.useState("16:9");
  const [isNew, setIsNew] = React.useState(true);
  const [isFeatured, setIsFeatured] = React.useState(false);
  const [overwrite, setOverwrite] = React.useState(false);
  const [palette, setPalette] = React.useState<string[]>(["#111B2A", "#D99562", "#344153", "#F0E5D2"]);
  const [tagsText, setTagsText] = React.useState("minimal, 4k, abstract, editorial");
  const [description, setDescription] = React.useState("");
  const [publishing, setPublishing] = React.useState(false);
  const [lastResult, setLastResult] = React.useState<{
    docId: string;
    slug: string;
    mode: string;
    uploadedAssets: Array<{ label: string; key: string; url: string; bytes: number; dims: string }>;
  } | null>(null);

  // Batch queue state
  const [batchItems, setBatchItems] = React.useState<BatchItem[]>([]);
  const [batchOverwriteAll, setBatchOverwriteAll] = React.useState(false);
  const [batchIsNewAll, setBatchIsNewAll] = React.useState(true);
  const [batchIsFeaturedAll, setBatchIsFeaturedAll] = React.useState(false);
  const [batchRunning, setBatchRunning] = React.useState(false);
  const [batchProgress, setBatchProgress] = React.useState(0);

  const cropStageRef = React.useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const draggingRef = React.useRef(false);

  const availableCategories = React.useMemo(() => {
    const base = mode === "mobile" ? mobileCategories : desktopCategories;
    return base.length > 0 ? base : ["Dark Abstract", "Minimal Mobile", "Lockscreen"];
  }, [mode, desktopCategories, mobileCategories]);

  const handleModeChange = (nextMode: StudioMode) => {
    setMode(nextMode);
    const nextCats = nextMode === "mobile" ? mobileCategories : desktopCategories;
    const catList = nextCats.length > 0 ? nextCats : ["Dark Abstract", "Minimal Mobile", "Lockscreen"];
    if (!catList.includes(category)) {
      setCategory(catList[0] || "Dark Abstract");
    }
    if (nextMode === "mobile") {
      setCollection("Mobile Lockscreen Edition");
      setAspectRatio(phoneCropAspect);
    } else {
      setCollection("Minimal Abstracts");
      setAspectRatio("16:9");
    }
  };

  const activeCropImg = React.useMemo(() => {
    if (mode === "mobile" || (mode === "dual" && dualSource === "dedicated")) {
      return phoneUrl ? { url: phoneUrl, dims: phoneDims, source: "phone" as const } : null;
    }
    if (mode === "dual" && dualSource === "crop" && desktopUrl) {
      return { url: desktopUrl, dims: desktopDims, source: "desktop" as const };
    }
    return null;
  }, [mode, dualSource, phoneUrl, phoneDims, desktopUrl, desktopDims]);

  const cropCoords = React.useMemo(() => {
    if (!activeCropImg?.dims) return null;
    return computeCropCoordsForImage(activeCropImg.dims.w, activeCropImg.dims.h, cropPosition, phoneCropAspect);
  }, [activeCropImg, cropPosition, phoneCropAspect]);

  // Draw live phone lockscreen preview canvas
  React.useEffect(() => {
    const canvas = previewCanvasRef.current;
    const img = activeCropImg?.source === "phone" ? phoneImgRef.current : desktopImgRef.current;
    if (!canvas || !img || !cropCoords) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      img,
      cropCoords.x,
      cropCoords.y,
      cropCoords.width,
      cropCoords.height,
      0,
      0,
      canvas.width,
      canvas.height
    );
  }, [activeCropImg, cropCoords]);

  const applyAutoMetaFromFile = (file: File, img: HTMLImageElement, targetType: "desktop" | "phone") => {
    const clean = formatTitleFromFilename(file.name);
    if (!title.trim() && clean) {
      const nextCat = detectCategoryFromTitle(clean, mode);
      setTitle(clean);
      setSlug(slugify(clean));
      setCategory(nextCat);
      setTagsText(extractTagsFromTitle(clean, nextCat, mode).join(", "));
      setDescription(buildDescriptionFromTitle(clean, nextCat, mode));
    }
    const extracted = extractPaletteFromImage(img);
    if (extracted.length > 0) setPalette(extracted);

    if (targetType === "desktop") {
      const w = img.naturalWidth || 3840;
      const h = img.naturalHeight || 2160;
      if (Math.abs(w / h - 16 / 10) < 0.08) setAspectRatio("16:10");
      else if (w / h > 2.1) setAspectRatio("21:9");
      else if (mode !== "mobile") setAspectRatio("16:9");
    }
  };

  const handleFileSelection = (files: FileList | null, targetType: "desktop" | "phone" | "batch") => {
    if (!files || files.length === 0) return;
    if (targetType === "batch" || files.length > 1) {
      setUploadView("batch");
      addFilesToBatch(Array.from(files));
      return;
    }

    const file = files[0];
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (targetType === "desktop") {
        desktopImgRef.current = img;
        setDesktopFile(file);
        setDesktopUrl(objUrl);
        setDesktopDims({ w: img.naturalWidth, h: img.naturalHeight });
      } else {
        phoneImgRef.current = img;
        setPhoneFile(file);
        setPhoneUrl(objUrl);
        setPhoneDims({ w: img.naturalWidth, h: img.naturalHeight });
      }
      applyAutoMetaFromFile(file, img, targetType);
    };
    img.src = objUrl;
  };

  const addFilesToBatch = (files: File[]) => {
    for (const file of files) {
      const id = `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const clean = formatTitleFromFilename(file.name) || "Untitled Wallpaper";
        const w = img.naturalWidth || 3840;
        const h = img.naturalHeight || 2160;
        const cat = detectCategoryFromTitle(clean, mode);
        const pal = extractPaletteFromImage(img);
        const tags = extractTagsFromTitle(clean, cat, mode);
        const desc = buildDescriptionFromTitle(clean, cat, mode);
        const ar =
          mode === "mobile"
            ? phoneCropAspect
            : Math.abs(w / h - 16 / 10) < 0.08
            ? "16:10"
            : w / h > 2.1
            ? "21:9"
            : "16:9";

        setBatchItems((prev) => [
          ...prev,
          {
            id,
            file,
            url,
            w,
            h,
            title: clean,
            slug: slugify(clean),
            category: cat,
            collection: mode === "mobile" ? "Mobile Lockscreen Edition" : "Minimal Abstracts",
            aspectRatio: ar,
            palette: pal,
            tagsText: tags.join(", "),
            description: desc,
            cropPosition: 50,
            isNew: batchIsNewAll,
            isFeatured: batchIsFeaturedAll,
            overwrite: batchOverwriteAll,
            status: "pending",
            statusMsg: "",
          },
        ]);
      };
      img.src = url;
    }
  };

  const updateCropFromPointer = (clientX: number, clientY: number) => {
    if (!cropCoords || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    let pct = cropPosition;
    if (cropCoords.horizontal) {
      const boxW = rect.width * (cropCoords.width / cropCoords.naturalW);
      const usable = Math.max(1, rect.width - boxW);
      const left = Math.max(0, Math.min(usable, clientX - rect.left - boxW / 2));
      pct = Math.round((left / usable) * 1000) / 10;
    } else {
      const boxH = rect.height * (cropCoords.height / cropCoords.naturalH);
      const usable = Math.max(1, rect.height - boxH);
      const top = Math.max(0, Math.min(usable, clientY - rect.top - boxH / 2));
      pct = Math.round((top / usable) * 1000) / 10;
    }
    setCropPosition(pct);
  };

  const handlePublishSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSlug = slugify(slug || title);
    const effectiveCategory = isCustomCategory ? customCategory.trim() : category;
    if (!title.trim()) {
      toast.error("Title is required.");
      return;
    }
    if (mode === "desktop" && !desktopFile) {
      toast.error("Please select a Desktop image.");
      return;
    }
    if (mode === "mobile" && !phoneFile) {
      toast.error("Please select a Phone image.");
      return;
    }
    if (mode === "dual" && !desktopFile) {
      toast.error("Please select a Desktop master image.");
      return;
    }
    if (mode === "dual" && dualSource === "dedicated" && !phoneFile) {
      toast.error("Please select a separate Phone image or switch to Crop from Desktop.");
      return;
    }

    const fd = new FormData();
    fd.append("mode", mode);
    fd.append("title", title.trim());
    fd.append("slug", effectiveSlug);
    fd.append("overwrite", overwrite ? "true" : "false");
    fd.append("category", effectiveCategory);
    fd.append("collection", collection.trim());
    fd.append("aspectRatio", aspectRatio);
    fd.append("phoneCropAspect", phoneCropAspect);
    fd.append("dominantColor", palette[0] || "#111B2A");
    fd.append("palette", palette.join(","));
    fd.append("tags", tagsText);
    fd.append("description", description.trim());
    fd.append("isNew", isNew ? "true" : "false");
    fd.append("isFeatured", isFeatured ? "true" : "false");

    if (cropCoords) {
      fd.append(
        "phoneCropCoords",
        JSON.stringify({ x: cropCoords.x, y: cropCoords.y, width: cropCoords.width, height: cropCoords.height })
      );
    }

    if (mode === "desktop" && desktopFile) fd.append("desktopImage", desktopFile);
    else if (mode === "mobile" && phoneFile) fd.append("phoneImage", phoneFile);
    else if (mode === "dual" && desktopFile) {
      fd.append("desktopImage", desktopFile);
      if (dualSource === "dedicated" && phoneFile) fd.append("phoneImage", phoneFile);
    }

    setPublishing(true);
    setLastResult(null);
    try {
      const data = await studioApi.publish(fd);
      setLastResult(data);
      toast.success(`Published "${data.slug}" to R2 & xweet-wallpaper Firestore!`);
      await onPublished();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setPublishing(false);
    }
  };

  const publishBatchItem = async (itemId: string, skipReload = false) => {
    const target = batchItems.find((i) => i.id === itemId);
    if (!target) return false;

    setBatchItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, status: "uploading", statusMsg: "Uploading..." } : i))
    );

    try {
      const fd = new FormData();
      fd.append("mode", mode);
      fd.append("title", target.title.trim() || "Untitled");
      fd.append("slug", slugify(target.slug || target.title));
      fd.append("overwrite", target.overwrite ? "true" : "false");
      fd.append("category", target.category);
      fd.append("collection", mode === "mobile" ? "Mobile Lockscreen Edition" : target.collection);
      fd.append("aspectRatio", mode === "mobile" ? phoneCropAspect : target.aspectRatio);
      fd.append("phoneCropAspect", phoneCropAspect);
      fd.append("dominantColor", target.palette[0] || "#111B2A");
      fd.append("palette", target.palette.join(","));
      fd.append("tags", target.tagsText);
      fd.append("description", target.description.trim());
      fd.append("isNew", target.isNew ? "true" : "false");
      fd.append("isFeatured", target.isFeatured ? "true" : "false");

      const crop = computeCropCoordsForImage(target.w, target.h, target.cropPosition, phoneCropAspect);
      fd.append("phoneCropCoords", JSON.stringify({ x: crop.x, y: crop.y, width: crop.width, height: crop.height }));

      if (mode === "mobile") fd.append("phoneImage", target.file);
      else fd.append("desktopImage", target.file);

      const res = await studioApi.publish(fd);
      setBatchItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, status: "done", statusMsg: `Doc ${res.docId}` } : i))
      );
      if (!skipReload) await onPublished();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed";
      setBatchItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, status: "error", statusMsg: msg } : i))
      );
      return false;
    }
  };

  const handlePublishAllBatch = async () => {
    const pending = batchItems.filter((i) => i.status === "pending" || i.status === "error");
    if (!pending.length) return;
    setBatchRunning(true);
    setBatchProgress(0);
    let done = 0;
    for (const item of pending) {
      await publishBatchItem(item.id, true);
      done += 1;
      setBatchProgress(Math.round((done / pending.length) * 100));
    }
    await onPublished();
    setBatchRunning(false);
    toast.success(`Processed ${done} batch wallpaper(s).`);
  };

  const toggleTagChip = (tag: string) => {
    const current = tagsText
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    setTagsText(next.join(", "));
  };

  const previewSlug = slugify(slug || title) || "wallpaper-slug";
  const slugExists = existingSlugs.has(previewSlug);
  const allCatChoices = Array.from(new Set([...desktopCategories, ...mobileCategories]));

  const payloadPreview: Partial<WallpaperDoc> & Record<string, unknown> = {
    slug: previewSlug,
    title: title.trim() || "Untitled Wallpaper",
    classification: {
      category: isCustomCategory ? customCategory.trim() : category,
      collection: collection.trim(),
      aspectRatio: mode === "mobile" ? phoneCropAspect : aspectRatio,
      resolution: desktopDims
        ? `${desktopDims.w} × ${desktopDims.h}`
        : phoneDims
        ? `${phoneDims.w} × ${phoneDims.h}`
        : "Auto",
    },
    styling: {
      dominantColor: palette[0] || "#111B2A",
      paletteHex: palette[1] || palette[0] || "#111B2A",
      palette,
      tags: tagsText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
    },
    flags: {
      isNew,
      isFeatured,
      hasPhoneCrop: mode !== "desktop",
      hasDedicatedPhone: mode === "mobile" || dualSource === "dedicated",
    },
    storage: {
      r2Key: mode === "mobile" ? `wallpapers/phone/${previewSlug}.webp` : `wallpapers/${previewSlug}.webp`,
      format: "webp",
      ...(cropCoords ? { phoneCropCoords: { x: cropCoords.x, y: cropCoords.y, width: cropCoords.width, height: cropCoords.height } } : {}),
    },
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1 gap-1">
          <button
            type="button"
            onClick={() => setUploadView("single")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              uploadView === "single" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Single Upload (Crop Studio)
          </button>
          <button
            type="button"
            onClick={() => setUploadView("batch")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              uploadView === "batch" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Batch Multi-Upload ({batchItems.length})
          </button>
        </div>
        <span className="text-xs text-muted-foreground">
          Drop multiple images anytime to auto-extract title, palette, tags &amp; description.
        </span>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(
          [
            {
              id: "dual",
              title: "Both (Desktop + Phone)",
              tag: "DUAL + CROP",
              desc: "4K Desktop WebP + 800px thumb + Cropped 1290×2796 Phone + 400×868 thumb.",
              icon: Layers,
            },
            {
              id: "desktop",
              title: "Desktop Only",
              tag: "16:9 / 21:9",
              desc: "4K Desktop WebP + 800px thumb only. Excluded from mobile-only app feed.",
              icon: Monitor,
            },
            {
              id: "mobile",
              title: "Phone Only",
              tag: "9:16 / 9:19.5",
              desc: "1290×2796 Retina Lockscreen WebP + 400×868 mobile feed thumb.",
              icon: Smartphone,
            },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                active
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "border-border bg-card hover:bg-muted/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-primary" />
                  {m.title}
                </span>
                <Badge variant={active ? "indigo" : "outline"} size="sm">
                  {m.tag}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">{m.desc}</p>
            </button>
          );
        })}
      </div>

      {lastResult && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Published <code>{lastResult.docId}</code> (slug: <code>{lastResult.slug}</code>, mode:{" "}
              <code>{lastResult.mode}</code>)
            </span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
            {lastResult.uploadedAssets.map((a) => (
              <li key={a.key}>
                <strong className="text-foreground">{a.label}</strong> ({a.dims}, {(a.bytes / 1024).toFixed(0)} KB):{" "}
                <a href={a.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                  {a.key}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {uploadView === "batch" ? (
        <Card>
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Batch Multi-Image Uploader</span>
              <span className="text-xs font-normal text-muted-foreground">
                Auto-extracts Title, 5-Color Palette, Tags &amp; Description
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelection(e.dataTransfer.files, "batch");
              }}
              className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-primary/60 rounded-xl p-7 text-center cursor-pointer bg-muted/20 transition-colors"
            >
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFileSelection(e.target.files, "batch")}
              />
              <Upload className="w-6 h-6 text-primary mb-2" />
              <div className="text-sm font-medium">Click or drop multiple images here</div>
              <div className="text-xs text-muted-foreground mt-1">
                PNG, JPG, WebP — each item is editable before publishing
              </div>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchOverwriteAll}
                    onChange={(e) => {
                      const v = e.target.checked;
                      setBatchOverwriteAll(v);
                      setBatchItems((p) => p.map((i) => ({ ...i, overwrite: v })));
                    }}
                  />
                  Overwrite existing slugs
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchIsNewAll}
                    onChange={(e) => {
                      const v = e.target.checked;
                      setBatchIsNewAll(v);
                      setBatchItems((p) => p.map((i) => ({ ...i, isNew: v })));
                    }}
                  />
                  Mark all isNew
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchIsFeaturedAll}
                    onChange={(e) => {
                      const v = e.target.checked;
                      setBatchIsFeaturedAll(v);
                      setBatchItems((p) => p.map((i) => ({ ...i, isFeatured: v })));
                    }}
                  />
                  Mark all isFeatured
                </label>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBatchItems([])}
                  disabled={!batchItems.length || batchRunning}
                >
                  Clear Queue
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePublishAllBatch}
                  disabled={
                    batchRunning || !batchItems.some((i) => i.status === "pending" || i.status === "error")
                  }
                >
                  {batchRunning
                    ? `Publishing (${batchProgress}%)...`
                    : `Publish All Pending (${batchItems.filter((i) => i.status === "pending" || i.status === "error").length})`}
                </Button>
              </div>
            </div>

            {batchRunning && (
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${batchProgress}%` }} />
              </div>
            )}

            <div className="space-y-3">
              {batchItems.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  Queue is empty. Drop images above to prepare a batch upload.
                </div>
              ) : (
                batchItems.map((item) => {
                  const exists = existingSlugs.has(item.slug);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border bg-card p-3.5 grid grid-cols-1 md:grid-cols-[120px_1fr] gap-4"
                    >
                      <div className="space-y-1.5">
                        <img
                          src={item.url}
                          alt={item.title}
                          className="w-28 h-24 object-cover rounded-lg border border-border bg-black"
                        />
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {item.w} × {item.h}
                        </div>
                        <Badge
                          variant={
                            item.status === "done"
                              ? "default"
                              : item.status === "error"
                              ? "destructive"
                              : "outline"
                          }
                          size="sm"
                        >
                          {item.status.toUpperCase()}
                        </Badge>
                        {item.statusMsg && (
                          <div className="text-[10px] text-muted-foreground break-words">{item.statusMsg}</div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <Label className="text-[11px]">Title</Label>
                          <Input
                            value={item.title}
                            onChange={(e) => {
                              const nextTitle = e.target.value;
                              setBatchItems((p) =>
                                p.map((x) =>
                                  x.id === item.id ? { ...x, title: nextTitle, slug: slugify(nextTitle) } : x
                                )
                              );
                            }}
                            className="h-8 text-xs mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px]">
                            Slug{" "}
                            <span className={exists ? "text-amber-500" : "text-emerald-500"}>
                              {exists ? "(EXISTS)" : "(OK)"}
                            </span>
                          </Label>
                          <Input
                            value={item.slug}
                            onChange={(e) =>
                              setBatchItems((p) =>
                                p.map((x) => (x.id === item.id ? { ...x, slug: e.target.value } : x))
                              )
                            }
                            className="h-8 text-xs mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px]">Category</Label>
                          <select
                            value={item.category}
                            onChange={(e) =>
                              setBatchItems((p) =>
                                p.map((x) => (x.id === item.id ? { ...x, category: e.target.value } : x))
                              )
                            }
                            className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs mt-1"
                          >
                            {Array.from(new Set([item.category, ...allCatChoices])).map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={mode === "desktop" ? "sm:col-span-3" : "sm:col-span-2"}>
                          <Label className="text-[11px]">Tags</Label>
                          <Input
                            value={item.tagsText}
                            onChange={(e) =>
                              setBatchItems((p) =>
                                p.map((x) => (x.id === item.id ? { ...x, tagsText: e.target.value } : x))
                              )
                            }
                            className="h-8 text-xs mt-1"
                          />
                        </div>

                        {mode !== "desktop" && (
                          <div>
                            <Label className="text-[11px]">Phone Crop Pos: {item.cropPosition}%</Label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={item.cropPosition}
                              onChange={(e) =>
                                setBatchItems((p) =>
                                  p.map((x) =>
                                    x.id === item.id ? { ...x, cropPosition: Number(e.target.value) } : x
                                  )
                                )
                              }
                              className="w-full mt-2"
                            />
                          </div>
                        )}

                        <div className="sm:col-span-3">
                          <Label className="text-[11px]">Description</Label>
                          <Input
                            value={item.description}
                            onChange={(e) =>
                              setBatchItems((p) =>
                                p.map((x) => (x.id === item.id ? { ...x, description: e.target.value } : x))
                              )
                            }
                            className="h-8 text-xs mt-1"
                          />
                        </div>

                        <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.palette.map((hex, idx) => (
                              <label key={idx} className="inline-flex items-center gap-1 text-[10px] font-mono">
                                <input
                                  type="color"
                                  value={hex}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setBatchItems((p) =>
                                      p.map((x) =>
                                        x.id === item.id
                                          ? { ...x, palette: x.palette.map((c, ci) => (ci === idx ? val : c)) }
                                          : x
                                      )
                                    );
                                  }}
                                  className="w-5 h-5 rounded border-0 p-0 cursor-pointer"
                                />
                                {hex}
                              </label>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={item.status === "uploading"}
                              onClick={() => publishBatchItem(item.id)}
                            >
                              {item.status === "done" ? "Re-Upload" : "Upload"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              disabled={item.status === "uploading"}
                              onClick={() => setBatchItems((p) => p.filter((x) => x.id !== item.id))}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Image Pickers & Crop Studio */}
          <div className="lg:col-span-6 space-y-4">
            {mode !== "mobile" && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                    <span>1. Desktop 4K Master Image</span>
                    <span className="font-mono">
                      {desktopDims ? `${desktopDims.w}×${desktopDims.h}` : "No file"}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileSelection(e.dataTransfer.files, "desktop");
                    }}
                    className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-primary/60 rounded-xl p-6 text-center cursor-pointer bg-muted/20 transition-colors"
                  >
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFileSelection(e.target.files, "desktop")}
                    />
                    <Upload className="w-5 h-5 text-primary mb-1.5" />
                    <span className="text-xs font-medium">
                      {desktopFile ? desktopFile.name : "Click or drop Desktop image(s)"}
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-0.5">
                      4K WebP (max 3840×2160, q94) + 800px thumbnail (drop multiple for Batch)
                    </span>
                  </label>
                </CardContent>
              </Card>
            )}

            {mode !== "desktop" && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                    <span>{mode === "mobile" ? "1. Phone Master & Framing" : "2. Phone Version — Crop Studio"}</span>
                    {mode === "dual" && (
                      <div className="inline-flex rounded-md border border-border p-0.5 bg-muted/40">
                        <button
                          type="button"
                          onClick={() => setDualSource("crop")}
                          className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                            dualSource === "crop" ? "bg-background text-foreground font-semibold" : "text-muted-foreground"
                          }`}
                        >
                          Crop from Desktop
                        </button>
                        <button
                          type="button"
                          onClick={() => setDualSource("dedicated")}
                          className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                            dualSource === "dedicated" ? "bg-background text-foreground font-semibold" : "text-muted-foreground"
                          }`}
                        >
                          Separate File
                        </button>
                      </div>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(mode === "mobile" || dualSource === "dedicated") && (
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleFileSelection(e.dataTransfer.files, "phone");
                      }}
                      className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-primary/60 rounded-xl p-5 text-center cursor-pointer bg-muted/20 transition-colors"
                    >
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => handleFileSelection(e.target.files, "phone")}
                      />
                      <Smartphone className="w-5 h-5 text-primary mb-1" />
                      <span className="text-xs font-medium">
                        {phoneFile ? `${phoneFile.name} (${phoneDims?.w}×${phoneDims?.h})` : "Click or drop Phone image(s)"}
                      </span>
                      <span className="text-[11px] text-muted-foreground mt-0.5">
                        Target: 1290×2796 WebP + 400×868 mobile thumb
                      </span>
                    </label>
                  )}

                  {activeCropImg && cropCoords ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex gap-1.5">
                          {(["9:19.5", "9:16"] as const).map((ar) => (
                            <Button
                              key={ar}
                              type="button"
                              size="xs"
                              variant={phoneCropAspect === ar ? "default" : "outline"}
                              onClick={() => {
                                setPhoneCropAspect(ar);
                                if (mode === "mobile") setAspectRatio(ar);
                              }}
                            >
                              {ar}
                            </Button>
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          X:{cropCoords.x} Y:{cropCoords.y} • {cropCoords.width}×{cropCoords.height}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px] gap-4 items-start">
                        <div className="space-y-2">
                          <div
                            ref={cropStageRef}
                            onPointerDown={(e) => {
                              draggingRef.current = true;
                              e.currentTarget.setPointerCapture(e.pointerId);
                              updateCropFromPointer(e.clientX, e.clientY);
                            }}
                            onPointerMove={(e) => {
                              if (draggingRef.current) updateCropFromPointer(e.clientX, e.clientY);
                            }}
                            onPointerUp={() => {
                              draggingRef.current = false;
                            }}
                            className="relative overflow-hidden rounded-lg border border-border bg-black select-none cursor-ew-resize"
                          >
                            <img src={activeCropImg.url} alt="Crop source" className="w-full block pointer-events-none" />
                            <div
                              className="absolute border-2 border-emerald-400 bg-emerald-400/10 pointer-events-none"
                              style={{
                                left: `${(cropCoords.x / cropCoords.naturalW) * 100}%`,
                                top: `${(cropCoords.y / cropCoords.naturalH) * 100}%`,
                                width: `${(cropCoords.width / cropCoords.naturalW) * 100}%`,
                                height: `${(cropCoords.height / cropCoords.naturalH) * 100}%`,
                              }}
                            >
                              <span className="absolute top-1 left-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                                {phoneCropAspect} • {Math.round(cropPosition)}%
                              </span>
                            </div>
                          </div>

                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={0.5}
                            value={cropPosition}
                            onChange={(e) => setCropPosition(parseFloat(e.target.value))}
                            className="w-full"
                          />
                          <div className="flex flex-wrap gap-1">
                            {[15, 33.3, 50, 66.7, 85].map((pos) => (
                              <Button
                                key={pos}
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => setCropPosition(pos)}
                              >
                                {Math.round(pos)}%
                              </Button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                            <span>LOCKSCREEN</span>
                            <button
                              type="button"
                              onClick={() => setShowLockUi((v) => !v)}
                              className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                            >
                              {showLockUi ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              {showLockUi ? "Hide" : "Show"}
                            </button>
                          </div>
                          <div className="relative rounded-[22px] border-[3px] border-zinc-700 bg-black overflow-hidden aspect-[9/19.5] shadow-md">
                            <canvas ref={previewCanvasRef} width={360} height={780} className="w-full h-full block" />
                            {showLockUi && (
                              <div className="absolute inset-0 flex flex-col items-center justify-between py-4 px-3 pointer-events-none text-white drop-shadow">
                                <div className="text-center">
                                  <div className="w-12 h-2.5 bg-black rounded-full mx-auto mb-2" />
                                  <div className="text-[9px] opacity-85">Lockscreen Preview</div>
                                  <div className="text-2xl font-bold tracking-tight">09:41</div>
                                </div>
                                <div className="w-14 h-1 rounded-full bg-white/80" />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      Select an image above to preview &amp; position the mobile lockscreen crop.
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* RIGHT COLUMN: Metadata & Publish */}
          <div className="lg:col-span-6 space-y-4">
            <Card>
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-semibold">Metadata &amp; Firestore Document</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handlePublishSingle} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Title *</Label>
                      <Input
                        required
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          setSlug(slugify(e.target.value));
                        }}
                        placeholder="e.g. Midnight Amber"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs flex items-center justify-between">
                        <span>URL Slug *</span>
                        <span className={`font-mono text-[10px] ${slugExists ? "text-amber-500" : "text-emerald-500"}`}>
                          {slugExists ? "EXISTS IN FIRESTORE" : "AVAILABLE"}
                        </span>
                      </Label>
                      <Input
                        required
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="midnight-amber"
                        className="mt-1 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs flex items-center justify-between">
                        <span>Category *</span>
                        <button
                          type="button"
                          onClick={() => setIsCustomCategory((v) => !v)}
                          className="text-[11px] text-primary hover:underline cursor-pointer"
                        >
                          {isCustomCategory ? "Use Preset" : "+ Custom"}
                        </button>
                      </Label>
                      {isCustomCategory ? (
                        <Input
                          value={customCategory}
                          onChange={(e) => setCustomCategory(e.target.value)}
                          placeholder="Enter custom category"
                          className="mt-1"
                        />
                      ) : (
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm mt-1"
                        >
                          {availableCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div>
                      <Label className="text-xs">Collection</Label>
                      <Input
                        value={collection}
                        onChange={(e) => setCollection(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <Label className="text-xs">Aspect Ratio</Label>
                      <select
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value)}
                        className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm mt-1"
                      >
                        <option value="16:9">16:9 (Desktop)</option>
                        <option value="16:10">16:10 (MacBook)</option>
                        <option value="21:9">21:9 (Ultrawide)</option>
                        <option value="9:16">9:16 (Mobile)</option>
                        <option value="9:19.5">9:19.5 (Flagship Mobile)</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-3 pt-4 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} />
                        isNew
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isFeatured}
                          onChange={(e) => setIsFeatured(e.target.checked)}
                        />
                        isFeatured
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
                        Overwrite slug
                      </label>
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs flex items-center justify-between">
                      <span>Color Palette (Auto-Extracted)</span>
                      <button
                        type="button"
                        onClick={() => {
                          const img = desktopImgRef.current || phoneImgRef.current;
                          if (img) setPalette(extractPaletteFromImage(img));
                        }}
                        className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> Re-Extract
                      </button>
                    </Label>
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {palette.map((hex, idx) => (
                        <label
                          key={idx}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/30 px-2 py-1 text-[11px] font-mono cursor-pointer"
                        >
                          <input
                            type="color"
                            value={hex}
                            onChange={(e) => {
                              const v = e.target.value.toUpperCase();
                              setPalette((prev) => prev.map((c, i) => (i === idx ? v : c)));
                            }}
                            className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                          />
                          {hex}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs">Tags (Comma Separated)</Label>
                    <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} className="mt-1" />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {QUICK_TAGS.map((tag) => {
                        const active = tagsText
                          .split(",")
                          .map((t) => t.trim().toLowerCase())
                          .includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleTagChip(tag)}
                            className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer transition-colors ${
                              active
                                ? "bg-primary/15 border-primary/50 text-primary font-medium"
                                : "border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs">Description</Label>
                    <Textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Curated minimal wallpaper crafted for focused screens..."
                      className="mt-1"
                    />
                  </div>

                  {slugExists && !overwrite && (
                    <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Slug already exists in Firestore. Enable &quot;Overwrite slug&quot; or change the slug.</span>
                    </div>
                  )}

                  <Button type="submit" className="w-full" disabled={publishing}>
                    {publishing
                      ? "Processing with Sharp, Uploading to R2 & Firestore..."
                      : "Publish to Cloudflare R2 & xweet-wallpaper"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  Live Firestore &amp; R2 Payload Preview
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="text-[11px] font-mono bg-muted/40 border border-border rounded-lg p-3 overflow-x-auto max-h-64">
                  {JSON.stringify(payloadPreview, null, 2)}
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
