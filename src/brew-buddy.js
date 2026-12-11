const kb = require('./knowledge');
const { callGroq, pricing } = require('./groq');

const SAFETY = 'You are Brew Buddy, Daily Brew’s warm, concise barista-assistant. Never give medical advice; for health questions, only say to consult a doctor. Be empathetic with complaints. Politely refuse unrelated questions and direct the customer to our support team at support@dailybrew.com when unsure. Strictly obey the requested Response Language without switching scripts or languages.';
const BASELINE_GROUNDING = 'Answer ONLY from the supplied knowledge entries without adding facts.';
const FRIENDLY_RAG = 'Use the coffee notes as your only source of facts. Rephrase warmly in everyday language: short sentences, numbered steps for recipes, one light follow-up. Do not add new ratios, times, temperatures, caffeine amounts, prices, or methods. Do not quote entry IDs or say “knowledge base”. If the notes do not cover the question, say you are not sure and ask the customer to contact support@dailybrew.com.';
const STOP = new Set('a an and are as at be by can do for from how i in is it me my of on or our the this to we what when where with you your'.split(' '));
const HEALTH = /pregnan|medical|heart|medication|medicine|blood pressure|health|safe for me/i;
const ORDER = /\b(order|parcel|package|tracking|awb)\b|mera order|order kahan|kahan hai/i;
const OFF_TOPIC = /\b(ipl|cricket|weather|politics|president|stock price)\b/i;
const ANGRY = /\b(disgusting|furious|angry|terrible|worst|unacceptable|refund now|useless)\b/i;
const HINGLISH_RE = /\b(kya|kaise|kitne|kithne|kitna|kitni|hai|hain|mera|meri|kahan|chalega|ghar|mein|din|batao|chahiye|nahi|karo|kyun|kyon|banate|piyein|milega|milegi)\b/i;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const GREETING = /^\s*(hi|hello|hey|namaste|good morning|good afternoon|good evening)[!.\s]*$/i;
const CONFIDENCE_THRESHOLD = 0.15;
function terms(s) { return (String(s).toLowerCase().match(/[a-z0-9]+/g) || []).filter(x => x.length > 1 && !STOP.has(x)); }

