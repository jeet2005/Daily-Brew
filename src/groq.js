const pricing = require('../config/pricing.json');
const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

async function callGroq({ model, messages, apiKey = process.env.GROQ_API_KEY, fetchImpl = fetch, maxRetries = 4, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  if (!apiKey) throw new Error('GROQ_API_KEY is missing. Add it to the local .env file; do not commit it.');
  for (let attempt = 0; ; attempt++) {
    const response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0, max_completion_tokens: 1024, reasoning_effort: 'low' }),
      signal: AbortSignal.timeout(60000)
    });
    if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(1000 * 2 ** attempt, 12000);
      await sleep(delay);
      continue;
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Groq request failed (${response.status}): ${body.error?.message || 'unknown error'}`);
    const usage = body.usage;
    if (!usage || !Number.isInteger(usage.prompt_tokens) || !Number.isInteger(usage.completion_tokens)) throw new Error('Groq response did not include provider-reported prompt_tokens and completion_tokens.');
    return { answer: body.choices?.[0]?.message?.content || '', input_tokens: usage.prompt_tokens, output_tokens: usage.completion_tokens, cached_input_tokens: usage.prompt_tokens_details?.cached_tokens || 0, model };
  }
}

function estimatedCostUsd(usage, modelKey) {
  const model = pricing.models[modelKey];
  const cached=Math.min(usage.input_tokens,usage.cached_input_tokens||0);
  const uncached=usage.input_tokens-cached;
  return (uncached*model.input_usd_per_million+cached*model.cached_input_usd_per_million+usage.output_tokens*model.output_usd_per_million)/1_000_000;
}
function estimatedCostPerThousand(usageRows, modelKey) {
  const totalUsd=usageRows.reduce((sum,usage)=>sum+estimatedCostUsd(usage,modelKey),0);
  return totalUsd/Math.max(usageRows.length,1)*1000*pricing.usd_to_inr;
}
module.exports = { callGroq, pricing, estimatedCostUsd, estimatedCostPerThousand };
