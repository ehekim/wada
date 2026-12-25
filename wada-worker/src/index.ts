import wadaData from './wadaData.json';

interface Env {
  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
}

interface WadaColor {
  id: number;
  name: string;
  hex: string;
  rgb: number[];
  combinations: number[];
}

interface WadaCombination {
  id: number;
  colorIds: number[];
}

interface DecideResponse {
  mode: 'mono' | 'combo';
  id: number;
  reason: string;
}

const colors = wadaData.colors as WadaColor[];
const combinations = wadaData.combinations as WadaCombination[];

const VALID_COLOR_IDS = new Set(colors.map((c) => c.id));
const VALID_COMBO_IDS = new Set(combinations.map((c) => c.id));

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

const COMPACT_COLORS = colors
  .map((c) => `${c.id}:${c.name}(${c.hex})`)
  .join('; ');

const COMPACT_COMBOS = combinations
  .map((c) => `${c.id}:[${c.colorIds.join(',')}]`)
  .join('; ');

const SYSTEM_INSTRUCTION = `You are a quiet, disciplined color advisor grounded strictly in Sanzo Wada's "A Dictionary of Color Combinations" (159 colors, 348 combinations).

Given a short Turkish or English description of what someone is designing:
1. Silently weigh the object's typical physical form, material, surface, and usage environment.
2. Decide whether it naturally calls for a single color ("mono") or a multi-color combination ("combo"):
   - Choose "mono" (id 1..159) for singular, monolithic, minimal, single-material, or quiet objects (e.g., ceramic cup, stoneware bowl, linen shirt, cast-iron kettle, wool coat, leather notebook, concrete wall).
   - Choose "combo" (id 1..348) for multi-part objects, interfaces, packaging, editorial/posters, spatial interiors, branding, or work that benefits from contrast and hierarchy.
3. Never invent new HEX values. Never select any ID listed under "Exclude IDs".
4. Provide a very short, calm, plain, matter-of-fact "reason" (maximum 15 words) in the requested language ("tr" or "en") explaining the material/form fit without fluff or adjectives overload.
5. Output ONLY valid JSON matching: {"mode":"mono"|"combo","id":<integer>,"reason":"<max 15 words>"}.

COLORS (id:name(hex)):
${COMPACT_COLORS}

COMBINATIONS (id:[colorIds]):
${COMPACT_COMBOS}`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function sanitizeReason(rawReason: unknown, lang: 'tr' | 'en'): string {
  const fallback =
    lang === 'en'
      ? 'Fits the object form, surface, and everyday context.'
      : 'Nesnenin formu, yüzeyi ve kullanım ortamıyla uyumlu.';

  if (typeof rawReason !== 'string') return fallback;
  const cleaned = rawReason.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;

  const words = cleaned.split(' ');
  if (words.length <= 15) return cleaned;
  return `${words.slice(0, 15).join(' ').replace(/[.,;:!?]+$/, '')}.`;
}

function pickFallbackId(mode: 'mono' | 'combo', startId: number, excludeSet: Set<number>): number | null {
  const pool = mode === 'mono' ? colors : combinations;
  const total = pool.length;
  const startIdx = Math.max(0, (startId - 1) % total);
  for (let offset = 1; offset <= total; offset++) {
    const candidate = pool[(startIdx + offset) % total].id;
    if (!excludeSet.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

function validateDecision(
  raw: unknown,
  lang: 'tr' | 'en',
  excludeSet: Set<number>
): DecideResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode;
  let id = typeof obj.id === 'number' ? Math.trunc(obj.id) : Number.parseInt(String(obj.id), 10);

  if (!Number.isInteger(id)) return null;
  if (mode !== 'mono' && mode !== 'combo') return null;

  const isValid = mode === 'mono' ? VALID_COLOR_IDS.has(id) : VALID_COMBO_IDS.has(id);
  if (!isValid) return null;

  if (excludeSet.has(id)) {
    const alt = pickFallbackId(mode, id, excludeSet);
    if (alt === null) return null;
    id = alt;
  }

  const reason = sanitizeReason(obj.reason, lang);
  return { mode, id, reason };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, colors: colors.length, combinations: combinations.length });
    }

    if (request.method !== 'POST' || url.pathname !== '/decide') {
      return jsonResponse({ error: 'Not found' }, 404);
    }

    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return jsonResponse({ error: 'GEMINI_API_KEY not configured' }, 500);
    }

    let query = '';
    let lang: 'tr' | 'en' = 'tr';
    let excludeIds: number[] = [];
    try {
      const payload = (await request.json()) as {
        query?: unknown;
        lang?: unknown;
        excludeIds?: unknown;
      };
      if (typeof payload?.query === 'string') {
        query = payload.query.trim().slice(0, 240);
      }
      if (payload?.lang === 'en' || payload?.lang === 'tr') {
        lang = payload.lang;
      }
      if (Array.isArray(payload?.excludeIds)) {
        excludeIds = Array.from(
          new Set(
            payload.excludeIds
              .map((v) => (typeof v === 'number' ? Math.trunc(v) : Number.parseInt(String(v), 10)))
              .filter((n) => Number.isInteger(n) && n > 0)
          )
        ).slice(0, 60);
      }
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }

    const excludeSet = new Set(excludeIds);

    if (!query) {
      return jsonResponse({ error: 'Empty query' }, 400);
    }

    const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';

    const userInput =
      excludeIds.length > 0
        ? `Language: ${lang}\nQuery: ${query}\nExclude IDs (do NOT pick any of these): ${excludeIds.join(', ')}`
        : `Language: ${lang}\nQuery: ${query}`;

    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model,
          system_instruction: SYSTEM_INSTRUCTION,
          input: userInput,
          generation_config: {
            temperature: 0.35,
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                mode: { type: 'string', enum: ['mono', 'combo'] },
                id: { type: 'integer' },
                reason: { type: 'string' },
              },
              required: ['mode', 'id', 'reason'],
            },
          },
        }),
      });

      if (!upstream.ok) {
        const errBody = await upstream.text();
        console.error('Gemini upstream error:', upstream.status, errBody);
        return jsonResponse({ error: 'Upstream model error', status: upstream.status }, 502);
      }

      const data = (await upstream.json()) as {
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; text?: string }>;
        }>;
        outputs?: Array<{ type?: string; text?: string }>;
      };

      let text = '';
      if (Array.isArray(data.steps)) {
        for (let i = data.steps.length - 1; i >= 0 && !text; i--) {
          const step = data.steps[i];
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            const part = [...step.content]
              .reverse()
              .find((c) => typeof c?.text === 'string' && c.text.trim().length > 0);
            if (part?.text) text = part.text.trim();
          }
        }
      }
      if (!text && Array.isArray(data.outputs)) {
        const out = [...data.outputs]
          .reverse()
          .find((o) => typeof o?.text === 'string' && o.text.trim().length > 0);
        if (out?.text) text = out.text.trim();
      }

      if (!text) {
        return jsonResponse({ error: 'Empty model response' }, 502);
      }

      const parsed = JSON.parse(text);
      const validated = validateDecision(parsed, lang, excludeSet);
      if (!validated) {
        return jsonResponse({ error: 'Invalid decision out of Wada bounds' }, 502);
      }

      return jsonResponse(validated, 200);
    } catch {
      return jsonResponse({ error: 'Worker execution failed' }, 502);
    }
  },
};
