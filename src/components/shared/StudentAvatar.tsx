import { useEffect, useState } from "react";
import { resolveStudentPhotoUrl } from "@/lib/studentPhoto";
import { cn } from "@/lib/utils";

interface StudentAvatarProps {
  name: string;
  photoUrl?: string | null;
  metadata?: unknown;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function StudentAvatar({
  name,
  photoUrl,
  metadata,
  size = "md",
  className,
}: StudentAvatarProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);

    if (photoUrl && (photoUrl.startsWith("data:") || photoUrl.startsWith("blob:"))) {
      setResolvedUrl(photoUrl);
      return;
    }

    void resolveStudentPhotoUrl(photoUrl, metadata).then((url) => {
      if (active) setResolvedUrl(url);
    });

    return () => {
      active = false;
    };
  }, [photoUrl, metadata]);

  const sizeClasses = {
    sm: "w-9 h-9 text-xs rounded-xl",
    md: "w-11 h-11 text-sm rounded-xl",
    lg: "w-14 h-14 text-base rounded-2xl",
    xl: "w-20 h-20 text-xl rounded-2xl",
  };

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={cn(
          "object-cover border border-teal-200/80 bg-teal-50 shrink-0",
          sizeClasses[size],
          className
        )}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={cn(
        "relative flex items-center justify-center font-bold text-teal-800 bg-gradient-to-br from-teal-100 via-teal-50 to-amber-50 border border-teal-200/80 shrink-0 overflow-hidden",
        sizeClasses[size],
        className
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-1 rounded-lg border border-teal-500/15 rotate-45 pointer-events-none"
      />
      <span className="relative z-10">{getInitials(name)}</span>
    </div>
  );
}
