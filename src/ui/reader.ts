import workerSourceCode from '../../worker/index.js?raw';
import { getWorldById, WORLD_LIST } from '../data/worlds';
import {
  generateOfflineDemoTurn,
  renderAtmosphericSceneSvgDataUrl,
} from '../engine/demoMode';
import {
  applyTurnInventoryChanges,
  checkWorkerHealth,
  compactWorldMemory,
  normalizeWorkerUrl,
  requestNextTurn,
  requestSceneIllustration,
} from '../engine/storyClient';
import {
  addRelicToVault,
  loadSession,
  loadSettings,
  loadSoulVault,
  MAX_EQUIP_RELICS,
  recordPastLife,
  removeRelicFromVault,
  saveSession,
  saveSettings,
  saveSoulVault,
} from '../engine/vault';
import type {
  Chapter,
  ReaderSettings,
  SoulVaultState,
  StorySession,
  TurnRequestPayload,
  VaultRelic,
  WorldId,
} from '../types/novel';
import { iconSvg } from './icons';

type DrawerId = 'vault' | 'memory' | 'reincarnate' | 'settings' | null;

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatProseParagraphs(prose: string): string {
  return prose
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export class LivingNovelReader {
  private root: HTMLElement;
  private vault: SoulVaultState;
  private settings: ReaderSettings;
  private session!: StorySession;

  private activeDrawer: DrawerId = null;
  private isGenerating = false;
  private isIllustrating = false;
  private dockCollapsed = false;
  private noticeText: string | null = null;
  private noticeTone: 'gold' | 'rust' | 'sage' = 'gold';
  private noticeTimer: number | null = null;

  // Stage crossfade tracking
  private currentStageImageUrl = '';
  private previousStageImageUrl = '';

  // Reincarnation drawer draft state
  private draftWorldId: WorldId = 'xianxia';
  private draftProtagonistName = 'เซินอวี้';
  private draftSelectedRelicIds: string[] = [];

  // Settings drawer live status
  private healthStatusText = '';
  private healthStatusOk: boolean | null = null;
  private workerCopied = false;

  // DOM references
  private stageBackImg!: HTMLImageElement;
  private stageFrontImg!: HTMLImageElement;
  private stageShimmerEl!: HTMLElement;
  private stageWorldTagEl!: HTMLElement;
  private stageTitleEl!: HTMLElement;
  private stageIllustrateBtn!: HTMLButtonElement;
  private modeBadgeEl!: HTMLButtonElement;
  private novelStreamEl!: HTMLElement;
  private writingIndicatorEl!: HTMLElement;
  private dockEl!: HTMLElement;
  private dockNoticeEl!: HTMLElement;
  private choicesListEl!: HTMLElement;
  private actionInputEl!: HTMLInputElement;
  private actionSendBtn!: HTMLButtonElement;
  private dockToggleBtn!: HTMLButtonElement;
  private drawerBackdropEl!: HTMLElement;
  private drawerPanelEl!: HTMLElement;
  private drawerTitleEl!: HTMLElement;
  private drawerBodyEl!: HTMLElement;
  private toastEl!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.vault = loadSoulVault();
    saveSoulVault(this.vault);
    this.settings = loadSettings();

    const restored = loadSession();
    if (restored && restored.chapters.length > 0) {
      this.session = restored;
    } else {
      this.session = this.createFreshSession(
        'xianxia',
        'เซินอวี้',
        this.vault.relics.slice(0, 1)
      );
      const opening = this.buildOpeningChapterSync(this.session);
      this.session.chapters.push(opening);
      this.session.protagonist.chapterCount = 1;
      this.session.protagonist.inventory = applyTurnInventoryChanges(
        this.session.protagonist.inventory,
        opening.gainedItems,
        opening.lostItems
      );
      this.session.memorySummary = compactWorldMemory('', opening.memoryNote);
      saveSession(this.session);
    }

    this.draftWorldId = this.session.worldId;
    this.draftProtagonistName = this.session.protagonist.name || 'เซินอวี้';
    this.draftSelectedRelicIds = this.vault.relics
      .slice(0, Math.min(MAX_EQUIP_RELICS, this.vault.relics.length))
      .map((r) => r.id);

    this.mountShell();
    this.renderAllChapters();
    this.syncStageFromLatestChapter(false);
    this.syncDock();
    this.syncModeBadge();
    this.bindGlobalEvents();
  }

  private isLiveAiActive(): boolean {
    return Boolean(normalizeWorkerUrl(this.settings.workerUrl)) && !this.settings.preferOfflineDemo;
  }

  private createFreshSession(
    worldId: WorldId,
    protagonistName: string,
    equippedRelics: VaultRelic[]
  ): StorySession {
    const world = getWorldById(worldId);
    return {
      id: `session_${Date.now()}`,
      worldId,
      protagonist: {
        name: protagonistName.trim() || 'เซินอวี้',
        worldId,
        worldName: world.name,
        chapterCount: 0,
        inventory: [...world.starterInventory],
        equippedRelics: equippedRelics.slice(0, MAX_EQUIP_RELICS),
        lifeEnded: false,
        endingTitle: null,
      },
      chapters: [],
      memorySummary: '',
      updatedAt: new Date().toISOString(),
    };
  }

  private buildOpeningChapterSync(session: StorySession): Chapter {
    const turn = generateOfflineDemoTurn({
      worldId: session.worldId,
      chapterIndex: 1,
      protagonistName: session.protagonist.name,
      playerAction: null,
      equippedRelics: session.protagonist.equippedRelics,
    });
    const svgArt = renderAtmosphericSceneSvgDataUrl(
      session.worldId,
      1,
      turn.chapterTitle
    );
    return {
      id: `ch_${Date.now()}_1`,
      index: 1,
      chapterTitle: turn.chapterTitle,
      prose: turn.prose,
      playerAction: null,
      imagePrompt: turn.imagePrompt,
      imageDataUrl: svgArt,
      imageStatus: 'fallback',
      choices: turn.choices,
      gainedItems: turn.gainedItems,
      lostItems: turn.lostItems,
      memoryNote: turn.memoryNote,
      lifeEnded: turn.lifeEnded,
      endingTitle: turn.endingTitle,
      isDemo: true,
      createdAt: new Date().toISOString(),
    };
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <div class="novel-shell">
        <header class="top-bar" role="banner">
          <div class="top-bar-inner">
            <div class="brand-group">
              <span class="brand-mark" aria-hidden="true">${iconSvg('feather', 17)}</span>
              <div class="brand-titles">
                <span class="brand-name">ข้ามภพยอดคนเจ้าเล่ห์</span>
                <button
                  type="button"
                  id="btn-mode-badge"
                  class="mode-indicator"
                  title="ตั้งค่าการเชื่อมต่อ Cloudflare AI"
                ></button>
              </div>
            </div>

            <nav class="drawer-nav" aria-label="เครื่องมือผู้อ่าน">
              <button
                type="button"
                id="btn-drawer-vault"
                class="icon-btn"
                aria-label="คลังวิญญาณข้ามภพ"
                title="คลังวิญญาณข้ามภพ"
                data-drawer="vault"
              >
                ${iconSvg('archive', 19)}
              </button>
              <button
                type="button"
                id="btn-drawer-memory"
                class="icon-btn"
                aria-label="บันทึกโลก"
                title="บันทึกโลกและภพชาติก่อน"
                data-drawer="memory"
              >
                ${iconSvg('bookOpen', 19)}
              </button>
              <button
                type="button"
                id="btn-drawer-reincarnate"
                class="icon-btn"
                aria-label="ข้ามโลกใหม่"
                title="ข้ามโลกใหม่"
                data-drawer="reincarnate"
              >
                ${iconSvg('compass', 19)}
              </button>
              <button
                type="button"
                id="btn-drawer-settings"
                class="icon-btn"
                aria-label="ตั้งค่า Cloudflare AI"
                title="ตั้งค่า Cloudflare AI"
                data-drawer="settings"
              >
                ${iconSvg('settings', 19)}
              </button>
            </nav>
          </div>
        </header>

        <main class="reader-main" id="reader-main">
          <section class="illustration-stage-wrap" aria-label="ภาพประกอบฉากปัจจุบัน">
            <div class="illustration-stage" id="illustration-stage">
              <img class="stage-img stage-img-back" id="stage-img-back" alt="" />
              <img class="stage-img stage-img-front" id="stage-img-front" alt="ภาพประกอบฉากนิยาย" />
              <div class="stage-shimmer" id="stage-shimmer" aria-hidden="true">
                <div class="stage-shimmer-label">
                  ${iconSvg('image', 16)}
                  <span>กำลังวาดภาพฉากด้วย Flux...</span>
                </div>
              </div>
              <div class="stage-vignette" aria-hidden="true"></div>
              <button
                type="button"
                id="btn-reillustrate"
                class="stage-action-btn"
                title="สร้างภาพฉากใหม่ด้วย Flux"
                aria-label="สร้างภาพฉากใหม่ด้วย Flux"
              >
                ${iconSvg('image', 16)}
              </button>
              <div class="stage-overlay">
                <div class="stage-world-tag" id="stage-world-tag"></div>
                <h1 class="stage-chapter-title" id="stage-chapter-title"></h1>
              </div>
            </div>
          </section>

          <section class="novel-column" aria-label="เนื้อหานิยายต่อเนื่อง">
            <div class="novel-stream" id="novel-stream"></div>
            <div class="writing-indicator" id="writing-indicator" hidden>
              <span class="writing-quill">${iconSvg('feather', 16)}</span>
              <span>กำลังร้อยเรียงบทถัดไป...</span>
            </div>
          </section>
        </main>

        <aside class="action-dock" id="action-dock" aria-label="การตัดสินใจและแผนการของตัวเอก">
          <div class="action-dock-inner">
            <div class="dock-header-row">
              <div class="dock-notice" id="dock-notice"></div>
              <button
                type="button"
                id="btn-dock-toggle"
                class="dock-toggle-btn"
                aria-expanded="true"
                aria-label="พับหรือกางแถบการกระทำ"
              >
                ${iconSvg('chevronDown', 16)}
                <span>ซ่อนตัวเลือก</span>
              </button>
            </div>

            <div class="dock-body" id="dock-body">
              <div class="choices-list" id="choices-list" role="group" aria-label="ตัวเลือกเชิงกลยุทธ์"></div>

              <form class="action-form" id="action-form" autocomplete="off">
                <input
                  type="text"
                  id="action-input"
                  class="action-input"
                  placeholder="พิมพ์แผนการหรือการกระทำของเจ้า..."
                  maxlength="280"
                  aria-label="พิมพ์แผนการหรือการกระทำของเจ้า"
                />
                <button
                  type="submit"
                  id="btn-action-send"
                  class="action-send-btn"
                  aria-label="ส่งแผนการ"
                  title="ส่งแผนการ"
                >
                  ${iconSvg('send', 18)}
                </button>
              </form>
            </div>
          </div>
        </aside>

        <div class="drawer-backdrop" id="drawer-backdrop" hidden></div>
        <section
          class="drawer-panel"
          id="drawer-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
          hidden
        >
          <div class="drawer-header">
            <h2 class="drawer-title" id="drawer-title"></h2>
            <button
              type="button"
              id="btn-drawer-close"
              class="icon-btn"
              aria-label="ปิดหน้าต่าง"
            >
              ${iconSvg('close', 19)}
            </button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </section>

        <div class="editorial-toast" id="editorial-toast" role="status" aria-live="polite" hidden></div>
      </div>
    `;

    this.stageBackImg = this.root.querySelector('#stage-img-back') as HTMLImageElement;
    this.stageFrontImg = this.root.querySelector('#stage-img-front') as HTMLImageElement;
    this.stageShimmerEl = this.root.querySelector('#stage-shimmer') as HTMLElement;
    this.stageWorldTagEl = this.root.querySelector('#stage-world-tag') as HTMLElement;
    this.stageTitleEl = this.root.querySelector('#stage-chapter-title') as HTMLElement;
    this.stageIllustrateBtn = this.root.querySelector('#btn-reillustrate') as HTMLButtonElement;
    this.modeBadgeEl = this.root.querySelector('#btn-mode-badge') as HTMLButtonElement;
    this.novelStreamEl = this.root.querySelector('#novel-stream') as HTMLElement;
    this.writingIndicatorEl = this.root.querySelector('#writing-indicator') as HTMLElement;
    this.dockEl = this.root.querySelector('#action-dock') as HTMLElement;
    this.dockNoticeEl = this.root.querySelector('#dock-notice') as HTMLElement;
    this.choicesListEl = this.root.querySelector('#choices-list') as HTMLElement;
    this.actionInputEl = this.root.querySelector('#action-input') as HTMLInputElement;
    this.actionSendBtn = this.root.querySelector('#btn-action-send') as HTMLButtonElement;
    this.dockToggleBtn = this.root.querySelector('#btn-dock-toggle') as HTMLButtonElement;
    this.drawerBackdropEl = this.root.querySelector('#drawer-backdrop') as HTMLElement;
    this.drawerPanelEl = this.root.querySelector('#drawer-panel') as HTMLElement;
    this.drawerTitleEl = this.root.querySelector('#drawer-title') as HTMLElement;
    this.drawerBodyEl = this.root.querySelector('#drawer-body') as HTMLElement;
    this.toastEl = this.root.querySelector('#editorial-toast') as HTMLElement;
  }

  private bindGlobalEvents(): void {
    // Top bar drawer buttons
    this.root.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.drawer as DrawerId;
        if (this.activeDrawer === target) {
          this.closeDrawer();
        } else {
          this.openDrawer(target);
        }
      });
    });

    this.modeBadgeEl.addEventListener('click', () => this.openDrawer('settings'));
    this.root.querySelector('#btn-drawer-close')?.addEventListener('click', () => this.closeDrawer());
    this.drawerBackdropEl.addEventListener('click', () => this.closeDrawer());

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.activeDrawer) {
        this.closeDrawer();
      }
    });

    // Dock collapse toggle for uninterrupted iPad reading
    this.dockToggleBtn.addEventListener('click', () => {
      this.dockCollapsed = !this.dockCollapsed;
      this.dockEl.classList.toggle('is-collapsed', this.dockCollapsed);
      this.dockToggleBtn.setAttribute('aria-expanded', String(!this.dockCollapsed));
      this.dockToggleBtn.innerHTML = this.dockCollapsed
        ? `${iconSvg('chevronUp', 16)}<span>แสดงตัวเลือก</span>`
        : `${iconSvg('chevronDown', 16)}<span>ซ่อนตัวเลือก</span>`;
    });

    // Free-text action submission
    const form = this.root.querySelector('#action-form') as HTMLFormElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.actionInputEl.value.trim();
      if (!text || this.isGenerating) return;
      this.actionInputEl.value = '';
      void this.handlePlayerAction(text);
    });

    // Manual Flux illustration button on stage
    this.stageIllustrateBtn.addEventListener('click', () => {
      const latest = this.getLatestChapter();
      if (!latest || this.isIllustrating) return;
      if (!this.isLiveAiActive()) {
        this.openDrawer('settings');
        this.showToast('ตั้งค่า URL ของ Cloudflare Worker เพื่อวาดภาพด้วย Flux', 'gold');
        return;
      }
      void this.generateIllustrationForChapter(latest);
    });

    // Delegated clicks inside novel stream (e.g., epilogue reincarnate button)
    this.novelStreamEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      if (target.dataset.action === 'open-reincarnate') {
        this.openDrawer('reincarnate');
      }
    });

    // Delegated clicks inside dock notice
    this.dockNoticeEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-notice-action]');
      if (!btn) return;
      if (btn.dataset.noticeAction === 'open-settings') {
        this.openDrawer('settings');
      } else if (btn.dataset.noticeAction === 'open-reincarnate') {
        this.openDrawer('reincarnate');
      }
    });

    // Delegated clicks inside choices list
    this.choicesListEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice-index]');
      if (!btn || this.isGenerating) return;
      const idx = Number(btn.dataset.choiceIndex);
      const latest = this.getLatestChapter();
      if (!latest || Number.isNaN(idx) || !latest.choices[idx]) return;
      void this.handlePlayerAction(latest.choices[idx]);
    });
  }

  private getLatestChapter(): Chapter | null {
    if (this.session.chapters.length === 0) return null;
    return this.session.chapters[this.session.chapters.length - 1];
  }

  private syncModeBadge(): void {
    const live = this.isLiveAiActive();
    this.modeBadgeEl.classList.toggle('is-live', live);
    this.modeBadgeEl.innerHTML = live
      ? `${iconSvg('wifi', 13)}<span>Cloudflare AI</span>`
      : `${iconSvg('wifiOff', 13)}<span>โหมดทดลองอ่าน</span>`;

    this.stageIllustrateBtn.classList.toggle('is-ready', live);
    this.stageIllustrateBtn.title = live
      ? 'สร้างภาพฉากใหม่ด้วย Flux'
      : 'ตั้งค่า Cloudflare Worker เพื่อเปิดใช้ Flux';
  }

  private setStageImage(url: string, animate: boolean): void {
    if (!url) return;
    if (url === this.currentStageImageUrl) return;

    if (!animate || !this.currentStageImageUrl) {
      this.currentStageImageUrl = url;
      this.previousStageImageUrl = url;
      this.stageBackImg.src = url;
      this.stageFrontImg.src = url;
      this.stageFrontImg.classList.add('is-visible');
      return;
    }

    this.previousStageImageUrl = this.currentStageImageUrl;
    this.currentStageImageUrl = url;
    this.stageBackImg.src = this.previousStageImageUrl;
    this.stageFrontImg.classList.remove('is-visible');

    const preload = new Image();
    preload.onload = () => {
      if (this.currentStageImageUrl !== url) return;
      this.stageFrontImg.src = url;
      requestAnimationFrame(() => {
        this.stageFrontImg.classList.add('is-visible');
      });
    };
    preload.onerror = () => {
      this.stageFrontImg.src = url;
      this.stageFrontImg.classList.add('is-visible');
    };
    preload.src = url;
  }

  private syncStageFromLatestChapter(animate = true): void {
    const latest = this.getLatestChapter();
    const world = getWorldById(this.session.worldId);

    if (!latest) {
      this.stageWorldTagEl.textContent = world.name;
      this.stageTitleEl.textContent = 'กำลังเปิดหน้าแรก...';
      return;
    }

    this.stageWorldTagEl.textContent = `${world.name} · บทที่ ${latest.index}`;
    this.stageTitleEl.textContent = latest.chapterTitle;

    const imageUrl =
      latest.imageDataUrl ||
      renderAtmosphericSceneSvgDataUrl(this.session.worldId, latest.index, latest.chapterTitle);

    this.setStageImage(imageUrl, animate);
    this.stageShimmerEl.classList.toggle('is-active', this.isIllustrating);
  }

  private renderChapterArticle(chapter: Chapter): string {
    const actionBlock = chapter.playerAction
      ? `<blockquote class="chapter-action-quote">
          <span class="quote-label">หมากที่เจ้าเลือก</span>
          <p>${escapeHtml(chapter.playerAction)}</p>
        </blockquote>`
      : '';

    const gainedHtml =
      chapter.gainedItems.length > 0
        ? `<div class="chapter-item-note is-gained">
            ${iconSvg('packagePlus', 15)}
            <span>ได้รับ: ${escapeHtml(chapter.gainedItems.join(' · '))}</span>
          </div>`
        : '';

    const lostHtml =
      chapter.lostItems.length > 0
        ? `<div class="chapter-item-note is-lost">
            ${iconSvg('packageMinus', 15)}
            <span>สูญเสียหรือใช้ไป: ${escapeHtml(chapter.lostItems.join(' · '))}</span>
          </div>`
        : '';

    const itemFootnotes =
      gainedHtml || lostHtml
        ? `<footer class="chapter-footnotes">${gainedHtml}${lostHtml}</footer>`
        : '';

    const endingBlock = chapter.lifeEnded
      ? `<div class="chapter-epilogue">
          <div class="epilogue-eyebrow">ปิดฉากภพชาติ</div>
          <h3 class="epilogue-title">${escapeHtml(chapter.endingTitle || 'สิ้นสุดบันทึกแห่งภพนี้')}</h3>
          <p class="epilogue-desc">เรื่องราวใน${escapeHtml(this.session.protagonist.worldName)}จบลงแล้ว เจ้าสามารถผนึกสิ่งของที่ได้รับลงคลังวิญญาณและก้าวข้ามสู่ภพใหม่ได้ทันที</p>
          <button type="button" class="editorial-btn primary" data-action="open-reincarnate">
            ${iconSvg('compass', 16)}
            <span>ข้ามสู่โลกใหม่</span>
          </button>
        </div>`
      : '';

    return `
      <article class="novel-chapter" id="chapter-${chapter.index}" data-chapter-index="${chapter.index}">
        <header class="chapter-header">
          <div class="chapter-ordinal">บทที่ ${chapter.index}</div>
          <h2 class="chapter-heading">${escapeHtml(chapter.chapterTitle)}</h2>
        </header>
        ${actionBlock}
        <div class="chapter-prose">
          ${formatProseParagraphs(chapter.prose)}
        </div>
        ${itemFootnotes}
        ${endingBlock}
      </article>
    `;
  }

  private renderAllChapters(): void {
    this.novelStreamEl.innerHTML = this.session.chapters
      .map((ch) => this.renderChapterArticle(ch))
      .join('');
  }

  private appendChapterToStream(chapter: Chapter): void {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = this.renderChapterArticle(chapter).trim();
    const article = wrapper.firstElementChild as HTMLElement | null;
    if (!article) return;
    article.classList.add('chapter-enter');
    this.novelStreamEl.appendChild(article);

    // Smoothly scroll so the top of the newly appended chapter sits comfortably in view
    requestAnimationFrame(() => {
      const headerOffset = 74;
      const top = article.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
  }

  private syncDock(): void {
    const latest = this.getLatestChapter();
    const ended = Boolean(latest?.lifeEnded || this.session.protagonist.lifeEnded);

    // Notice line inside dock header
    if (ended) {
      this.dockNoticeEl.innerHTML = `
        <span class="notice-text">ภพชาตินี้ปิดฉากลงแล้ว</span>
        <button type="button" class="inline-link-btn" data-notice-action="open-reincarnate">ข้ามโลกใหม่</button>
      `;
    } else if (!this.isLiveAiActive()) {
      this.dockNoticeEl.innerHTML = `
        <span class="notice-text">โหมดทดลองอ่าน (Offline Demo)</span>
        <button type="button" class="inline-link-btn" data-notice-action="open-settings">เชื่อมต่อ Cloudflare AI</button>
      `;
    } else {
      const relicCount = this.session.protagonist.equippedRelics.length;
      const relicLabel = relicCount > 0 ? ` · พกสมบัติต่างภพ ${relicCount} ชิ้น` : '';
      this.dockNoticeEl.innerHTML = `
        <span class="notice-text">${escapeHtml(this.session.protagonist.name)} · ${escapeHtml(this.session.protagonist.worldName)}${relicLabel}</span>
      `;
    }

    if (ended || !latest) {
      this.choicesListEl.innerHTML = '';
      this.actionInputEl.disabled = true;
      this.actionSendBtn.disabled = true;
      this.actionInputEl.placeholder = 'ภพชาตินี้สิ้นสุดแล้ว — กดข้ามโลกใหม่เพื่อเริ่มเรื่องราวบทถัดไป';
      return;
    }

    this.actionInputEl.disabled = this.isGenerating;
    this.actionSendBtn.disabled = this.isGenerating;
    this.actionInputEl.placeholder = this.isGenerating
      ? 'กำลังร้อยเรียงบทถัดไป...'
      : 'พิมพ์แผนการหรือการกระทำของเจ้า...';

    this.choicesListEl.innerHTML = latest.choices
      .map(
        (choice, index) => `
          <button
            type="button"
            class="choice-btn"
            data-choice-index="${index}"
            ${this.isGenerating ? 'disabled' : ''}
          >
            <span class="choice-num">0${index + 1}</span>
            <span class="choice-label">${escapeHtml(choice)}</span>
            <span class="choice-arrow">${iconSvg('arrowUpRight', 15)}</span>
          </button>
        `
      )
      .join('');
  }

  private async handlePlayerAction(actionText: string): Promise<void> {
    if (this.isGenerating) return;
    const trimmed = actionText.trim();
    if (!trimmed) return;

    this.isGenerating = true;
    this.writingIndicatorEl.hidden = false;
    this.syncDock();

    // Scroll gently toward writing indicator
    requestAnimationFrame(() => {
      this.writingIndicatorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    const nextIndex = this.session.chapters.length + 1;
    const world = getWorldById(this.session.worldId);

    const payload: TurnRequestPayload = {
      world: this.session.worldId,
      worldName: world.name,
      protagonistState: this.session.protagonist,
      vaultItems: this.session.protagonist.equippedRelics.map((r) => ({
        name: r.name,
        originWorldName: r.originWorldName,
        description: r.description,
      })),
      recentChapters: this.session.chapters.slice(-3).map((ch) => ({
        chapterTitle: ch.chapterTitle,
        prose: ch.prose,
        playerAction: ch.playerAction,
      })),
      memorySummary: this.session.memorySummary,
      playerAction: trimmed,
    };

    try {
      let turnResult;
      if (this.isLiveAiActive()) {
        turnResult = await requestNextTurn(payload, {
          workerUrl: this.settings.workerUrl,
          allowDemoFallback: true,
          chapterIndex: nextIndex,
        });
      } else {
        // Subtle editorial breathing pause for natural book pacing in demo mode
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        turnResult = {
          turn: generateOfflineDemoTurn({
            worldId: this.session.worldId,
            chapterIndex: nextIndex,
            protagonistName: this.session.protagonist.name,
            playerAction: trimmed,
            equippedRelics: this.session.protagonist.equippedRelics,
          }),
          usedFallbackDemo: true,
          rateLimited: false,
        };
      }

      if (turnResult.rateLimited && turnResult.notice) {
        this.showToast(turnResult.notice, 'rust');
      } else if (turnResult.usedFallbackDemo && turnResult.notice && this.isLiveAiActive()) {
        this.showToast(turnResult.notice, 'gold');
      }

      const fallbackSvg = renderAtmosphericSceneSvgDataUrl(
        this.session.worldId,
        nextIndex,
        turnResult.turn.chapterTitle
      );

      const newChapter: Chapter = {
        id: `ch_${Date.now()}_${nextIndex}`,
        index: nextIndex,
        chapterTitle: turnResult.turn.chapterTitle,
        prose: turnResult.turn.prose,
        playerAction: trimmed,
        imagePrompt: turnResult.turn.imagePrompt,
        imageDataUrl: fallbackSvg,
        imageStatus: 'fallback',
        choices: turnResult.turn.choices,
        gainedItems: turnResult.turn.gainedItems,
        lostItems: turnResult.turn.lostItems,
        memoryNote: turnResult.turn.memoryNote,
        lifeEnded: turnResult.turn.lifeEnded,
        endingTitle: turnResult.turn.endingTitle,
        isDemo: turnResult.usedFallbackDemo,
        createdAt: new Date().toISOString(),
      };

      this.session.chapters.push(newChapter);
      this.session.protagonist.chapterCount = this.session.chapters.length;
      this.session.protagonist.inventory = applyTurnInventoryChanges(
        this.session.protagonist.inventory,
        newChapter.gainedItems,
        newChapter.lostItems
      );
      this.session.protagonist.lifeEnded = newChapter.lifeEnded;
      this.session.protagonist.endingTitle = newChapter.endingTitle;
      this.session.memorySummary = compactWorldMemory(
        this.session.memorySummary,
        newChapter.memoryNote
      );
      this.session.updatedAt = new Date().toISOString();
      saveSession(this.session);

      this.isGenerating = false;
      this.writingIndicatorEl.hidden = true;
      this.appendChapterToStream(newChapter);
      this.syncStageFromLatestChapter(true);
      this.syncDock();

      if (
        this.isLiveAiActive() &&
        this.settings.autoIllustrate &&
        !turnResult.usedFallbackDemo
      ) {
        void this.generateIllustrationForChapter(newChapter);
      }
    } catch (err) {
      this.isGenerating = false;
      this.writingIndicatorEl.hidden = true;
      this.syncDock();
      const message =
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างสร้างบทถัดไป';
      this.showToast(message, 'rust');
    }
  }

  private async generateIllustrationForChapter(chapter: Chapter): Promise<void> {
    if (!this.isLiveAiActive()) return;
    this.isIllustrating = true;
    chapter.imageStatus = 'loading';
    this.stageShimmerEl.classList.add('is-active');

    try {
      const res = await requestSceneIllustration(chapter.imagePrompt, {
        workerUrl: this.settings.workerUrl,
      });

      if (res.imageDataUrl) {
        chapter.imageDataUrl = res.imageDataUrl;
        chapter.imageStatus = 'ready';
        saveSession(this.session);

        // Only update the stage if this chapter is still the latest
        if (this.getLatestChapter()?.id === chapter.id) {
          this.setStageImage(res.imageDataUrl, true);
        }
      } else {
        chapter.imageStatus = 'fallback';
        if (res.rateLimited) {
          this.showToast(
            res.error || 'โควตาสร้างภาพ Cloudflare Neurons เต็มแล้ว ใช้ภาพหมึกบรรยากาศแทนชั่วคราว',
            'gold'
          );
        }
      }
    } finally {
      this.isIllustrating = false;
      this.stageShimmerEl.classList.remove('is-active');
    }
  }

  private async startNewWorld(
    worldId: WorldId,
    protagonistName: string,
    selectedRelicIds: string[]
  ): Promise<void> {
    // Archive current life if at least 1 chapter was read
    if (this.session.chapters.length > 0) {
      const lastChapter = this.getLatestChapter();
      this.vault = recordPastLife(this.vault, {
        worldId: this.session.worldId,
        worldName: this.session.protagonist.worldName,
        endingTitle:
          this.session.protagonist.endingTitle ||
          lastChapter?.chapterTitle ||
          'ข้ามมิติกลางคัน',
        chaptersRead: this.session.chapters.length,
        summary:
          this.session.memorySummary ||
          lastChapter?.memoryNote ||
          'เดินทางผ่านภพชาติก่อนหน้า',
        relicsPreserved: this.session.protagonist.equippedRelics.map((r) => r.name),
      });
      saveSoulVault(this.vault);
    }

    const equippedRelics = this.vault.relics
      .filter((r) => selectedRelicIds.includes(r.id))
      .slice(0, MAX_EQUIP_RELICS);

    this.session = this.createFreshSession(worldId, protagonistName, equippedRelics);
    this.closeDrawer();

    if (this.isLiveAiActive()) {
      this.novelStreamEl.innerHTML = '';
      this.syncStageFromLatestChapter(false);
      this.syncDock();
      const world = getWorldById(worldId);
      await this.handlePlayerAction(world.openingPrompt);
      return;
    }

    const opening = this.buildOpeningChapterSync(this.session);
    this.session.chapters.push(opening);
    this.session.protagonist.chapterCount = 1;
    this.session.protagonist.inventory = applyTurnInventoryChanges(
      this.session.protagonist.inventory,
      opening.gainedItems,
      opening.lostItems
    );
    this.session.memorySummary = compactWorldMemory('', opening.memoryNote);
    saveSession(this.session);

    this.renderAllChapters();
    this.syncStageFromLatestChapter(true);
    this.syncDock();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.showToast(`ก้าวเข้าสู่${this.session.protagonist.worldName}เรียบร้อยแล้ว`, 'sage');
  }

  private openDrawer(id: DrawerId): void {
    this.activeDrawer = id;
    this.drawerBackdropEl.hidden = false;
    this.drawerPanelEl.hidden = false;

    requestAnimationFrame(() => {
      this.drawerBackdropEl.classList.add('is-open');
      this.drawerPanelEl.classList.add('is-open');
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.drawer === id);
    });

    this.renderDrawerContent();
  }

  private closeDrawer(): void {
    this.activeDrawer = null;
    this.drawerBackdropEl.classList.remove('is-open');
    this.drawerPanelEl.classList.remove('is-open');

    this.root.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((btn) => {
      btn.classList.remove('is-active');
    });

    window.setTimeout(() => {
      if (this.activeDrawer === null) {
        this.drawerBackdropEl.hidden = true;
        this.drawerPanelEl.hidden = true;
      }
    }, 220);
  }

  private renderDrawerContent(): void {
    if (this.activeDrawer === 'vault') {
      this.drawerTitleEl.textContent = 'คลังวิญญาณข้ามภพ';
      this.renderVaultDrawer();
    } else if (this.activeDrawer === 'memory') {
      this.drawerTitleEl.textContent = 'บันทึกโลกและภพชาติ';
      this.renderMemoryDrawer();
    } else if (this.activeDrawer === 'reincarnate') {
      this.drawerTitleEl.textContent = 'ข้ามโลกใหม่';
      this.renderReincarnateDrawer();
    } else if (this.activeDrawer === 'settings') {
      this.drawerTitleEl.textContent = 'ตั้งค่า Cloudflare AI';
      this.renderSettingsDrawer();
    }
  }

  private renderVaultDrawer(): void {
    const inventory = this.session.protagonist.inventory;
    const equipped = this.session.protagonist.equippedRelics;
    const vaultRelics = this.vault.relics;

    const inventoryHtml =
      inventory.length > 0
        ? inventory
            .map((item) => {
              const alreadySaved = vaultRelics.some(
                (r) => r.name.trim().toLowerCase() === item.trim().toLowerCase()
              );
              return `
                <div class="vault-row">
                  <div class="vault-row-main">
                    <div class="vault-item-name">${escapeHtml(item)}</div>
                    <div class="vault-item-meta">สิ่งของใน${escapeHtml(this.session.protagonist.worldName)}</div>
                  </div>
                  <button
                    type="button"
                    class="mini-editorial-btn"
                    data-preserve-item="${escapeHtml(item)}"
                    ${alreadySaved ? 'disabled' : ''}
                  >
                    ${alreadySaved ? `${iconSvg('check', 14)}<span>อยู่ในคลังแล้ว</span>` : `${iconSvg('archive', 14)}<span>ผนึกลงคลัง</span>`}
                  </button>
                </div>
              `;
            })
            .join('')
        : `<p class="empty-note">ยังไม่มีสัมภาระติดมือในภพชาตินี้</p>`;

    const equippedHtml =
      equipped.length > 0
        ? equipped
            .map(
              (relic) => `
                <div class="relic-card is-equipped">
                  <div class="relic-card-top">
                    <span class="relic-name">${escapeHtml(relic.name)}</span>
                    <span class="relic-origin">${escapeHtml(relic.originWorldName)}</span>
                  </div>
                  <p class="relic-desc">${escapeHtml(relic.description)}</p>
                </div>
              `
            )
            .join('')
        : `<p class="empty-note">ไม่ได้พกสมบัติต่างภพติดตัวมาในภพนี้</p>`;

    const archiveHtml =
      vaultRelics.length > 0
        ? vaultRelics
            .map(
              (relic) => `
                <div class="relic-card">
                  <div class="relic-card-top">
                    <span class="relic-name">${escapeHtml(relic.name)}</span>
                    <button
                      type="button"
                      class="icon-btn-subtle"
                      data-remove-relic="${escapeHtml(relic.id)}"
                      aria-label="ลบ ${escapeHtml(relic.name)} ออกจากคลัง"
                      title="นำออกจากคลังวิญญาณ"
                    >
                      ${iconSvg('trash', 15)}
                    </button>
                  </div>
                  <div class="relic-origin-line">แหล่งกำเนิด: ${escapeHtml(relic.originWorldName)}</div>
                  <p class="relic-desc">${escapeHtml(relic.description)}</p>
                </div>
              `
            )
            .join('')
        : `<p class="empty-note">คลังวิญญาณว่างเปล่า ผนึกสิ่งของสำคัญจากภพปัจจุบันเพื่อนำไปหลอกใช้ในโลกหน้าได้</p>`;

    this.drawerBodyEl.innerHTML = `
      <div class="drawer-section">
        <h3 class="drawer-section-title">สัมภาระในภพปัจจุบัน</h3>
        <div class="drawer-stack">${inventoryHtml}</div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">สมบัติต่างภพที่พกติดตัว (${equipped.length}/${MAX_EQUIP_RELICS})</h3>
        <div class="drawer-stack">${equippedHtml}</div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">คลังวิญญาณข้ามภพทั้งหมด (${vaultRelics.length})</h3>
        <p class="drawer-helper">สิ่งของที่ผนึกไว้ที่นี่จะคงอยู่ข้ามภพชาติ สามารถเลือกพกติดตัวได้สูงสุด 2 ชิ้นเมื่อข้ามโลกใหม่</p>
        <div class="drawer-stack">${archiveHtml}</div>
      </div>
    `;

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('[data-preserve-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.preserveItem || '';
        if (!name) return;
        this.vault = addRelicToVault(this.vault, {
          name,
          originWorld: this.session.worldId,
          originWorldName: this.session.protagonist.worldName,
          description: `วัตถุที่เก็บรักษาไว้จาก${this.session.protagonist.worldName} เพื่อใช้พลิกเกมในภพหน้า`,
        });
        saveSoulVault(this.vault);
        this.showToast(`ผนึก "${name}" ลงคลังวิญญาณแล้ว`, 'sage');
        this.renderVaultDrawer();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('[data-remove-relic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.removeRelic || '';
        if (!id) return;
        this.vault = removeRelicFromVault(this.vault, id);
        this.draftSelectedRelicIds = this.draftSelectedRelicIds.filter((rid) => rid !== id);
        saveSoulVault(this.vault);
        this.renderVaultDrawer();
      });
    });
  }

  private renderMemoryDrawer(): void {
    const memoryLines = this.session.memorySummary
      .split('\n')
      .map((line) => line.replace(/^[-•]\s*/, '').trim())
      .filter(Boolean);

    const memoryHtml =
      memoryLines.length > 0
        ? `<ul class="memory-list">${memoryLines
            .map((line) => `<li>${escapeHtml(line)}</li>`)
            .join('')}</ul>`
        : `<p class="empty-note">ยังไม่มีบันทึกเหตุการณ์ในภพปัจจุบัน</p>`;

    const pastLivesHtml =
      this.vault.pastLives.length > 0
        ? this.vault.pastLives
            .map(
              (life) => `
                <article class="past-life-card">
                  <div class="past-life-meta">
                    <span>ภพที่ ${life.lifeNumber} · ${escapeHtml(life.worldName)}</span>
                    <span>${life.chaptersRead} บท</span>
                  </div>
                  <h4 class="past-life-title">${escapeHtml(life.endingTitle)}</h4>
                  <p class="past-life-summary">${escapeHtml(life.summary.slice(0, 260))}</p>
                </article>
              `
            )
            .join('')
        : `<p class="empty-note">ยังไม่มีประวัติภพชาติก่อนหน้า เมื่อเจ้าข้ามสู่โลกใหม่ บันทึกภพนี้จะถูกจารึกไว้ที่นี่</p>`;

    this.drawerBodyEl.innerHTML = `
      <div class="drawer-section">
        <h3 class="drawer-section-title">ความทรงจำของโลกปัจจุบัน</h3>
        <p class="drawer-helper">ระบบจะย่อเหตุการณ์สำคัญเหล่านี้ส่งให้ AI ทุกตอนเพื่อให้เนื้อเรื่องต่อเนื่องโดยไม่หลุดบริบท</p>
        <div class="memory-card">
          <div class="memory-card-head">
            <span>${escapeHtml(this.session.protagonist.name)} · ${escapeHtml(this.session.protagonist.worldName)}</span>
            <span>${this.session.chapters.length} บท</span>
          </div>
          ${memoryHtml}
        </div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">พงศาวดารภพชาติที่ผ่านมา (${this.vault.totalLives})</h3>
        <div class="drawer-stack">${pastLivesHtml}</div>
      </div>
    `;
  }

  private renderReincarnateDrawer(): void {
    const validSelected = this.draftSelectedRelicIds.filter((id) =>
      this.vault.relics.some((r) => r.id === id)
    );
    this.draftSelectedRelicIds = validSelected.slice(0, MAX_EQUIP_RELICS);

    const worldsHtml = WORLD_LIST.map((world) => {
      const selected = world.id === this.draftWorldId;
      return `
        <button
          type="button"
          class="world-option-card ${selected ? 'is-selected' : ''}"
          data-select-world="${world.id}"
        >
          <div class="world-option-icon">${iconSvg(world.iconName, 19)}</div>
          <div class="world-option-text">
            <div class="world-option-name">${escapeHtml(world.name)}</div>
            <div class="world-option-sub">${escapeHtml(world.subtitle)}</div>
          </div>
        </button>
      `;
    }).join('');

    const relicsHtml =
      this.vault.relics.length > 0
        ? this.vault.relics
            .map((relic) => {
              const checked = this.draftSelectedRelicIds.includes(relic.id);
              const atLimit =
                !checked && this.draftSelectedRelicIds.length >= MAX_EQUIP_RELICS;
              return `
                <button
                  type="button"
                  class="relic-pick-btn ${checked ? 'is-selected' : ''}"
                  data-toggle-relic="${escapeHtml(relic.id)}"
                  ${atLimit ? 'disabled' : ''}
                >
                  <span class="relic-pick-check">${checked ? iconSvg('check', 14) : ''}</span>
                  <span class="relic-pick-info">
                    <span class="relic-pick-name">${escapeHtml(relic.name)}</span>
                    <span class="relic-pick-origin">${escapeHtml(relic.originWorldName)}</span>
                  </span>
                </button>
              `;
            })
            .join('')
        : `<p class="empty-note">ยังไม่มีสมบัติในคลังวิญญาณ</p>`;

    this.drawerBodyEl.innerHTML = `
      <div class="drawer-section">
        <label class="field-label" for="input-protagonist-name">นามตัวเอกในภพใหม่</label>
        <input
          type="text"
          id="input-protagonist-name"
          class="editorial-input"
          value="${escapeHtml(this.draftProtagonistName)}"
          maxlength="36"
          placeholder="เซินอวี้"
        />
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">เลือกพิภพปลายทาง</h3>
        <div class="drawer-stack">${worldsHtml}</div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">เลือกสมบัติข้ามภพติดตัว (${this.draftSelectedRelicIds.length}/${MAX_EQUIP_RELICS})</h3>
        <p class="drawer-helper">สมบัติที่พกข้ามโลกจะถูกสอดแทรกเข้าไปในเนื้อเรื่องเพื่อให้เจ้าใช้งัดข้อและหลอกข่มขวัญเจ้าถิ่นได้</p>
        <div class="drawer-stack">${relicsHtml}</div>
      </div>

      <div class="drawer-footer-cta">
        <button type="button" id="btn-confirm-reincarnate" class="editorial-btn primary full-width">
          ${iconSvg('compass', 17)}
          <span>เริ่มต้นภพชาติใหม่</span>
        </button>
      </div>
    `;

    const nameInput = this.drawerBodyEl.querySelector('#input-protagonist-name') as HTMLInputElement;
    nameInput?.addEventListener('input', () => {
      this.draftProtagonistName = nameInput.value;
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('[data-select-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftWorldId = btn.dataset.selectWorld as WorldId;
        this.renderReincarnateDrawer();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('[data-toggle-relic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleRelic || '';
        if (!id) return;
        if (this.draftSelectedRelicIds.includes(id)) {
          this.draftSelectedRelicIds = this.draftSelectedRelicIds.filter((r) => r !== id);
        } else if (this.draftSelectedRelicIds.length < MAX_EQUIP_RELICS) {
          this.draftSelectedRelicIds = [...this.draftSelectedRelicIds, id];
        }
        this.renderReincarnateDrawer();
      });
    });

    this.drawerBodyEl
      .querySelector('#btn-confirm-reincarnate')
      ?.addEventListener('click', () => {
        void this.startNewWorld(
          this.draftWorldId,
          this.draftProtagonistName,
          this.draftSelectedRelicIds
        );
      });
  }

  private renderSettingsDrawer(): void {
    const healthClass =
      this.healthStatusOk === true
        ? 'is-ok'
        : this.healthStatusOk === false
          ? 'is-err'
          : '';

    const hasWorkerUrl = Boolean(normalizeWorkerUrl(this.settings.workerUrl));
    const offlineDemoEffective = !hasWorkerUrl || this.settings.preferOfflineDemo;

    this.drawerBodyEl.innerHTML = `
      <div class="drawer-section">
        <label class="field-label" for="input-worker-url">Cloudflare Worker URL</label>
        <input
          type="url"
          id="input-worker-url"
          class="editorial-input"
          value="${escapeHtml(this.settings.workerUrl)}"
          placeholder="https://multiverse-living-novel.yourname.workers.dev"
        />
        <div class="settings-btn-row">
          <button type="button" id="btn-save-worker" class="editorial-btn primary">
            ${iconSvg('check', 16)}
            <span>บันทึก URL</span>
          </button>
          <button type="button" id="btn-test-worker" class="editorial-btn">
            ${iconSvg('refresh', 16)}
            <span>ทดสอบการเชื่อมต่อ</span>
          </button>
        </div>
        ${
          this.healthStatusText
            ? `<div class="health-status ${healthClass}">${escapeHtml(this.healthStatusText)}</div>`
            : ''
        }
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">ตัวเลือกการทำงาน</h3>
        <label class="toggle-row">
          <span class="toggle-copy">
            <span class="toggle-title">สร้างภาพประกอบอัตโนมัติ (Flux)</span>
            <span class="toggle-desc">ปิดไว้ได้หากต้องการประหยัดโควตา 10,000 Cloudflare Neurons ต่อวัน</span>
          </span>
          <input
            type="checkbox"
            id="toggle-auto-illustrate"
            class="editorial-switch"
            ${this.settings.autoIllustrate ? 'checked' : ''}
          />
        </label>

        <label class="toggle-row">
          <span class="toggle-copy">
            <span class="toggle-title">โหมดทดลองอ่าน (Offline Demo)</span>
            <span class="toggle-desc">${
              hasWorkerUrl
                ? 'อ่านตัวอย่างนิยายต่อเนื่องและภาพหมึกบรรยากาศโดยไม่เรียก Worker'
                : 'เปิดใช้งานอัตโนมัติจนกว่าจะกรอกและบันทึก Cloudflare Worker URL ด้านบน'
            }</span>
          </span>
          <input
            type="checkbox"
            id="toggle-offline-demo"
            class="editorial-switch"
            ${offlineDemoEffective ? 'checked' : ''}
            ${hasWorkerUrl ? '' : 'disabled'}
          />
        </label>
      </div>

      <div class="drawer-section">
        <div class="code-section-head">
          <h3 class="drawer-section-title">โค้ด Cloudflare Worker (worker/index.js)</h3>
          <button type="button" id="btn-copy-worker-code" class="mini-editorial-btn">
            ${this.workerCopied ? `${iconSvg('check', 14)}<span>คัดลอกแล้ว</span>` : `${iconSvg('copy', 14)}<span>คัดลอกโค้ด</span>`}
          </button>
        </div>
        <ol class="deploy-steps">
          <li>เปิด Cloudflare Dashboard บน iPad Safari แล้วสร้าง Worker ใหม่</li>
          <li>กด "คัดลอกโค้ด" ด้านบนแล้ววางทับลงในไฟล์ <code>worker.js</code></li>
          <li>ไปที่ Settings &rarr; Bindings &rarr; Add Workers AI Binding ตั้งชื่อตัวแปรว่า <code>AI</code> แล้วกด Deploy</li>
        </ol>
        <pre class="worker-code-box" id="worker-code-box"><code>${escapeHtml(workerSourceCode)}</code></pre>
      </div>
    `;

    const urlInput = this.drawerBodyEl.querySelector('#input-worker-url') as HTMLInputElement;
    const autoToggle = this.drawerBodyEl.querySelector('#toggle-auto-illustrate') as HTMLInputElement;
    const demoToggle = this.drawerBodyEl.querySelector('#toggle-offline-demo') as HTMLInputElement;

    this.drawerBodyEl.querySelector('#btn-save-worker')?.addEventListener('click', () => {
      const normalized = normalizeWorkerUrl(urlInput.value);
      this.settings.workerUrl = normalized;
      if (normalized) {
        this.settings.preferOfflineDemo = false;
      }
      saveSettings(this.settings);
      this.syncModeBadge();
      this.syncDock();
      this.showToast(
        normalized
          ? 'บันทึก Cloudflare Worker URL แล้ว พร้อมเริ่มสร้างนิยายสด'
          : 'ล้าง Worker URL แล้ว สลับเป็นโหมดทดลองอ่าน',
        'sage'
      );
      this.renderSettingsDrawer();
    });

    this.drawerBodyEl.querySelector('#btn-test-worker')?.addEventListener('click', async () => {
      const candidate = normalizeWorkerUrl(urlInput.value);
      this.healthStatusText = 'กำลังตรวจสอบปลายทาง /health ...';
      this.healthStatusOk = null;
      this.renderSettingsDrawer();

      const res = await checkWorkerHealth(candidate);
      if (res.ok) {
        this.settings.workerUrl = candidate;
        this.settings.preferOfflineDemo = false;
        saveSettings(this.settings);
        this.syncModeBadge();
        this.syncDock();
        this.healthStatusOk = true;
        this.healthStatusText =
          res.hasAiBinding === false
            ? 'เชื่อมต่อสำเร็จ แต่ยังไม่พบ Workers AI Binding ชื่อ AI'
            : `เชื่อมต่อสำเร็จ (${res.service || 'multiverse-living-novel'})`;
      } else {
        this.healthStatusOk = false;
        this.healthStatusText = res.error || 'ไม่สามารถเชื่อมต่อ Worker ได้';
      }
      this.renderSettingsDrawer();
    });

    autoToggle?.addEventListener('change', () => {
      this.settings.autoIllustrate = autoToggle.checked;
      saveSettings(this.settings);
      this.showToast(
        autoToggle.checked
          ? 'เปิดการสร้างภาพฉากอัตโนมัติด้วย Flux'
          : 'ปิดการสร้างภาพอัตโนมัติเพื่อประหยัด Neurons',
        'gold'
      );
    });

    demoToggle?.addEventListener('change', () => {
      this.settings.preferOfflineDemo = demoToggle.checked;
      saveSettings(this.settings);
      this.syncModeBadge();
      this.syncDock();
    });

    this.drawerBodyEl
      .querySelector('#btn-copy-worker-code')
      ?.addEventListener('click', async () => {
        const copied = await this.copyToClipboard(workerSourceCode);
        if (copied) {
          this.workerCopied = true;
          this.renderSettingsDrawer();
          this.showToast('คัดลอกโค้ด worker/index.js เรียบร้อยแล้ว', 'sage');
          window.setTimeout(() => {
            this.workerCopied = false;
            if (this.activeDrawer === 'settings') {
              this.renderSettingsDrawer();
            }
          }, 2200);
        } else {
          this.showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาแตะค้างที่กล่องโค้ดเพื่อคัดลอก', 'rust');
        }
      });
  }

  private async copyToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below for iPad Safari non-secure contexts
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }

  private showToast(message: string, tone: 'gold' | 'rust' | 'sage' = 'gold'): void {
    this.noticeText = message;
    this.noticeTone = tone;
    this.toastEl.textContent = this.noticeText;
    this.toastEl.className = `editorial-toast is-${this.noticeTone} is-visible`;
    this.toastEl.hidden = false;

    if (this.noticeTimer) {
      window.clearTimeout(this.noticeTimer);
    }
    this.noticeTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
      window.setTimeout(() => {
        this.toastEl.hidden = true;
      }, 240);
    }, 3400);
  }
}
