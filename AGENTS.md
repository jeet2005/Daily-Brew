# Daily Brew repository guide

## Structure
- `server.js`: Node HTTP server and application API.
- `public/`: vanilla HTML, CSS and browser JavaScript for storefront and support desk.
- `data/`: JSON product/offer config and generated synthetic order/ticket CSVs.
- `kb/`: Brew Buddy knowledge entries; `src/knowledge.js` is the runtime index with curated aliases; run `node scripts/sync-kb.js` after changing the runtime entries.
- `src/`: assistant, Groq adapter, MongoDB adapter, offer-date logic and order utilities.
- `eval/`: 20-question evaluation, expectations, live comparison and hand-scoring sheet.
- `scripts/`: deterministic data generation, MongoDB seed and performance benchmark.
- `test/`: dependency-light tests using Node's built-in test runner.
- `ai-logs/`: genuine exported assistant logs and factual mistake draft only.

## How to run
Use Node.js 20 or newer. Run `npm ci`, `npm test`, then `npm start`. The app serves at port 3000. MongoDB Atlas is optional for the web app; set the private `MONGODB_URI` in `.env`, run `npm run generate-orders`, and `npm run seed` to use Atlas-backed data. Copy `.env.example` to `.env`; set `GROQ_API_KEY` for model calls and the live evaluation, and `MONGODB_URI` for MongoDB. `npm run compare` makes live, provider-measured requests and stops at the configured spend cap. `npm run bench:mongo` requires a reachable MongoDB and drops its temporary benchmark collection when complete.

## Conventions and things to avoid
- Keep changes small and readable; use built-in Node APIs unless a requested feature calls for a package.
- Treat all sample customer/order data as synthetic. Keep the four assignment sample orders in the generated CSV.
- Never commit `.env`, API keys, or real customer data. Use `.env.example` for placeholders.
- Never estimate token counts, fabricate benchmark results, score the evaluation answers on the candidate's behalf, or claim a Mongo explain run occurred when it did not.
- Do not generate fake AI transcripts or write the candidate's final `AI_NOTES.md`.
- Keep LLM answers grounded in retrieved KB facts. Health questions must include `kb-003`; do not give medical advice. Order-status requests must not claim live tracking.
- Support replies remain editable suggestions and must never be sent automatically.
- Offer start time is inclusive and end time exclusive. Preserve date offsets in configuration.
- Keep customer lookups and phone numbers behind authenticated access if this demo is ever productionized.
