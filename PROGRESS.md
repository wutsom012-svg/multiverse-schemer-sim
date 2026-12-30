# ข้ามภพยอดคนเจ้าเล่ห์ — Living Novel (Execution Progress)

- [x] Phase 1: Remove old AI-slop UI/event clutter; install `lucide`; set up clean Editorial Light Novel CSS tokens & `vite.config.ts` (`base: './'`) + `.github/workflows/deploy.yml`.
- [x] Phase 2: Build `worker/index.js` + `worker/wrangler.toml` (Cloudflare Workers AI `/api/turn`, `/api/image`, `/health`, CORS, JSON recovery, graceful 429 handling).
- [x] Phase 3: Build frontend client & state engine (`src/engine/storyClient.ts`, `src/engine/vault.ts`, `src/engine/demoMode.ts`) with Vitest unit tests (`src/engine/storyClient.test.ts` testing JSON recovery, memory compaction, Soul Vault persistence, and 429 fallback).
- [x] Phase 4: Build the full Editorial Light Novel UI (`src/ui/reader.ts`, `src/style.css`) with 16:9 Illustration Stage, continuous book column, free-text action input + 3 tactical choices, slide-over Soul Vault / Memory / Reincarnation / CF Setup drawers.
- [x] Phase 5: Hostile Self-QC & Live Verification (`npm run build`, `npx vitest run`, DOM & CSS anti-slop audit, desktop & iPad portrait verification, commit & push to `origin main`).
