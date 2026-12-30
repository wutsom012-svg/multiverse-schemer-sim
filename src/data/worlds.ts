import type { VaultRelic, WorldDefinition, WorldId } from '../types/novel';

export const WORLDS: Record<WorldId, WorldDefinition> = {
  xianxia: {
    id: 'xianxia',
    name: 'โลกบำเพ็ญเพียร',
    englishTag: 'XIANXIA REALM',
    subtitle: 'หอประมูลเมฆาคราม สำนักเซียนหักเหลี่ยม และสุสานบรรพกาล',
    atmosphere:
      'ภูผาหมอกขาว ตะเกียงน้ำมันสน โรงน้ำชาใต้หอประมูล และรอยยิ้มสุภาพที่ซ่อนคมมีดในแขนเสื้อ',
    visualPaletteHint:
      'traditional East Asian ink wash painting meets moody cinematic chiaroscuro, misty jagged mountain pavilion, warm lantern amber glow against obsidian ink shadows, antique gold highlights',
    openingPrompt:
      'เริ่มต้นบทแรกของชีวิตใหม่ในโลกบำเพ็ญเพียร ตัวเอกเพิ่งตื่นขึ้นในฐานะศิษย์จดบันทึกฝ่ายนอกผู้ไร้เส้นสาย แต่กำลังยืนอยู่กลางงานประมูลลับของหอโอสถและสำนักกระบี่ที่กำลังเชือดเฉือนกันด้วยเล่ห์เหลี่ยม',
    starterInventory: ['สมุดบัญชีลับฝ่ายนอก', 'ถุงเงินเหรียญทองแดง'],
    iconName: 'mountain',
  },
  magic: {
    id: 'magic',
    name: 'โลกเวทมนตร์ตะวันตก',
    englishTag: 'ARCANE EMPIRE',
    subtitle: 'หอคอยดารา สภาขุนนางกุหลาบทอง และสัญญาโลหิต',
    atmosphere:
      'โถงหินแกรนิตจุดเทียนไข ตราประทับขี้ผึ้งแดง คัมภีร์ปกหนัง และคำสาบานที่เต็มไปด้วยช่องโหว่',
    visualPaletteHint:
      'dark baroque oil painting, candlelit gothic grand library and arcane tower overlooking rain-drenched cobblestone square, warm antique gold candlelight, deep charcoal shadows, painterly brushwork',
    openingPrompt:
      'เริ่มต้นบทแรกของชีวิตใหม่ในโลกเวทมนตร์ตะวันตก ตัวเอกเป็นศิษย์บรรณารักษ์ตกอับแห่งหอคอยดาราที่ล่วงรู้ว่าสภาขุนนางกำลังลักลอบประมูลศิลาเวทปลอมในงานเลี้ยงหน้ากากคืนนี้',
    starterInventory: ['ตราประทับขี้ผึ้งจำลอง', 'ใบเบิกทางหอคอยดารา'],
    iconName: 'sparkles',
  },
  modern: {
    id: 'modern',
    name: 'โลกปัจจุบันดันเจี้ยน',
    englishTag: 'MODERN GATES',
    subtitle: 'สมาคมฮันเตอร์ หอประมูลลับ และสงครามปั่นหุ้นกิลด์',
    atmosphere:
      'ตึกระฟ้ากลางสายฝน ห้องรับรองวีไอพีชั้นบนสุด เสียงเคาะค้อนประมูล และเอกสารนอมินีบนโต๊ะไม้โอ๊ก',
    visualPaletteHint:
      'neo-noir editorial painting, rainy modern skyscraper penthouse overlooking a dimly glowing rift in the night sky, warm amber desk lamp and muted gold reflections on wet glass, deep charcoal ink palette',
    openingPrompt:
      'เริ่มต้นบทแรกของชีวิตใหม่ในโลกปัจจุบันดันเจี้ยน ตัวเอกเป็นเจ้าหน้าที่ประเมินไอเทมแรงก์ต่ำของหอประมูลลับที่เพิ่งค้นพบว่าชิ้นส่วนบอสแรงก์ S ที่ทุกคนดูแคลนคือของแท้ที่ถูกลงบัญชีผิด',
    starterInventory: ['บัตรพนักงานหอประมูลชั้นใน', 'แฟ้มข้อมูลวงในกิลด์'],
    iconName: 'building',
  },
  apocalypse: {
    id: 'apocalypse',
    name: 'โลกวันสิ้นโลกไซเบอร์',
    englishTag: 'CYBER WASTELAND',
    subtitle: 'บังเกอร์เหล็กกล้า ตลาดมืดน้ำสะอาด และแกนเอไอนอกคอก',
    atmosphere:
      'กำแพงคอนกรีตเปื้อนสนิม แสงไฟโซเดียมสีอำพัน ห้องควบคุมใต้ดิน และการต่อรองเสบียงท่ามกลางพายุฝุ่น',
    visualPaletteHint:
      'cinematic dystopian matte painting, monolithic rusted steel bunker city in ochre dust storm, warm amber industrial floodlights piercing dark charcoal haze, refined painterly texture',
    openingPrompt:
      'เริ่มต้นบทแรกของชีวิตใหม่ในโลกวันสิ้นโลกไซเบอร์ ตัวเอกเป็นนายหน้าซ่อมวงจรระดับล่างในบังเกอร์ชั้นเจ็ดที่จับได้ว่าสภาบังเกอร์กำลังกักตุนน้ำบริสุทธิ์และป้ายความผิดให้แกนเอไอ',
    starterInventory: ['คีย์การ์ดช่องซ่อมบำรุง', 'หลอดเซลล์พลังงานสำรอง'],
    iconName: 'cpu',
  },
};

export const WORLD_LIST: WorldDefinition[] = [
  WORLDS.xianxia,
  WORLDS.magic,
  WORLDS.modern,
  WORLDS.apocalypse,
];

/**
 * Starter relics seeded into a fresh Soul Vault so players can immediately test
 * cross-world bluffing & relic carry-over on their very first visit.
 */
export const DEFAULT_SEED_RELICS: VaultRelic[] = [
  {
    id: 'seed_eternal_phone',
    name: 'สมาร์ตโฟนแบตนิรันดร์พร้อมคลังตำรา',
    originWorld: 'modern',
    originWorldName: 'โลกปัจจุบันดันเจี้ยน',
    description:
      'แผ่นกระจกสีดำสนิทจากโลกวิทยาการที่ฉายภาพ แสงสว่าง และเสียงบันทึกได้ไร้ขีดจำกัด ใช้ปลอมเป็นกระจกเทพพยากรณ์หรือแผ่นหยกอักขระโบราณได้อย่างแนบเนียน',
    acquiredAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed_gilded_dust',
    name: 'ผงแปรธาตุเคลือบทองสามสิบราตรี',
    originWorld: 'magic',
    originWorldName: 'โลกเวทมนตร์ตะวันตก',
    description:
      'ผงแร่อาร์เคนละเอียดสีอำพันที่เคลือบโลหะธรรมดาให้เปล่งประกายดุจทองคำบริสุทธิ์และแผ่ไอพลังลวงตาได้นานสามสิบคืนเต็ม',
    acquiredAt: '2026-01-01T00:00:00.000Z',
  },
];

export function getWorldById(id: WorldId): WorldDefinition {
  return WORLDS[id] ?? WORLDS.xianxia;
}
