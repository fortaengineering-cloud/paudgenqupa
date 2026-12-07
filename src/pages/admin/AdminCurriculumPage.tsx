import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Edit2, EyeOff, Loader2, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { BilingualHeading } from "@/components/shared/BilingualHeading";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ASSESSMENT_CATEGORY_META,
  type AssessmentCategory,
  type AssessmentIndicator,
} from "@/types/database";

const CATEGORIES: AssessmentCategory[] = [
  "habituation_checklist",
  "islamic",
  "life_skill",
  "holistic",
];

interface IndicatorFormState {
  id?: string;
  category: AssessmentCategory;
  sub_category: string;
  title_id: string;
  title_en: string;
  sort_order: number;
  is_active: boolean;
}

const emptyForm = (category: AssessmentCategory): IndicatorFormState => ({
  category,
  sub_category: "",
  title_id: "",
  title_en: "",
  sort_order: 1,
  is_active: true,
});

export default function AdminCurriculumPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeCategory, setActiveCategory] = useState<AssessmentCategory>("habituation_checklist");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<IndicatorFormState>(emptyForm("habituation_checklist"));

  const { data: indicators = [], isLoading } = useQuery({
    queryKey: ["assessment-indicators"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessment_indicators")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as AssessmentIndicator[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: IndicatorFormState) => {
      const row = {
        category: payload.category,
        sub_category: payload.sub_category.trim() || null,
        title_id: payload.title_id.trim(),
        title_en: payload.title_en.trim(),
        sort_order: Number(payload.sort_order) || 1,
        is_active: payload.is_active,
      };

      if (payload.id) {
        const { error } = await supabase
          .from("assessment_indicators")
          .update(row)
          .eq("id", payload.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("assessment_indicators").insert(row);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] });
      setDialogOpen(false);
      toast({
        title: "Tersimpan / Saved",
        description: "Indikator asesmen berhasil diperbarui / Indicator updated.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menyimpan / Save failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("assessment_indicators")
        .update({ is_active: false })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] });
      toast({ title: "Dinonaktifkan / Deactivated" });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menonaktifkan / Deactivation failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async ({
      list,
      fromIndex,
      toIndex,
    }: {
      list: AssessmentIndicator[];
      fromIndex: number;
      toIndex: number;
    }) => {
      const next = [...list];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);

      await Promise.all(
        next.map(async (ind, idx) => {
          const newOrder = idx + 1;
          if (ind.sort_order !== newOrder) {
            const { error } = await supabase
              .from("assessment_indicators")
              .update({ sort_order: newOrder })
              .eq("id", ind.id);
            if (error) throw error;
          }
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] });
      toast({
        title: "Urutan diperbarui / Order updated",
        description: "Urutan indikator berhasil disimpan.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal mengubah urutan / Reorder failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const openCreate = () => {
    const categoryItems = indicators.filter((i) => i.category === activeCategory);
    setForm({
      ...emptyForm(activeCategory),
      sort_order: categoryItems.length + 1,
    });
    setDialogOpen(true);
  };

  const openEdit = (item: AssessmentIndicator) => {
    setForm({
      id: item.id,
      category: item.category,
      sub_category: item.sub_category ?? "",
      title_id: item.title_id,
      title_en: item.title_en,
      sort_order: item.sort_order,
      is_active: item.is_active,
    });
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <BilingualHeading
          idText="Manajemen Kurikulum & Indikator"
          enText="Curriculum & Indicators"
          subtitleId="Kelola indikator asesmen dwibahasa untuk seluruh kategori"
          subtitleEn="Manage bilingual assessment indicators by category"
        />
        <Button
          onClick={openCreate}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white shrink-0"
        >
          <Plus className="h-4 w-4 mr-2" />
          Tambah Indikator / Add Indicator
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari indikator (ID / EN)... / Search indicators..."
          className="pl-9 rounded-xl bg-white border-teal-900/15"
        />
      </div>

      <Tabs
        value={activeCategory}
        onValueChange={(v) => setActiveCategory(v as AssessmentCategory)}
      >
        <TabsList className="grid grid-cols-2 lg:grid-cols-4 h-auto p-1 bg-[#EFEAE0] rounded-2xl gap-1">
          {CATEGORIES.map((cat) => {
            const count = indicators.filter((i) => i.category === cat).length;
            return (
              <TabsTrigger
                key={cat}
                value={cat}
                className="rounded-xl py-2.5 px-3 text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-teal-800 data-[state=active]:shadow-sm flex flex-col items-start text-left"
              >
                <span className="truncate w-full">{ASSESSMENT_CATEGORY_META[cat].id}</span>
                <span className="text-[11px] font-normal opacity-75 truncate w-full">
                  {ASSESSMENT_CATEGORY_META[cat].en} ({count})
                </span>
              </TabsTrigger>
            );
          })}
        </TabsList>

        {CATEGORIES.map((cat) => {
          const filtered = indicators.filter((item) => {
            if (item.category !== cat) return false;
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            return (
              item.title_id.toLowerCase().includes(q) ||
              item.title_en.toLowerCase().includes(q) ||
              (item.code ?? "").toLowerCase().includes(q) ||
              (item.sub_category ?? "").toLowerCase().includes(q)
            );
          });

          return (
            <TabsContent key={cat} value={cat} className="mt-4 space-y-3">
              {isLoading ? (
                <Card className="montessori-card p-8 text-center text-sm text-slate-500">
                  Memuat indikator... / Loading indicators...
                </Card>
              ) : filtered.length === 0 ? (
                <Card className="montessori-card p-8 text-center text-sm text-slate-500">
                  Belum ada indikator pada kategori ini / No indicators in this category yet.
                </Card>
              ) : (
                filtered.map((item) => (
                  <Card key={item.id} className="montessori-card">
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="text-[11px] border-teal-200 text-teal-800 bg-teal-50">
                            #{item.sort_order}
                            {item.code ? ` • ${item.code}` : ""}
                          </Badge>
                          {item.sub_category && (
                            <Badge variant="secondary" className="text-[11px] bg-amber-50 text-amber-800 border border-amber-200">
                              {item.sub_category}
                            </Badge>
                          )}
                          {!item.is_active && (
                            <Badge variant="destructive" className="text-[11px]">
                              Nonaktif / Inactive
                            </Badge>
                          )}
                        </div>
                        <p className="font-semibold text-slate-900 text-sm sm:text-base">
                          {item.title_id}
                        </p>
                        <p className="text-xs sm:text-sm text-teal-700 font-medium">
                          {item.title_en}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <div className="flex items-center gap-1 mr-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg border-slate-200"
                            title="Naikkan urutan"
                            disabled={
                              reorderMutation.isPending ||
                              filtered.findIndex((x) => x.id === item.id) <= 0
                            }
                            onClick={() => {
                              const idx = filtered.findIndex((x) => x.id === item.id);
                              if (idx > 0) {
                                reorderMutation.mutate({
                                  list: filtered,
                                  fromIndex: idx,
                                  toIndex: idx - 1,
                                });
                              }
                            }}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg border-slate-200"
                            title="Turunkan urutan"
                            disabled={
                              reorderMutation.isPending ||
                              filtered.findIndex((x) => x.id === item.id) >=
                                filtered.length - 1
                            }
                            onClick={() => {
                              const idx = filtered.findIndex((x) => x.id === item.id);
                              if (idx >= 0 && idx < filtered.length - 1) {
                                reorderMutation.mutate({
                                  list: filtered,
                                  fromIndex: idx,
                                  toIndex: idx + 1,
                                });
                              }
                            }}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <select
                            aria-label="Urutan indikator"
                            disabled={reorderMutation.isPending}
                            value={filtered.findIndex((x) => x.id === item.id) + 1}
                            onChange={(e) => {
                              const fromIndex = filtered.findIndex((x) => x.id === item.id);
                              const toIndex = Number(e.target.value) - 1;
                              if (fromIndex >= 0 && toIndex >= 0 && toIndex !== fromIndex) {
                                reorderMutation.mutate({
                                  list: filtered,
                                  fromIndex,
                                  toIndex,
                                });
                              }
                            }}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700"
                          >
                            {filtered.map((_, posIdx) => (
                              <option key={posIdx} value={posIdx + 1}>
                                #{posIdx + 1}
                              </option>
                            ))}
                          </select>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(item)}
                          className="rounded-xl border-slate-200"
                        >
                          <Edit2 className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deactivateMutation.mutate(item.id)}
                          disabled={!item.is_active || deactivateMutation.isPending}
                          title="Nonaktifkan indikator tanpa menghapus skor historis"
                          className="rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>
              {form.id
                ? "Edit Indikator / Edit Indicator"
                : "Tambah Indikator / Add Indicator"}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(form);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kategori / Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, category: v as AssessmentCategory }))
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {ASSESSMENT_CATEGORY_META[c].id} / {ASSESSMENT_CATEGORY_META[c].en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Sub-Kategori / Sub-Category</Label>
                <Input
                  value={form.sub_category}
                  onChange={(e) => setForm((f) => ({ ...f, sub_category: e.target.value }))}
                  placeholder="cth: akhlak, tahfidz, motorik"
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Urutan / Sort Order</Label>
              <Input
                type="number"
                min={1}
                value={form.sort_order}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sort_order: Number(e.target.value) || 1 }))
                }
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Judul Bahasa Indonesia *</Label>
              <Input
                value={form.title_id}
                onChange={(e) => setForm((f) => ({ ...f, title_id: e.target.value }))}
                required
                placeholder="Membaca doa sebelum dan sesudah belajar"
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label>English Title *</Label>
              <Input
                value={form.title_en}
                onChange={(e) => setForm((f) => ({ ...f, title_en: e.target.value }))}
                required
                placeholder="Recites prayer before and after learning"
                className="rounded-xl"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
              <div>
                <p className="text-sm font-medium text-slate-800">Status Aktif / Active</p>
                <p className="text-xs text-slate-500">
                  Tampilkan indikator ini di form asesmen guru
                </p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, is_active: checked }))}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="rounded-xl"
              >
                Batal / Cancel
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
              >
                {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Simpan / Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="fixed bottom-5 right-5 z-40">
        <Button
          type="button"
          onClick={openCreate}
          className="rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-xl px-5 h-11 text-sm font-semibold"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          <span className="sm:hidden">Indikator</span>
          <span className="hidden sm:inline">Tambah Indikator</span>
        </Button>
      </div>
    </div>
  );
}
