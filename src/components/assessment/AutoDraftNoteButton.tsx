import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

interface AutoDraftNoteButtonProps {
  currentValue: string;
  onGenerate: () => string | null;
  onApply: (nextValue: string) => void;
}

export function AutoDraftNoteButton({
  currentValue,
  onGenerate,
  onApply,
}: AutoDraftNoteButtonProps) {
  const { toast } = useToast();
  const [pendingDraft, setPendingDraft] = useState<string | null>(null);

  const handleClick = () => {
    const draft = onGenerate();
    if (!draft) {
      toast({
        title: "Capaian belum dipilih",
        description:
          "Pilih minimal satu capaian indikator terlebih dahulu agar draf sesuai perkembangan ananda",
        variant: "destructive",
      });
      return;
    }

    if (!currentValue.trim()) {
      (window as unknown as { __hasUnsavedDraft?: boolean }).__hasUnsavedDraft = true;
      onApply(draft);
      toast({ title: "Draf catatan berhasil dibuat dari capaian ananda" });
      return;
    }

    setPendingDraft(draft);
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleClick}
        className="h-7 px-2.5 rounded-lg border-teal-300 text-teal-700 hover:bg-teal-50 text-xs font-semibold"
      >
        <Sparkles className="h-3.5 w-3.5 mr-1" />
        <span className="sm:hidden">Buat Draf</span>
        <span className="hidden sm:inline">Buat Draf Otomatis</span>
      </Button>

      {pendingDraft && (
        <div className="flex flex-wrap items-center justify-end gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1.5 text-[11px] text-amber-950">
          <span>Catatan sudah berisi teks:</span>
          <button
            type="button"
            onClick={() => {
              onApply(pendingDraft);
              setPendingDraft(null);
              toast({ title: "Draf catatan berhasil dibuat dari capaian ananda" });
            }}
            className="font-semibold text-teal-700 hover:underline"
          >
            Timpa dengan Draf Baru
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => {
              onApply(`${currentValue.trim()}\n\n${pendingDraft}`);
              setPendingDraft(null);
              toast({ title: "Draf catatan berhasil ditambahkan" });
            }}
            className="font-semibold text-amber-800 hover:underline"
          >
            Tambahkan di Bawah
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => setPendingDraft(null)}
            className="text-slate-500 hover:underline"
          >
            Batal
          </button>
        </div>
      )}
    </div>
  );
}
