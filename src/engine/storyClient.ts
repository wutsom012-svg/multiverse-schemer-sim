import { generateOfflineDemoTurn } from './demoMode';
import type { TurnRequestPayload, TurnResponse } from '../types/novel';

export class StoryClientError extends Error {
  code: 'quota_exceeded' | 'network' | 'invalid_response' | 'not_configured';
  status?: number;

  constructor(
    message: string,
    code: 'quota_exceeded' | 'network' | 'invalid_response' | 'not_configured',
    status?: number
  ) {
    super(message);
    this.name = 'StoryClientError';
    this.code = code;
    this.status = status;
  }
}

export function normalizeWorkerUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function stripCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json|JSON)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();
}

function extractBalancedJson(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  const lastBrace = text.lastIndexOf('}');
  return lastBrace > start ? text.slice(start, lastBrace + 1) : null;
}

function repairControlCharsInJsonStrings(jsonStr: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const ch = jsonStr[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 6);
}

export function normalizeTurnObject(raw: Record<string, unknown>): TurnResponse {
  const chapterTitle =
    typeof raw.chapterTitle === 'string' && raw.chapterTitle.trim()
      ? raw.chapterTitle.trim()
      : 'หมากใหม่ในเงามืด';

  const prose =
    typeof raw.prose === 'string' && raw.prose.trim()
      ? raw.prose.trim()
      : 'ความเงียบโรยตัวลงเหนือห้องโถง ชายหนุ่มหรี่ตาลงอย่างเยือกเย็นขณะคำนวณหมากตาถัดไป ทุกสายตารอบกายล้วนเต็มไปด้วยความโลภที่พร้อมจะถูกชักจูง';

  const imagePrompt =
    typeof raw.imagePrompt === 'string' && raw.imagePrompt.trim()
      ? raw.imagePrompt.trim()
      : 'moody dark ink editorial painting of a cunning strategist in candlelit ancient chamber, antique gold highlights, 16:9 composition, no text';

  const parsedChoices = Array.isArray(raw.choices)
    ? raw.choices
        .map((c) => (typeof c === 'string' ? c.trim() : ''))
        .filter(Boolean)
    : [];

  const fallbackChoices: [string, string, string] = [
    'ใช้วาทศิลป์หว่านความระแวงให้ฝ่ายตรงข้ามเผยช่องโหว่ด้วยตนเอง',
    'งัดสมบัติต่างโลกหรือหลักฐานลวงขึ้นมาข่มขวัญเพื่อพลิกอำนาจต่อรอง',
    'แสร้งถอยฉากหนึ่งก้าวแล้วลอบวางกับดักดักชิงผลประโยชน์เงียบๆ',
  ];

  const choices: [string, string, string] = [
    parsedChoices[0] || fallbackChoices[0],
    parsedChoices[1] || fallbackChoices[1],
    parsedChoices[2] || fallbackChoices[2],
  ];

  const lifeEnded = Boolean(raw.lifeEnded);
  const endingTitle =
    lifeEnded && typeof raw.endingTitle === 'string' && raw.endingTitle.trim()
      ? raw.endingTitle.trim()
      : lifeEnded
        ? 'ปิดม่านภพชาติด้วยรอยยิ้มผู้ชนะ'
        : null;

  const memoryNote =
    typeof raw.memoryNote === 'string' && raw.memoryNote.trim()
      ? raw.memoryNote.trim()
      : `${chapterTitle}: ควบคุมสถานการณ์และเดินหมากต่ออย่างเยือกเย็น`;

  return {
    chapterTitle,
    prose,
    imagePrompt,
    choices,
    gainedItems: normalizeStringArray(raw.gainedItems),
    lostItems: normalizeStringArray(raw.lostItems),
    memoryNote,
    lifeEnded,
    endingTitle,
  };
}

/**
 * Robustly extracts and validates a TurnResponse from raw LLM text, fenced markdown,
 * prose-wrapped JSON, unescaped multiline strings, or already-parsed objects.
 */
