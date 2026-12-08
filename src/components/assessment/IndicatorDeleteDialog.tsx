import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export async function deleteIndicatorsByIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;

  const { error: reportErr } = await supabase
    .from("student_report_scores")
    .delete()
    .in("indicator_id", ids);
  if (reportErr) throw reportErr;

  const { error: checklistErr } = await supabase
    .from("student_checklist_items")
    .delete()
    .in("indicator_id", ids);
  if (checklistErr) throw checklistErr;

  const { error: indErr } = await supabase
    .from("assessment_indicators")
    .delete()
    .in("id", ids);
  if (indErr) throw indErr;
}

export type DeleteTarget =
  | { type: "indicator"; id: string; title: string }
  | { type: "subcategory"; subCategory: string; ids: string[] };

interface IndicatorDeleteDialogProps {
  target: DeleteTarget | null;
  onOpenChange: (open: boolean) => void;
  isDeleting: boolean;
  onConfirm: (target: DeleteTarget) => void;
}

export function IndicatorDeleteDialog({
  target,
  onOpenChange,
  isDeleting,
  onConfirm,
}: IndicatorDeleteDialogProps) {
  return (
    <AlertDialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {target?.type === "subcategory"
              ? `Hapus Sub-Kategori "${target.subCategory}"?`
              : "Hapus Indikator?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {target?.type === "subcategory" ? (
              <>
                Sub-kategori ini memiliki <strong>{target.ids.length} indikator</strong>.
                Menghapus sub-kategori akan menghapus seluruh indikator dan nilai siswa di dalamnya.
              </>
            ) : (
              <>
                Indikator <strong>&ldquo;{target?.title}&rdquo;</strong> akan dihapus. Tindakan ini
                akan menghapus indikator ini beserta nilai siswa yang terkait dengannya.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={isDeleting || !target}
            onClick={(e) => {
              e.preventDefault();
              if (target) onConfirm(target);
            }}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {isDeleting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            Hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
