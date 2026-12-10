import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, RotateCw, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AspectMode = "4:3" | "3:4" | "1:1";

interface ImageCropRotateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageSrc: string | null;
  fileName?: string;
  onApply: (editedFile: File) => void | Promise<void>;
}

const ASPECT_DIMENSIONS: Record<AspectMode, { w: number; h: number; label: string }> = {
  "4:3": { w: 1200, h: 900, label: "4:3 Lanskap" },
  "3:4": { w: 900, h: 1200, label: "3:4 Portrait" },
  "1:1": { w: 1000, h: 1000, label: "1:1 Persegi" },
};

export function ImageCropRotateDialog({
  open,
  onOpenChange,
  imageSrc,
  fileName = "edited-photo.jpg",
  onApply,
}: ImageCropRotateDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [aspect, setAspect] = useState<AspectMode>("4:3");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !imageSrc) return;
    setRotation(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLoaded(false);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setLoaded(true);
    };
    img.src = imageSrc;
  }, [open, imageSrc]);

  useEffect(() => {
    if (!loaded || !imgRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { w, h } = ASPECT_DIMENSIONS[aspect];
    const previewScale = 0.35;
    canvas.width = Math.round(w * previewScale);
    canvas.height = Math.round(h * previewScale);

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const img = imgRef.current;
    const rad = (rotation * Math.PI) / 180;
    const isRotated90 = rotation % 180 !== 0;
    const srcW = isRotated90 ? img.height : img.width;
    const srcH = isRotated90 ? img.width : img.height;

    const baseScale = Math.max(canvas.width / srcW, canvas.height / srcH);
    const finalScale = baseScale * zoom;

    ctx.save();
    ctx.translate(canvas.width / 2 + pan.x, canvas.height / 2 + pan.y);
    ctx.rotate(rad);
    ctx.scale(finalScale, finalScale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }, [loaded, rotation, zoom, pan, aspect]);

  const handleSave = async () => {
    if (!imgRef.current) return;
    setSaving(true);
    try {
      const { w, h } = ASPECT_DIMENSIONS[aspect];
      const out = document.createElement("canvas");
      out.width = w;
      out.height = h;
      const ctx = out.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      const img = imgRef.current;
      const rad = (rotation * Math.PI) / 180;
      const isRotated90 = rotation % 180 !== 0;
      const srcW = isRotated90 ? img.height : img.width;
      const srcH = isRotated90 ? img.width : img.height;
      const baseScale = Math.max(w / srcW, h / srcH);
      const finalScale = baseScale * zoom;
      const panMultiplier = 1 / 0.35;

      ctx.save();
      ctx.translate(w / 2 + pan.x * panMultiplier, h / 2 + pan.y * panMultiplier);
      ctx.rotate(rad);
      ctx.scale(finalScale, finalScale);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();

      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob((b) => resolve(b), "image/jpeg", 0.9)
      );
      if (!blob) return;

      const baseName = fileName.replace(/\.[^.]+$/, "");
      const editedFile = new File([blob], `${baseName}_edited.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });
      await onApply(editedFile);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            Edit, Crop &amp; Putar Foto
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(Object.keys(ASPECT_DIMENSIONS) as AspectMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAspect(mode);
                    setPan({ x: 0, y: 0 });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    aspect === mode
                      ? "bg-teal-600 text-white border-teal-600"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-teal-50"
                  }`}
                >
                  {ASPECT_DIMENSIONS[mode].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRotation((r) => (r + 270) % 360)}
                className="h-8 px-2.5 rounded-lg text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Putar Kiri
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="h-8 px-2.5 rounded-lg text-xs"
              >
                <RotateCw className="h-3.5 w-3.5 mr-1" />
                Putar Kanan
              </Button>
            </div>
          </div>

          <div className="flex justify-center bg-slate-100 rounded-xl p-3 border border-slate-200 overflow-hidden">
            {!loaded ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Memuat foto...
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: pan.x,
                    origY: pan.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current.active) return;
                  setPan({
                    x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                    y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                  });
                }}
                onPointerUp={() => {
                  dragRef.current.active = false;
                }}
                className="max-h-72 w-auto rounded-lg border border-slate-300 cursor-grab active:cursor-grabbing touch-none"
              />
            )}
          </div>

          <div className="flex items-center gap-3 px-1">
            <ZoomIn className="h-4 w-4 text-slate-500 shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-teal-600"
            />
            <span className="text-xs font-medium text-slate-600 w-10 text-right">
              {zoom.toFixed(1)}x
            </span>
          </div>
          <p className="text-[11px] text-slate-500 text-center">
            Geser foto di dalam kotak untuk mengatur posisi crop.
          </p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl"
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={!loaded || saving}
            onClick={() => void handleSave()}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
          >
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Simpan Hasil Edit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
