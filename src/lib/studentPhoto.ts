import { supabase } from "@/integrations/supabase/client";

export async function resolveStudentPhotoUrl(
  photoUrl?: string | null,
  metadata?: unknown
): Promise<string | null> {
  const metaObj = (metadata && typeof metadata === "object" ? metadata : {}) as Record<
    string,
    unknown
  >;
  const metaFoto = typeof metaObj.foto === "string" ? metaObj.foto : "";
  const raw = (photoUrl || metaFoto || "").trim();
  if (!raw) return null;

  if (raw.startsWith("data:") || raw.startsWith("blob:")) {
    return raw;
  }

  if (raw.startsWith("http")) {
    const match = raw.match(/\/storage\/v1\/object\/(?:sign|public)\/([^/]+)\/([^?]+)/);
    if (match) {
      const [, bucket, objPath] = match;
      const decodedPath = decodeURIComponent(objPath);
      const { data } = await supabase.storage
        .from(bucket)
        .createSignedUrl(decodedPath, 3600);
      if (data?.signedUrl) return data.signedUrl;
    }
    return raw;
  }

  const cleanPath = raw.replace(/^\/+/, "");
  const knownBuckets = ["student-photos", "ppdb-files", "student-portfolios"];
  const matchedPrefix = knownBuckets.find((b) => cleanPath.startsWith(`${b}/`));
  const bucketsToTry = matchedPrefix ? [matchedPrefix] : knownBuckets;

  for (const bucket of bucketsToTry) {
    const pathInBucket = matchedPrefix
      ? cleanPath.slice(matchedPrefix.length + 1)
      : cleanPath;
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(pathInBucket, 3600);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }

  const pub = supabase.storage.from("student-photos").getPublicUrl(cleanPath);
  return pub.data?.publicUrl ?? null;
}
