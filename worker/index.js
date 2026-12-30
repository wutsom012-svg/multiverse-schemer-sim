/**
 * ข้ามภพยอดคนเจ้าเล่ห์ — Living Novel (Cloudflare Workers AI Backend)
 *
 * Deployment (iPad Safari / Cloudflare Dashboard):
 * 1. Workers & Pages -> Create Worker -> Paste this entire file into worker.js
 * 2. Settings -> Bindings -> Add Binding -> Workers AI -> Variable name: AI
 * 3. Deploy and paste your *.workers.dev URL into the app's Settings drawer.
 */

const PRIMARY_LLM_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const FALLBACK_LLM_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function isQuotaError(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 429) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('neuron') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('daily limit')
  );
}

function stripCodeFences(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/^```(?:json|JSON)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
  return text;
}

function extractBalancedJson(text) {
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
  if (lastBrace > start) {
    return text.slice(start, lastBrace + 1);
  }
  return null;
}

function repairControlCharsInJsonStrings(jsonStr) {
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

function normalizeStringList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 6);
}

function normalizeTurnPayload(parsed, fallbackTitle = 'เงาหมากบทใหม่') {
  const chapterTitle =
    typeof parsed?.chapterTitle === 'string' && parsed.chapterTitle.trim()
      ? parsed.chapterTitle.trim()
      : fallbackTitle;

  const prose =
    typeof parsed?.prose === 'string' && parsed.prose.trim()
      ? parsed.prose.trim()
      : 'สายลมเย็นพัดผ่านชายคาในความเงียบ ตัวเอกหรี่ตาลงเล็กน้อยขณะประเมินหมากบนกระดานเบื้องหน้า ทุกถ้อยคำของฝ่ายตรงข้ามล้วนซ่อนเจตนาที่อ่านออกได้ไม่ยาก';

  const imagePrompt =
    typeof parsed?.imagePrompt === 'string' && parsed.imagePrompt.trim()
      ? parsed.imagePrompt.trim()
      : 'moody editorial ink painting of a cunning scholar in a dimly lit ancient hall, warm antique gold lantern light, deep obsidian shadows, cinematic 16:9 composition, no text';

  const rawChoices = Array.isArray(parsed?.choices)
    ? parsed.choices.map((c) => (typeof c === 'string' ? c.trim() : '')).filter(Boolean)
    : [];

  const defaultChoices = [
    'แสร้งเอ่ยคำชื่นชมเพื่อล้วงความลับและหว่านความระแวงระหว่างสองฝ่าย',
    'หยิบของต่างมิติหรือหลักฐานปลอมขึ้นมาข่มขวัญเพื่อพลิกอำนาจต่อรอง',
    'ถอยฉากออกจากแสงไฟหนึ่งก้าวแล้วลอบวางกับดักดักผลประโยชน์เงียบๆ',
  ];

  const choices = [
    rawChoices[0] || defaultChoices[0],
    rawChoices[1] || defaultChoices[1],
    rawChoices[2] || defaultChoices[2],
  ];

  const lifeEnded = Boolean(parsed?.lifeEnded);
  const endingTitle =
    lifeEnded && typeof parsed?.endingTitle === 'string' && parsed.endingTitle.trim()
      ? parsed.endingTitle.trim()
      : lifeEnded
        ? 'ปิดฉากหมากชีวิตด้วยรอยยิ้มเย็น'
        : null;

  const memoryNote =
    typeof parsed?.memoryNote === 'string' && parsed.memoryNote.trim()
      ? parsed.memoryNote.trim()
      : `${chapterTitle}: เดินหมากต่อรองและควบคุมสถานการณ์ได้อีกก้าว`;

  return {
    chapterTitle,
    prose,
    imagePrompt,
    choices,
    gainedItems: normalizeStringList(parsed?.gainedItems),
    lostItems: normalizeStringList(parsed?.lostItems),
    memoryNote,
    lifeEnded,
    endingTitle,
  };
}

function recoverTurnJson(aiResult) {
  if (aiResult && typeof aiResult === 'object') {
    if (aiResult.response && typeof aiResult.response === 'object') {
      return normalizeTurnPayload(aiResult.response);
    }
    if (typeof aiResult.chapterTitle === 'string' && typeof aiResult.prose === 'string') {
      return normalizeTurnPayload(aiResult);
    }
  }

  let rawText = '';
  if (typeof aiResult === 'string') {
    rawText = aiResult;
  } else if (typeof aiResult?.response === 'string') {
    rawText = aiResult.response;
  } else if (Array.isArray(aiResult?.choices) && aiResult.choices[0]?.message?.content) {
    rawText = String(aiResult.choices[0].message.content);
  } else {
    rawText = JSON.stringify(aiResult ?? {});
  }

  const cleaned = stripCodeFences(rawText);

  try {
    return normalizeTurnPayload(JSON.parse(cleaned));
  } catch {
    // Fall through to recovery
  }

  const extracted = extractBalancedJson(cleaned);
  if (extracted) {
    try {
      return normalizeTurnPayload(JSON.parse(extracted));
    } catch {
      try {
        const repaired = repairControlCharsInJsonStrings(extracted);
        return normalizeTurnPayload(JSON.parse(repaired));
      } catch {
        // Fall through to prose fallback
      }
    }
  }

  return normalizeTurnPayload({
    chapterTitle: 'รอยแยกในม่านหมอก',
    prose: cleaned.slice(0, 2600),
    memoryNote: 'ดำเนินเรื่องต่อเนื่องจากบทก่อนหน้า',
  });
}

function buildNovelistMessages(body) {
  const worldName = body.worldName || body.world || 'โลกบำเพ็ญเพียร';
  const protagonist = body.protagonistState || {};
  const protagonistName = protagonist.name || 'เซินอวี้';
  const inventory = Array.isArray(protagonist.inventory) ? protagonist.inventory : [];
  const vaultItems = Array.isArray(body.vaultItems) ? body.vaultItems : [];
  const recentChapters = Array.isArray(body.recentChapters) ? body.recentChapters.slice(-3) : [];
  const memorySummary = typeof body.memorySummary === 'string' ? body.memorySummary.trim() : '';
  const playerAction = typeof body.playerAction === 'string' ? body.playerAction.trim() : '';

  const systemPrompt = [
    'คุณคือนักเขียนนิยายวรรณกรรมชั้นครูผู้ประพันธ์นิยายโต้ตอบภาษาไทยเรื่อง "ข้ามภพยอดคนเจ้าเล่ห์"',
    '',
    'บุคลิกตัวเอก (ห้ามหลุดคาแรกเตอร์เด็ดขาด):',
    '- เฉลียวฉลาด เจ้าเล่ห์ ยึดตนเป็นหนึ่ง พูดจาคล่องไหลลื่น รู้จักพลิกสถานการณ์ด้วยวาทศิลป์ จิตวิทยา และข้อมูลที่เหนือกว่า',
    '- ไม่ใช่พระเอกโลกสวย ไม่รักใครง่ายๆ ไม่เขียนบทโรแมนติกละครน้ำเน่า และไม่ยอมเสียเปรียบใครฟรีๆ',
    '- ห้ามใส่อีโมจิ ห้ามแสดงหน้าต่างระบบเกมหรือค่าสเตตัสตัวเลข เช่น "+15 วาสนา" หรือ "[ระบบแจ้งเตือน]" โดยเด็ดขาด',
    '',
    'แนวทางการเขียนเนื้อเรื่อง:',
    '- เขียนเป็นภาษาไทยระดับนิยายตีพิมพ์ที่สละสลวย มีบรรยากาศ แสงเงา น้ำเสียง และบทสนทนาเชือดเฉือนคมคาย',
    '- เขียนความยาว 3 ถึง 5 ย่อหน้า (คั่นแต่ละย่อหน้าด้วย \\n\\n) ต่อเนื่องอย่างลื่นไหลจากบทก่อนหน้าและตอบสนองต่อการกระทำของผู้เล่นโดยตรง',
    '- หากตัวเอกพก "สมบัติต่างโลกจากคลังวิญญาณ" ให้สอดแทรกโอกาสหรือลูกเล่นในการงัดของต่างโลกมาหลอกข่มขวัญ ปลอมตัว หรือพลิกเกมอย่างแนบเนียนเมื่อเหมาะสม',
    '- สร้างตัวเลือกเชิงกลยุทธ์ 3 ข้อที่สะท้อนไหวพริบเจ้าเล่ห์ 3 แนวทางต่างกัน (เช่น ปั่นหัวด้วยวาทศิลป์ / ใช้กลลวงหรือของต่างโลก / วางหมากตลบหลังเงียบๆ)',
    '- ตั้งค่า lifeEnded เป็น true เฉพาะเมื่อภพชาตินี้จบลงอย่างแท้จริง (เช่น ขึ้นครองอำนาจสูงสุด หลบหนีข้ามมิติ หรือพลาดท่าถึงแก่ความตาย) มิฉะนั้นให้เป็น false',
    '',
    'ข้อบังคับรูปแบบผลลัพธ์:',
    '- ตอบกลับเป็น JSON Object เดียวเท่านั้น ห้ามมีข้อความอธิบายนอก JSON และห้ามใส่ Markdown code fence',
    '- โครงสร้าง JSON ต้องตรงตามนี้ทุกคีย์:',
    '{',
    '  "chapterTitle": "ชื่อตอนภาษาไทยที่สละสลวย (ไม่มีคำว่า บทที่ นำหน้า)",',
    '  "prose": "เนื้อหานิยาย 3-5 ย่อหน้า คั่นด้วย \\n\\n",',
    '  "imagePrompt": "English art prompt for dark editorial painterly illustration, 16:9 cinematic lighting, antique gold and obsidian ink mood, no text, no watermark",',
    '  "choices": ["ตัวเลือกกลยุทธ์ 1", "ตัวเลือกกลยุทธ์ 2", "ตัวเลือกกลยุทธ์ 3"],',
    '  "gainedItems": ["ชื่อสิ่งของที่ได้ใหม่ (ปล่อย [] ถ้าไม่มี)"],',
    '  "lostItems": ["ชื่อสิ่งของที่ใช้ไปหรือเสียไป (ปล่อย [] ถ้าไม่มี)"],',
    '  "memoryNote": "สรุปเหตุการณ์สำคัญในตอนนี้ 1-2 ประโยคสำหรับความจำระยะยาว",',
    '  "lifeEnded": false,',
    '  "endingTitle": null',
    '}',
  ].join('\n');

  const vaultSection =
    vaultItems.length > 0
      ? vaultItems
          .map(
            (item, idx) =>
              `${idx + 1}. ${item.name} (จาก${item.originWorldName || 'ต่างภพ'}): ${item.description || 'วัตถุลึกลับข้ามมิติ'}`
          )
          .join('\n')
      : 'ยังไม่ได้พกสมบัติต่างโลกในภพนี้';

  const recentSection =
    recentChapters.length > 0
      ? recentChapters
          .map((ch, idx) => {
            const actionLine = ch.playerAction ? `การตัดสินใจก่อนหน้า: ${ch.playerAction}\n` : '';
            const excerpt = String(ch.prose || '').slice(0, 900);
            return `[บทก่อนหน้า ${idx + 1}: ${ch.chapterTitle}]\n${actionLine}${excerpt}`;
          })
          .join('\n\n')
      : 'นี่คือบทเปิดเรื่องของภพชาตินี้';

  const userPrompt = [
    `โลกปัจจุบัน: ${worldName} (${body.world || 'xianxia'})`,
    `นามตัวเอก: ${protagonistName} | จำนวนบทที่ผ่านมา: ${Number(protagonist.chapterCount || 0)}`,
    `สิ่งของในมือปัจจุบัน: ${inventory.length > 0 ? inventory.join(', ') : 'ไม่มี'}`,
    '',
    'สมบัติต่างโลกจากคลังวิญญาณที่พกติดตัวมา:',
    vaultSection,
    '',
    'ความทรงจำสะสมของโลกนี้:',
    memorySummary || 'ยังไม่มีบันทึกก่อนหน้า',
    '',
    'เนื้อเรื่องล่าสุด:',
    recentSection,
    '',
    `การกระทำหรือแผนการของผู้เล่นในจังหวะนี้: ${playerAction || 'เริ่มต้นเปิดฉากแรกในโลกนี้'}`,
    '',
    'จงร้อยเรียงบทถัดไปเป็น JSON ตามโครงสร้างที่กำหนดอย่างเคร่งครัด',
  ].join('\n');

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
}

async function runLlmWithFallback(env, messages) {
  const models = [PRIMARY_LLM_MODEL, FALLBACK_LLM_MODEL];
  let lastError = null;

  for (const model of models) {
    try {
      const result = await env.AI.run(model, {
        messages,
        max_tokens: 1850,
        temperature: 0.78,
      });
      return { result, model };
    } catch (err) {
      lastError = err;
      if (isQuotaError(err)) {
        throw err;
      }
    }
  }

  throw lastError || new Error('All Cloudflare LLM models failed');
}

function uint8ArrayToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function toImageDataUrl(fluxResult) {
  if (fluxResult && typeof fluxResult === 'object' && typeof fluxResult.image === 'string') {
    const b64 = fluxResult.image.trim();
    if (b64.startsWith('data:image/')) return b64;
    const mime = b64.startsWith('/9j/')
      ? 'image/jpeg'
      : b64.startsWith('UklGR')
        ? 'image/webp'
        : 'image/png';
    return `data:${mime};base64,${b64}`;
  }

  if (fluxResult instanceof Uint8Array) {
    const mime =
      fluxResult[0] === 0xff && fluxResult[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${uint8ArrayToBase64(fluxResult)}`;
  }

  if (fluxResult && typeof fluxResult.getReader === 'function') {
    const buffer = await new Response(fluxResult).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${uint8ArrayToBase64(bytes)}`;
  }

  if (fluxResult instanceof ArrayBuffer) {
    const bytes = new Uint8Array(fluxResult);
    const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${uint8ArrayToBase64(bytes)}`;
  }

  throw new Error('Unexpected image output format from Flux');
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && (path === '/health' || path === '/')) {
      return jsonResponse({
        ok: true,
        service: 'multiverse-living-novel',
        hasAiBinding: Boolean(env && env.AI),
      });
    }

    if (!env || !env.AI) {
      return jsonResponse(
        {
          ok: false,
          error: 'missing_ai_binding',
          message: 'Worker ยังไม่ได้ผูก Workers AI Binding ชื่อ "AI" ในหน้าการตั้งค่า Cloudflare',
        },
        500
      );
    }

    if (request.method === 'POST' && path === '/api/turn') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json', message: 'Invalid JSON payload' }, 400);
      }

      try {
        const messages = buildNovelistMessages(body || {});
        const { result } = await runLlmWithFallback(env, messages);
        const turn = recoverTurnJson(result);
        return jsonResponse(turn, 200);
      } catch (err) {
        if (isQuotaError(err)) {
          return jsonResponse(
            {
              ok: false,
              error: 'quota_exceeded',
              message: 'โควตา Cloudflare AI Neurons รายวันเต็มแล้ว กรุณาสลับไปโหมดทดลองอ่านหรือลองใหม่วันพรุ่งนี้',
            },
            429
          );
        }
        return jsonResponse(
          {
            ok: false,
            error: 'generation_failed',
            message: String(err?.message || 'Unable to generate chapter'),
          },
          502
        );
      }
    }

    if (request.method === 'POST' && path === '/api/image') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json', message: 'Invalid JSON payload' }, 400);
      }

      const rawPrompt = typeof body?.imagePrompt === 'string' ? body.imagePrompt.trim() : '';
      if (!rawPrompt) {
        return jsonResponse({ ok: false, error: 'missing_prompt', message: 'imagePrompt is required' }, 400);
      }

      const styledPrompt = `${rawPrompt}, atmospheric editorial novel illustration, dark obsidian ink and antique gold lighting, widescreen 16:9 composition, rich painterly texture, no text, no watermark, no ui`;

      try {
        const fluxResult = await env.AI.run(IMAGE_MODEL, {
          prompt: styledPrompt.slice(0, 950),
          num_steps: 4,
        });
        const imageDataUrl = await toImageDataUrl(fluxResult);
        return jsonResponse({ imageDataUrl }, 200);
      } catch (err) {
        if (isQuotaError(err)) {
          return jsonResponse(
            {
              ok: false,
              error: 'quota_exceeded',
              message: 'โควตาสร้างภาพ Cloudflare Neurons รายวันเต็มแล้ว เนื้อเรื่องจะดำเนินต่อโดยใช้ภาพหมึกบรรยากาศแทน',
            },
            429
          );
        }
        return jsonResponse(
          {
            ok: false,
            error: 'image_generation_failed',
            message: String(err?.message || 'Unable to render scene illustration'),
          },
          502
        );
      }
    }

    return jsonResponse({ ok: false, error: 'not_found', message: `Unknown route: ${path}` }, 404);
  },
};
