import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";

interface IndicatorItem {
  id: string;
  category: string;
  sub_category: string | null;
  title_id: string;
  sort_order: number;
  is_active: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  habituation_checklist: "Bagian II — Ceklis Pembiasaan & Motorik",
  islamic: "Bagian III — Keislaman",
  life_skill: "Bagian IV — Praktik Life Skill",
  holistic: "Bagian V — Perkembangan Holistik",
};

export default function ManageIndicatorsDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
}) {
  const queryClient = useQueryClient();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const { data: allIndicators = [], isLoading } = useQuery({
    queryKey: ["manage-all-indicators"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessment_indicators")
        .select("id, category, sub_category, title_id, sort_order, is_active")
        .order("category", { ascending: true })
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as IndicatorItem[];
    },
  });

  const handleToggle = async (item: IndicatorItem, nextActive: boolean) => {
    setTogglingId(item.id);
    try {
      const { error } = await supabase
        .from("assessment_indicators")
        .update({ is_active: nextActive })
        .eq("id", item.id);
      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ["manage-all-indicators"] });
      await queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] });
      await queryClient.invalidateQueries({ queryKey: ["report-form-setup"] });
      await queryClient.invalidateQueries({ queryKey: ["checklist-setup"] });
      await queryClient.invalidateQueries({ queryKey: ["official-report-bundle"] });
      onChanged?.();

      toast({
        title: nextActive ? "Indikator Diaktifkan (ON)" : "Indikator Dinonaktifkan (OFF)",
        description: item.title_id.slice(0, 60),
      });
    } catch (err) {
      toast({
        title: "Gagal mengubah status indikator",
        description: err instanceof Error ? err.message : "Periksa hak akses RLS.",
        variant: "destructive",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const grouped = allIndicators.reduce<Record<string, IndicatorItem[]>>((acc, item) => {
    const key = item.category || "other";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-600" />
            Kelola Indikator (ON / OFF)
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="py-10 flex items-center justify-center text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin mr-2 text-teal-600" />
            Memuat daftar indikator...
          </div>
        ) : (
          <div className="space-y-5">
            {Object.entries(grouped).map(([cat, items]) => (
              <div key={cat} className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-teal-900 bg-teal-50 px-3 py-1.5 rounded-lg">
                  {CATEGORY_LABELS[cat] || cat} ({items.filter((i) => i.is_active).length}/
                  {items.length} Aktif)
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`p-2.5 flex items-center justify-between gap-3 text-xs ${
                        item.is_active ? "bg-white" : "bg-slate-50 opacity-60"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.sub_category && (
                            <span className="text-[10px] font-semibold text-teal-700">
                              {item.sub_category}
                            </span>
                          )}
                          {!item.is_active && (
                            <Badge
                              variant="outline"
                              className="text-[9px] px-1.5 py-0 bg-slate-200 text-slate-700 border-slate-300"
                            >
                              Nonaktif / OFF
                            </Badge>
                          )}
                        </div>
                        <p className="text-slate-800 leading-snug">{item.title_id}</p>
                      </div>
                      <Switch
                        checked={item.is_active}
                        disabled={togglingId === item.id}
                        onCheckedChange={(val) => handleToggle(item, val)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
