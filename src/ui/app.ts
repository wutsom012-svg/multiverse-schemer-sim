import { sfx } from '../audio/sfx';
import {
  RARITY_META,
  RELIC_BY_ID,
  rollTalents,
  SCHEMER_ACTIONS,
  STAT_META,
  WORLD_LIST,
  WORLDS,
} from '../data/worlds';
import {
  advanceYear,
  buildPastLifeSummary,
  canPerformSchemerAction,
  createNewLife,
  getChoiceSuccessChance,
  getForeignRelics,
  getRankName,
  performSchemerAction,
  resolveEventChoice,
  triggerGoldenEscape,
} from '../engine/simulator';
import {
  addRelicsToVault,
  getVaultRelicObjects,
  loadSoulVault,
  MAX_EQUIP_PER_RUN,
  MAX_KEEP_PER_RUN,
  MAX_VAULT_SLOTS,
  recordPastLife,
  removeRelicFromVault,
  saveSoulVault,
} from '../engine/vault';
import { WorldMapRenderer } from '../render/worldMap';
import type {
  GameState,
  SchemerActionId,
  SimSpeed,
  SoulVaultState,
  StatKey,
  Talent,
  WorldId,
} from '../types/game';

type ScreenView = 'setup' | 'play';
type ActiveModal = 'none' | 'vault' | 'archive' | 'ending';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class MultiverseSchemerApp {
  private root: HTMLElement;
  private vault: SoulVaultState;
  private view: ScreenView = 'setup';
  private activeModal: ActiveModal = 'none';

  // Setup state
  private chosenWorldId: WorldId = 'xianxia';
  private rolledTalents: Talent[] = [];
  private selectedTalentIds: string[] = [];
  private selectedEquipIds: string[] = [];

  // Runtime state
  private gameState: GameState | null = null;
  private speed: SimSpeed = 0;
  private autoTimer: number | null = null;
  private endingKeepIds: string[] = [];
  private endingSaved = false;

  // Map & toast
  private canvasEl: HTMLCanvasElement | null = null;
  private mapRenderer: WorldMapRenderer | null = null;
  private toastMessage = '';
  private toastTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.vault = loadSoulVault();
    this.rolledTalents = rollTalents(10);
    this.autoSelectEquipForWorld(this.chosenWorldId);
    this.applyWorldTheme(this.chosenWorldId);
    this.render();
  }

  private autoSelectEquipForWorld(worldId: WorldId): void {
    const foreign = this.vault.relics.filter((id) => RELIC_BY_ID[id]?.worldId !== worldId);
    const local = this.vault.relics.filter((id) => RELIC_BY_ID[id]?.worldId === worldId);
    this.selectedEquipIds = [...foreign, ...local].slice(0, MAX_EQUIP_PER_RUN);
  }

  private applyWorldTheme(worldId: WorldId): void {
    const theme = WORLDS[worldId].theme;
    const style = document.documentElement.style;
    style.setProperty('--accent', theme.accent);
    style.setProperty('--accent-soft', theme.accentSoft);
    style.setProperty('--secondary', theme.secondary);
    style.setProperty('--bg-deep', theme.bgDeep);
    style.setProperty('--bg-surface', theme.bgSurface);
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.renderToastOnly();
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = '';
      this.renderToastOnly();
    }, 3200);
  }

  private renderToastOnly(): void {
    const existing = document.getElementById('schemer-toast');
    if (existing) existing.remove();
    if (!this.toastMessage) return;
    const el = document.createElement('div');
    el.id = 'schemer-toast';
    el.className = 'toast-banner';
    el.textContent = this.toastMessage;
    document.body.appendChild(el);
  }

  private stopAutoLoop(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private setSpeed(nextSpeed: SimSpeed): void {
    this.speed = nextSpeed;
    this.stopAutoLoop();
    if (nextSpeed > 0) {
      const intervalMs = nextSpeed === 3 ? 620 : 1550;
      this.autoTimer = window.setInterval(() => {
        if (
          this.view !== 'play' ||
          this.activeModal !== 'none' ||
          !this.gameState ||
          this.gameState.isEnded ||
          this.gameState.pendingEvent
        ) {
          return;
        }
        this.handleNextYear(true);
      }, intervalMs);
    }
    this.render();
  }

  private handleRollTalents(): void {
    sfx.playGachaRoll();
    this.rolledTalents = rollTalents(10);
    this.selectedTalentIds = [];
    if (this.rolledTalents.some((t) => t.rarity === 'gold')) {
      sfx.playGoldTalent();
      this.showToast('✨ ออกพรสวรรค์ระดับสีทอง! รีบคว้าไว้ก่อนใคร');
    }
    this.render();
  }

  private handleQuickPickTalents(): void {
    sfx.playClick();
    this.selectedTalentIds = this.rolledTalents.slice(0, 3).map((t) => t.id);
    this.render();
  }

  private handleStartLife(): void {
    if (this.selectedTalentIds.length !== 3) {
      this.showToast('กรุณาเลือกพรสวรรค์ให้ครบ 3 อย่างก่อนข้ามภพ');
      return;
    }
    const chosenTalents = this.rolledTalents.filter((t) => this.selectedTalentIds.includes(t.id));
    sfx.playRankUp();

    this.gameState = createNewLife({
      worldId: this.chosenWorldId,
      selectedTalents: chosenTalents,
      equippedRelicIds: this.selectedEquipIds,
    });
    this.view = 'play';
    this.activeModal = 'none';
    this.endingKeepIds = [];
    this.endingSaved = false;
    this.speed = 0;
    this.stopAutoLoop();
    this.applyWorldTheme(this.chosenWorldId);

    // Trigger Year 1 event immediately for instant engagement
    this.gameState = advanceYear(this.gameState);
    this.render();
  }

  private handleNextYear(fromAuto = false): void {
    if (!this.gameState || this.gameState.isEnded) return;
    if (this.gameState.pendingEvent) {
      if (!fromAuto) {
        this.showToast('ตัดสินใจเลือกแผนการในเหตุการณ์ปัจจุบันก่อนข้ามปี');
      }
      return;
    }

    const prevRank = this.gameState.rank;
    this.gameState = advanceYear(this.gameState);

    if (this.gameState.rank > prevRank) {
      sfx.playRankUp();
      this.showToast(
        `⚡ เลื่อนสู่ระดับ ${this.gameState.rank}: ${getRankName(this.gameState.worldId, this.gameState.rank)}`
      );
    } else if (this.gameState.pendingEvent?.worldId === 'crossworld') {
      sfx.playCrossWorld();
      this.showToast('🌀 เหตุการณ์ข้ามมิติ! ได้เวลางัดสมบัติโลกเก่ามาหลอกเจ้าถิ่น');
    } else if (!fromAuto) {
      sfx.playClick();
    }

    this.checkIfEnded();
    this.render();
  }

  private handleResolveChoice(choiceId: string): void {
    if (!this.gameState || !this.gameState.pendingEvent) return;
    const prevRank = this.gameState.rank;
    const wasCrossWorld = this.gameState.pendingEvent.worldId === 'crossworld';
    const res = resolveEventChoice(this.gameState, choiceId);
    this.gameState = res.state;

    if (res.grantedRelic) {
      sfx.playLoot();
      this.showToast(`💎 กวาดสมบัติใหม่: ${res.grantedRelic.name}`);
    } else if (this.gameState.rank > prevRank) {
      sfx.playRankUp();
      this.showToast(
        `⚡ ทะลวงระดับ ${this.gameState.rank}: ${getRankName(this.gameState.worldId, this.gameState.rank)}`
      );
    } else if (wasCrossWorld && res.succeeded) {
      sfx.playCrossWorld();
    } else if (res.succeeded) {
      sfx.playScheme();
    } else {
      sfx.playWarning();
    }

    this.checkIfEnded();
    this.render();
  }

  private handleSchemerAction(actionId: SchemerActionId): void {
    if (!this.gameState) return;
    const check = canPerformSchemerAction(this.gameState, actionId);
    if (!check.ok) {
      sfx.playWarning();
      this.showToast(check.reason ?? 'ยังไม่สามารถใช้แผนนี้ได้');
      return;
    }

    const res = performSchemerAction(this.gameState, actionId);
    this.gameState = res.state;

    if (res.grantedRelic) {
      sfx.playLoot();
      this.showToast(`💎 ฉกสมบัติสำเร็จ: ${res.grantedRelic.name}`);
    } else if (actionId === 'flex_foreign_relic') {
      sfx.playCrossWorld();
      this.showToast('🌀 งัดสมบัติต่างโลกหลอกเจ้าถิ่นสำเร็จ!');
    } else {
      sfx.playScheme();
      this.showToast(`🦊 ${res.title} — สำเร็จ!`);
    }

    this.checkIfEnded();
    this.render();
  }

  private handleGoldenEscape(): void {
    if (!this.gameState || this.gameState.isEnded) return;
    this.gameState = triggerGoldenEscape(this.gameState);
    this.checkIfEnded();
    this.render();
  }

  private checkIfEnded(): void {
    if (this.gameState && this.gameState.isEnded && this.activeModal !== 'ending') {
      this.stopAutoLoop();
      this.speed = 0;
      sfx.playEnding();
      // Auto-preselect up to 2 highest-rarity relics newly acquired this life
      const rarityOrder = { gold: 0, purple: 1, blue: 2, white: 3 };
      const sorted = [...this.gameState.acquiredRelicIds].sort((a, b) => {
        const ra = RELIC_BY_ID[a]?.rarity ?? 'white';
        const rb = RELIC_BY_ID[b]?.rarity ?? 'white';
        return rarityOrder[ra] - rarityOrder[rb];
      });
      this.endingKeepIds = sorted.slice(0, MAX_KEEP_PER_RUN);
      this.activeModal = 'ending';
    }
  }

  private handleCommitEndingAndReincarnate(): void {
    if (!this.gameState) return;
    if (!this.endingSaved) {
      const kept = this.endingKeepIds.slice(0, MAX_KEEP_PER_RUN);
      this.vault = addRelicsToVault(this.vault, kept);
      this.vault = recordPastLife(this.vault, buildPastLifeSummary(this.gameState, kept));
      saveSoulVault(this.vault);
      this.endingSaved = true;
    }

    // Suggest next world cleanly so player can immediately experience Cross-World carry-over!
    const ids: WorldId[] = ['xianxia', 'magic', 'modern', 'apocalypse'];
    const curIdx = ids.indexOf(this.gameState.worldId);
    const nextWorldId = ids[(curIdx + 1) % ids.length];

    this.chosenWorldId = nextWorldId;
    this.rolledTalents = rollTalents(10);
    this.selectedTalentIds = [];
    this.autoSelectEquipForWorld(nextWorldId);
    this.gameState = null;
    this.view = 'setup';
    this.activeModal = 'none';
    this.applyWorldTheme(nextWorldId);
    sfx.playGachaRoll();
    this.showToast(`🌌 บันทึกคลังวิญญาณแล้ว! พร้อมข้ามสู่${WORLDS[nextWorldId].name}`);
    this.render();
  }

  private renderTopbar(): string {
    const worldBadge =
      this.view === 'play' && this.gameState
        ? `<span class="pill pill-accent">${escapeHtml(WORLDS[this.gameState.worldId].name)} • ปีที่ ${this.gameState.year}</span>`
        : '';

    const returnBtn =
      this.view === 'play'
        ? `<button class="btn btn-sm" data-action="back-setup">🌀 เปลี่ยนโลก</button>`
        : '';

    return `
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark">🦊</div>
          <div>
            <h1 class="brand-title">ข้ามภพยอดคนเจ้าเล่ห์</h1>
            <div class="brand-sub">Multiverse Schemer Simulator • สุ่มพรสวรรค์กวาดสมบัติข้ามโลก</div>
          </div>
        </div>
        <div class="topbar-actions">
          ${worldBadge}
          <button class="btn btn-sm" data-action="open-vault">
            🎒 คลังวิญญาณ (${this.vault.relics.length}/${MAX_VAULT_SLOTS})
          </button>
          <button class="btn btn-sm" data-action="open-archive">
            📜 บันทึกชาติก่อน (${this.vault.totalLives})
          </button>
          <button class="btn btn-sm" data-action="toggle-mute" aria-label="เปิดหรือปิดเสียง">
            ${sfx.isMuted() ? '🔇 ปิดเสียง' : '🔊 เสียง'}
          </button>
          ${returnBtn}
        </div>
      </header>
    `;
  }

  private renderSetupScreen(): string {
    const selectedWorld = WORLDS[this.chosenWorldId];
    const vaultRelics = getVaultRelicObjects(this.vault);

    const worldsHtml = WORLD_LIST.map((w) => {
      const isSelected = w.id === this.chosenWorldId;
      return `
        <button
          class="world-card ${isSelected ? 'selected' : ''}"
          style="--card-accent: ${w.theme.accent}"
          data-select-world="${w.id}"
        >
          <div class="world-card-head">
            <span class="world-card-name">${escapeHtml(w.name)}</span>
            ${isSelected ? '<span class="pill pill-accent">เลือกอยู่</span>' : ''}
          </div>
          <div class="world-card-sub">${escapeHtml(w.subtitle)}</div>
          <div class="world-card-desc">${escapeHtml(w.tagline)}</div>
          <div class="world-card-meta">
            7 ระดับ: ${escapeHtml(w.ranks[0])} → ${escapeHtml(w.ranks[6])}
          </div>
        </button>
      `;
    }).join('');

    const talentsHtml = this.rolledTalents
      .map((t) => {
        const meta = RARITY_META[t.rarity];
        const isSelected = this.selectedTalentIds.includes(t.id);
        return `
          <button
            class="talent-card rarity-${t.rarity} ${isSelected ? 'selected' : ''}"
            style="--rarity-color: ${meta.color}; --rarity-bg: ${meta.bg}"
            data-toggle-talent="${t.id}"
          >
            <div class="talent-top">
              <span class="talent-name">${t.icon} ${escapeHtml(t.name)}</span>
              <span class="rarity-tag">${meta.label}</span>
            </div>
            <div class="talent-desc">${escapeHtml(t.description)}</div>
          </button>
        `;
      })
      .join('');

    const vaultEquipHtml =
      vaultRelics.length === 0
        ? `<div class="empty-note">คลังวิญญาณยังว่างเปล่า — กวาดสมบัติในภพแรกให้ได้แล้วเลือกเก็บเข้าคลังวิญญาณ (สูงสุด 2 ชิ้นต่อภพ) เพื่อพกไปปั่นหัวเจ้าถิ่นในโลกถัดไป!</div>`
        : `<div class="vault-equip-grid">
            ${vaultRelics
              .map((r) => {
                const isEquipped = this.selectedEquipIds.includes(r.id);
                const isForeign = r.worldId !== this.chosenWorldId;
                const rMeta = RARITY_META[r.rarity];
                return `
                  <button
                    class="relic-card ${isEquipped ? 'selected' : ''}"
                    data-toggle-equip="${r.id}"
                  >
                    <div class="relic-card-top">
                      <span class="relic-name">${r.icon} ${escapeHtml(r.name)}</span>
                      <span class="rarity-tag" style="--rarity-color:${rMeta.color}; --rarity-bg:${rMeta.bg}">${rMeta.label}</span>
                    </div>
                    <div class="chip-list">
                      <span class="pill">${escapeHtml(WORLDS[r.worldId].name)}</span>
                      ${isForeign ? '<span class="pill pill-foreign">🌀 สมบัติต่างโลก (ใช้หลอกได้!)</span>' : ''}
                      ${isEquipped ? '<span class="pill pill-accent">✓ พกติดตัว</span>' : ''}
                    </div>
                    <div class="relic-desc">${escapeHtml(r.description)}</div>
                    <div class="relic-bluff">💡 ${escapeHtml(r.bluffHint)}</div>
                  </button>
                `;
              })
              .join('')}
          </div>`;

    const canStart = this.selectedTalentIds.length === 3;

    return `
      <main class="setup-stack">
        <section class="glass-card setup-hero">
          <div>
            <h2>ไม่มีน้ำตา ไม่มีดราม่า — มีแต่สมอง ลิ้นทอง และกำไรสูงสุด</h2>
            <p>
              สุ่มพรสวรรค์ 10 เลือก 3 พกสมบัติข้ามภพจากคลังวิญญาณ ปั่นหัว 5 ขั้วอำนาจให้ตีกันเอง
              แล้วชุบมือเปิบกวาดของวิเศษหนีไปหลอกใช้ในโลกต่อไป
            </p>
          </div>
          <span class="pill pill-accent">ภพที่ ${this.vault.totalLives + 1}</span>
        </section>

        <section class="glass-card">
          <div class="section-header">
            <h3 class="section-title">1. เลือกโลกเป้าหมาย (4 โลก 4 ธีม)</h3>
            <span class="pill">${escapeHtml(selectedWorld.currencyName)} • ${escapeHtml(selectedWorld.powerUnit)}</span>
          </div>
          <div class="worlds-grid">${worldsHtml}</div>
        </section>

        <section class="glass-card">
          <div class="section-header">
            <h3 class="section-title">
              2. สุ่มพรสวรรค์ประจำภพ
              <span class="pill ${canStart ? 'pill-accent' : ''}">เลือกแล้ว ${this.selectedTalentIds.length}/3</span>
            </h3>
            <div class="topbar-actions">
              <button class="btn btn-sm" data-action="quick-pick">⚡ เลือก 3 อันดีสุด</button>
              <button class="btn btn-sm btn-accent" data-action="roll-talents">🎲 สุ่มใหม่ 10 พรสวรรค์</button>
            </div>
          </div>
          <div class="talents-grid">${talentsHtml}</div>
        </section>

        <section class="glass-card">
          <div class="section-header">
            <h3 class="section-title">
              3. พกสมบัติจากคลังวิญญาณข้ามภพ
              <span class="pill">พกติดตัว ${this.selectedEquipIds.length}/${MAX_EQUIP_PER_RUN}</span>
            </h3>
            <span class="brand-sub">พกสมบัติจากต่างโลกเพื่อปลดล็อกเหตุการณ์ต้มตุ๋นข้ามมิติ!</span>
          </div>
          ${vaultEquipHtml}
        </section>

        <section class="glass-card setup-footer">
          <div>
            <strong>เป้าหมาย:</strong> ${escapeHtml(selectedWorld.name)}
            <span class="brand-sub">
              • พรสวรรค์ ${this.selectedTalentIds.length}/3 • สมบัติพกพา ${this.selectedEquipIds.length}/${MAX_EQUIP_PER_RUN}
            </span>
          </div>
          <button
            class="btn btn-primary"
            data-action="start-life"
            ${canStart ? '' : 'disabled'}
          >
            🚀 เริ่มต้นข้ามภพสู่${escapeHtml(selectedWorld.name)}
          </button>
        </section>
      </main>
    `;
  }

  private renderPlayScreen(): string {
    const state = this.gameState;
    if (!state) return '';
    const world = WORLDS[state.worldId];
    const rankName = getRankName(state.worldId, state.rank);
    const foreignRelics = getForeignRelics(state);

    const statsHtml = (Object.keys(STAT_META) as StatKey[])
      .map((key) => {
        const meta = STAT_META[key];
        return `
          <div class="stat-tile" style="--stat-color: ${meta.color}">
            <div class="stat-tile-icon">${meta.icon}</div>
            <div class="stat-tile-val">${state.stats[key]}</div>
            <div class="stat-tile-label">${meta.short}</div>
          </div>
        `;
      })
      .join('');

    const heatColor = state.heat >= 75 ? '#f43f5e' : state.heat >= 45 ? '#f59e0b' : '#38bdf8';

    const equippedChips =
      state.equippedRelicIds.length === 0
        ? `<span class="brand-sub">ไม่ได้พกสมบัติจากคลังวิญญาณ</span>`
        : state.equippedRelicIds
            .map((id) => {
              const r = RELIC_BY_ID[id];
              if (!r) return '';
              const isForeign = r.worldId !== state.worldId;
              return `<span class="chip ${isForeign ? 'pill-foreign' : ''}">${r.icon} ${escapeHtml(r.name)}${isForeign ? ' (ต่างโลก)' : ''}</span>`;
            })
            .join('');

    const acquiredChips =
      state.acquiredRelicIds.length === 0
        ? `<span class="brand-sub">ยังไม่ได้กวาดสมบัติประจำโลกนี้ (ลองแฝงเข้าคลังสมบัติหรือลุยเหตุการณ์!)</span>`
        : state.acquiredRelicIds
            .map((id) => {
              const r = RELIC_BY_ID[id];
              if (!r) return '';
              return `<span class="chip pill-accent">${r.icon} ${escapeHtml(r.name)}</span>`;
            })
            .join('');

    const talentChips = state.selectedTalents
      .map((t) => `<span class="chip">${t.icon} ${escapeHtml(t.name)}</span>`)
      .join('');

    // Event card or idle prompt
    let eventBlock = '';
    if (state.pendingEvent) {
      const ev = state.pendingEvent;
      const isCross = ev.worldId === 'crossworld';
      const faction = ev.factionId
        ? world.factions.find((f) => f.id === ev.factionId)
        : undefined;

      const choicesHtml = ev.choices
        .map((c) => {
          const chance = getChoiceSuccessChance(state, c);
          const checkText = c.checkStat
            ? `${STAT_META[c.checkStat].icon} ${STAT_META[c.checkStat].short} • โอกาส ${chance}%`
            : '✓ สำเร็จแน่นอน 100%';
          return `
            <button class="choice-btn" data-choose="${c.id}">
              <div class="choice-top">
                <span class="choice-tag">${escapeHtml(c.tacticTag)}</span>
                <span class="choice-chance">${checkText}</span>
              </div>
              <div class="choice-label">${escapeHtml(c.label)}</div>
            </button>
          `;
        })
        .join('');

      eventBlock = `
        <section class="glass-card event-card ${isCross ? 'crossworld-event' : ''}">
          <div class="chip-list">
            ${
              isCross
                ? '<span class="pill pill-foreign">🌀 เหตุการณ์ข้ามมิติ — ต้มตุ๋นด้วยสมบัติโลกเก่า</span>'
                : `<span class="pill pill-accent">⚡ เหตุการณ์ปีที่ ${state.year}</span>`
            }
            ${faction ? `<span class="pill">${faction.icon} ${escapeHtml(faction.name)}</span>` : ''}
          </div>
          <h2 class="event-title">${escapeHtml(ev.title)}</h2>
          <p class="event-narrative">${escapeHtml(ev.narrative)}</p>
          <div class="choices-list">${choicesHtml}</div>
        </section>
      `;
    } else if (!state.isEnded) {
      eventBlock = `
        <section class="glass-card idle-prompt">
          <div>พร้อมเดินหมากต่อ! เลือกใช้ <strong>แผนเจ้าเล่ห์</strong> ด้านล่าง หรือกด <strong>⏭️ ปีถัดไป</strong> / เปิดความเร็ว <strong>1x / 3x</strong></div>
        </section>
      `;
    }

    // Schemer Action Deck
    const actionsHtml = SCHEMER_ACTIONS.map((act) => {
      const check = canPerformSchemerAction(state, act.id);
      const cd = state.actionCooldowns[act.id];
      const statusText = !check.ok
        ? check.reason ?? 'ไม่พร้อม'
        : cd > 0
          ? `คูลดาวน์ ${cd} ปี`
          : 'พร้อมใช้งาน';
      return `
        <button
          class="action-card"
          data-schemer-action="${act.id}"
          ${check.ok ? '' : 'disabled'}
        >
          <div class="action-card-head">
            <span>${act.icon} ${escapeHtml(act.name)}</span>
          </div>
          <div class="action-card-desc">${escapeHtml(act.description)}</div>
          <div class="action-status">${escapeHtml(statusText)}</div>
        </button>
      `;
    }).join('');

    // Timeline
    const timelineHtml = state.timeline
      .map(
        (item) => `
          <article class="timeline-item kind-${item.kind}">
            <div class="timeline-meta">
              <span>ปีที่ ${item.year} (อายุ ${item.age})</span>
              <span>${escapeHtml(WORLDS[item.worldId].name)}</span>
            </div>
            <div class="timeline-title">${escapeHtml(item.title)}</div>
            <div class="timeline-detail">${escapeHtml(item.detail)}</div>
            ${item.statSummary ? `<div class="timeline-stats">${escapeHtml(item.statSummary)}</div>` : ''}
          </article>
        `
      )
      .join('');

    const canGoldenEscape = !state.isEnded && (state.year >= 5 || state.acquiredRelicIds.length >= 1);

    return `
      <main class="play-layout">
        <div class="col-stack">
          <section class="glass-card">
            <div class="status-top">
              <div class="rank-display">
                <span class="rank-label">ระดับพลังประจำโลก (${state.rank}/7)</span>
                <span class="rank-name">${escapeHtml(rankName)}</span>
              </div>
              <div class="chip-list">
                <span class="pill">⏳ ปีที่ ${state.year} • อายุ ${state.age}/${state.maxAge}</span>
                ${
                  foreignRelics.length > 0
                    ? `<span class="pill pill-foreign">🌀 ต้มตุ๋นข้ามโลก: ${state.crossWorldScams}</span>`
                    : ''
                }
              </div>
            </div>

            <div class="meters-row">
              <div class="meter-box">
                <div class="meter-head">
                  <span>🔥 ค่าหมายหัว / สงสัย</span>
                  <strong style="color:${heatColor}">${state.heat}%</strong>
                </div>
                <div class="meter-bar">
                  <div class="meter-fill" style="width:${state.heat}%; background:${heatColor}"></div>
                </div>
              </div>
              <div class="meter-box">
                <div class="meter-head">
                  <span>🕶️ แผนทางหนีทีไล่</span>
                  <strong style="color:#34d399">${state.escapePrep}%</strong>
                </div>
                <div class="meter-bar">
                  <div class="meter-fill" style="width:${state.escapePrep}%; background:#34d399"></div>
                </div>
              </div>
            </div>

            <div class="stats-grid">${statsHtml}</div>
          </section>

          <section class="glass-card map-card">
            <div id="world-map-slot"></div>
          </section>

          <section class="glass-card">
            <div class="section-header">
              <h3 class="section-title">🎒 สมบัติ & พรสวรรค์ประจำภพ</h3>
              <span class="pill">กวาดได้ ${state.acquiredRelicIds.length}/6 ชิ้น</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px;">
              <div>
                <div class="rank-label" style="margin-bottom:5px;">สมบัติจากคลังวิญญาณที่พกมา:</div>
                <div class="chip-list">${equippedChips}</div>
              </div>
              <div>
                <div class="rank-label" style="margin-bottom:5px;">สมบัติที่กวาดได้ในภพนี้ (เลือกเก็บเข้าคลังได้ 2 ชิ้น):</div>
                <div class="chip-list">${acquiredChips}</div>
              </div>
              <div>
                <div class="rank-label" style="margin-bottom:5px;">พรสวรรค์ติดตัว:</div>
                <div class="chip-list">${talentChips}</div>
              </div>
            </div>
          </section>
        </div>

        <div class="col-stack">
          <section class="glass-card controls-bar">
            <div class="speed-group">
              <button
                class="btn btn-sm ${this.speed === 0 ? 'active-toggle' : ''}"
                data-speed="0"
              >⏸️ Pause</button>
              <button
                class="btn btn-sm ${this.speed === 1 ? 'active-toggle' : ''}"
                data-speed="1"
              >▶️ 1x</button>
              <button
                class="btn btn-sm ${this.speed === 3 ? 'active-toggle' : ''}"
                data-speed="3"
              >⏩ 3x</button>
              <button
                class="btn btn-sm btn-primary"
                data-action="next-year"
                ${state.pendingEvent || state.isEnded ? 'disabled' : ''}
              >⏭️ ปีถัดไป</button>
            </div>
            <button
              class="btn btn-sm btn-accent"
              data-action="golden-escape"
              ${canGoldenEscape ? '' : 'disabled'}
              title="ปิดฉากภพนี้ทันทีเพื่อหอบสมบัติที่กวาดได้เข้าคลังวิญญาณไปโลกอื่น"
            >🚪 ชิ่งหนีหอบสมบัติ</button>
          </section>

          ${eventBlock}

          <section class="glass-card">
            <div class="section-header">
              <h3 class="section-title">🃏 ชุดแผนเจ้าเล่ห์ (Schemer Action Deck)</h3>
              <span class="pill">${state.actionUsedThisYear ? 'ใช้แผนปีนี้แล้ว' : 'ใช้ได้ 1 แผน/ปี'}</span>
            </div>
            <div class="actions-grid">${actionsHtml}</div>
          </section>

          <section class="glass-card">
            <div class="section-header">
              <h3 class="section-title">📜 บันทึกกลยุทธ์และวีรกรรม</h3>
              <span class="pill">${state.timeline.length} เหตุการณ์</span>
            </div>
            <div class="timeline-list">${timelineHtml}</div>
          </section>
        </div>
      </main>
    `;
  }

  private renderModal(): string {
    if (this.activeModal === 'none') return '';

    if (this.activeModal === 'vault') {
      const relics = getVaultRelicObjects(this.vault);
      const body =
        relics.length === 0
          ? `<div class="empty-note">ยังไม่มีสมบัติในคลังวิญญาณ — ลุยภพแรกเพื่อกวาดสมบัติแล้วนำกลับมาเก็บที่นี่!</div>`
          : `<div class="vault-equip-grid">
              ${relics
                .map((r) => {
                  const meta = RARITY_META[r.rarity];
                  return `
                    <div class="relic-card">
                      <div class="relic-card-top">
                        <span class="relic-name">${r.icon} ${escapeHtml(r.name)}</span>
                        <span class="rarity-tag" style="--rarity-color:${meta.color}; --rarity-bg:${meta.bg}">${meta.label}</span>
                      </div>
                      <div class="chip-list">
                        <span class="pill">${escapeHtml(WORLDS[r.worldId].name)}</span>
                      </div>
                      <div class="relic-desc">${escapeHtml(r.description)}</div>
                      <div class="relic-bluff">💡 ${escapeHtml(r.bluffHint)}</div>
                      <button class="btn btn-sm btn-danger" style="margin-top:6px;" data-remove-vault="${r.id}">
                        🗑️ ลบออกจากคลัง
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>`;

      return `
        <div class="modal-backdrop" data-close-modal="backdrop">
          <div class="modal-panel">
            <div class="modal-head">
              <h2 class="modal-title">🎒 คลังวิญญาณ (${relics.length}/${MAX_VAULT_SLOTS} ช่อง)</h2>
              <button class="btn btn-sm" data-close-modal="btn">✕ ปิด</button>
            </div>
            <p class="brand-sub" style="margin-top:0; margin-bottom:14px;">
              สมบัติที่เก็บไว้ในคลังวิญญาณจะติดตามเจ้าข้ามทุกภพ พกติดตัวได้สูงสุด 2 ชิ้นต่อภพเพื่อเอาไปหลอกเจ้าถิ่นในโลกอื่น!
            </p>
            ${body}
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'archive') {
      const body =
        this.vault.pastLives.length === 0
          ? `<div class="empty-note">ยังไม่มีบันทึกชาติก่อน — จบภพแรกของคุณเพื่อจารึกประวัติศาสตร์ยอดคนเจ้าเล่ห์</div>`
          : `<div class="archive-list">
              ${this.vault.pastLives
                .map((life) => {
                  const keptNames = life.relicsKept
                    .map((id) => RELIC_BY_ID[id]?.name)
                    .filter(Boolean)
                    .join(', ');
                  return `
                    <div class="archive-row">
                      <div class="section-header" style="margin-bottom:6px;">
                        <strong>ชาติที่ ${life.lifeNumber}: ${escapeHtml(life.worldName)} — ${escapeHtml(life.endingTitle)}</strong>
                        <span class="pill pill-accent">${escapeHtml(life.finalRankName)} (${life.yearsLived} ปี)</span>
                      </div>
                      <div class="brand-sub">
                        🧠 ${life.finalStats.wit} • 🗣️ ${life.finalStats.rhetoric} • ⚡ ${life.finalStats.power} • 💰 ${life.finalStats.wealth} • 🎲 ${life.finalStats.luck} • 🌀 ต้มตุ๋นข้ามโลก ${life.crossWorldScams} ครั้ง
                      </div>
                      <div class="brand-sub" style="margin-top:4px;">
                        สมบัติที่เก็บเข้าคลัง: ${keptNames ? escapeHtml(keptNames) : 'ไม่มี'}
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`;

      return `
        <div class="modal-backdrop" data-close-modal="backdrop">
          <div class="modal-panel">
            <div class="modal-head">
              <h2 class="modal-title">📜 บันทึกชาติก่อน (${this.vault.totalLives} ภพ)</h2>
              <button class="btn btn-sm" data-close-modal="btn">✕ ปิด</button>
            </div>
            ${body}
          </div>
        </div>
      `;
    }

    if (this.activeModal === 'ending' && this.gameState) {
      const s = this.gameState;
      const world = WORLDS[s.worldId];
      const acquiredRelics = s.acquiredRelicIds
        .map((id) => RELIC_BY_ID[id])
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      const relicPicker =
        acquiredRelics.length === 0
          ? `<div class="empty-note">ภพนี้ยังไม่ได้กวาดสมบัติชิ้นใหม่เข้ากระเป๋า — ลองใช้แผน "ปลอมตัวแฝงเข้าคลังสมบัติ" ในภพหน้า!</div>`
          : `<div class="vault-equip-grid">
              ${acquiredRelics
                .map((r) => {
                  const isKept = this.endingKeepIds.includes(r.id);
                  const meta = RARITY_META[r.rarity];
                  return `
                    <button class="relic-card ${isKept ? 'selected' : ''}" data-toggle-keep="${r.id}">
                      <div class="relic-card-top">
                        <span class="relic-name">${r.icon} ${escapeHtml(r.name)}</span>
                        <span class="rarity-tag" style="--rarity-color:${meta.color}; --rarity-bg:${meta.bg}">${meta.label}</span>
                      </div>
                      <div class="relic-desc">${escapeHtml(r.description)}</div>
                      <div class="relic-bluff">💡 ${escapeHtml(r.bluffHint)}</div>
                      <div style="margin-top:4px;">
                        <span class="pill ${isKept ? 'pill-accent' : ''}">${isKept ? '✓ เก็บเข้าคลังวิญญาณ' : '+ คลิกเพื่อเลือกเก็บ'}</span>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>`;

      return `
        <div class="modal-backdrop">
          <div class="modal-panel">
            <div class="modal-head">
              <h2 class="modal-title">🌌 ปิดฉากภพ: ${escapeHtml(s.endingTitle)}</h2>
              <span class="pill pill-accent">${escapeHtml(world.name)} • ${s.year} ปี</span>
            </div>
            <p class="event-narrative">${escapeHtml(s.endingSummary)}</p>

            <div class="stats-grid" style="margin-bottom:16px;">
              ${(Object.keys(STAT_META) as StatKey[])
                .map(
                  (k) => `
                  <div class="stat-tile" style="--stat-color:${STAT_META[k].color}">
                    <div class="stat-tile-icon">${STAT_META[k].icon}</div>
                    <div class="stat-tile-val">${s.stats[k]}</div>
                    <div class="stat-tile-label">${STAT_META[k].short}</div>
                  </div>
                `
                )
                .join('')}
            </div>

            <div class="section-header">
              <h3 class="section-title">🎒 เลือกเก็บสมบัติเข้าคลังวิญญาณ (${this.endingKeepIds.length}/${MAX_KEEP_PER_RUN} ชิ้น)</h3>
              <span class="brand-sub">คลังปัจจุบัน: ${this.vault.relics.length}/${MAX_VAULT_SLOTS} ช่อง</span>
            </div>
            ${relicPicker}

            <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-primary" data-action="commit-reincarnate">
                💾 เก็บสมบัติ & เปิดประตูข้ามภพใหม่
              </button>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  private render(): void {
    // Destroy canvas renderer only when leaving play screen
    if (this.view !== 'play' && this.mapRenderer) {
      this.mapRenderer.destroy();
      this.mapRenderer = null;
      this.canvasEl = null;
    }

    this.root.innerHTML = `
      <div class="app-shell">
        ${this.renderTopbar()}
        ${this.view === 'setup' ? this.renderSetupScreen() : this.renderPlayScreen()}
      </div>
      ${this.renderModal()}
    `;

    this.bindEvents();

    // Mount or reuse persistent 2D Canvas map when in play screen
    if (this.view === 'play') {
      const slot = document.getElementById('world-map-slot');
      if (slot) {
        if (!this.canvasEl) {
          this.canvasEl = document.createElement('canvas');
          this.canvasEl.id = 'world-map-canvas';
          this.canvasEl.className = 'world-canvas';
        }
        slot.appendChild(this.canvasEl);
        if (!this.mapRenderer) {
          this.mapRenderer = new WorldMapRenderer(this.canvasEl);
          this.mapRenderer.start();
        }
        this.mapRenderer.updateState(this.gameState);
      }
    }
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLElement>('[data-select-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const worldId = btn.dataset.selectWorld as WorldId;
        if (worldId && WORLDS[worldId]) {
          sfx.playClick();
          this.chosenWorldId = worldId;
          this.autoSelectEquipForWorld(worldId);
          this.applyWorldTheme(worldId);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-toggle-talent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleTalent!;
        if (this.selectedTalentIds.includes(id)) {
          sfx.playClick();
          this.selectedTalentIds = this.selectedTalentIds.filter((x) => x !== id);
        } else {
          if (this.selectedTalentIds.length >= 3) {
            this.showToast('เลือกพรสวรรค์ได้สูงสุด 3 อย่าง (คลิกอันเดิมเพื่อยกเลิก)');
            return;
          }
          const t = this.rolledTalents.find((x) => x.id === id);
          if (t?.rarity === 'gold') sfx.playGoldTalent();
          else sfx.playClick();
          this.selectedTalentIds = [...this.selectedTalentIds, id];
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-toggle-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleEquip!;
        sfx.playClick();
        if (this.selectedEquipIds.includes(id)) {
          this.selectedEquipIds = this.selectedEquipIds.filter((x) => x !== id);
        } else {
          if (this.selectedEquipIds.length >= MAX_EQUIP_PER_RUN) {
            this.showToast(`พกสมบัติข้ามภพได้สูงสุด ${MAX_EQUIP_PER_RUN} ชิ้น`);
            return;
          }
          this.selectedEquipIds = [...this.selectedEquipIds, id];
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-toggle-keep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleKeep!;
        sfx.playClick();
        if (this.endingKeepIds.includes(id)) {
          this.endingKeepIds = this.endingKeepIds.filter((x) => x !== id);
        } else {
          if (this.endingKeepIds.length >= MAX_KEEP_PER_RUN) {
            this.showToast(`เลือกเก็บเข้าคลังวิญญาณได้สูงสุด ${MAX_KEEP_PER_RUN} ชิ้นต่อภพ`);
            return;
          }
          this.endingKeepIds = [...this.endingKeepIds, id];
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-remove-vault]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.removeVault!;
        sfx.playClick();
        this.vault = removeRelicFromVault(this.vault, id);
        saveSoulVault(this.vault);
        this.selectedEquipIds = this.selectedEquipIds.filter((x) => x !== id);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-choose]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choiceId = btn.dataset.choose!;
        this.handleResolveChoice(choiceId);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-schemer-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actionId = btn.dataset.schemerAction as SchemerActionId;
        this.handleSchemerAction(actionId);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        const sp = Number(btn.dataset.speed) as SimSpeed;
        this.setSpeed(sp);
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.dataset.closeModal === 'backdrop' && e.target !== el) return;
        sfx.playClick();
        this.activeModal = 'none';
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        switch (action) {
          case 'roll-talents':
            this.handleRollTalents();
            break;
          case 'quick-pick':
            this.handleQuickPickTalents();
            break;
          case 'start-life':
            this.handleStartLife();
            break;
          case 'next-year':
            this.handleNextYear(false);
            break;
          case 'golden-escape':
            this.handleGoldenEscape();
            break;
          case 'commit-reincarnate':
            this.handleCommitEndingAndReincarnate();
            break;
          case 'open-vault':
            sfx.playClick();
            this.activeModal = 'vault';
            this.render();
            break;
          case 'open-archive':
            sfx.playClick();
            this.activeModal = 'archive';
            this.render();
            break;
          case 'toggle-mute':
            sfx.toggleMute();
            this.render();
            break;
          case 'back-setup':
            sfx.playClick();
            this.stopAutoLoop();
            this.speed = 0;
            this.view = 'setup';
            this.activeModal = 'none';
            this.autoSelectEquipForWorld(this.chosenWorldId);
            this.applyWorldTheme(this.chosenWorldId);
            this.render();
            break;
        }
      });
    });
  }
}
