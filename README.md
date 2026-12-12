# Daily Brew — Slow-Steeped Coffee, Tactile Canvas & Cost-Tuned AI

> **“A little coffee. A little chaos. A lot of happiness.”**  
> An interactive D2C cold brew coffee storefront, a `6.3×`-cheaper **Brew Buddy** AI assistant, an edge-authenticated **Order Desk**, and a live **AI Telemetry** stream — engineered on **Node.js**, **Cloudflare Workers + Durable Objects**, **MongoDB Atlas**, and **Groq**.

**Developed by [Jeet Patel](https://www.linkedin.com/in/jeetpatel1908/)** · [GitHub (@jeet2005)](https://github.com/jeet2005) · [LinkedIn](https://www.linkedin.com/in/jeetpatel1908/) · [Repository](https://github.com/jeet2005/Daily-Brew) · Support: `support@dailybrew.com`

---

## Live Experiences & Links

| Surface | Live URL | Purpose |
| --- | --- | --- |
| **Storefront** | [daily-brew.savaliyajeet19.workers.dev](https://daily-brew.savaliyajeet19.workers.dev/) | Roasted-bean intro, pure-bean teacup + saucer physics, minimalist menu + detail modal, cart & checkout |
| **Order Desk** | [/support](https://daily-brew.savaliyajeet19.workers.dev/support) | Internal support search (phone / order ID / AWB), open ticket queue, flags & editable reply drafts *(intentionally linked here rather than from the public storefront nav)* |
| **Live AI Logs** | [/ai-logs](https://daily-brew.savaliyajeet19.workers.dev/ai-logs) | Real-time `/api/brew-buddy` telemetry stream (route, language, KB IDs, tokens, latency & INR cost) |
| **Health Endpoint** | [/api/health](https://daily-brew.savaliyajeet19.workers.dev/api/health) | Live engine + MongoDB storage check (`{"ok":true,"storage":...,"ai":...}`) |
| **Logs JSON Feed** | [/api/ai-logs](https://daily-brew.savaliyajeet19.workers.dev/api/ai-logs) | Redacted live JSON log feed (Durable Object / MongoDB `ai_logs` / Node ring buffer) |

> **Demo credentials only (not full production auth):** For evaluating the RBAC-protected [/support](https://daily-brew.savaliyajeet19.workers.dev/support) Order Desk in demo/preview mode:
>
> | Role | Username | Password | Access Scope |
> | --- | --- | --- | --- |
> | **Support Agent** | `support` | `brew-desk-demo` | Search all orders (`1,000` synthetic rows) + triage open tickets |
> | **Admin** | `admin` | `brew-admin-demo` | Full support + admin access |
> | **Customer** | `customer` | `brew-sip-demo` | Own orders only (`9876500011`); triggers `403 Forbidden` on `/api/tickets` |
>
> These fallback demo accounts are disabled automatically when `DISABLE_DEMO_AUTH=true` or `NODE_ENV=production`. For production deployment, configure Cloudflare Worker secrets (`GROQ_API_KEY`, `MONGODB_URI`, `AUTH_SECRET`) and strong `SUPPORT_PASSWORD` / `ADMIN_PASSWORD`. Without `GROQ_API_KEY` set on the Worker runtime, `/api/brew-buddy` serves `Local KB fallback`.

---

## Run It Locally in Under 5 Minutes

**Requirements:** Node.js 20+ and npm. The storefront, CSV fallback, local Brew Buddy fallback, and automated test suite run out of the box with zero external keys.

```bash
npm ci
cp .env.example .env          # macOS / Linux (PowerShell: Copy-Item .env.example .env)
# Optional: set MONGODB_URI (Atlas or local Docker) and GROQ_API_KEY in .env
npm start
```

Then open:
- Storefront: [http://localhost:3000](http://localhost:3000)
- Support Order Desk: [http://localhost:3000/support](http://localhost:3000/support)
- Live AI Logs: [http://localhost:3000/ai-logs](http://localhost:3000/ai-logs)

<details>
<summary><strong>MongoDB Mode (Local Docker or Atlas) &amp; Cloudflare Worker Dev</strong></summary>

```powershell
# Local MongoDB option: MONGODB_URI=mongodb://127.0.0.1:27017/daily_brew
docker compose up -d mongo
npm run generate-orders   # Generates 1,000 synthetic orders (preserving 4 sample rows) & 40 tickets
npm run seed              # Seeds MongoDB collections + creates indexes
npm start
```

If MongoDB is unconfigured or unreachable, [server.js](server.js) automatically logs a fallback notice and serves identical lookups from [`data/orders.csv`](data/orders.csv) and [`data/tickets.csv`](data/tickets.csv). Set `TODAY=YYYY-MM-DD` in `.env` for deterministic delivery-age flags.

For local Cloudflare Worker preview (`npm run cf:dev`):
```bash
cp .dev.vars.example .dev.vars   # PowerShell: Copy-Item .dev.vars.example .dev.vars
npm run cf:dev
```
For production Cloudflare Secrets:
```powershell
npx wrangler secret put MONGODB_URI
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put AUTH_SECRET
```
Ensure MongoDB Atlas **Network Access** allows connections from Cloudflare Workers.

</details>

---

## 1. Interactive Coffee Experience (Part A)

Built around tactile 2D coffee artwork, physics sprites, and strict section JSON configs rather than heavy WebGL scenes:

- **1 JSON per Website Section:** Storefront content loads cleanly from [`data/hero.json`](data/hero.json), [`data/offers.json`](data/offers.json), [`data/products.json`](data/products.json), and [`data/story.json`](data/story.json) (mirrored under [`public/data/`](public/data/) for Cloudflare static assets).
- **Dedicated Opening Pour ([`intro-experience.js`](public/js/intro-experience.js)):** Full-viewport sea of procedurally shaded roasted coffee beans ([`bean-sprites.js`](public/js/bean-sprites.js)) parts to expose granular grounds tracing `daily brew`, before physics-driven spilling clears into the homepage.
- **Pure-Bean Teacup + Saucer Hero ([`home-cup.js`](public/js/home-cup.js)):** A spring-physics teacup and curved bean saucer composed purely of roasted beans (no background cup SVG). Clicking the cup or **Break Cup · Reveal Offer** scatters the beans across the full viewport ([`bean-particles.js`](public/js/bean-particles.js)) to unveil the hidden handwritten `BREW15` discount SVG, with **Bring Back Cup** to reassemble on demand.
- **Minimalist Menu → Full Detail Modal ([`interactive-menu.js`](public/js/interactive-menu.js)):** Mainpage cards highlight photography, pricing (`Daily Brew Classic Cold Brew` ₹540 / MRP ₹600 → ₹459 with `BREW15`; `Daily Brew Hazelnut Cold Brew` ₹570 / MRP ₹630 → ₹485 with `BREW15`), ratings, and quick actions; clicking any card opens the rich detail dialog containing **3 benefits**, **ingredients**, **how to serve**, **4 interactive FAQs**, and **verified reviews**.
- **Date-Windowed Promo Engine & Server Checkout ([`offers.js`](src/offers.js), [`checkout.js`](src/checkout.js)):** `startsAt` inclusive / `endsAt` exclusive windows (`/?now=2026-12-10T23:59:00%2B05:30` preview supported). Submitting checkout calls `POST /api/checkout`, recomputing totals strictly server-side from catalog JSON, enforcing active `BREW15` windows, blocking code reuse per customer (`409 Conflict`), and writing orders to MongoDB or runtime state.
- **Floating Brew Buddy Mascot ([`coffee-mascot.js`](public/js/coffee-mascot.js)):** Both the homepage floating bean launcher and popup character feature cursor-tracking eyes, blinking eyelids, live `/api/health` connection indicators, and bean-orbit interactions.

<details>
<summary><strong>Safe Live Storefront Rollout Strategy</strong></summary>

1. **Preview & dry-run:** Verify the Worker bundle locally via `npm run cf:check` (`wrangler deploy --dry-run`) and preview on a staging Worker (`wrangler deploy --env preview`) before shifting production routes.
2. **Automated release gate:** Require `npm test` (`23/23` unit/integration tests) and `npm run audit:e2e` (Chrome, Firefox & WebKit across `1440×900` & `375×812`) plus boundary checks (`/?now=<start>` and `/?now=<end>`) and server checkout verification (`valid`, `expired`, and `409` reused codes).
3. **Instant rollback:** Gate offers exclusively via [`offers.json`](data/offers.json) date boundaries so expiring a promotion requires a config edit (no code change), monitor `/api/health`, `4xx`/`5xx`, and `429` telemetry, and revert instantaneously via `wrangler rollback` if any regression occurs.

</details>

---

## 2. Brew Buddy AI & Honest Measurements (Part B)

Brew Buddy ([`src/brew-buddy.js`](src/brew-buddy.js)) answers customer questions across recipes, storage, caffeine, ingredients, offers, and store info without pasting the entire 20-entry knowledge base into every prompt:

- **Knowledge Base ([`kb/`](kb/) → [`src/knowledge.js`](src/knowledge.js)):** `20` YAML entries (`kb-001` through `kb-005` starter entries + `15` curated entries covering brewing, storage, caffeine, SKUs, shipping/returns, and `BREW15`), synchronized via [`scripts/sync-kb.js`](scripts/sync-kb.js).
- **How Cost & Quality Were Improved:**
  1. **BM25 Retrieval (`top 3`):** Indexes topic, answer text, and English/Hinglish aliases, selecting only the most relevant entries while always forcing `kb-003` (doctor referral) on pregnancy/heart/medication questions.
  2. **Deterministic Skip-LLM Handoffs (`6/15` eval queries):** Order tracking (`isOrderStatus`, `isStaleTracking`), bare greetings (`GREETING`), angry complaints, private roast-date lookups (`shouldAbstain`), and off-topic sports/politics queries respond in `< 1 ms` with `0` tokens and route customers to `support@dailybrew.com`.
  3. **Model Routing (`120b → 20b`):** Paired compact context with `openai/gpt-oss-20b` (`$0.17/M` input, `$0.085/M` cached input, `$0.36/M` output) instead of `openai/gpt-oss-120b` (`$0.33/M` input, `$0.71/M` output).
  4. **Friendly Website & General Coffee Chat (`conversational-llm`):** Outside strict policy/handoff guardrails, Brew Buddy greets warmly and answers general coffee or Daily Brew storefront questions (`WEBSITE_SNAPSHOT`) instead of overly refusing harmless small talk.

### Measurement Methodology & Transparency

- **Runners:** [`baseline.py`](baseline.py) is the Python starter baseline runner. All benchmark and ablation rows below come from the Node runners ([`eval/compare.js`](eval/compare.js) and [`eval/ablation.js`](eval/ablation.js)) calling `answerBaseline` and `answer` via [`src/groq.js`](src/groq.js) using provider-reported `prompt_tokens`, `completion_tokens`, and cached token counts.
- **Pricing & FX ([`config/pricing.json`](config/pricing.json)):** Checked `2026-12-11` against [Groq's model pricing page](https://console.groq.com/docs/models); USD/INR `92.735723` from [Upstox USD/INR](https://upstox.com/currency-converter/usd-to-inr/). Post-fix runs spent **$0.006759 USD** (`npm run compare`) and **$0.004874 USD / ₹0.4520 INR** (`npm run ablation`), well below the ₹200 cap.
- **Latency, Canned Reply & Held-Out Disclosure:** Because `6/15` eval questions skip the LLM (`0` tokens, `< 0.001s`), the table reports **both** the 15-question overall mean and the **9-question LLM-only mean**. Additionally, `2/15` (`health-safety`) call the LLM and return fixed `safetyReply` alongside `off-topic-refusal` (`3/15` fixed text in both Baseline and Mine), so **`7/15`** questions test end-to-end generative prose (`shouldAbstain`, `isStaleTracking`, and `ANGRY` patterns were tuned while inspecting the `15`-question set).
- **12-Question Unseen Live Audit ([`eval/heldout_scoring.csv`](eval/heldout_scoring.csv)):** Probing `12` unseen queries against the live Worker exposed edge cases on cold-brew counter storage (`"cool spot"`), pin-code coverage over-confirmation (`395007`), Hinglish storage language drift, Hinglish angry complaints missing the order-number prompt, and unverified dietary/refund promises (`"vegan"`, taste refunds). Those guardrails and Hinglish patterns are now hardened in [`src/brew-buddy.js`](src/brew-buddy.js); `your_verdict` awaits manual sign-off alongside [`eval/scoring.csv`](eval/scoring.csv).

Cost formula:

```text
Rs per 1,000 questions = mean_per_question_usd × 1,000 × 92.735723
```

| Version | Avg input tokens | Avg output tokens | Est. cost / 1,000 questions (Rs) | Avg latency (all 15) | Avg latency (LLM calls only) | Good answers (out of 15) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Baseline** (full KB, `openai/gpt-oss-120b`) | 981.8 | 91.9 | 36.0945 | 3.156 s | 3.156 s (`15/15` calls) | pending manual score / 15 *(3 fixed safe/off-topic)* |
| **Ablation A** (full KB, `openai/gpt-oss-20b`) | 981.8 | 73.9 | 17.9464 | 2.451 s | 2.451 s (`15/15` calls) | pending manual score / 15 *(3 fixed safe/off-topic)* |
| **Ablation B** (BM25 + handoffs, `openai/gpt-oss-120b`) | 225.9 | 80.1 | 12.1839 | 0.503 s | 0.838 s (`9/15` calls) | pending manual score / 15 *(3 fixed safe/off-topic)* |
| **Mine** (BM25 + handoffs, `openai/gpt-oss-20b`) | 225.9 | 63.9 | **5.6930** | **0.364 s** | **0.606 s** (`9/15` calls) | pending manual score / 15 *(3 fixed safe/off-topic)* |

**What the ablation proves:**
1. Swapping `120b → 20b` alone cuts cost by **~2.0×** (`₹36.09 → ₹17.95`).
2. BM25 retrieval + deterministic zero-LLM handoffs alone cut cost by **~3.0×** (`₹36.09 → ₹12.18`) and reduce LLM latency from `3.156s → 0.838s`.
3. Combining both delivers **~6.3×** total cost reduction (`₹36.09 → ₹5.69`) and **8.7×** lower overall average latency (`3.156s → 0.364s`).
4. Explicit language directives fixed earlier English/Hinglish drift — in [`eval/scoring.csv`](eval/scoring.csv), all `12` English questions answered in English and all `3` Hinglish questions answered in Romanized Hinglish. Manual `good`/`bad` grading in [`eval/scoring.csv`](eval/scoring.csv) against [`eval/expected.md`](eval/expected.md) is intentionally left for human review.

---

## 3. Order Desk Console, Auth & 1-Lakh Scaling (Part C)

Built at [`/support`](https://daily-brew.savaliyajeet19.workers.dev/support) ([`public/support.html`](public/support.html) + [`public/support.js`](public/support.js)):

- **1,000+ Orders & Ticket Queue:** [`data/orders.csv`](data/orders.csv) holds `1,000` synthetic rows preserving the 4 required sample orders (`DB10231`–`DB10234`); [`data/tickets.csv`](data/tickets.csv) holds `40` synthetic support tickets.
- **Unified Lookup:** Searches by normalized phone (`+91`, leading `0`, punctuation stripped), order ID, AWB, name, or pincode and returns the customer's full newest-first order timeline.
- **Triage Flags & Manual Drafts:** Highlights `Shipped over 7 days` (relative to `TODAY`) and `Multiple open tickets`, generates editable status-tailored draft replies (`packed` / `shipped` / `delivered` / `returned` + refund phrasing — never auto-sent), and persists `open`/`resolved` toggles via `PATCH /api/tickets/:id`.
- **RBAC & Cursor Pagination ([`auth.js`](src/auth.js), [`pagination.js`](src/pagination.js)):** Protected behind HMAC-SHA256 `HttpOnly` cookie / `Bearer` tokens (`admin`, `support`, `customer` self-scope) with keyset cursor pagination (`(created_at DESC, id DESC)`, `limit` `1..100`).
- **Would search stay fast at 1 lakh (100,000) orders?** **Yes.** Both CSV fallback indexing and MongoDB Atlas compound indexes in [`src/mongo.js`](src/mongo.js) (`order_id` unique, `awb` sparse, `{customer_phone: 1, created_at: -1}`, `{created_at: -1, order_id: -1}`, plus batched `$in` ticket hydration) avoid full collection scans. On a 100,000-order Atlas benchmark (`npm run bench:mongo`, temporary collection dropped afterward), MongoDB reported `IXSCAN` latencies of **`2 ms`** (phone), **`1 ms`** (order ID), and **`3 ms`** (AWB).

---

## 4. Cloudflare Edge, Durable Objects & Live AI Logs

- **Unified Backend Runtime ([`server.js`](server.js) + [`src/worker.js`](src/worker.js)):** Same API contracts run both locally on Node.js HTTP and on Cloudflare Workers (`nodejs_compat` + static `ASSETS`).
- **Global Rate Limiting & Persistent Telemetry ([`src/do-rate-limiter.js`](src/do-rate-limiter.js), [`src/ai-logs.js`](src/ai-logs.js)):** `wrangler.jsonc` binds SQLite-backed Durable Object `BrewBuddyRateLimiterDO` (`BREW_BUDDY_LIMITER`) to enforce a global `20 requests / 60s` per-IP limit across edge PoPs and persist the latest `100` redacted AI request telemetry entries for [`/ai-logs`](https://daily-brew.savaliyajeet19.workers.dev/ai-logs) alongside MongoDB (`ai_logs`).

---

## UAE / Dubai Multi-Country Expansion

To expand to Dubai/UAE without duplicating the codebase: isolate currency (`AED`), pricing, delivery SLAs, courier mappings, tax/return rules, support hours, and store timezone (`Asia/Dubai`) into locale manifests (`config/locales/in.json`, `config/locales/ae.json`) keyed by hostname/locale; add English + Arabic (`dir="rtl"`) KB entries alongside language-locked Brew Buddy prompts; and evaluate offer `startsAt`/`endsAt` windows in the active locale timezone.

## What I Would Do Next With Another Week

1. Wire **live courier webhooks** (Delhivery / BlueDart scan events) into MongoDB with idempotent retry queues so ticket reply drafts display live courier checkpoint timestamps.
2. Add an **automated CI evaluation gate** running semantic + safety checks alongside `npm test` and `npm run audit:e2e`, and move `/api/ai-logs` behind `support`/`admin` RBAC in production (currently public for demo telemetry with Indian phone numbers and customer emails redacted via `redactSensitiveText`).
3. Pair **`/api/checkout`** with payment-gateway signature verification and atomic MongoDB inventory reservations.
4. Ship the **UAE (`AED` / Arabic RTL)** storefront configuration behind hostname-based Cloudflare Workers routing.

---

## Verification Ledger & Commands

```powershell
npm test           # Automated Node unit & integration suite (24/24 passing)
npm run cf:check   # Cloudflare Worker dry-run bundle + Durable Object binding validation
npm run audit:e2e  # Playwright cross-browser (Chrome, Firefox & WebKit), desktop (1440px) & mobile (375px), Axe WCAG 2.1 AA & ARIA audit
npm run compare    # Re-run live Groq Baseline vs Mine benchmark (respects spend cap)
npm run ablation   # Re-run live Groq 20b/120b ablation comparison
```

- **Unit & Integration Tests:** `24 / 24` passing (`node --test`).
- **Cloudflare Worker Check:** `wrangler deploy --dry-run` verified (`28` public assets, `ASSETS` + `BrewBuddyRateLimiterDO` bindings).
- **Cross-Browser Audit:** **All `6` runs passed** across Chrome (`158.0.8127.109`), Firefox (`162.0`), and WebKit (`27.2`) on desktop (`1440×900`) and mobile (`375×812`) covering `storefront`, `cart-dialog`, `brew-buddy-popup`, `support-auth`, `support-desk`, and `ai-logs` with **`0` Axe WCAG 2.1 AA violations**, **`0px` horizontal overflow**, and **`0` runtime/page errors**.

<details>
<summary><strong>Repository Map &amp; Exported AI Session Logs</strong></summary>

- Project instructions & notes: [`AGENTS.md`](AGENTS.md), [`AI_NOTES.md`](AI_NOTES.md)
- Knowledge base (`20` entries) & sync: [`kb/`](kb/), [`scripts/sync-kb.js`](scripts/sync-kb.js), [`src/knowledge.js`](src/knowledge.js)
- Assistant & telemetry: [`baseline.py`](baseline.py), [`src/brew-buddy.js`](src/brew-buddy.js), [`src/groq.js`](src/groq.js), [`src/ai-logs.js`](src/ai-logs.js)
- Backend, MongoDB, auth & Worker: [`server.js`](server.js), [`src/worker.js`](src/worker.js), [`src/mongo.js`](src/mongo.js), [`src/auth.js`](src/auth.js), [`src/checkout.js`](src/checkout.js), [`src/pagination.js`](src/pagination.js), [`src/do-rate-limiter.js`](src/do-rate-limiter.js), [`wrangler.jsonc`](wrangler.jsonc)
- Frontend assets: [`public/index.html`](public/index.html), [`public/support.html`](public/support.html), [`public/ai-logs.html`](public/ai-logs.html), [`public/js/`](public/js/), [`public/data/`](public/data/)
- Evaluation & audit: [`eval/questions.txt`](eval/questions.txt), [`eval/expected.md`](eval/expected.md), [`eval/scoring.csv`](eval/scoring.csv), [`eval/heldout_scoring.csv`](eval/heldout_scoring.csv), [`eval/compare.js`](eval/compare.js), [`eval/ablation.js`](eval/ablation.js), [`scripts/audit-playwright.js`](scripts/audit-playwright.js)
- Genuine AI session exports: [`ai-logs/README.md`](ai-logs/README.md), [`ai-logs/antigravity-session-2026-12-11.md`](ai-logs/antigravity-session-2026-12-11.md), [`ai-logs/codex-session-2026-12-11.md`](ai-logs/codex-session-2026-12-11.md), [`ai-logs/cursor-session-2026-12-11.md`](ai-logs/cursor-session-2026-12-11.md), [`ai-logs/AI_MISTAKES_DRAFT.md`](ai-logs/AI_MISTAKES_DRAFT.md)

</details>

**Remaining candidate submission tasks:** Fill in your manual `good`/`bad` grading in [`eval/scoring.csv`](eval/scoring.csv) (updating `pending manual score / 15` above) and `your_verdict` in [`eval/heldout_scoring.csv`](eval/heldout_scoring.csv), confirm `AUTH_SECRET` is set on the live Worker (`wrangler secret put AUTH_SECRET`), and record your 5-minute Loom walkthrough.
