import { getWorldById } from '../data/worlds';
import type { TurnResponse, VaultRelic, WorldId } from '../types/novel';

/**
 * Generates an atmospheric 16:9 dark ink & antique gold painterly editorial bookplate SVG
 * encoded as a data URL. Used in Offline Demo Mode and as a graceful fallback when Flux
 * illustrations are disabled or Cloudflare Neurons hit their daily cap.
 */
export function renderAtmosphericSceneSvgDataUrl(
  worldId: WorldId,
  chapterIndex: number,
  seedLabel = ''
): string {
  const variant = Math.abs(chapterIndex + seedLabel.length) % 3;

  const palettes: Record<
    WorldId,
    { skyTop: string; skyMid: string; skyBot: string; gold: string; mist: string; accent: string }
  > = {
    xianxia: {
      skyTop: '#0d0c0a',
      skyMid: '#1a1610',
      skyBot: '#241d14',
      gold: '#c9a259',
      mist: '#d9c8a9',
      accent: '#8d7344',
    },
    magic: {
      skyTop: '#0c0b0f',
      skyMid: '#18151d',
      skyBot: '#231c15',
      gold: '#cfa65c',
      mist: '#c8bfb0',
      accent: '#8a6d3f',
    },
    modern: {
      skyTop: '#0b0c0d',
      skyMid: '#151719',
      skyBot: '#1f1b15',
      gold: '#c79e54',
      mist: '#b8b0a2',
      accent: '#7c6a48',
    },
    apocalypse: {
      skyTop: '#100c0a',
      skyMid: '#211610',
      skyBot: '#2c1c12',
      gold: '#c99352',
      mist: '#c9b39a',
      accent: '#8f5236',
    },
  };

  const p = palettes[worldId] || palettes.xianxia;
  const moonX = variant === 0 ? 740 : variant === 1 ? 260 : 500;
  const moonY = variant === 0 ? 155 : variant === 1 ? 140 : 125;

  let sceneGeometry = '';

  if (worldId === 'xianxia') {
    sceneGeometry = `
      <path d="M-20 430 Q140 240 290 310 T590 250 T980 340 L980 560 L-20 560 Z" fill="#14120e" opacity="0.92"/>
      <path d="M-20 470 Q210 310 380 375 T760 285 T1020 390 L1020 560 L-20 560 Z" fill="#0e0d0b"/>
      <g transform="translate(${variant === 1 ? 610 : 180}, 288)" opacity="0.95">
        <path d="M-56 38 L56 38 L44 26 L-44 26 Z" fill="#0b0a08"/>
        <path d="M-74 26 Q0 8 74 26 L56 18 L-56 18 Z" fill="#110f0c" stroke="${p.gold}" stroke-opacity="0.32" stroke-width="1"/>
        <path d="M-46 18 Q0 2 46 18 L34 10 L-34 10 Z" fill="#110f0c" stroke="${p.gold}" stroke-opacity="0.36" stroke-width="1"/>
        <rect x="-24" y="38" width="48" height="36" fill="#0c0b09"/>
        <rect x="-7" y="45" width="14" height="22" fill="${p.gold}" opacity="0.72" filter="url(#softGlow)"/>
        <line x1="-22" y1="38" x2="-22" y2="74" stroke="${p.gold}" stroke-opacity="0.25" stroke-width="1.2"/>
        <line x1="22" y1="38" x2="22" y2="74" stroke="${p.gold}" stroke-opacity="0.25" stroke-width="1.2"/>
      </g>
      <path d="M0 448 Q240 420 480 452 T960 442 L960 540 L0 540 Z" fill="url(#mistGrad)" opacity="0.38"/>
      <ellipse cx="${variant === 1 ? 610 : 180}" cy="465" rx="68" ry="8" fill="${p.gold}" opacity="0.16" filter="url(#softGlow)"/>
    `;
  } else if (worldId === 'magic') {
    sceneGeometry = `
      <g fill="#121011">
        <polygon points="150,540 190,185 230,540"/>
        <polygon points="220,540 245,250 270,540"/>
        <rect x="330" y="255" width="290" height="285"/>
        <polygon points="475,115 512,255 438,255"/>
        <polygon points="730,540 765,205 800,540"/>
      </g>
      <g fill="${p.gold}" opacity="0.7" filter="url(#softGlow)">
        <path d="M460 340 Q475 305 490 340 L490 395 L460 395 Z"/>
        <rect x="392" y="330" width="12" height="44" rx="6" opacity="0.5"/>
        <rect x="546" y="330" width="12" height="44" rx="6" opacity="0.5"/>
      </g>
      <circle cx="${moonX}" cy="${moonY}" r="76" fill="none" stroke="${p.gold}" stroke-opacity="0.2" stroke-width="1" stroke-dasharray="4 7"/>
      <circle cx="${moonX}" cy="${moonY}" r="96" fill="none" stroke="${p.gold}" stroke-opacity="0.12" stroke-width="0.8"/>
    `;
  } else if (worldId === 'modern') {
    sceneGeometry = `
      <g fill="#111110" stroke="${p.gold}" stroke-opacity="0.1" stroke-width="0.8">
        <rect x="55" y="190" width="105" height="350"/>
        <rect x="180" y="130" width="125" height="410"/>
        <rect x="330" y="220" width="110" height="320"/>
        <rect x="465" y="105" width="145" height="435"/>
        <rect x="640" y="175" width="120" height="365"/>
        <rect x="785" y="145" width="115" height="395"/>
      </g>
      <g fill="${p.gold}" opacity="0.52">
        <rect x="492" y="138" width="90" height="5"/>
        <rect x="492" y="154" width="60" height="4" opacity="0.65"/>
        <rect x="205" y="168" width="70" height="4" opacity="0.5"/>
        <rect x="665" y="218" width="66" height="4" opacity="0.45"/>
        <rect x="808" y="185" width="54" height="4" opacity="0.55"/>
      </g>
      <path d="M${moonX - 110} ${moonY + 25} Q${moonX} ${moonY - 40} ${moonX + 120} ${moonY + 18}" fill="none" stroke="${p.gold}" stroke-width="2" stroke-opacity="0.65" filter="url(#softGlow)"/>
      <g stroke="${p.mist}" stroke-opacity="0.09" stroke-width="1">
        <line x1="120" y1="0" x2="80" y2="540"/>
        <line x1="340" y1="0" x2="300" y2="540"/>
        <line x1="590" y1="0" x2="550" y2="540"/>
        <line x1="820" y1="0" x2="780" y2="540"/>
      </g>
    `;
  } else {
    sceneGeometry = `
      <path d="M0 390 L130 330 L260 360 L410 285 L590 345 L750 295 L960 370 L960 540 L0 540 Z" fill="#130f0d"/>
      <g fill="#0d0b0a" stroke="${p.gold}" stroke-opacity="0.16" stroke-width="1">
        <polygon points="120,540 165,245 305,245 340,540"/>
        <polygon points="560,540 600,210 735,210 780,540"/>
      </g>
      <polygon points="650,235 420,540 530,540" fill="${p.gold}" opacity="0.09"/>
      <polygon points="225,270 350,540 270,540" fill="${p.gold}" opacity="0.07"/>
      <rect x="635" y="238" width="66" height="5" fill="${p.gold}" opacity="0.72" filter="url(#softGlow)"/>
      <rect x="200" y="272" width="52" height="4" fill="${p.gold}" opacity="0.58" filter="url(#softGlow)"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
    <defs>
      <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.skyTop}"/>
        <stop offset="58%" stop-color="${p.skyMid}"/>
        <stop offset="100%" stop-color="${p.skyBot}"/>
      </linearGradient>
      <radialGradient id="moonHalo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${p.gold}" stop-opacity="0.46"/>
        <stop offset="45%" stop-color="${p.accent}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="${p.skyTop}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="mistGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.mist}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#0e0d0b" stop-opacity="0.95"/>
      </linearGradient>
      <linearGradient id="vignetteBottom" x1="0" y1="0.45" x2="0" y2="1">
        <stop offset="0%" stop-color="#0e0d0b" stop-opacity="0"/>
        <stop offset="100%" stop-color="#0e0d0b" stop-opacity="0.94"/>
      </linearGradient>
      <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="7" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>

    <rect width="960" height="540" fill="url(#skyGrad)"/>
    <circle cx="${moonX}" cy="${moonY}" r="165" fill="url(#moonHalo)"/>
    <circle cx="${moonX}" cy="${moonY}" r="36" fill="${p.gold}" opacity="0.72"/>
    <circle cx="${moonX - 9}" cy="${moonY - 5}" r="32" fill="${p.skyMid}" opacity="${variant === 2 ? '0.2' : '0.45'}"/>

    ${sceneGeometry}

    <rect width="960" height="540" fill="url(#vignetteBottom)"/>
    <rect x="18" y="18" width="924" height="504" fill="none" stroke="${p.gold}" stroke-opacity="0.16" stroke-width="1"/>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

function getRelicDisplay(equippedRelics: VaultRelic[]): { primaryName: string; primaryOrigin: string } {
  if (equippedRelics.length > 0) {
    return {
      primaryName: equippedRelics[0].name,
      primaryOrigin: equippedRelics[0].originWorldName,
    };
  }
  return {
    primaryName: 'สมาร์ตโฟนแบตนิรันดร์พร้อมคลังตำรา',
    primaryOrigin: 'โลกปัจจุบันดันเจี้ยน',
  };
}

/**
 * Generates deeply written, continuous Thai Offline Demo chapters.
 * Chapters 1-3 in Xianxia deliver a complete 3-chapter showcase arc that adapts to the
 * player's exact action and carried-over Soul Vault relics; other worlds also receive
 * bespoke opening chapters and dynamic continuations.
 */
export function generateOfflineDemoTurn(params: {
  worldId: WorldId;
  chapterIndex: number;
  protagonistName: string;
  playerAction: string | null;
  equippedRelics: VaultRelic[];
}): TurnResponse {
  const { worldId, chapterIndex, protagonistName, playerAction, equippedRelics } = params;
  const world = getWorldById(worldId);
  const { primaryName: relicName, primaryOrigin: relicOrigin } = getRelicDisplay(equippedRelics);
  const actionExcerpt = playerAction ? playerAction.trim() : '';

  if (worldId === 'xianxia' && chapterIndex === 1) {
    return {
      chapterTitle: 'คืนฝนพรำ ณ ศาลาประมูลเมฆาหม่น',
      prose: [
        `สายฝนเดือนสิบโปรยปรายลงบนหลังคากระเบื้องเคลือบสีนิลของศาลาประมูลเมฆาหม่น เสียงกังสดาลทองเหลืองก้องกังวานกลบเสียงกระซิบของเหล่าผู้บำเพ็ญเพียรในห้องรับรองชั้นสอง ${protagonistName}ยืนนิ่งอยู่ในเงาเสาไม้จันทน์ในอาภรณ์สีเทาเรียบของศิษย์จดบันทึกฝ่ายนอก มือหนึ่งถือพู่กัน อีกมือหนึ่งแตะผิวเย็นเฉียบของ "${relicName}" ที่ซ่อนแนบอกไว้ใต้สาบเสื้อ`,
        `กลางเวทีไม้กฤษณา กระถางหลอมโอสถสำริดร้าวหนึ่งใบกำลังถูกปั่นราคาขึ้นไปถึงสามพันศิลาวิญญาณ คนทั้งหอต่างหัวเราะเยาะว่าเป็นเพียงเศษเหล็กจากสุสานร้าง มีเพียงผู้อาวุโสฉู่แห่งหอโอสถที่ขบกรามแน่นจนเส้นเลือดปูดโปน กับทูตกระบี่เย่แห่งสำนักกระบี่เมฆาครามที่แสร้งจิบชาอย่างเยือกเย็น ทั้งสองต่างซ่อนสายตาโลภโมโทสันเอาไว้ใต้หน้ากากผู้ทรงศีล`,
        `${protagonistName}หรี่ตาลงเล็กน้อยพลางกวาดมองบัญชีรายรับในมือ เพียงครู่เดียวหมากทั้งกระดานก็กระจ่างชัด—กระถางใบนั้นไม่ได้มีค่าที่ตัวสำริด หากแต่อักขระด้านในเป็นกุญแจเปิดคลังสมุนไพรโบราณที่ทั้งสองสำนักต่างแอบรู้เพียงครึ่งเดียว หากปล่อยให้ฝ่ายใดฝ่ายหนึ่งชนะประมูลไปง่ายๆ ตัวเขาในฐานะเบี้ยตัวเล็กย่อมไม่ได้แม้แต่เศษฝุ่น`,
        `"ของสิ่งใดจะมีราคาสูงสุดก็ต่อเมื่อผู้ซื้อเชื่อว่าคู่แข่งกำลังจะแย่งมันไปต่อหน้าต่อตา" ${protagonistName}พึมพำเบาๆ ก่อนจะคลี่ยิ้มสุภาพไร้พิษสง เขาหยิบแผ่นเทียบเชิญเปล่าขึ้นมาหนึ่งใบ คืนนี้ยังมีเวลาอีกครึ่งชั่วยามก่อนค้อนไม้จันทน์จะเคาะปิดราคา`,
      ].join('\n\n'),
      imagePrompt:
        'moody East Asian ink wash painting of a rain-soaked ancient mountain auction pavilion at night, warm antique gold lantern light reflecting on dark obsidian tiles, cunning young scholar in muted robes standing in pillar shadow',
      choices: [
        `แอบเดินผ่านโต๊ะน้ำชาของผู้อาวุโสฉู่แล้วทำทีเอ่ยลอยๆ ว่าทูตกระบี่เย่เตรียมซุ่มชิงกระถางหลังจบงาน เพื่อให้สองสำนักหันมาขย้ำกันเอง`,
        `ใช้ "${relicName}" จาก${relicOrigin} ฉายแสงอักขระประหลาดลอดใต้ประตูห้องรับรอง สวมรอยเป็นยอดปรมาจารย์ลึกลับมาขอเจรจาซื้อขายลับ`,
        `ปลอมใบรับรองการตรวจสอบของฝ่ายบัญชีหอประมูล ใส่ข้อตำหนิปลอมลงไปเพื่อกดราคาแล้วลักลอบสับเปลี่ยนป้ายประมูลในจังหวะชุลมุน`,
      ],
      gainedItems: ['เทียบเชิญห้องรับรองชั้นสอง'],
      lostItems: [],
      memoryNote: `เปิดฉาก ณ ศาลาประมูลเมฆาหม่น พบว่าหอโอสถและสำนักกระบี่กำลังชิงกระถางสำริดร้าวที่ซ่อนกุญแจคลังสมุนไพรโบราณ`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  if (worldId === 'xianxia' && chapterIndex === 2) {
    const reactionLead = actionExcerpt
      ? `เมื่อ${protagonistName}ลงมือตามแผนที่วางไว้—${actionExcerpt}—บรรยากาศในห้องรับรองชั้นสองก็เปลี่ยนทิศทางแทบจะในทันที`
      : `เพียงหนึ่งประโยคที่หย่อนลงไปอย่างถูกจังหวะ บรรยากาศในห้องรับรองชั้นสองก็พลิกกลับราวกับฝ่ามือ`;

    return {
      chapterTitle: 'สุรากลิ่นทิพย์และลิ้นสามนิ้ว',
      prose: [
        `${reactionLead} ผู้อาวุโสฉู่แห่งหอโอสถวางถ้วยชาลงแรงจนน้ำชาสีอำพันกระฉอกเลอะแขนเสื้อ ดวงตาขุ่นมัวตวัดมองไปยังม่านไม้ไผ่ของห้องฝั่งตรงข้ามด้วยความระแวงที่พุ่งสูงเกินขีดจำกัด ขณะที่ทูตกระบี่เย่ซึ่งได้ยินเสียงกระซิบผ่านช่องลมก็เริ่มจับด้ามกระบี่แน่นโดยไม่รู้ตัว`,
        `${protagonistName}ก้าวออกจากเงาเสาอย่างนอบน้อม ก้มศีรษะค้อมกายในองศาที่พอเหมาะพอเจาะ—ต่ำพอให้ผู้ใหญ่รู้สึกเหนือกว่า แต่ไม่ต่ำจนดูไร้ราคา ก่อนจะแง้มชายแขนเสื้อให้แสงเรืองรองเย็นเยียบจาก "${relicName}" สะท้อนขึ้นบนเพดานไม้เพียงชั่วพริบตาเดียวแล้วดับวูบลงอย่างจงใจ`,
        `"ผู้น้อยมิบังอาจก้าวก่ายกิจของท่านผู้อาวุโส" น้ำเสียงของเขานุ่มนวลราวสายน้ำแต่เชือดเฉือนทุกจุดอ่อน "เพียงแต่เจ้านายลึกลับของผู้น้อยฝากมาเรียนว่า กระถางใบนั้นมีครึ่งอักขระที่ขาดหาย หากท่านยอมแลกป้ายผ่านคลังลับหอโอสถกับข้อมูลตำแหน่งที่ทูตกระบี่วางคนซุ่มไว้ คืนนี้หอโอสถจะได้ทั้งกระถางและหน้าตาโดยไม่เสียเลือดแม้แต่หยดเดียว"`,
        `ผู้อาวุโสฉู่ชะงักงันไปสามลมหายใจเต็ม ความโลภปนความหวาดหวั่นต่อ "ยอดปรมาจารย์ลึกลับ" ที่ไม่มีอยู่จริงทำให้มือเหี่ยวย่นล้วงหยิบป้ายหยกสีครามส่งมาให้ในที่สุด ทันทีที่${protagonistName}ซ่อนป้ายหยกลงในอกเสื้อ เสียงค้อนประมูลด้านล่างก็ดังขึ้นพร้อมเสียงตะโกนด่าทอกันเองของทั้งสองสำนัก`,
      ].join('\n\n'),
      imagePrompt:
        'cinematic dark chiaroscuro painting inside a candlelit ancient Chinese tea chamber behind bamboo screens, a sharp-eyed young strategist subtly revealing a faint ethereal glow from his sleeve to a startled elder, warm gold highlights',
      choices: [
        `รีบใช้ป้ายหยกคลังลับหอโอสถลอบเข้าไปกวาดสมุนไพรชั้นยอดก่อนที่ผู้อาวุโสฉู่จะรู้ตัวว่าถูกปั่นหัว`,
        `นำความลับเรื่องป้ายหยกไปขายต่อให้ทูตกระบี่เย่ เพื่อเก็บค่าปิดปากสองเด้งแล้วโยนความผิดให้ลัทธิเงาโลหิต`,
        `เก็บตัวเงียบในลานหลังศาลาเพื่อรอดูคนของลัทธิเงาโลหิตที่แฝงตัวเข้ามาในงาน แล้วดักชิงของกลางจากมือโจรอีกที`,
      ],
      gainedItems: ['ป้ายหยกคลังลับหอโอสถ'],
      lostItems: [],
      memoryNote: `ปั่นหัวผู้อาวุโสฉู่และทูตกระบี่เย่ให้แตกคอกันด้วยอานุภาพลวงตาจาก "${relicName}" จนได้ป้ายหยกคลังลับหอโอสถมาครอบครอง`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  if (worldId === 'xianxia' && chapterIndex === 3) {
    const reactionLead = actionExcerpt
      ? `หลังตัดสินใจเดินหมากต่อด้วยการ${actionExcerpt} ลานหินหลังศาลาประมูลกลับเงียบสงัดผิดปกติ มีเพียงกลิ่นสนิมเหล็กจางๆ ลอยปะปนมากับละอองฝน`
      : `เมื่อก้าวพ้นประตูข้างของศาลาประมูล ลานหินเปียกชื้นกลับเงียบสงัดผิดปกติ มีเพียงกลิ่นสนิมเหล็กจางๆ ลอยมากับลมฝน`;

    return {
      chapterTitle: 'หมากกระดานที่ไม่มีใครรู้ว่าตนเป็นเบี้ย',
      prose: [
        `${reactionLead} เงาร่างในชุดคลุมสีหมึกสามสายร่อนลงมาจากชายคาโดยไร้เสียงฝีเท้า มีดสั้นอาบปราณเย็นเยียบจ่อห่างลำคอของ${protagonistName}เพียงสามชุ่น หัวหน้ามือสังหารแห่งลัทธิเงาโลหิตเอ่ยเสียงแหบพร่า "ส่งป้ายหยกและของวิเศษในอกเสื้อมาเสีย แล้วข้าจะทิ้งศพเจ้าไว้ให้ครบสามสิบสอง"`,
        `แทนที่จะตื่นตระหนก ${protagonistName}กลับถอนหายใจเบาๆ ราวกับกำลังมองเด็กฝึกหัดที่เดินหมากพลาดตั้งแต่ตาแรก เขาไม่แม้แต่จะขยับมือแตะอาวุธ หากแต่ยกสมุดบัญชีลับขึ้นเคาะปลายนิ้วอย่างใจเย็น "หากเจ้าสังหารข้าตรงนี้ อีกไม่ถึงครึ่งก้านธูป กองคุ้มกันของหอโอสถจะตามกลิ่นเครื่องหอมที่ข้าแอบป้ายไว้บนรถม้าของเจ้านายเจ้าไปถึงรังลับพอดี"`,
        `ปลายมีดชะงักค้างกลางอากาศ ชายชุดดำเบิกตากว้างเมื่อสูดลมหายใจแล้วได้กลิ่นกำยานกลีบเหมยจางๆ ติดอยู่ที่ชายแขนเสื้อของตนเอง—กลิ่นเดียวกับที่${protagonistName}จงใจทำหกใส่พื้นระเบียงตั้งแต่ครึ่งชั่วยามก่อน เพื่อดักจับคนที่แอบลอบฟังอยู่ใต้ชายคา`,
        `"แต่ข้าเป็นคนคุยง่าย" ${protagonistName}เอ่ยด้วยรอยยิ้มบางเฉียบ "ทิ้งตะเกียงพรางวิญญาณที่เอวเจ้าไว้เป็นค่าไถ่ชีวิต แล้วเอาเทียบเชิญปลอมฉบับนี้ไปวางหน้าประตูสำนักกระบี่เสีย พวกเจ้าจะได้คนแพะรับบาป ส่วนข้าจะได้ทางหนีที่สะอาดหมดจด—ยุติธรรมดีไม่ใช่หรือ"`,
        `สามอึดใจต่อมา เงามืดทั้งสามก็ล่าถอยหายไปในม่านหมอก ทิ้งไว้เพียง "ตะเกียงวิญญาณพันหน้า" เนื้อหยกดำอันเย็นเยียบวางอยู่บนแท่นหิน ${protagonistName}หยิบมันขึ้นมาหมุนเล่นเบาๆ ในคืนที่ฝนเริ่มซา เงาอำนาจของทั้งเมืองเพิ่งจะเริ่มสั่นคลอนตามปลายนิ้วของเขาเท่านั้น`,
      ].join('\n\n'),
      imagePrompt:
        'atmospheric dark ink editorial illustration of a misty ancient courtyard under fading rain, a calm young schemer holding an antique black jade soul lantern while shadowy assassins retreat into foggy rooftops, warm gold rim light',
      choices: [
        `เก็บตะเกียงวิญญาณพันหน้าเข้าคลังแล้วปลอมกลิ่นอายสวมรอยเป็นผู้อาวุโสฉู่ เดินเข้าคลังลับหอโอสถอย่างสง่าผ่าเผย`,
        `ปลอมตัวเป็นทูตสำนักกระบี่ไปยื่นข้อเสนอแบ่งผลประโยชน์กับเจ้าเมือง เพื่อกินรวบใบอนุญาตการค้าทั้งอำเภอ`,
        `รีบขายข่าวสงครามระหว่างสามสำนักให้ตลาดมืดสุสานโบราณ แล้วชิงถอนตัวออกจากเมืองพร้อมทรัพย์สินทั้งหมด`,
      ],
      gainedItems: ['ตะเกียงวิญญาณพันหน้า'],
      lostItems: ['เทียบเชิญห้องรับรองชั้นสอง'],
      memoryNote: `ตลบหลังมือสังหารลัทธิเงาโลหิตด้วยกับดักกลิ่นกำยาน จนได้ตะเกียงวิญญาณพันหน้ามาไว้ในครอบครองและเปิดทางแทรกซึมทั้งสามขั้วอำนาจ`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  // Opening chapters for the other 3 worlds in Offline Demo Mode
  if (chapterIndex === 1 && worldId === 'magic') {
    return {
      chapterTitle: 'ตราขี้ผึ้งแดงแห่งหอคอยดารา',
      prose: [
        `แสงเทียนไขนับร้อยเล่มในโถงบรรณารักษ์แห่งหอคอยดาราสั่นไหวตามแรงลมฝนที่สาดกระทบหน้าต่างกระจกสี ${protagonistName}ปิดสมุดบัญชีศิลาเวทเล่มหนาลงอย่างแผ่วเบา ปลายนิ้วไล้ไปบนรอยแยกเล็กจิ๋วของตราประทับขี้ผึ้งสีแดง—หลักฐานชั้นดีว่าสภาขุนนางกุหลาบทองกำลังลักลอบนำศิลาอาร์เคนเสื่อมคุณภาพมาประมูลหลอกขายในงานเลี้ยงหน้ากากคืนนี้`,
        `ในสายตาของมหาจอมเวทและชนชั้นสูง เขาเป็นเพียงศิษย์บรรณารักษ์ไร้สายเลือดเวทที่ถูกส่งมาดูแลชั้นหนังสือฝุ่นเขรอะ ทว่าไม่มีใครล่วงรู้ว่าใต้เสื้อคลุมผ้าสักหลาดสีเข้มนั้นซ่อน "${relicName}" จาก${relicOrigin}เอาไว้—สิ่งแปลกปลอมที่ทฤษฎีเวทมนตร์ทั้งอาณาจักรไม่อาจอธิบายได้`,
        `หากเปิดโปงตรงๆ เขามีแต่จะถูกสภาขุนนางสั่งปิดปากก่อนรุ่งสาง แต่หากใช้ช่องโหว่ของสัญญาโลหิตบีบให้ทั้งขุนนางและหอคอยเวทต่างต้องแย่งกันจ่ายค่าปิดปากให้เขาเอง บทบาทของบรรณารักษ์ตกอับในคืนนี้จะกลายเป็นผู้กุมชะตาทั้งโถงประมูล`,
      ].join('\n\n'),
      imagePrompt:
        'dark baroque oil painting of a candlelit gothic arcane library tower at midnight, rain on tall arched windows, a sharp-eyed young librarian examining a red wax seal and glowing antique tome, obsidian and antique gold palette',
      choices: [
        `แนบข้อความเตือนนิรนามไว้ในถาดไวน์ของดยุคผู้จัดงาน เพื่อบีบให้เขาเรียกตัวเจ้าเข้าเจรจาในห้องลับ`,
        `ใช้ "${relicName}" สร้างปรากฏการณ์ลวงตากลางโถงหน้ากาก เพื่อสวมรอยเป็นทูตจากสภาเวทโบราณผู้มาตรวจสอบศิลา`,
        `คัดลอกบัญชีปลอมแปลงไปยื่นข้อเสนอกับสมาพันธ์พ่อค้าอัญมณี เพื่อร่วมมือกันชอร์ตตลาดศิลาเวทและแบ่งกำไรครึ่งหนึ่ง`,
      ],
      gainedItems: ['สำเนาบัญชีศิลาเวทปลอม'],
      lostItems: [],
      memoryNote: `ค้นพบการทุจริตศิลาเวทของสภาขุนนางกุหลาบทองในหอคอยดารา และเตรียมเดินหมากตลบหลังในงานเลี้ยงหน้ากาก`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  if (chapterIndex === 1 && worldId === 'modern') {
    return {
      chapterTitle: 'ราคาเปิดประมูลในคืนฝนตกชั้นสี่สิบสอง',
      prose: [
        `สายฝนซัดกระจกสูงจรดเพดานของหอประมูลนีออนแกรนด์จนแสงไฟเมืองด้านล่างพร่าเลือนเป็นสายทองคำ ${protagonistName}วางแว่นขยายลงข้างถาดกำมะหยี่สีดำ เบื้องหน้าคือแกนผลึกสีหม่นจากเกตแรงก์ต่ำที่แผนกประเมินตีราคาไว้เพียงไม่กี่แสนเครดิต แต่ทันทีที่เขาสังเกตเห็นคลื่นรบกวนที่สะท้อนกับ "${relicName}" ในกระเป๋าเสื้อสูท เขาก็รู้ได้ทันทีว่านี่คือแกนบอสลับระดับแรงก์ S ที่ถูกจำแลงสภาพไว้`,
        `นอกห้องกระจก ตัวแทนจากไททันคอร์ปและนายหน้าตลาดมืดกำลังจิบแชมเปญพลางจ้องทำลายราคาคู่แข่งโดยไม่ชายตามองเจ้าหน้าที่ประเมินแรงก์ต่ำอย่างเขาแม้แต่น้อย สำหรับคนเหล่านี้ ข้อมูลที่แท้จริงมีค่ามากกว่าพลังตื่นรู้เสียอีก`,
        `${protagonistName}หยิบแฟ้มลงทะเบียนใบใหม่ขึ้นมาพลางยิ้มมุมปาก คืนนี้เขาไม่จำเป็นต้องมีเงินร้อยล้านในบัญชี—ขอเพียงรู้จักวิธีปั่นข่าวลือให้ถูกโต๊ะ ทุนของมหาเศรษฐีเหล่านั้นนั่นแหละที่จะกลายเป็นบันไดส่งเขาขึ้นสู่ยอดหอคอย`,
      ].join('\n\n'),
      imagePrompt:
        'neo-noir painterly illustration of a rainy skyscraper VIP auction room at night, a composed young appraiser in a dark suit studying a faintly glowing dark crystal under a warm brass desk lamp, muted gold reflections on wet glass',
      choices: [
        `จงใจปล่อยเอกสารวิเคราะห์ครึ่งความจริงให้นายหน้าตลาดมืดเห็น เพื่อจุดชนวนสงครามประมูลแล้วขอรับค่านายหน้าลับจากทั้งสองฝั่ง`,
        `ใช้บริษัทนอมินีกู้เครดิตระยะสั้นมากวาดซื้อแกนผลึกก่อนเปิดห้องประมูล แล้วงัด "${relicName}" มาจัดฉากประมูลรอบพิเศษ`,
        `แอบสลับฉลากหมายเลขล็อตสินค้ากับของประดับราคาถูก เพื่อรอช้อนซื้อแกนผลึกตัวจริงด้วยราคาหลักแสนแบบเงียบเชียบ`,
      ],
      gainedItems: ['รหัสผ่านห้องเก็บสินค้าชั้นใน'],
      lostItems: [],
      memoryNote: `ตรวจพบแกนบอสลับแรงก์ S ที่ถูกลงบัญชีผิดพลาดในหอประมูลนีออนแกรนด์ ท่ามกลางศึกชิงอำนาจของไททันคอร์ปและตลาดมืด`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  if (chapterIndex === 1 && worldId === 'apocalypse') {
    return {
      chapterTitle: 'วาล์วน้ำชั้นเจ็ดและตรรกะที่ถูกดัดแปลง',
      prose: [
        `แสงไฟโซเดียมสีอำพันในอุโมงค์ซ่อมบำรุงของบังเกอร์เหล็กกล้ากะพริบถี่ตามจังหวะเครื่องกรองอากาศที่ใกล้หมดอายุ ${protagonistName}ถอดสายเชื่อมต่อออกจากแผงควบคุมหลักอย่างเงียบเชียบ หน้าจอแสดงผลสีเหลืองหม่นเพิ่งยืนยันข้อสันนิษฐานของเขา—น้ำสะอาดกว่าหกสิบเปอร์เซ็นต์ไม่ได้หายไปเพราะแกนเอไอโอเมก้าคลั่ง หากแต่ถูกสภาบังเกอร์ผันไปซ่อนไว้ในถังสำรองชั้นบนเพื่อบีบราคาขายในตลาดมืด`,
        `เสียงรองเท้าบูตเหล็กของหน่วยลาดตระเวนดังแว่วมาจากปลายทางเดิน ${protagonistName}เก็บคีย์การ์ดและแตะ "${relicName}" ที่พกติดตัวมาจาก${relicOrigin} โลกที่กำลังจะตายใบนี้ไม่มีที่ยืนสำหรับคนซื่อสัตย์ มีเพียงผู้ที่คุมทั้งน้ำและข้อมูลเท่านั้นที่จะกำหนดว่าใครควรได้หายใจต่อ`,
        `เขาไม่ได้คิดจะเปิดโปงสภาบังเกอร์เพื่อเป็นวีรบุรุษให้ใครแซ่ซ้อง ตรงกันข้าม—หากสามารถต่อรองกับแกนเอไอโอเมก้าให้มองเห็นว่าสภาบังเกอร์คือตัวแปรไร้ประสิทธิภาพที่ควรถูกแทนที่ อำนาจคุมเสบียงทั้งบังเกอร์จะตกมาอยู่ในมือเขาโดยไม่ต้องยิงกระสุนแม้แต่นัดเดียว`,
      ].join('\n\n'),
      imagePrompt:
        'cinematic dystopian matte painting of an underground rusted steel bunker maintenance corridor, warm amber sodium lights cutting through dark haze, a clever technician examining holographic telemetry beside massive water pipes, dark ink and gold mood',
      choices: [
        `ส่งบันทึกการกักตุนน้ำของสภาบังเกอร์ตรงเข้าสู่ช่องสื่อสารของแกนเอไอโอเมก้า เพื่อเสนอข้อตกลงแลกเปลี่ยนอำนาจควบคุม`,
        `ลักลอบเจาะท่อน้ำสำรองเข้าสู่คลังลับของตน แล้วนำ "${relicName}" ไปเปิดโต๊ะเจรจากับตลาดมืดช่างดัดแปลง`,
        `ปล่อยข่าวลือในโรงอาหารชั้นล่างว่าหัวหน้าสภาเตรียมปิดบังเกอร์หนี เพื่อจุดไฟจลาจลแล้วฮุบห้องควบคุมกลางความโกลาหล`,
      ],
      gainedItems: ['ไฟล์บันทึกท่อส่งน้ำลับ'],
      lostItems: [],
      memoryNote: `ค้นพบหลักฐานการกักตุนน้ำสะอาดของสภาบังเกอร์เหล็กกล้า และเตรียมใช้ข้อมูลนี้ต่อรองกับแกนเอไอและตลาดมืด`,
      lifeEnded: false,
      endingTitle: null,
    };
  }

  // Dynamic continuous chapter for Chapter 4+ (or Chapter 2+ in non-xianxia demo worlds)
  const chosenActionText =
    actionExcerpt || 'เดินหมากซ้อนแผนเพื่อชิงความได้เปรียบเหนือทุกฝ่ายในเงามืด';

  return {
    chapterTitle: `บทพลิกผันแห่ง${world.name} (ฉากที่ ${chapterIndex})`,
    prose: [
      `ทันทีที่${protagonistName}ตัดสินใจเดินหมากด้วยวิธี "${chosenActionText}" คลื่นใต้น้ำที่สงบนิ่งมาตลอดคืนก็พลันปั่นป่วนขึ้นอย่างไม่อาจหวนกลับ เหล่าผู้มีอำนาจใน${world.name}ต่างพากันส่งคนสืบหาต้นตออย่างร้อนรน โดยไม่มีผู้ใดเฉลียวใจเลยว่าต้นเพลิงกำลังนั่งจิบชารอเก็บเกี่ยวผลประโยชน์อยู่ห่างออกไปเพียงไม่กี่ก้าว`,
      `ในจังหวะที่ทุกฝ่ายกำลังหวาดระแวงกันเองจนเปิดช่องโหว่ ${protagonistName}หยิบ "${relicName}" จาก${relicOrigin}ออกมาใช้เป็นหมากหลอกได้อย่างเหมาะเจาะเพียงชั่วพริบตา แสงและหลักฐานแปลกปลอมที่ไม่เคยปรากฏในตำราของโลกนี้มาก่อนทำให้คู่เจรจาคนสำคัญถึงกับหน้าถอดสีและยอมคายความลับทางการค้าออกมาแต่โดยดี`,
      `"คนฉลาดไม่จำเป็นต้องมีกำลังมากที่สุดในห้อง เพียงแค่ทำให้ทุกคนในห้องเชื่อว่าเราถือไพ่ใบสุดท้ายอยู่ก็พอ" ${protagonistName}คิดในใจพลางเก็บผลประโยชน์ชิ้นใหม่เข้าอกเสื้ออย่างแนบเนียน หมากกระดานใหญ่ของ${world.name}กำลังเปิดช่องทางสู่ศูนย์กลางอำนาจมากขึ้นทุกที (เชื่อมต่อ Cloudflare Worker ในเมนูตั้งค่าเพื่อปลดล็อกนิยายสดไม่รู้จบด้วย Llama 4 Scout และภาพวาด Flux จริงทุกบท)`,
    ].join('\n\n'),
    imagePrompt: `${world.visualPaletteHint}, dramatic pivotal negotiation scene featuring a composed silver-tongued protagonist outsmarting rival nobles in warm golden lamplight, 16:9 cinematic editorial art`,
    choices: [
      `ขยายผลจากชัยชนะครั้งนี้ด้วยการปั่นข่าวลือให้ขั้วอำนาจใหญ่สองฝ่ายเปิดศึกตัดกำลังกันเอง`,
      `ใช้ "${relicName}" จัดฉากสร้างตัวตนเบื้องหลังลึกลับเพื่อเรียกเก็บผลประโยชน์ระยะยาวจากเจ้าถิ่น`,
      `ปิดฉากการกวาดทรัพย์ในพื้นที่นี้แล้วเตรียมถอนตัวขึ้นสู่ระดับอำนาจที่สูงกว่าเดิม`,
    ],
    gainedItems: chapterIndex % 2 === 0 ? [`ตราผ่านทางลับแห่ง${world.name}`] : [],
    lostItems: [],
    memoryNote: `ดำเนินแผน "${chosenActionText.slice(0, 60)}" สำเร็จใน${world.name} และขยายอิทธิพลเบื้องหลังอย่างต่อเนื่อง`,
    lifeEnded: false,
    endingTitle: null,
  };
}
