import { NextResponse } from "next/server";
import { z } from "zod";
import { INDIAN_LANGUAGES } from "@/lib/i18n/languages";

const VALID_CODES = new Set<string>(INDIAN_LANGUAGES.map((l) => l.code));

const translateRequestSchema = z.object({
  targetLang: z
    .string()
    .trim()
    .refine((v) => VALID_CODES.has(v), "Unsupported language code."),
  texts: z.array(z.string().max(400)).min(1).max(80),
});

const GOOGLE_LANG_ALIAS: Record<string, string> = {
  mni: "mni-Mtei",
  kok: "gom",
  sat: "sat",
  ks: "hi",
  brx: "hi",
};

// Warm in-memory server cache across requests: `${lang}::${text}` -> translated
const SERVER_TRANSLATION_CACHE = new Map<string, string>();
const MAX_SERVER_CACHE_SIZE = 5000;

function cacheSet(key: string, val: string) {
  if (SERVER_TRANSLATION_CACHE.size >= MAX_SERVER_CACHE_SIZE) {
    const firstKey = SERVER_TRANSLATION_CACHE.keys().next().value;
    if (firstKey) SERVER_TRANSLATION_CACHE.delete(firstKey);
  }
  SERVER_TRANSLATION_CACHE.set(key, val);
}

async function translateSingleText(
  text: string,
  targetLang: string
): Promise<string> {
  const cacheKey = `${targetLang}::${text}`;
  const cached = SERVER_TRANSLATION_CACHE.get(cacheKey);
  if (cached) return cached;

  const tl = GOOGLE_LANG_ALIAS[targetLang] ?? targetLang;
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    tl
  )}&dt=t&q=${encodeURIComponent(text)}`;

  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(4500),
  });

  if (!res.ok) return text;

  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) return text;

  const translated = (data[0] as unknown[])
    .map((chunk) => (Array.isArray(chunk) && typeof chunk[0] === "string" ? chunk[0] : ""))
    .join("")
    .trim();

  if (!translated) return text;
  cacheSet(cacheKey, translated);
  return translated;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = translateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid translation request." },
      { status: 400 }
    );
  }

  const { targetLang, texts } = parsed.data;
  if (targetLang === "en") {
    const identity = Object.fromEntries(texts.map((t) => [t, t]));
    return NextResponse.json({ translations: identity });
  }

  const uniqueTexts = Array.from(
    new Set(texts.map((t) => t.trim()).filter((t) => t.length >= 2))
  ).slice(0, 80);

  const translations: Record<string, string> = {};
  const batchSize = 10;

  for (let i = 0; i < uniqueTexts.length; i += batchSize) {
    const slice = uniqueTexts.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map(async (text) => {
        try {
          const out = await translateSingleText(text, targetLang);
          return [text, out] as const;
        } catch {
          return [text, text] as const;
        }
      })
    );
    for (const [orig, trans] of settled) {
      translations[orig] = trans;
    }
  }

  return NextResponse.json({
    ok: true,
    targetLang,
    translations,
  });
}
