const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function translateWithGemini(text: string, apiKey: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Translate this Indonesian early-childhood education assessment indicator into concise, natural English. Phrase it as an observable child behavior, preserving its meaning. Return only the English indicator text.\n\n${text}`,
            }],
          }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 120 },
        }),
      },
    );
    if (!response.ok) return null;
    const result = await response.json();
    const translated = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("")
      .trim();
    return translated || null;
  } catch (error) {
    console.warn("Gemini translation unavailable; using public translation endpoint", error);
    return null;
  }
}

async function translateWithGoogle(text: string): Promise<string> {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.search = new URLSearchParams({
    client: "gtx",
    sl: "id",
    tl: "en",
    dt: "t",
    q: text,
  }).toString();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Translation service returned ${response.status}`);
  const result = await response.json();
  const translated = (result?.[0] ?? [])
    .map((segment: unknown[]) => typeof segment[0] === "string" ? segment[0] : "")
    .join("")
    .trim();
  if (!translated) throw new Error("Translation service returned an empty result");
  return translated;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON" }, 400);
  }
  const text = typeof payload === "object" && payload !== null && "text" in payload
    ? payload.text
    : undefined;
  if (typeof text !== "string" || !text.trim() || text.length > 500) {
    return jsonResponse({ error: "text is required and must be 500 characters or fewer" }, 400);
  }

  const source = text.trim();
  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    const translation = apiKey
      ? await translateWithGemini(source, apiKey) ?? await translateWithGoogle(source)
      : await translateWithGoogle(source);
    return jsonResponse({ translation });
  } catch (error) {
    console.error("Indicator translation failed", error);
    return jsonResponse({ error: "Translation service is temporarily unavailable" }, 502);
  }
});
