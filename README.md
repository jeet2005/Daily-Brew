# Daily Brew

I built a small three-part coffee-commerce demo: Brew Buddy, a product page, and a support order desk. The sample customers, orders, product reviews, and ticket text are synthetic.

## Run it

Requirements: Node.js 20+ and npm. Configure a MongoDB Atlas database and network access to use Mongo-backed mode; the static site, CSV fallback, local Brew Buddy fallback, and automated tests also work without Atlas or a Groq key.

```powershell
npm ci
Copy-Item .env.example .env
# Set MONGODB_URI to your Atlas connection string in .env.
# Add GROQ_API_KEY only if you want live model answers/comparison.
npm run generate-orders
npm run seed
npm start
```

Open [http://localhost:3000](http://localhost:3000) and [http://localhost:3000/support.html](http://localhost:3000/support.html). If Atlas is not configured or reachable, the server logs that it is using CSV in-memory mode. In Atlas, create a database user and allow your current IP in Network Access before connecting. Without `GROQ_API_KEY`, Brew Buddy uses its grounded local fallback; `npm run compare` stops with a clear message and does not write fake benchmark results. Set `TODAY=YYYY-MM-DD` in `.env` for stable delivery-age demos. The order generator uses that date and a fixed seed.

## Part B: Brew Buddy and measurements

I preserve the full-context baseline in `baseline.py` and implement the same Groq chat-completions protocol in `src/groq.js`. The baseline sends all 20 KB entries to the larger model. The optimized path uses BM25 scoring over each entry's text, topic, and curated English/Hinglish aliases, supplies up to three matches, always includes `kb-003` for health questions, and skips the model for live order-status questions. Low-confidence/account-specific and off-topic questions abstain. The model system prompt restricts answers to the supplied facts, asks for polite handling, and asks the model to match the customer's language style.

Groq's model page now lists `openai/gpt-oss-120b` at $0.33/M input and $0.71/M output tokens, and `openai/gpt-oss-20b` at $0.17/M input and $0.36/M output. I use those current listed models for baseline and mine. The previously suggested `llama-3.3-70b-versatile` and `llama-3.1-8b-instant` were deprecated for developer-tier use with an August 16, 2026 shutdown date. Prices and IDs are in [config/pricing.json](config/pricing.json), checked 2026-12-11 against [Groq's model pricing page](https://console.groq.com/docs/models) and [Groq's deprecation notice](https://console.groq.com/docs/changelog).

For cost conversion I use 1 USD = 92.735723 INR, the displayed rate for 2026-12-11 from [Upstox's USD/INR converter](https://upstox.com/currency-converter/usd-to-inr/). This is a dated reference rate; a card or billing rate may differ. The configured maximum benchmark spend is $1.00 (about ₹92.74 at that reference rate), below the assignment's ₹200 limit. The comparison reads actual provider `prompt_tokens` and `completion_tokens`; there is no characters-per-token estimate. Groq automatically caches some prompts, does not provide a switch to disable its provider cache, and reports cached tokens for discounted cost accounting. The app has no response cache; observed latency may include provider cache effects.

Cost formula:

```text
Rs per 1,000 questions =
  (average input_tokens × price_in + average output_tokens × price_out)
  / 1,000,000 × 1,000 × USD-to-INR rate
```

### Results

I skipped the live comparison because this checkout had no `GROQ_API_KEY` or `.env`. No measured results are available yet, so I do not report token, latency, cost, or quality numbers here. Run `npm run compare` after adding a key locally. It writes one result JSON per version and a CSV scoring sheet with empty hand-score columns. The README table stays pending until the answers have been reviewed and scored by hand.

| Version | Avg input tokens | Avg output tokens | Est. cost / 1,000 questions (Rs) | Avg latency (s) | Good answers |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baseline (`openai/gpt-oss-120b`) | pending | pending | pending | pending | pending manual score |
| Mine (`openai/gpt-oss-20b`; order-status route may skip) | pending | pending | pending | pending | pending manual score |

## Part A: product page

Product copy lives in `data/products.json`; both Classic and Hazelnut Cold Brew use the same rendering template. `data/offers.json` drives the offer banner and discounted price. Instants with a numeric UTC offset are compared directly, so an IST start is inclusive and an IST end is exclusive. Use `/?now=2026-12-10T23:59:00%2B05:30` to preview a chosen instant; the three before/start/end boundary cases are covered by `node:test`. The product detail view handles absent ratings, review previews, FAQs, benefits, and ingredient/serving fields. On a narrow screen, the add-to-bag button stays visible while scrolling product details.

For a safe live-store release, publish to a preview/staging theme first; check prices, offer start/end instants, mobile layout, keyboard/screen-reader use, and checkout behavior with test products; enable the banner behind a feature flag with a kill switch; then roll out to a small audience. Keep the prior theme and offer configuration ready for immediate rollback.

## Part C: support desk and MongoDB

The support service uses the official MongoDB Node.js driver and connects to MongoDB Atlas with `MONGODB_URI`. In Atlas, create a database and database user, add your client IP to Network Access, copy the `mongodb+srv://` connection string into the ignored local `.env`, and URL-encode special characters in the password. Then run `npm run generate-orders` and `npm run seed`. The connection string is a secret: keep it out of Git and chat. The seed command imports orders and tickets and creates indexes for unique `order_id`, `awb`, and `{customer_phone: 1, created_at: -1}`. Searches normalize phone numbers (including `+91` and punctuation), order IDs, and AWBs. Open ticket cases include the customer's latest order and an editable reply suggestion; late-shipment and multiple-open-ticket flags use the configured `TODAY` date. Replies are never sent automatically.

If MongoDB is absent or unreachable, the web app clearly logs that it has fallen back to CSV in-memory mode. `data/orders.csv` is generated deterministically with 1,000 rows while preserving the original four example orders; `data/tickets.csv` contains about 40 rows with repeat customers.

### Would search still be fast with 1 lakh orders?

I have not put timing or execution-plan numbers here: this environment did not have the Atlas connection string, so a real 100,000-document `explain("executionStats")` run was not possible. `npm run bench:mongo` creates a temporary 100,000-order collection, builds the three lookup indexes, prints each actual winning stage and execution statistics, then drops the temporary collection. I will add its output here after it has run against MongoDB; I do not infer latency from index presence alone.

## UAE follow-on

For a second country, I would keep the product content shared but add locale-specific English and Arabic copy, right-to-left presentation, AED prices, and UAE delivery, courier, tax, returns, and support-hour configuration. Offers should use explicitly configured store time zones. I would validate the local operational and legal rules before enabling that market rather than reusing India-specific delivery promises.

## If I had another week

I would first run and hand-score the 20-question set against the live baseline and optimized assistant, then tune retrieval from the misses. Next I would run the 100k MongoDB explain benchmark, add pagination and access auditing to the support console, and expand keyboard, screen-reader, and cross-browser checks. Before a store launch, I would connect the product page to a staging checkout and verify the offer is actually enforced server-side.

## Checks and session notes

Run `npm test` for the automated unit tests. `ai-logs/README.md` explains where to place genuine exported session logs; no transcript is included or fabricated. `ai-logs/AI_MISTAKES_DRAFT.md` is a factual draft of mistakes detected during this work. I have left `AI_NOTES.md` for the candidate to write.