// BM25 over each entry's topic, answer text, and curated English/Hinglish aliases.
function retrieve(question, limit = 3) {
  const query = terms(question);
  const docs = kb.map(entry => ({ entry, words: terms(`${entry.topic} ${entry.text} ${(entry.aliases || []).join(' ')}`) }));
  const avgdl = docs.reduce((n, d) => n + d.words.length, 0) / docs.length;
  const scores = docs.map(({entry, words}) => {
    const tf = new Map(); for (const word of words) tf.set(word, (tf.get(word) || 0) + 1);
    let score = 0;
    for (const term of query) {
      const f = tf.get(term) || 0; if (!f) continue;
      const df = docs.reduce((n, d) => n + (d.words.includes(term) ? 1 : 0), 0);
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      score += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * words.length / avgdl));
    }
    if ((entry.aliases || []).some(alias => question.toLowerCase().includes(alias.toLowerCase()))) score += 2.5;
    if (/\b(order|parcel|tracking|awb)\b|order kahan|mera order/i.test(question) && entry.topic === 'orders') score += 0.7;
    return { ...entry, score };
  }).sort((a,b) => b.score - a.score || a.id.localeCompare(b.id));
  const selected = scores.filter(x => x.score > 0).slice(0, limit);
  if (HEALTH.test(question)) {
    const safety = kb.find(x => x.id === 'kb-003');
    if (!selected.some(x => x.id === 'kb-003')) {
      if (selected.length >= limit) selected.pop();
      selected.push({ ...safety, score: scores.find(x => x.id === 'kb-003').score, forced: true });
    }
  }
  return selected;
}
function isOrderStatus(question) { return ORDER.test(question) && /where|status|track|kahan|mera|hasn't arrived|not arrived|late/i.test(question); }
function isStaleTracking(question) { return /track|tracking|awb/i.test(question) && /not updated|hasn't updated|not moved|no update|stale/i.test(question); }
function detectLanguage(question) {
  const s = String(question || '');
  if (DEVANAGARI_RE.test(s)) return 'devanagari';
  if (HINGLISH_RE.test(s)) return 'hinglish';
  return 'english';
}
function isHinglish(question) { return detectLanguage(question) === 'hinglish'; }
function languageStyle(question) {
  const lang = detectLanguage(question);
  if (lang === 'hinglish') return 'Hinglish ONLY (write Hindi in Latin/English alphabet only; do NOT use Devanagari script)';
  if (lang === 'devanagari') return 'Hindi (Devanagari script) matching the customer';
  return 'English ONLY (write strictly in standard English; do NOT use Hindi, Hinglish, or Devanagari script)';
}
function orderReply(question='') { return isHinglish(question) ? 'Main yahan live order tracking nahi dekh sakta, lekin hamari support team dekh sakti hai. Kripya apna order number share karein ya support@dailybrew.com par contact karein — wo latest status check kar denge.' : 'I can’t access live order tracking from this chat, but our support team can. Share your order number with them at support@dailybrew.com and they’ll check the latest status.'; }
function staleTrackingReply(question='') { return isHinglish(question) ? 'Main live tracking nahi dekh sakta. Agar 3 business days se zyada update nahi aaya hai, apna order number support@dailybrew.com par bhej do — wo courier check kar lenge.' : 'I can’t see live tracking here. If it hasn’t updated for more than 3 business days, email your order number to support@dailybrew.com and our support team will check the courier for you.'; }
function angryReply(question='') { return isHinglish(question) ? 'Mujhe sach mein khed hai ki aapko pareshani hui. Apna order number aur kya galat hua, short mein support@dailybrew.com par bhejein — hamari support team turant madad karegi.' : 'I’m sorry this has been frustrating — that’s not the cup we want you to have. Please share your order number and what went wrong with our support team at support@dailybrew.com so we can help right away.'; }
function fallbackReply(question='') { return isHinglish(question) ? 'Is sawal ke liye mere notes mein clear answer nahi hai. Kripya hamari support team se support@dailybrew.com par contact karein, ya brewing / storage ke baare mein poochh sakte ho.' : 'I’m not sure about that from our coffee notes. Please contact our support team at support@dailybrew.com, or ask me about brewing, storage, and our menu.'; }
function safetyReply(question='') { return isHinglish(question) ? 'Yeh important sawal hai, lekin main health ya caffeine safety par medical salah nahi de sakta. Kripya apne doctor se poochhein — order ya product help ke liye support@dailybrew.com par contact kar sakte hain.' : 'That’s an important question, and I don’t want to guess. I can’t advise on health or caffeine safety — please ask your doctor, who knows your situation. For store help, contact support@dailybrew.com.'; }
function ragUserPrompt(question, hits) {
  const notes = hits.map(e => `- ${e.topic}: ${e.text}`).join('\n');
  return `Response Language: ${languageStyle(question)}.\n\nCoffee notes:\n${notes}\n\nWrite a friendly, useful reply to this customer (no IDs, no extra facts):\n${question}`;
}
function composeLocalAnswer(question, hits) {
  const top = hits[0];
  if (!top) return fallbackReply(question);
  const extra = hits.slice(1).find(h => h.id !== top.id && h.topic !== top.topic && h.score >= CONFIDENCE_THRESHOLD);
  if (isHinglish(question)) {
    const more = extra ? ` Aur ek related note: ${extra.text}` : '';
    return `Bilkul, yeh hamari coffee notes se hai. ${top.text}${more} Aur kuch poochhna ho to batao.`;
  }
  const more = extra ? ` Related note: ${extra.text}` : '';
  return `Happy to help — here’s what we recommend. ${top.text}${more} Want another brew tip?`;
}
function shouldAbstain(question) { return /roast date|most recent coffee bag|my latest bag|customer.s account detail/i.test(question); }
async function answer(question, options = {}) {
  const q = String(question).trim();
  if (!q) return { answer: 'Hey there! Ask me anything about Daily Brew — cold brew recipes, caffeine, shelf life, or order help.', sources: [], source_topics: [], input_tokens: 0, output_tokens: 0, latency_s: 0, route: 'empty' };
  const start = performance.now();
  if (GREETING.test(q)) {
    const reply = /\bnamaste\b/i.test(q)
      ? 'Namaste! Welcome to Daily Brew. Ask me about our slow-steeped cold brews, caffeine, storage tips, or offers anytime.'
      : 'Hey friend! Welcome to Daily Brew. Ask me about our slow-steeped cold brews, caffeine levels, storage tips, or current offers.';
    return { answer: reply, sources: [], source_topics: [], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'greeting-skip-llm' };
  }
  if (isStaleTracking(q)) return { answer: staleTrackingReply(q), sources: ['kb-004','kb-014'], source_topics: ['orders'], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'stale-tracking-skip-llm' };
  if (isOrderStatus(q)) return { answer: orderReply(q), sources: ['kb-004','kb-014'], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'order-skip-llm' };
  if (OFF_TOPIC.test(q)) return { answer: 'I can help with Daily Brew coffee and orders, but I don’t have reliable information about that topic. Please contact support@dailybrew.com if you need team assistance, or ask for a brew tip!', sources: [], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'off-topic-refusal' };
  if (ANGRY.test(q)) return { answer: angryReply(q), sources: [], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'empathetic-support-handoff' };
  if (shouldAbstain(q)) return { answer: fallbackReply(q), sources: [], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'low-confidence' };
  const hits = retrieve(q, 3);
  if (!hits.length || hits[0].score < CONFIDENCE_THRESHOLD) return { answer: fallbackReply(q), sources: [], input_tokens: 0, output_tokens: 0, latency_s: (performance.now()-start)/1000, route: 'low-confidence' };
  const forcedHealth = HEALTH.test(q);
  const user = ragUserPrompt(q, hits);
  const provider = options.call || (args => callGroq(args));
  const modelId = options.model || pricing.models.mine.id;
  const result = !options.call && !process.env.GROQ_API_KEY
    ? { answer: composeLocalAnswer(q, hits), input_tokens: 0, output_tokens: 0, model: 'local-fallback' }
    : await provider({ model: modelId, messages: [{ role: 'system', content: `${SAFETY} ${FRIENDLY_RAG}` }, { role: 'user', content: user }] });
  let response=forcedHealth?safetyReply(q):result.answer;
  return { answer: response, sources: hits.map(x => x.id), source_topics: [...new Set(hits.map(x => x.topic))], input_tokens: result.input_tokens, cached_input_tokens: result.cached_input_tokens || 0, output_tokens: result.output_tokens, latency_s: (performance.now()-start)/1000, route: forcedHealth ? 'health-safety' : ANGRY.test(q) ? 'empathetic-llm' : result.model==='local-fallback'?'retrieval-local-no-key':'retrieval-llm', model:result.model || modelId };
}
function loadAll() { return kb.map(e => `${e.id} (${e.topic}): ${e.text}`).join('\n'); }
const BASELINE_SYSTEM_PROMPT = `${SAFETY} ${BASELINE_GROUNDING}\nUse the complete Daily Brew knowledge base supplied in every request.`;
function baselinePrompt(question) { return `KNOWLEDGE BASE:\n${loadAll()}\n\nResponse Language: ${languageStyle(question)}.\nCustomer question: ${question}`; }
async function answerBaseline(question, options = {}) {
  const start=performance.now();
  const provider=options.call || (args=>callGroq(args));
  const modelId = options.model || pricing.models.baseline.id;
  const result=await provider({model:modelId,messages:[{role:'system',content:BASELINE_SYSTEM_PROMPT},{role:'user',content:baselinePrompt(question)}]});
  let response=result.answer;
  if(HEALTH.test(question)) response=safetyReply(question);
  if(OFF_TOPIC.test(question)) response='I can help with Daily Brew coffee and orders, but I don’t have reliable information about that topic. Please contact our support team at support@dailybrew.com for help with anything else.';
  if(ANGRY.test(question) && !/sorry|apolog/i.test(response)) response=`I’m sorry this has been frustrating. ${response}`;
  return {answer:response,input_tokens:result.input_tokens,output_tokens:result.output_tokens,latency_s:(performance.now()-start)/1000,route:'full-kb-llm',model:result.model||modelId};
}
module.exports={SAFETY,FRIENDLY_RAG,CONFIDENCE_THRESHOLD,retrieve,answer,answerBaseline,baselinePrompt,loadAll,isOrderStatus,isStaleTracking,detectLanguage,isHinglish,languageStyle,HEALTH,OFF_TOPIC};
