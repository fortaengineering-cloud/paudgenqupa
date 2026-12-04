import { cn } from "@/lib/utils";
import { ASSESSMENT_SCALE_META, type AssessmentScale } from "@/types/database";

interface BilingualHeadingProps {
  idText: string;
  enText: string;
  subtitleId?: string;
  subtitleEn?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function BilingualHeading({
  idText,
  enText,
  subtitleId,
  subtitleEn,
  className,
  size = "md",
}: BilingualHeadingProps) {
  const titleSizes = {
    sm: "text-base font-semibold",
    md: "text-xl sm:text-2xl font-bold",
    lg: "text-2xl sm:text-3xl font-bold",
  };

  return (
    <div className={cn("space-y-0.5", className)}>
      <h1 className={cn("text-slate-900 tracking-tight leading-snug", titleSizes[size])}>
        <span>{idText}</span>
        <span className="text-teal-700/80 font-medium italic"> / {enText}</span>
      </h1>
      {(subtitleId || subtitleEn) && (
        <p className="text-xs sm:text-sm text-slate-500">
          {subtitleId}
          {subtitleId && subtitleEn ? " • " : ""}
          {subtitleEn && <span className="italic">{subtitleEn}</span>}
        </p>
      )}
    </div>
  );
}

interface ScaleBadgeProps {
  score: AssessmentScale | string;
  showLabel?: boolean;
  className?: string;
}

export function ScaleBadge({ score, showLabel = false, className }: ScaleBadgeProps) {
  const meta = ASSESSMENT_SCALE_META[score as AssessmentScale];
  if (!meta) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-slate-100 text-slate-600">
        {score}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
        meta.badgeClass,
        className
      )}
    >
      <span>{meta.code}</span>
      {showLabel && (
        <span className="font-normal opacity-90">
          — {meta.id} / {meta.en}
        </span>
      )}
    </span>
  );
}
