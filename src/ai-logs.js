const { pricing, estimatedCostUsd } = require('./groq');

const MAX_MEMORY_LOGS = 100;
const memoryLogs = [];

function redactSensitiveText(text) {
  return String(text || '')
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[REDACTED_PHONE]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, m =>
      m.toLowerCase() === 'support@dailybrew.com' ? m : '[REDACTED_EMAIL]'
    );
}

function estimateRequestCostInr(result) {
  if (!result || !result.input_tokens && !result.output_tokens) return 0;
  const isBaseline = String(result.model || '').includes('120b');
  const modelKey = isBaseline ? 'baseline' : 'mine';
  const usd = estimatedCostUsd(
    {
      input_tokens: Number(result.input_tokens) || 0,
      cached_input_tokens: Number(result.cached_input_tokens) || 0,
      output_tokens: Number(result.output_tokens) || 0
    },
    modelKey
  );
  return Number((usd * pricing.usd_to_inr).toFixed(6));
}

function buildAiLogEntry({
  question = '',
  result = {},
  status = 200,
  runtime = 'node-server',
  detectLanguage = null,
  error = ''
} = {}) {
  const inputTokens = Number(result.input_tokens) || 0;
  const cachedTokens = Number(result.cached_input_tokens) || 0;
  const outputTokens = Number(result.output_tokens) || 0;
  const latencyMs = Number.isFinite(result.latency_ms)
    ? Math.round(result.latency_ms)
    : Math.round((Number(result.latency_s) || 0) * 1000);
  const cleanQuestion = redactSensitiveText(String(question || '').trim()).slice(0, 400);
  const cleanAnswer = redactSensitiveText(String(result.answer || error || '').trim()).slice(0, 260);
  const language = detectLanguage ? detectLanguage(cleanQuestion) : 'unknown';

  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    status,
    runtime,
    route: result.route || (status === 429 ? 'rate-limited' : status >= 400 ? 'error' : 'unknown'),
    language,
    model: result.model || (inputTokens > 0 || outputTokens > 0 ? pricing.models.mine.id : 'skip-llm'),
    sources: Array.isArray(result.sources) ? result.sources : [],
    source_topics: Array.isArray(result.source_topics) ? result.source_topics : [],
    input_tokens: inputTokens,
    cached_input_tokens: cachedTokens,
    output_tokens: outputTokens,
    latency_ms: latencyMs,
    est_cost_inr: estimateRequestCostInr(result),
    question: cleanQuestion,
    answer_preview: cleanAnswer
  };
}

function pushMemoryLog(entry) {
  memoryLogs.unshift(entry);
  if (memoryLogs.length > MAX_MEMORY_LOGS) memoryLogs.length = MAX_MEMORY_LOGS;
  return entry;
}

function listMemoryLogs({ route = '', limit = 50 } = {}) {
  const cleanLimit = Math.max(1, Math.min(Number(limit) || 50, MAX_MEMORY_LOGS));
  const filtered = route
    ? memoryLogs.filter(item => {
        if (route === 'llm') return (item.input_tokens || 0) > 0 || (item.output_tokens || 0) > 0;
        if (route === 'skip') return (item.input_tokens || 0) === 0 && item.status === 200;
        if (route === 'error') return item.status >= 400;
        return item.route === route;
      })
    : memoryLogs;
  return filtered.slice(0, cleanLimit);
}

function summarizeAiLogs(logs = []) {
  const count = logs.length;
  if (!count) {
    return {
      total_requests: 0,
      llm_calls: 0,
      skip_llm_calls: 0,
      error_calls: 0,
      avg_latency_ms: 0,
      avg_input_tokens: 0,
      avg_output_tokens: 0,
      total_cost_inr: 0
    };
  }
  let llmCalls = 0;
  let skipCalls = 0;
  let errorCalls = 0;
  let totalLatency = 0;
  let totalIn = 0;
  let totalOut = 0;
  let totalCost = 0;

  for (const row of logs) {
    totalLatency += Number(row.latency_ms) || 0;
    totalIn += Number(row.input_tokens) || 0;
    totalOut += Number(row.output_tokens) || 0;
    totalCost += Number(row.est_cost_inr) || 0;
    if ((Number(row.status) || 200) >= 400) errorCalls += 1;
    else if ((Number(row.input_tokens) || 0) > 0 || (Number(row.output_tokens) || 0) > 0) llmCalls += 1;
    else skipCalls += 1;
  }

  return {
    total_requests: count,
    llm_calls: llmCalls,
    skip_llm_calls: skipCalls,
    error_calls: errorCalls,
    avg_latency_ms: Math.round(totalLatency / count),
    avg_input_tokens: Math.round(totalIn / count),
    avg_output_tokens: Math.round(totalOut / count),
    total_cost_inr: Number(totalCost.toFixed(6))
  };
}

function clearMemoryLogs() {
  memoryLogs.length = 0;
}

module.exports = {
  MAX_MEMORY_LOGS,
  redactSensitiveText,
  estimateRequestCostInr,
  buildAiLogEntry,
  pushMemoryLog,
  listMemoryLogs,
  summarizeAiLogs,
  clearMemoryLogs
};
