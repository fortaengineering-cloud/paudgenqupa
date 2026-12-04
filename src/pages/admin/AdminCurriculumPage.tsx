import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Loader2, Plus, Search, Trash2 } from "lucide-react";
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
  code: string;
  category: AssessmentCategory;
  sub_category: string;
  title_id: string;
  title_en: string;
  description_id: string;
  description_en: string;
  age_group: string;
  sort_order: number;
  is_active: boolean;
}

const emptyForm = (category: AssessmentCategory): IndicatorFormState => ({
  code: "",
  category,
  sub_category: "",
  title_id: "",
  title_en: "",
  description_id: "",
  description_en: "",
  age_group: "all",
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
      return (data ?? []) as AssessmentIndicator[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: IndicatorFormState) => {
      const row = {
        code: payload.code.trim() || null,
        category: payload.category,
        sub_category: payload.sub_category.trim() || null,
        title_id: payload.title_id.trim(),
        title_en: payload.title_en.trim(),
        description_id: payload.description_id.trim() || null,
        description_en: payload.description_en.trim() || null,
        age_group: payload.age_group || "all",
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

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("assessment_indicators")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assessment-indicators"] });
      toast({ title: "Dihapus / Deleted" });
    },
    onError: (err: Error) => {
      toast({
        title: "Gagal menghapus / Delete failed",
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
      code: item.code ?? "",
      category: item.category,
      sub_category: item.sub_category ?? "",
      title_id: item.title_id,
      title_en: item.title_en,
      description_id: item.description_id ?? "",
      description_en: item.description_en ?? "",
      age_group: item.age_group ?? "all",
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
                        {(item.description_id || item.description_en) && (
                          <p className="text-xs text-slate-500 pt-0.5">
                            {item.description_id}
                            {item.description_id && item.description_en ? " / " : ""}
                            {item.description_en}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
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
                          onClick={() => deleteMutation.mutate(item.id)}
                          className="rounded-xl text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
        <DialogContent className="max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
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

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Kode / Code</Label>
                <Input
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="HAB-01"
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kelompok Usia / Age</Label>
                <Input
                  value={form.age_group}
                  onChange={(e) => setForm((f) => ({ ...f, age_group: e.target.value }))}
                  placeholder="all / TK A / TK B"
                  className="rounded-xl"
                />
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Deskripsi (ID)</Label>
                <Textarea
                  rows={2}
                  value={form.description_id}
                  onChange={(e) => setForm((f) => ({ ...f, description_id: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Description (EN)</Label>
                <Textarea
                  rows={2}
                  value={form.description_en}
                  onChange={(e) => setForm((f) => ({ ...f, description_en: e.target.value }))}
                  className="rounded-xl"
                />
              </div>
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
    </div>
  );
}