export function extractAndParseTurnJson(rawInput: unknown): TurnResponse {
  if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    const obj = rawInput as Record<string, unknown>;
    if (typeof obj.chapterTitle === 'string' || typeof obj.prose === 'string') {
      return normalizeTurnObject(obj);
    }
    if (typeof obj.response === 'string') {
      return extractAndParseTurnJson(obj.response);
    }
    if (obj.response && typeof obj.response === 'object') {
      return normalizeTurnObject(obj.response as Record<string, unknown>);
    }
  }

  const rawText = typeof rawInput === 'string' ? rawInput : String(rawInput ?? '');
  const cleaned = stripCodeFences(rawText);

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') {
      return normalizeTurnObject(parsed as Record<string, unknown>);
    }
  } catch {
    // Proceed to structural extraction
  }

  const extracted = extractBalancedJson(cleaned);
  if (extracted) {
    try {
      return normalizeTurnObject(JSON.parse(extracted) as Record<string, unknown>);
    } catch {
      try {
        const repaired = repairControlCharsInJsonStrings(extracted);
        return normalizeTurnObject(JSON.parse(repaired) as Record<string, unknown>);
      } catch {
        // Proceed to graceful text fallback
      }
    }
  }

  return normalizeTurnObject({
    chapterTitle: 'รอยแยกในม่านหมอก',
    prose: cleaned.slice(0, 2600),
    memoryNote: 'ดำเนินเรื่องต่อเนื่องจากจังหวะก่อนหน้า',
  });
}

/**
 * Appends a new chapter memory note to the running world memory summary,
 * deduplicating repeated entries and compacting older beats when length exceeds maxChars.
 */
export function compactWorldMemory(
  existingSummary: string,
  newNote: string,
  maxChars = 1200
): string {
  const cleanNote = String(newNote || '').trim();
  const existingLines = String(existingSummary || '')
    .split('\n')
    .map((line) => line.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);

  if (cleanNote && !existingLines.includes(cleanNote)) {
    existingLines.push(cleanNote);
  }

  if (existingLines.length === 0) return '';

  const formatLines = (lines: string[]) => lines.map((l) => `- ${l}`).join('\n');
  let formatted = formatLines(existingLines);
  if (formatted.length <= maxChars) {
    return formatted;
  }

  // Preserve the opening anchor beat plus as many of the latest beats as fit cleanly.
  const firstBeat = existingLines[0];
  const recentBeats: string[] = [];
  let budget = maxChars - firstBeat.length - 48;

  for (let i = existingLines.length - 1; i >= 1; i--) {
    const candidate = existingLines[i];
    if (candidate.length + 3 <= budget || recentBeats.length === 0) {
      recentBeats.unshift(candidate);
      budget -= candidate.length + 3;
    } else {
      break;
    }
  }

  const omittedCount = existingLines.length - 1 - recentBeats.length;
  const compacted =
    omittedCount > 0
      ? [firstBeat, `(ย่อเหตุการณ์ช่วงกลาง ${omittedCount} บท)`, ...recentBeats]
      : [firstBeat, ...recentBeats];

  formatted = formatLines(compacted);
  if (formatted.length > maxChars) {
    return formatted.slice(formatted.length - maxChars).trim();
  }
  return formatted;
}

export function applyTurnInventoryChanges(
  currentInventory: string[],
  gainedItems: string[],
  lostItems: string[]
): string[] {
  const lostSet = new Set(lostItems.map((i) => i.trim().toLowerCase()));
  const next = currentInventory.filter((item) => !lostSet.has(item.trim().toLowerCase()));
  const existingSet = new Set(next.map((i) => i.trim().toLowerCase()));

  for (const item of gainedItems) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!existingSet.has(key)) {
      existingSet.add(key);
      next.push(trimmed);
    }
  }

  return next.slice(0, 24);
}

export interface NextTurnResult {
  turn: TurnResponse;
  usedFallbackDemo: boolean;
  rateLimited: boolean;
  notice?: string;
}

