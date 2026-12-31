import "server-only";

export type AiMode = "gemini" | "mock" | "off";
export class AiError extends Error {
  constructor(public kind: "quota" | "unavailable") { super(kind); }
}

export function aiMode(): AiMode {
  const want = process.env.AI_PROVIDER;
  if (want === "off") return "off";
  if (want === "mock") return process.env.NODE_ENV === "production" && process.env.DENTALIGN_LOCAL_DB !== "1" ? "off" : "mock";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return process.env.NODE_ENV === "production" && process.env.DENTALIGN_LOCAL_DB !== "1" ? "off" : "mock";
}

// Flash-Lite, because the larger free Flash models took over 50 seconds to answer when measured.
// Both are listed as free of charge on Gemini's free tier. If a quota runs out, calls fail:
// nothing here ever switches to another model or a paid plan.
const TEXT_MODEL = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const EMBED_MODEL = "gemini-embedding-2";
export const embeddingModel = () => (aiMode() === "gemini" ? EMBED_MODEL : "mock-hash");

async function call(path: string, body: unknown, timeoutMs: number) {
  let res: Response;
  const signal = AbortSignal.timeout(timeoutMs); // Covers every try together.
  try {
    for (let retry = 0; ; retry++) {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${path}`, {
        method: "POST", cache: "no-store", signal,
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! }, body: JSON.stringify(body),
      });
      // The free service is often briefly busy. Quota errors (429) are never retried.
      if ((res.status !== 503 && res.status !== 500) || retry === 3) break;
      await new Promise((r) => setTimeout(r, 500 * 2 ** retry));
    }
  } catch {
    throw new AiError("unavailable");
  }
  if (!res.ok) {
    console.error(`Gemini request failed with status ${res.status}`);
    throw new AiError(res.status === 429 ? "quota" : "unavailable");
  }
  return res.json();
}

export async function generateJson(system: string, turns: { role: "user" | "assistant"; content: string }[]): Promise<unknown> {
  if (aiMode() !== "gemini") throw new AiError("unavailable");
  const data = await call(`${TEXT_MODEL()}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.content }] })),
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4096 },
  }, 20_000);
  const parts: { text?: string; thought?: boolean }[] = data?.candidates?.[0]?.content?.parts ?? [];
  try {
    return JSON.parse(parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""));
  } catch {
    throw new AiError("unavailable");
  }
}

/** Test-only stand-in: hashes words into a vector so the search pipeline can run without a key. */
function mockEmbed(text: string) {
  const v = new Array<number>(768).fill(0);
  for (const w of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
    let h = 2166136261;
    for (const c of w.slice(0, 5)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    v[h % 768] += 1;
  }
  const len = Math.hypot(...v) || 1;
  return v.map((x) => x / len);
}

export async function embed(texts: string[], as: { kind: "query" } | { kind: "document"; title: string }): Promise<number[][]> {
  const mode = aiMode();
  if (mode === "off") throw new AiError("unavailable");
  if (mode === "mock") return texts.map(mockEmbed);
  const wrap = (t: string) => (as.kind === "query" ? `task: question answering | query: ${t}` : `title: ${as.title} | text: ${t}`);
  const data = await call(`${EMBED_MODEL}:batchEmbedContents`, {
    requests: texts.map((t) => ({ model: `models/${EMBED_MODEL}`, content: { parts: [{ text: wrap(t) }] }, output_dimensionality: 768 })),
  }, 15_000);
  const out = (data?.embeddings ?? []).map((e: { values: number[] }) => e.values);
  if (out.length !== texts.length || out.some((v: number[]) => v?.length !== 768)) throw new AiError("unavailable");
  return out;
}
