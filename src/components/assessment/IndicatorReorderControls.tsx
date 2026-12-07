import { ArrowDown, ArrowUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { type AssessmentIndicator } from "@/types/database";

export function sortIndicatorsByOrder<T extends { sort_order?: number | null; created_at?: string | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  });
}

export function computeReorderedCategoryIndicators<
  T extends Pick<AssessmentIndicator, "id" | "sub_category" | "sort_order">
>(
  allCategoryIndicators: T[],
  subCategory: string,
  fromIndex: number,
  toIndex: number
): T[] {
  const groups = new Map<string, T[]>();
  for (const item of sortIndicatorsByOrder(allCategoryIndicators as (T & { created_at?: string | null })[])) {
    const key = item.sub_category || "Umum";
    const arr = groups.get(key) ?? [];
    arr.push(item);
    groups.set(key, arr);
  }

  const targetKey = subCategory || "Umum";
  const targetGroup = [...(groups.get(targetKey) ?? [])];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= targetGroup.length ||
    toIndex >= targetGroup.length ||
    fromIndex === toIndex
  ) {
    return allCategoryIndicators;
  }

  const [moved] = targetGroup.splice(fromIndex, 1);
  targetGroup.splice(toIndex, 0, moved);
  groups.set(targetKey, targetGroup);

  const flattened: T[] = [];
  let seq = 1;
  for (const groupItems of groups.values()) {
    for (const item of groupItems) {
      flattened.push({ ...item, sort_order: seq++ });
    }
  }
  return flattened;
}

export async function persistIndicatorOrder(
  original: Pick<AssessmentIndicator, "id" | "sort_order">[],
  updated: Pick<AssessmentIndicator, "id" | "sort_order">[]
): Promise<void> {
  const prevMap = new Map(original.map((i) => [i.id, i.sort_order]));
  const changed = updated.filter((i) => prevMap.get(i.id) !== i.sort_order);
  if (changed.length === 0) return;

  await Promise.all(
    changed.map(async (item) => {
      const { error } = await supabase
        .from("assessment_indicators")
        .update({ sort_order: item.sort_order })
        .eq("id", item.id);
      if (error) throw error;
    })
  );
}

interface IndicatorReorderControlsProps {
  index: number;
  total: number;
  disabled?: boolean;
  onMove: (toIndex: number) => void;
}

export function IndicatorReorderControls({
  index,
  total,
  disabled = false,
  onMove,
}: IndicatorReorderControlsProps) {
  if (total <= 1) return null;

  return (
    <div
      className="flex items-center gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled || index <= 0}
        onClick={() => onMove(index - 1)}
        title="Naikkan urutan"
        className="h-7 w-7 text-slate-400 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-30"
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled || index >= total - 1}
        onClick={() => onMove(index + 1)}
        title="Turunkan urutan"
        className="h-7 w-7 text-slate-400 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-30"
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </Button>
      <select
        aria-label="Urutan dalam sub-kategori"
        disabled={disabled}
        value={index + 1}
        onChange={(e) => {
          const target = Number(e.target.value) - 1;
          if (target >= 0 && target < total && target !== index) {
            onMove(target);
          }
        }}
        className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[11px] font-medium text-slate-600 focus:outline-none focus:ring-1 focus:ring-teal-500"
      >
        {Array.from({ length: total }, (_, i) => (
          <option key={i} value={i + 1}>
            #{i + 1}
          </option>
        ))}
      </select>
    </div>
  );
}
