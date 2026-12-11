# Daily Brew — three-part take-home demo

A dependency-free Node.js demo that builds the three assignment parts:

1. **Part B (mandatory):** Brew Buddy with a local knowledge base, top-three keyword retrieval, safety/order handoffs, a 20-question evaluation set and a transparent token/cost comparison.
2. **Part A:** responsive, JSON-driven product page with date-aware configurable offer banner/discount, product FAQs and review snippets.
3. **Part C:** support order desk with searchable order/AWB/phone data, customer order history, open-ticket context, late-shipment flag and editable suggested reply.

All products, orders, customers and reviews are fictional demo data. `data/orders.csv` starts with the assignment examples; run `npm run generate-orders` to replace it with about 1,000 deterministic synthetic rows.

## Run in under 5 minutes

Requires Node.js 18+ and no package install.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) for the storefront and [http://localhost:3000/support.html](http://localhost:3000/support.html) for the support desk. Search for `9876500011`, `DB10231`, or `DL883201`. Ask Brew Buddy about brewing, storage, caffeine, or order status. Press Ctrl+C to stop.

Optional: `npm run generate-orders` creates 1,000 additional realistic-looking synthetic rows before start. The script is deterministic and replaces `data/orders.csv`.

## Brew Buddy design and cost

`baseline.py` preserves the assignment's naïve architecture: it puts the full KB into every provider prompt. `src/brew-buddy.js` implements the improved local path: rank entries by simple token overlap, pass only up to three entries to the answer path, and bypass generation for order status, medical/safety, and unknown questions. Keyword retrieval was chosen to keep this demo inspectable and key-free; BM25 or embeddings would improve paraphrase recall at greater setup cost. The demo response is extractive/fixed, so the runtime makes **no LLM calls** and has zero provider charges.

The eval runner reports exact character/4 token estimates and timing for local functions. It also provides an *illustrative* provider-cost estimate for the baseline using configurable example rates of $0.15/M input and $0.60/M output tokens; those rates are placeholders, not a claim about a particular model or a measured bill. There is intentionally no fabricated baseline-vs-model quality score. Review `eval/expected.md` against outputs and mark quality manually before submission. To use a provider, implement `call_llm(system,user)` in `baseline.py` and record real provider-returned usage; keep `OPENAI_API_KEY` (or another secret) in the environment, never in the repo. Spend should remain below ₹200.

Run the local evaluation:

```bash
node eval/run.js
```

It writes `eval/results.json`, prints token/cost estimates and sample routes. Do not present these estimates as provider benchmarks. For a real comparison, run both the untouched full-context baseline and your provider-backed version on all questions, use returned token counts and the same rate card, and manually score the answers against `eval/expected.md`.

## Offers and product data

Edit `data/products.json` to change the page content. Offers live in `data/offers.json`; the offer only renders when the current timestamp is at or after `startsAt` and before `endsAt`. The included `BREW15` sample date range is intentionally active today (11 Dec 2026, assignment environment) and expires on 1 Jan 2027 IST. The discount code and fine print are configurable content; this demo does not validate a checkout or redeem the code.

## Support data and scaling to 1 lakh orders

The browser calls `/api/orders?q=...` and `/api/tickets`; order searches currently load and filter the small CSV in memory. Replies are suggestions only, are editable before copying, and are never sent. For a lakh orders, import the CSV into SQLite/Postgres and index `order_id`, normalized `customer_phone`, `awb`, and `pincode`; query those indexed columns instead of reading/scanning the entire file. Add pagination and access controls/audit logs for production. Keep exact full phone and address data limited to authorized support staff.

## Dubai / UAE follow-on

Treat UAE as a separate storefront locale and operational configuration: display prices in AED, localize copy into English and Arabic with right-to-left layout support, configure UAE-specific delivery estimates, couriers, support hours, taxes and returns, and attach offer start/end times to the chosen store timezone. Keep a single product content source with locale-specific fields. Do not copy India delivery promises or rupee offers into UAE; validate the rules with local operations/legal teams before launch.

## One-week next steps

First connect the assistant to a chosen inexpensive provider behind a small adapter, add real usage/cost logging, and manually grade the 20-case set plus paraphrase and adversarial checks. Improve retrieval with BM25 and add confidence thresholds. Then replace CSV demo data with indexed SQLite, add staff authentication and audit history, and test offer boundaries, accessibility, mobile, and real checkout integration in staging. Never expose customer lookup without authorization.

## AI notes

See [AI_NOTES.md](AI_NOTES.md) for mistakes caught and a human decision that rejected a tempting but unsupported implementation suggestion. Raw model/session transcripts are not included: this demo was produced in a coding-agent session without a clean, exportable transcript artifact. Do not misrepresent this note as a raw transcript; request the actual session export before adding one.
