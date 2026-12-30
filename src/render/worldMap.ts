import { WORLDS } from '../data/worlds';
import type { Faction, GameState, MapPulse, WorldId } from '../types/game';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface ActiveFx {
  pulse: MapPulse;
  startTime: number;
  duration: number;
}

export class WorldMapRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private state: GameState | null = null;
  private previewWorldId: WorldId = 'xianxia';
  private rafId: number | null = null;
  private particles: Particle[] = [];
  private playerX = 0.5;
  private playerY = 0.5;
  private activeFx: ActiveFx | null = null;
  private lastPulseId = '';
  private hoveredFactionId: string | null = null;
  private width = 640;
  private height = 340;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.initParticles();
    this.setupResize();
    this.setupPointer();
  }

  private initParticles(): void {
    this.particles = [];
    for (let i = 0; i < 36; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.00045,
        vy: -0.00025 - Math.random() * 0.0005,
        size: 1.2 + Math.random() * 2.6,
        alpha: 0.2 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private setupResize(): void {
    const updateSize = () => {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
        this.canvas.width = Math.floor(w * dpr);
        this.canvas.height = Math.floor(h * dpr);
      }
      this.width = w;
      this.height = h;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(updateSize);
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', updateSize);
    }
  }

  private setupPointer(): void {
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const my = (e.clientY - rect.top) / Math.max(1, rect.height);
      const worldId = this.state?.worldId ?? this.previewWorldId;
      const factions = WORLDS[worldId].factions;
      let found: string | null = null;
      for (const f of factions) {
        const dx = (f.x - mx) * this.width;
        const dy = (f.y - my) * this.height;
        if (Math.hypot(dx, dy) < 34) {
          found = f.id;
          break;
        }
      }
      this.hoveredFactionId = found;
      this.canvas.style.cursor = found ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredFactionId = null;
      this.canvas.style.cursor = 'default';
    });
  }

  public setPreviewWorld(worldId: WorldId): void {
    this.previewWorldId = worldId;
    if (!this.state) {
      const first = WORLDS[worldId].factions[0];
      this.playerX = first.x;
      this.playerY = first.y;
    }
  }

  public updateState(state: GameState | null): void {
    const prevWorld = this.state?.worldId;
    this.state = state;
    if (state) {
      if (prevWorld !== state.worldId) {
        const f = this.getFactionById(state.worldId, state.activeFactionId);
        if (f) {
          this.playerX = f.x;
          this.playerY = f.y;
        }
      }
      if (state.lastPulse && state.lastPulse.id !== this.lastPulseId) {
        this.lastPulseId = state.lastPulse.id;
        this.activeFx = {
          pulse: state.lastPulse,
          startTime: performance.now(),
          duration: 1850,
        };
      }
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    const loop = (now: number) => {
      this.render(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
  }

  private getFactionById(worldId: WorldId, id?: string): Faction | undefined {
    if (!id) return undefined;
    return WORLDS[worldId].factions.find((f) => f.id === id);
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const worldId = this.state?.worldId ?? this.previewWorldId;
    const world = WORLDS[worldId];
    const t = now * 0.001;

    // 1. Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, world.theme.canvasBgTop);
    bg.addColorStop(1, world.theme.canvasBgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. World-specific atmospheric layer
    if (worldId === 'xianxia') {
      this.drawXianxiaBackdrop(ctx, w, h, t);
    } else if (worldId === 'magic') {
      this.drawMagicBackdrop(ctx, w, h, t);
    } else if (worldId === 'modern') {
      this.drawModernBackdrop(ctx, w, h, t);
    } else {
      this.drawApocalypseBackdrop(ctx, w, h, t);
    }

    // 3. Ambient particles
    this.drawParticles(ctx, w, h, t, worldId);

    // 4. Connection lines between factions
    this.drawConnections(ctx, w, h, world.factions, worldId, t);

    // 5. Active FX pulse (clash/loot/bluff/escape/rankup)
    if (this.activeFx) {
      const elapsed = now - this.activeFx.startTime;
      if (elapsed >= this.activeFx.duration) {
        this.activeFx = null;
      } else {
        this.drawPulseFx(ctx, w, h, worldId, this.activeFx.pulse, elapsed / this.activeFx.duration);
      }
    }

    // 6. Faction nodes
    for (const faction of world.factions) {
      const rep = this.state?.factionRep[faction.id] ?? 0;
      const isActive = this.state?.activeFactionId === faction.id;
      const isHovered = this.hoveredFactionId === faction.id;
      this.drawFactionNode(ctx, w, h, faction, rep, isActive, isHovered, t);
    }

    // 7. Protagonist Schemer pawn
    if (this.state) {
      const target = this.getFactionById(worldId, this.state.activeFactionId) ?? world.factions[0];
      this.playerX += (target.x - this.playerX) * 0.08;
      this.playerY += (target.y - this.playerY) * 0.08;
      this.drawPlayerToken(ctx, w, h, world.theme.accent, t);
    }

    // 8. Corner legend / hover tooltip
    this.drawHudOverlay(ctx, w, h, worldId);
  }

  private drawXianxiaBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Ink-wash mountains
    ctx.save();
    const layers = [
      { base: 0.72, amp: 0.16, freq: 2.1, color: 'rgba(13, 31, 27, 0.72)', phase: 0.4 },
      { base: 0.84, amp: 0.12, freq: 3.2, color: 'rgba(22, 42, 36, 0.58)', phase: 1.8 },
    ];
    for (const layer of layers) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) {
        const nx = x / w;
        const y =
          h * layer.base -
          Math.sin(nx * Math.PI * layer.freq + layer.phase) * h * layer.amp -
          Math.cos(nx * Math.PI * 5.2 + layer.phase) * h * 0.04;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();
    }

    // Soft jade spirit vein waves
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 14) {
        const y = h * (0.28 + i * 0.24) + Math.sin(x * 0.012 + t * 0.7 + i * 1.4) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Faint golden seal ring in center
    ctx.translate(w * 0.5, h * 0.48);
    ctx.rotate(t * 0.06);
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawMagicBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    ctx.save();
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.39;

    // Arcane glow
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, r * 1.4);
    glow.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
    glow.addColorStop(1, 'rgba(15, 10, 35, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Rotating arcane geometry
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.12);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.2)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Hexagram runes
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
    for (let offset = 0; offset < 2; offset++) {
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const ang = (i * 2 * Math.PI) / 3 + (offset * Math.PI) / 3;
        const px = Math.cos(ang) * r * 0.96;
        const py = Math.sin(ang) * r * 0.96;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawModernBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    ctx.save();
    // Tactical neon city grid
    const step = 34;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Moving amber scan bar
    const scanY = ((t * 42) % (h + 60)) - 30;
    const scanGrad = ctx.createLinearGradient(0, scanY - 20, 0, scanY + 20);
    scanGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    scanGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
    scanGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = scanGrad;
    ctx.fillRect(0, scanY - 20, w, 40);

    // Subtle dungeon gate rings
    const gx = w * 0.5;
    const gy = h * 0.46;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 56 + Math.sin(t * 2) * 4, 24 + Math.cos(t * 2) * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawApocalypseBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    ctx.save();
    const cx = w * 0.5;
    const cy = h * 0.48;
    const maxR = Math.hypot(w, h) * 0.45;

    // Radar rings
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.11)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR / 4) * i, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sweeping radar cone
    const sweepAngle = t * 0.9;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, sweepAngle, sweepAngle + 0.45);
    ctx.closePath();
    const cone = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
    cone.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
    cone.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = cone;
    ctx.fill();

    // Subtle crimson hazard tint at corners
    const hazard = ctx.createRadialGradient(w * 0.82, h * 0.78, 8, w * 0.82, h * 0.78, w * 0.35);
    hazard.addColorStop(0, 'rgba(244, 63, 94, 0.16)');
    hazard.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = hazard;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    worldId: WorldId
  ): void {
    const colorMap: Record<WorldId, string> = {
      xianxia: '250, 204, 21',
      magic: '196, 181, 253',
      modern: '56, 189, 248',
      apocalypse: '251, 113, 133',
    };
    const rgb = colorMap[worldId];

    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -0.05) {
        p.y = 1.05;
        p.x = Math.random();
      }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;

      const twinkle = 0.55 + 0.45 * Math.sin(t * 2.4 + p.phase);
      ctx.fillStyle = `rgba(${rgb}, ${(p.alpha * twinkle).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawConnections(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    factions: Faction[],
    worldId: WorldId,
    t: number
  ): void {
    const theme = WORLDS[worldId].theme;
    ctx.save();
    ctx.strokeStyle = theme.canvasGrid;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -t * 10;

    // Connect outer nodes to center hub (index 3 or closest to center) and neighbors
    for (let i = 0; i < factions.length; i++) {
      for (let j = i + 1; j < factions.length; j++) {
        const a = factions[i];
        const b = factions[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 0.62) {
          ctx.beginPath();
          ctx.moveTo(a.x * w, a.y * h);
          ctx.lineTo(b.x * w, b.y * h);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawPulseFx(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    worldId: WorldId,
    pulse: MapPulse,
    progress: number
  ): void {
    const to = this.getFactionById(worldId, pulse.toFactionId);
    if (!to) return;
    const tx = to.x * w;
    const ty = to.y * h;
    const alpha = Math.max(0, 1 - progress);

    const colorByType: Record<MapPulse['type'], string> = {
      clash: `rgba(244, 63, 94, ${alpha})`,
      loot: `rgba(250, 204, 21, ${alpha})`,
      bluff: `rgba(192, 132, 252, ${alpha})`,
      escape: `rgba(45, 212, 191, ${alpha})`,
      move: `rgba(56, 189, 248, ${alpha})`,
      rankup: `rgba(251, 191, 36, ${alpha})`,
    };

    ctx.save();
    // Expanding ripple
    ctx.strokeStyle = colorByType[pulse.type];
    ctx.lineWidth = pulse.type === 'rankup' ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 20 + progress * 58, 0, Math.PI * 2);
    ctx.stroke();

    // If clash/move has a source faction, draw dynamic arc
    if (pulse.fromFactionId) {
      const from = this.getFactionById(worldId, pulse.fromFactionId);
      if (from && from.id !== to.id) {
        const fx = from.x * w;
        const fy = from.y * h;
        const mx = (fx + tx) / 2;
        const my = (fy + ty) / 2 - 26;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();
      }
    }

    // Floating event tag above target node
    ctx.font = '600 12px "Noto Sans Thai", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillText(pulse.label, tx, ty - 34 - progress * 14);
    ctx.restore();
  }

  private drawFactionNode(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    faction: Faction,
    rep: number,
    isActive: boolean,
    isHovered: boolean,
    t: number
  ): void {
    const x = faction.x * w;
    const y = faction.y * h;
    const radius = isActive ? 22 : isHovered ? 20 : 18;

    ctx.save();
    // Active outer glow
    if (isActive || isHovered) {
      const pulse = 1 + Math.sin(t * 4) * 0.08;
      ctx.beginPath();
      ctx.arc(x, y, (radius + 9) * pulse, 0, Math.PI * 2);
      ctx.fillStyle = `${faction.color}30`;
      ctx.fill();
    }

    // Node body
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 16, 28, 0.88)';
    ctx.fill();
    ctx.lineWidth = isActive ? 2.6 : 1.8;
    ctx.strokeStyle = isActive ? '#ffffff' : faction.color;
    ctx.stroke();

    // Rep arc indicator
    if (rep !== 0) {
      const repRatio = Math.min(1, Math.abs(rep) / 50);
      ctx.beginPath();
      ctx.arc(x, y, radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * repRatio);
      ctx.strokeStyle = rep > 0 ? '#34d399' : '#f43f5e';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Icon
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(faction.icon, x, y + 1);

    // Label pill
    ctx.font = '600 11.5px "Noto Sans Thai", sans-serif';
    const label = faction.shortName;
    const textW = ctx.measureText(label).width;
    const pillW = textW + 14;
    const pillH = 20;
    const py = y + radius + 8;

    ctx.fillStyle = 'rgba(9, 13, 24, 0.84)';
    ctx.beginPath();
    ctx.roundRect(x - pillW / 2, py, pillW, pillH, 10);
    ctx.fill();
    ctx.strokeStyle = isActive ? faction.color : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, py + pillH / 2 + 0.5);
    ctx.restore();
  }

  private drawPlayerToken(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accent: string,
    t: number
  ): void {
    const px = this.playerX * w + 24;
    const py = this.playerY * h - 18 + Math.sin(t * 3.5) * 3;

    ctx.save();
    // Orbit glow
    const grad = ctx.createRadialGradient(px, py, 2, px, py, 16);
    grad.addColorStop(0, accent);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();

    // Token badge
    ctx.beginPath();
    ctx.arc(px, py, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🦊', px, py + 0.5);
    ctx.restore();
  }

  private drawHudOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    worldId: WorldId
  ): void {
    const world = WORLDS[worldId];
    ctx.save();

    // Top-left world tag
    ctx.fillStyle = 'rgba(9, 13, 24, 0.72)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 176, 26, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '600 11.5px "Noto Sans Thai", sans-serif';
    ctx.fillStyle = world.theme.badgeText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🗺️ แผนที่: ${world.name}`, 18, 23.5);

    // Bottom tooltip when hovering a faction
    if (this.hoveredFactionId) {
      const f = this.getFactionById(worldId, this.hoveredFactionId);
      if (f) {
        const rep = this.state?.factionRep[f.id] ?? 0;
        const repText = rep > 0 ? `+${rep}` : `${rep}`;
        const info = `${f.icon} ${f.name} (สัมพันธ์ ${repText}) — ${f.archetype}`;
        ctx.font = '500 11px "Noto Sans Thai", sans-serif';
        const tw = Math.min(w - 24, ctx.measureText(info).width + 20);
        ctx.fillStyle = 'rgba(9, 13, 24, 0.9)';
        ctx.beginPath();
        ctx.roundRect(12, h - 34, tw, 24, 8);
        ctx.fill();
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(info, 22, h - 21.5, w - 40);
      }
    }
    ctx.restore();
  }
}