export async function requestNextTurn(
  payload: TurnRequestPayload,
  options: {
    workerUrl: string;
    fetchFn?: typeof fetch;
    allowDemoFallback?: boolean;
    chapterIndex?: number;
  }
): Promise<NextTurnResult> {
  const baseUrl = normalizeWorkerUrl(options.workerUrl);
  const fetchImpl = options.fetchFn ?? globalThis.fetch;
  const allowFallback = options.allowDemoFallback !== false;
  const nextIndex = options.chapterIndex ?? payload.protagonistState.chapterCount + 1;

  if (!baseUrl) {
    if (allowFallback) {
      return {
        turn: generateOfflineDemoTurn({
          worldId: payload.world,
          chapterIndex: nextIndex,
          protagonistName: payload.protagonistState.name,
          playerAction: payload.playerAction,
          equippedRelics: payload.protagonistState.equippedRelics,
        }),
        usedFallbackDemo: true,
        rateLimited: false,
        notice: 'ยังไม่ได้ตั้งค่า Cloudflare Worker — แสดงผลในโหมดทดลองอ่าน (Offline Demo)',
      };
    }
    throw new StoryClientError('Cloudflare Worker URL is not configured', 'not_configured');
  }

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/api/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (allowFallback) {
      return {
        turn: generateOfflineDemoTurn({
          worldId: payload.world,
          chapterIndex: nextIndex,
          protagonistName: payload.protagonistState.name,
          playerAction: payload.playerAction,
          equippedRelics: payload.protagonistState.equippedRelics,
        }),
        usedFallbackDemo: true,
        rateLimited: false,
        notice: 'ไม่สามารถเชื่อมต่อ Cloudflare Worker ได้ สลับไปโหมดทดลองอ่านชั่วคราว',
      };
    }
    throw new StoryClientError(
      err instanceof Error ? err.message : 'Network error',
      'network'
    );
  }

  const rawText = await response.text();
  let parsedBody: Record<string, unknown> | null = null;
  try {
    parsedBody = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    parsedBody = null;
  }

  if (response.status === 429 || parsedBody?.error === 'quota_exceeded') {
    const serverMsg =
      typeof parsedBody?.message === 'string'
        ? parsedBody.message
        : 'โควตา Cloudflare AI รายวันเต็มแล้ว (429) สลับเป็นโหมดทดลองอ่านอัตโนมัติ';

    if (allowFallback) {
      return {
        turn: generateOfflineDemoTurn({
          worldId: payload.world,
          chapterIndex: nextIndex,
          protagonistName: payload.protagonistState.name,
          playerAction: payload.playerAction,
          equippedRelics: payload.protagonistState.equippedRelics,
        }),
        usedFallbackDemo: true,
        rateLimited: true,
        notice: serverMsg,
      };
    }
    throw new StoryClientError(serverMsg, 'quota_exceeded', 429);
  }

  if (!response.ok) {
    const errMsg =
      typeof parsedBody?.message === 'string'
        ? parsedBody.message
        : `Worker ตอบกลับสถานะ ${response.status}`;
    throw new StoryClientError(errMsg, 'network', response.status);
  }

  const turn = extractAndParseTurnJson(parsedBody ?? rawText);
  return {
    turn,
    usedFallbackDemo: false,
    rateLimited: false,
  };
}

export async function requestSceneIllustration(
  imagePrompt: string,
  options: {
    workerUrl: string;
    fetchFn?: typeof fetch;
  }
): Promise<{ imageDataUrl: string | null; rateLimited: boolean; error?: string }> {
  const baseUrl = normalizeWorkerUrl(options.workerUrl);
  if (!baseUrl) {
    return { imageDataUrl: null, rateLimited: false, error: 'not_configured' };
  }
  const fetchImpl = options.fetchFn ?? globalThis.fetch;

  try {
    const response = await fetchImpl(`${baseUrl}/api/image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagePrompt }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (response.status === 429 || data.error === 'quota_exceeded') {
      return {
        imageDataUrl: null,
        rateLimited: true,
        error:
          typeof data.message === 'string'
            ? data.message
            : 'โควตาภาพ Cloudflare Neurons เต็มแล้ว',
      };
    }

    if (!response.ok || typeof data.imageDataUrl !== 'string') {
      return {
        imageDataUrl: null,
        rateLimited: false,
        error: typeof data.message === 'string' ? data.message : 'image_failed',
      };
    }

    return {
      imageDataUrl: data.imageDataUrl,
      rateLimited: false,
    };
  } catch (err) {
    return {
      imageDataUrl: null,
      rateLimited: false,
      error: err instanceof Error ? err.message : 'network_error',
    };
  }
}

export async function checkWorkerHealth(
  workerUrl: string,
  fetchFn?: typeof fetch
): Promise<{ ok: boolean; service?: string; hasAiBinding?: boolean; error?: string }> {
  const baseUrl = normalizeWorkerUrl(workerUrl);
  if (!baseUrl) {
    return { ok: false, error: 'กรุณากรอก URL ของ Cloudflare Worker ก่อน' };
  }
  const fetchImpl = fetchFn ?? globalThis.fetch;

  try {
    const response = await fetchImpl(`${baseUrl}/health`, { method: 'GET' });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok && data.ok === true) {
      return {
        ok: true,
        service: typeof data.service === 'string' ? data.service : 'multiverse-living-novel',
        hasAiBinding: typeof data.hasAiBinding === 'boolean' ? data.hasAiBinding : true,
      };
    }
    return {
      ok: false,
      error:
        typeof data.message === 'string'
          ? data.message
          : `ปลายทางตอบกลับสถานะ ${response.status}`,
    };
  } catch {
    return {
      ok: false,
      error: 'เชื่อมต่อไม่สำเร็จ กรุณาตรวจสอบ URL และ CORS บน Cloudflare Worker',
    };
  }
}
