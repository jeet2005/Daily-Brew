require('../src/local-env');
const fs = require('node:fs');
const path = require('node:path');
const { answer, answerBaseline } = require('../src/brew-buddy');
const { pricing, estimatedCostUsd, estimatedCostPerThousand } = require('../src/groq');

const questions = fs.readFileSync(path.join(__dirname, 'questions.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const avg = (rows, key) => rows.reduce((n, r) => n + r[key], 0) / Math.max(rows.length, 1);

function summarize(label, rows, modelKey) {
  const llmRows = rows.filter(r => r.input_tokens > 0);
  return {
    label,
    total: rows.length,
    llmCalls: llmRows.length,
    avgIn: avg(rows, 'input_tokens'),
    avgOut: avg(rows, 'output_tokens'),
    costPer1k: estimatedCostPerThousand(rows, modelKey),
    avgLatencyAll: avg(rows, 'latency_s'),
    avgLatencyLlmOnly: llmRows.length ? avg(llmRows, 'latency_s') : 0,
    minLatencyLlm: llmRows.length ? Math.min(...llmRows.map(r => r.latency_s)) : 0,
    maxLatencyLlm: llmRows.length ? Math.max(...llmRows.map(r => r.latency_s)) : 0
  };
}

(async () => {
  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is missing; live Groq ablation skipped.');
  }
  const budget = Number(process.env.BENCHMARK_MAX_USD || pricing.max_run_usd);
  let spent = 0;

  const base20 = [];
  const ret120 = [];

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const b20 = await answerBaseline(q, { model: pricing.models.mine.id });
    base20.push({ question: q, ...b20 });
    spent += estimatedCostUsd(b20, 'mine');
    if (spent > budget) throw new Error(`Budget cap reached ($${spent.toFixed(4)} > $${budget})`);

    const r120 = await answer(q, { model: pricing.models.baseline.id });
    ret120.push({ question: q, ...r120 });
    spent += estimatedCostUsd(r120, 'baseline');
    if (spent > budget) throw new Error(`Budget cap reached ($${spent.toFixed(4)} > $${budget})`);

    console.log(`${i + 1}/${questions.length}: base20 ${b20.input_tokens}->${b20.output_tokens}; ret120 ${r120.input_tokens}->${r120.output_tokens}; spend $${spent.toFixed(5)}`);
  }

  fs.writeFileSync(path.join(__dirname, 'results_baseline_20b.json'), JSON.stringify(base20, null, 2));
  fs.writeFileSync(path.join(__dirname, 'results_retrieval_120b.json'), JSON.stringify(ret120, null, 2));

  const base120 = JSON.parse(fs.readFileSync(path.join(__dirname, 'results_baseline.json'), 'utf8'));
  const mine20 = JSON.parse(fs.readFileSync(path.join(__dirname, 'results_mine.json'), 'utf8'));

  const table = [
    summarize('Baseline (full KB, gpt-oss-120b)', base120, 'baseline'),
    summarize('Ablation A (full KB, gpt-oss-20b)', base20, 'mine'),
    summarize('Ablation B (BM25 + handoffs, gpt-oss-120b)', ret120, 'baseline'),
    summarize('Mine (BM25 + handoffs, gpt-oss-20b)', mine20, 'mine')
  ];

  console.log('\nSUMMARY:');
  console.log(JSON.stringify(table, null, 2));
  console.log(`Ablation run spend: $${spent.toFixed(6)} USD (₹${(spent * pricing.usd_to_inr).toFixed(4)} INR)`);
})().catch(e => {
  console.error(e.message);
  process.exitCode = 1;
});
