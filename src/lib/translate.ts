/**
 * Free, keyless translation through Google's public `gtx` endpoint (the one the Translate web
 * widget uses). Lines are batched by joining them with newlines; the reply keeps line breaks.
 */
const ENDPOINT = 'https://translate.googleapis.com/translate_a/single?client=gtx&tl=en&dt=t&sl=';
const MAX_CHARS = 4000;
const TIMEOUT_MS = 20_000;
/** Google answers bursts with a CAPTCHA page, so send one request at a time, spaced out. */
const GAP_MS = 1500;
const BLOCK_PAUSE_MS = 15 * 60_000;

let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;
let blockedUntil = 0;

export class TranslateUnavailable extends Error {}

/** Milliseconds until translation is tried again after being rate-limited (0 = available). */
export function translationPausedFor(now = Date.now()): number {
  return Math.max(0, blockedUntil - now);
}

function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await job();
    } finally {
      lastCall = Date.now();
    }
  });
  queue = run.catch(() => {});
  return run;
}

/** Joins the translated segments of a gtx reply and splits them back into lines. */
export function parseGtx(json: unknown): string[] {
  const segs = (json as unknown[][])?.[0];
  if (!Array.isArray(segs)) throw new Error('Bad translation response');
  return segs
    .map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : ''))
    .join('')
    .split('\n')
    .map((l) => l.trim());
}

/** Groups lines into chunks under the request size limit. */
export function chunkLines(lines: string[], max = MAX_CHARS): string[][] {
  const chunks: string[][] = [];
  let cur: string[] = [];
  let size = 0;
  for (const l of lines) {
    if (cur.length && size + l.length + 1 > max) {
      chunks.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(l);
    size += l.length + 1;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

function translateChunk(lines: string[], lang: string): Promise<string[]> {
  return serial(() => requestChunk(lines, lang));
}

async function requestChunk(lines: string[], lang: string): Promise<string[]> {
  const paused = translationPausedFor();
  if (paused) throw new TranslateUnavailable(`Translator rate-limited, retrying in ${Math.ceil(paused / 60_000)}m`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT + encodeURIComponent(lang), {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: `q=${encodeURIComponent(lines.join('\n'))}`,
    });
    // A 429 or a redirect to Google's CAPTCHA page means this connection is being throttled.
    const isJson = (res.headers.get('content-type') ?? '').includes('json');
    if (res.status === 429 || (res.ok && !isJson)) {
      blockedUntil = Date.now() + BLOCK_PAUSE_MS;
      throw new TranslateUnavailable('Translator rate-limited, retrying in 15m');
    }
    if (!res.ok) throw new Error(`Translate HTTP ${res.status}`);
    return parseGtx(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Translates lines from `lang` to English, same order and length as the input. A line is null
 * when its batch could not be lined up with the reply; callers keep the original for those.
 * Throws TranslateUnavailable while the translator is rate-limited.
 */
export async function translateLines(lines: string[], lang: string): Promise<(string | null)[]> {
  const clean = lines.map((l) => l.replace(/\s+/g, ' ').trim());
  const out: (string | null)[] = [];
  for (const chunk of chunkLines(clean)) {
    const got = await translateChunk(chunk, lang);
    out.push(...(got.length === chunk.length ? got : chunk.map(() => null)));
  }
  return out;
}

/** Opens an article through Google's page translator. */
export function translatedPageUrl(url: string): string {
  return `https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(url)}`;
}
