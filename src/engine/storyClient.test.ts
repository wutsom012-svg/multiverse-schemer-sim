import { describe, expect, it } from 'vitest';
import {
  applyTurnInventoryChanges,
  checkWorkerHealth,
  compactWorldMemory,
  extractAndParseTurnJson,
  normalizeWorkerUrl,
  requestNextTurn,
  requestSceneIllustration,
} from './storyClient';
import { generateOfflineDemoTurn, renderAtmosphericSceneSvgDataUrl } from './demoMode';
import {
  addRelicToVault,
  createEmptyVault,
  loadSession,
  loadSettings,
  loadSoulVault,
  recordPastLife,
  removeRelicFromVault,
  saveSession,
  saveSettings,
  saveSoulVault,
  type StorageLike,
} from './vault';
import type { StorySession, TurnRequestPayload } from '../types/novel';

function createMemoryStorage(options?: { failFirstQuota?: boolean }): StorageLike {
  const map = new Map<string, string>();
  let failedOnce = false;
  return {
    getItem(key) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key, value) {
      if (options?.failFirstQuota && !failedOnce && value.length > 500) {
        failedOnce = true;
        throw new Error('QuotaExceededError');
      }
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function makeSamplePayload(): TurnRequestPayload {
  return {
    world: 'xianxia',
    worldName: 'โลกบำเพ็ญเพียร',
    protagonistState: {
      name: 'เซินอวี้',
      worldId: 'xianxia',
      worldName: 'โลกบำเพ็ญเพียร',
      chapterCount: 1,
      inventory: ['สมุดบัญชีลับฝ่ายนอก'],
      equippedRelics: [
        {
          id: 'r1',
          name: 'สมาร์ตโฟนแบตนิรันดร์',
          originWorld: 'modern',
          originWorldName: 'โลกปัจจุบันดันเจี้ยน',
          description: 'แผ่นกระจกสีดำฉายแสงได้',
          acquiredAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      lifeEnded: false,
      endingTitle: null,
    },
    vaultItems: [
      {
        name: 'สมาร์ตโฟนแบตนิรันดร์',
        originWorldName: 'โลกปัจจุบันดันเจี้ยน',
        description: 'แผ่นกระจกสีดำฉายแสงได้',
      },
    ],
    recentChapters: [],
    memorySummary: '- เปิดฉากที่ศาลาประมูลเมฆาหม่น',
    playerAction: 'หยิบสมาร์ตโฟนฉายแสงหลอกผู้อาวุโสฉู่',
  };
}

describe('extractAndParseTurnJson (JSON recovery)', () => {
  it('strips markdown fences and parses valid JSON cleanly', () => {
    const raw = [
      '```json',
      JSON.stringify({
        chapterTitle: 'กลลวงใต้แสงโคม',
        prose: 'ย่อหน้าหนึ่ง\n\nย่อหน้าสอง',
        imagePrompt: 'dark ink pavilion',
        choices: ['แผน ก', 'แผน ข', 'แผน ค'],
        gainedItems: ['ป้ายหยก'],
        lostItems: [],
        memoryNote: 'หลอกผู้อาวุโสสำเร็จ',
        lifeEnded: false,
        endingTitle: null,
      }),
      '```',
    ].join('\n');

    const result = extractAndParseTurnJson(raw);
    expect(result.chapterTitle).toBe('กลลวงใต้แสงโคม');
    expect(result.prose).toContain('ย่อหน้าหนึ่ง');
    expect(result.choices).toEqual(['แผน ก', 'แผน ข', 'แผน ค']);
    expect(result.gainedItems).toEqual(['ป้ายหยก']);
    expect(result.lifeEnded).toBe(false);
  });

  it('recovers JSON surrounded by extra commentary and raw unescaped newlines inside strings', () => {
    const noisyRaw = `นี่คือบทต่อไปตามคำสั่งครับ:
    {
      "chapterTitle": "คมลิ้นในม่านฝน",
      "prose": "บรรทัดแรกของย่อหน้า
และบรรทัดสองที่ไม่ได้ escape",
      "imagePrompt": "rainy scholar chamber",
      "choices": ["ตัวเลือกแรก"],
      "gainedItems": ["ตราประทับ"],
      "lostItems": [],
      "memoryNote": "ได้ตราประทับ",
      "lifeEnded": false,
      "endingTitle": null
    }
    หวังว่าท่านจะชอบ`;

    const result = extractAndParseTurnJson(noisyRaw);
    expect(result.chapterTitle).toBe('คมลิ้นในม่านฝน');
    expect(result.prose).toContain('บรรทัดแรกของย่อหน้า');
    expect(result.choices).toHaveLength(3);
    expect(result.choices[0]).toBe('ตัวเลือกแรก');
    expect(result.gainedItems).toEqual(['ตราประทับ']);
  });

  it('handles wrapped worker response objects and fills missing endingTitle when lifeEnded is true', () => {
    const wrapped = {
      response: {
        chapterTitle: 'ม่านปิดฉาก',
        prose: 'เขาก้าวข้ามประตูมิติไปพร้อมรอยยิ้ม',
        lifeEnded: true,
        endingTitle: '',
      },
    };
    const result = extractAndParseTurnJson(wrapped);
    expect(result.lifeEnded).toBe(true);
    expect(result.endingTitle).toBeTruthy();
    expect(result.choices).toHaveLength(3);
  });
});

describe('compactWorldMemory & inventory sync', () => {
  it('appends unique beats and compacts older mid-story notes while keeping anchor and latest beats', () => {
    let summary = '';
    for (let i = 1; i <= 20; i++) {
      summary = compactWorldMemory(
        summary,
        `เหตุการณ์บทที่ ${i}: เซินอวี้วางแผนปั่นหัวขั้วอำนาจและยึดทรัพย์สินเพิ่มจากตระกูลใหญ่`,
        420
      );
    }
    expect(summary.length).toBeLessThanOrEqual(420);
    expect(summary).toContain('เหตุการณ์บทที่ 1:');
    expect(summary).toContain('เหตุการณ์บทที่ 20:');
    expect(summary).toContain('ย่อเหตุการณ์ช่วงกลาง');
  });

  it('deduplicates identical memory notes', () => {
    const once = compactWorldMemory('', 'เปิดฉากที่ศาลาประมูล');
    const twice = compactWorldMemory(once, 'เปิดฉากที่ศาลาประมูล');
    expect(twice).toBe(once);
  });

  it('adds gained items and removes lost items cleanly', () => {
    const next = applyTurnInventoryChanges(
      ['สมุดบัญชีลับ', 'เทียบเชิญ'],
      ['ป้ายหยกคลังลับ', 'สมุดบัญชีลับ'],
      ['เทียบเชิญ']
    );
    expect(next).toEqual(['สมุดบัญชีลับ', 'ป้ายหยกคลังลับ']);
  });
});

describe('Soul Vault, settings & session persistence', () => {
  it('persists relics and past lives to storage and recovers cleanly from corrupt JSON', () => {
    const storage = createMemoryStorage();
    let vault = createEmptyVault();
    vault = addRelicToVault(vault, {
      name: 'ตะเกียงวิญญาณพันหน้า',
      originWorld: 'xianxia',
      originWorldName: 'โลกบำเพ็ญเพียร',
      description: 'เปลี่ยนกลิ่นอายและเสียงพูดได้แนบเนียน',
    });
    vault = addRelicToVault(vault, {
      name: 'ตะเกียงวิญญาณพันหน้า',
      originWorld: 'xianxia',
      originWorldName: 'โลกบำเพ็ญเพียร',
      description: 'ซ้ำไม่ควรถูกเพิ่ม',
    });
    vault = recordPastLife(vault, {
      worldId: 'xianxia',
      worldName: 'โลกบำเพ็ญเพียร',
      endingTitle: 'เจ้าเงาแห่งหอโอสถ',
      chaptersRead: 6,
      summary: 'ยึดหอโอสถจากเงามืดได้สำเร็จ',
      relicsPreserved: ['ตะเกียงวิญญาณพันหน้า'],
    });

    expect(saveSoulVault(vault, storage)).toBe(true);
    const loaded = loadSoulVault(storage, false);
    expect(loaded.relics).toHaveLength(1);
    expect(loaded.relics[0].name).toBe('ตะเกียงวิญญาณพันหน้า');
    expect(loaded.totalLives).toBe(1);
    expect(loaded.pastLives[0].endingTitle).toBe('เจ้าเงาแห่งหอโอสถ');

    const removed = removeRelicFromVault(loaded, loaded.relics[0].id);
    expect(removed.relics).toHaveLength(0);

    // Corrupt storage recovery
    storage.setItem('multiverse_living_novel_vault_v1', '{broken-json');
    const recovered = loadSoulVault(storage, false);
    expect(recovered.relics).toEqual([]);
  });

  it('falls back to text-only session save when QuotaExceededError occurs', () => {
    const storage = createMemoryStorage({ failFirstQuota: true });
    const hugeBase64 = 'data:image/png;base64,' + 'A'.repeat(2000);
    const session: StorySession = {
      id: 'sess_1',
      worldId: 'xianxia',
      protagonist: makeSamplePayload().protagonistState,
      chapters: [
        {
          id: 'ch_1',
          index: 1,
          chapterTitle: 'คืนฝนพรำ',
          prose: 'เนื้อเรื่องยาว',
          playerAction: null,
          imagePrompt: 'dark pavilion',
          imageDataUrl: hugeBase64,
          imageStatus: 'ready',
          choices: ['1', '2', '3'],
          gainedItems: [],
          lostItems: [],
          memoryNote: 'บันทึกแรก',
          lifeEnded: false,
          endingTitle: null,
          isDemo: false,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      memorySummary: '- บันทึกแรก',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    expect(saveSession(session, storage)).toBe(true);
    const loaded = loadSession(storage);
    expect(loaded?.chapters[0].chapterTitle).toBe('คืนฝนพรำ');
    expect(loaded?.chapters[0].imageDataUrl).toBeNull();
  });

  it('saves and loads reader settings', () => {
    const storage = createMemoryStorage();
    saveSettings(
      { workerUrl: 'https://demo.workers.dev', autoIllustrate: false, preferOfflineDemo: false },
      storage
    );
    const loaded = loadSettings(storage);
    expect(loaded.workerUrl).toBe('https://demo.workers.dev');
    expect(loaded.autoIllustrate).toBe(false);
  });
});

describe('Cloudflare Worker client & 429 graceful fallback', () => {
  it('normalizes worker URLs safely', () => {
    expect(normalizeWorkerUrl(' my-worker.workers.dev/// ')).toBe('https://my-worker.workers.dev');
    expect(normalizeWorkerUrl('')).toBe('');
  });

  it('falls back seamlessly to Offline Demo Mode when Cloudflare returns HTTP 429', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error: 'quota_exceeded',
          message: 'Daily 10,000 Neurons limit reached',
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );

    const res = await requestNextTurn(makeSamplePayload(), {
      workerUrl: 'https://novel.example.workers.dev',
      fetchFn: mockFetch,
      chapterIndex: 2,
    });

    expect(res.rateLimited).toBe(true);
    expect(res.usedFallbackDemo).toBe(true);
    expect(res.turn.chapterTitle).toBeTruthy();
    expect(res.turn.prose.length).toBeGreaterThan(100);
    expect(res.turn.choices).toHaveLength(3);
  });

  it('handles Flux image 429 gracefully without throwing', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ ok: false, error: 'quota_exceeded' }), { status: 429 });

    const imgRes = await requestSceneIllustration('misty mountain pavilion', {
      workerUrl: 'https://novel.example.workers.dev',
      fetchFn: mockFetch,
    });

    expect(imgRes.imageDataUrl).toBeNull();
    expect(imgRes.rateLimited).toBe(true);
  });

  it('verifies worker /health endpoint and generates painterly offline SVG art', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ ok: true, service: 'multiverse-living-novel' }), {
        status: 200,
      });

    const health = await checkWorkerHealth('https://novel.example.workers.dev/', mockFetch);
    expect(health.ok).toBe(true);
    expect(health.service).toBe('multiverse-living-novel');

    const svgUrl = renderAtmosphericSceneSvgDataUrl('xianxia', 1, 'คืนฝนพรำ');
    expect(svgUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);

    const demoCh3 = generateOfflineDemoTurn({
      worldId: 'xianxia',
      chapterIndex: 3,
      protagonistName: 'เซินอวี้',
      playerAction: 'ลอบดักชิงของกลางจากมือโจร',
      equippedRelics: makeSamplePayload().protagonistState.equippedRelics,
    });
    expect(demoCh3.chapterTitle).toBe('หมากกระดานที่ไม่มีใครรู้ว่าตนเป็นเบี้ย');
    expect(demoCh3.gainedItems).toContain('ตะเกียงวิญญาณพันหน้า');
  });
});
