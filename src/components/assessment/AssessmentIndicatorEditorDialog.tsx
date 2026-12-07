import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Languages, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  type AssessmentCategory,
  type AssessmentIndicator,
} from "@/types/database";

interface AssessmentIndicatorEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: AssessmentCategory;
  indicator: AssessmentIndicator | null;
  subCategories?: string[];
  defaultSubCategory?: string;
  showSubCategory?: boolean;
  onSaved: () => void | Promise<void>;
}

export default function AssessmentIndicatorEditorDialog({
  open,
  onOpenChange,
  category,
  indicator,
  subCategories = [],
  defaultSubCategory = "",
  showSubCategory = false,
  onSaved,
}: AssessmentIndicatorEditorDialogProps) {
  const { toast } = useToast();
  const [subCategory, setSubCategory] = useState(defaultSubCategory);
  const [titleId, setTitleId] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [translationRequested, setTranslationRequested] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState("");
  const translationRequestRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    translationRequestRef.current += 1;
    setSubCategory(indicator?.sub_category ?? defaultSubCategory);
    setTitleId(indicator?.title_id ?? "");
    setTitleEn(indicator?.title_en ?? "");
    setIsActive(indicator?.is_active ?? true);
    setTranslationRequested(false);
    setIsTranslating(false);
    setTranslationError("");
  }, [open, indicator, defaultSubCategory]);

  const translate = useCallback(async (text: string) => {
    if (!text.trim()) return;
    const requestId = ++translationRequestRef.current;
    setIsTranslating(true);
    setTranslationError("");
    try {
      let translated = "";
      try {
        const { data, error } = await supabase.functions.invoke("translate-indicator", {
          body: { text: text.trim() },
        });
        if (!error && typeof data?.translation === "string" && data.translation.trim()) {
          translated = data.translation.trim();
        }
      } catch {
        // Fallback to public Google Translate endpoint below
      }

      if (!translated) {
        const res = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=id&tl=en&dt=t&q=${encodeURIComponent(
            text.trim()
          )}`
        );
        if (res.ok) {
          const json = (await res.json()) as [[string[]]];
          translated = (json?.[0] ?? []).map((seg) => seg[0]).join("").trim();
        }
      }

      if (!translated) {
        throw new Error("Terjemahan tidak tersedia. Silakan coba lagi.");
      }
      if (requestId === translationRequestRef.current) {
        setTitleEn(translated);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Terjemahan gagal.";
      if (requestId === translationRequestRef.current) setTranslationError(message);
    } finally {
      if (requestId === translationRequestRef.current) setIsTranslating(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !translationRequested || !titleId.trim()) return;
    const timer = window.setTimeout(() => {
      void translate(titleId);
      setTranslationRequested(false);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [open, titleId, translationRequested, translate]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const title_id = titleId.trim();
      const title_en = titleEn.trim();
      if (!title_id || !title_en) {
        throw new Error("Indikator Bahasa Indonesia dan Bahasa Inggris wajib diisi.");
      }
      if (translationRequested || isTranslating) {
        throw new Error("Tunggu terjemahan selesai atau lengkapi Bahasa Inggris secara manual.");
      }

      const selectedSubCategory = showSubCategory
        ? subCategory.trim()
        : indicator?.sub_category ?? defaultSubCategory;
      if (showSubCategory && !selectedSubCategory) {
        throw new Error("Pilih atau masukkan sub-kategori.");
      }
      const sub_category = selectedSubCategory || "Umum";
      const values = { title_id, title_en, is_active: isActive, sub_category };

      if (indicator) {
        const { error } = await supabase
          .from("assessment_indicators")
          .update(values)
          .eq("id", indicator.id);
        if (error) throw error;
        return;
      }

      const { data: lastSorted, error: sortError } = await supabase
        .from("assessment_indicators")
        .select("sort_order")
        .eq("category", category)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (sortError) throw sortError;

      const { error } = await supabase.from("assessment_indicators").insert({
        ...values,
        category,
        sort_order: (lastSorted?.sort_order ?? 0) + 1,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await onSaved();
      onOpenChange(false);
      toast({ title: "Tersimpan / Saved", description: "Indikator berhasil disimpan." });
    },
    onError: (error: Error) => {
      toast({
        title: "Gagal menyimpan / Save failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      translationRequestRef.current += 1;
      setIsTranslating(false);
    }
    onOpenChange(nextOpen);
  };

  const datalistId = `indicator-subcategories-${category}`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {indicator ? "Edit Indikator / Edit Indicator" : "Tambah Indikator / Add Indicator"}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {showSubCategory && (
            <div className="space-y-1.5">
              <Label htmlFor="indicator-subcategory">Sub-Kategori / Aspek *</Label>
              <Input
                id="indicator-subcategory"
                list={datalistId}
                required
                value={subCategory}
                onChange={(event) => setSubCategory(event.target.value)}
                placeholder="Pilih atau ketik sub-kategori"
                className="rounded-xl"
              />
              <datalist id={datalistId}>
                {subCategories.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="indicator-title-id">Indikator (Bahasa Indonesia) *</Label>
            <Textarea
              id="indicator-title-id"
              required
              rows={2}
              value={titleId}
              onChange={(event) => {
                translationRequestRef.current += 1;
                setTitleId(event.target.value);
                setTitleEn("");
                setTranslationRequested(true);
                setTranslationError("");
              }}
              className="rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="indicator-title-en">Terjemahan Bahasa Inggris (English) *</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!titleId.trim() || isTranslating}
                onClick={() => {
                  setTranslationRequested(false);
                  void translate(titleId);
                }}
                className="rounded-lg"
              >
                {isTranslating ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Languages className="h-4 w-4 mr-1.5" />
                )}
                Terjemahkan Otomatis
              </Button>
            </div>
            <Textarea
              id="indicator-title-en"
              required
              rows={2}
              value={titleEn}
              onChange={(event) => {
                translationRequestRef.current += 1;
                setIsTranslating(false);
                setTranslationRequested(false);
                setTitleEn(event.target.value);
              }}
              className="rounded-xl"
            />
            {translationError && (
              <p role="alert" className="text-xs text-red-600">{translationError}</p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div>
              <Label htmlFor="indicator-active">Status Aktif / Active</Label>
              <p className="text-xs text-slate-500">
                Nonaktifkan untuk menyembunyikan tanpa menghapus skor historis.
              </p>
            </div>
            <Switch
              id="indicator-active"
              checked={isActive}
              onCheckedChange={setIsActive}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                saveMutation.isPending || isTranslating || translationRequested
              }
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
            >
              {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
