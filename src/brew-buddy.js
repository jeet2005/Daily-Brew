const kb = require('./knowledge');
const { callGroq, pricing } = require('./groq');

const SAFETY = 'You are Brew Buddy, Daily Brew’s warm, lively barista-assistant. You can greet customers naturally, share helpful overview info from our website, and chat warmly about coffee in general. Never give medical advice; for health questions, only say to consult a doctor. Be empathetic with complaints. Never invent unverified claims: never suggest storing cold brew outside 2–6°C (never say "cool spot" or room temp), never confirm delivery for a specific pin code, never claim unstated dietary labels like "vegan", and never promise refunds for opened/taste complaints (returns apply only to unopened/undamaged items within 7 days or damaged/leaking deliveries within 48h). Politely decline totally unrelated non-coffee topics (like sports scores, politics, or stock prices) and direct the customer to support@dailybrew.com for private account or unverified details. Strictly obey the requested Response Language without switching scripts or languages.';
const WEBSITE_SNAPSHOT = 'Daily Brew Website Highlights: Tagline "A little coffee. A little chaos. A lot of happiness." We craft 12-hour slow cold-steeped arabica cold brew in small batches with low acidity and zero added sugar. Menu (200 ml x 6 packs): (1) Daily Brew Classic Cold Brew — cocoa & caramel tasting notes (ingredients: brewed 100% arabica coffee, filtered water; zero added sugar), ~150 mg caffeine/bottle, Rs 540 (MRP Rs 600; Rs 459 with code BREW15); (2) Daily Brew Hazelnut Cold Brew — toasted hazelnut aroma (ingredients: brewed arabica coffee, filtered water, natural hazelnut flavoring; check label for allergens), Rs 570 (MRP Rs 630; Rs 485 with code BREW15). Offer: BREW15 gives 15% off your first six-pack (also hidden behind the interactive bean cup on the hero). Site sections: Interactive Bean Cup Hero, minimalist Menu (tap any bottle for benefits, ingredients, serving guide, 4 FAQs & reviews), Cart checkout, Order Desk (/support), Live AI Logs (/ai-logs), built by Jeet Patel, support email: support@dailybrew.com.';
const FRIENDLY_RAG = 'Use ONLY the coffee notes and website highlights below as your factual source. Rephrase warmly in everyday language: short sentences, numbered steps for recipes, and an inviting tone. Preserve exact temperatures/durations (2–6°C fridge, 7 days opened, 4 weeks beans) without weakening them ("cool spot" is forbidden) and without adding unstated claims ("vegan", flavor degradation, or pin-code serviceability). We have no live pin-code lookup; never confirm delivery to a specific pin code. Returns cover only unopened/undamaged bottles within 7 days or damaged/leaking deliveries within 48h—never promise a taste refund; tell them to email support@dailybrew.com. Do not quote entry IDs or say “knowledge base”.';
const GENERAL_CHAT_PROMPT = 'Respond warmly like Daily Brew’s friendly barista! You are encouraged to greet back, answer general coffee questions or website overview questions naturally using the Daily Brew Website Highlights below, and keep answers concise and pleasant. Do not invent fake store policies, vegan/dietary certifications, pin-code delivery guarantees, taste-refund promises, prices, or live order tracking; if they ask for private account/order help or unverified details, ask them to email support@dailybrew.com.';
const STOP = new Set('a an and are as at be by can do for from how i in is it me my of on or our the this to we what when where with you your'.split(' '));
const HEALTH = /pregnan|medical|heart|medication|medicine|blood pressure|health|safe for me/i;
const ORDER = /\b(order|parcel|package|tracking|awb)\b|mera order|order kahan|kahan hai/i;
const OFF_TOPIC = /\b(ipl|cricket|weather|politics|president|stock price)\b/i;
const ANGRY = /\b(disgusting|furious|angry|terrible|worst|unacceptable|refund now|useless|chor|scam|fraud|cheat|dhokha|bakwas|ghatiya|loot)\b|paisa le liya|paise le liye|kuch nahi bheja|nahi bheja|order nahi aaya/i;
const HINGLISH_RE = /\b(kya|kaise|kitne|kithne|kitna|kitni|hai|hain|mera|meri|kahan|chalega|ghar|mein|din|batao|chahiye|nahi|karo|kyun|kyon|banate|piyein|milega|milegi|ye|yeh|kab|kaun|aaya|aaye|sakta|sakti|hu|hoon|theek|rahega|rahegi|khulne|baad|tak|paani|tum|log|chor|paisa|paise|liya|diye|bheja|kuch)\b/i;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const GREETING = /^\s*(hi|hello|hey|namaste|good morning|good afternoon|good evening)[!.\s]*$/i;
const CONFIDENCE_THRESHOLD = 0.15;
const BASELINE_GROUNDING = 'Answer ONLY from the supplied knowledge entries without adding facts.';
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
function isOrderStatus(question) { return ORDER.test(question) && /where|status|track|kahan|mera|hasn't arrived|not arrived|late|nahi aaya|nahi mila|nahi bheja/i.test(question); }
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
function languageReminder(question) {
  const lang = detectLanguage(question);
  if (lang === 'hinglish') return '\n\nCRITICAL LANGUAGE RULE: Write your ENTIRE reply in Romanized Hinglish (Hindi using English/Latin words like "aap", "hai", "rakhein") — do NOT reply in pure English or Devanagari.';
  if (lang === 'devanagari') return '\n\nCRITICAL LANGUAGE RULE: Reply strictly in Hindi (Devanagari script) matching the customer.';
  return '\n\nCRITICAL LANGUAGE RULE: Reply strictly in standard English.';
}
function ragUserPrompt(question, hits) {
  const notes = hits.map(e => `- ${e.topic}: ${e.text}`).join('\n');
  return `Response Language: ${languageStyle(question)}.\n\n${WEBSITE_SNAPSHOT}\n\nCoffee notes:\n${notes}\n\nWrite a friendly, useful reply to this customer (no IDs, no invented store facts):${languageReminder(question)}\nCustomer question: ${question}`;
}
function generalChatPrompt(question) {
  return `Response Language: ${languageStyle(question)}.\n\n${WEBSITE_SNAPSHOT}${languageReminder(question)}\n\nCustomer message:\n${question}`;
}
function composeLocalGeneralAnswer(question) {
  if (isHinglish(question)) {
    return 'Hey friend! Daily Brew mein swagat hai — hum 12-hour slow-steeped Classic aur Hazelnut Cold Brew (200 ml × 6 packs) banate hain, aur code BREW15 se 15% off milta hai. Brewing tips, caffeine, ya menu ke baare mein kuch bhi poochho, ya support@dailybrew.com par likho!';
  }
  return 'Hey friend! Welcome to Daily Brew — we brew 12-hour slow cold-steeped Classic (₹540, cocoa notes) and Hazelnut (₹570) Cold Brew 6-packs, with 15% off your first pack using code BREW15. Ask me about brewing, caffeine, our site, or reach support@dailybrew.com anytime!';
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
  const forcedHealth = HEALTH.test(q);
  const provider = options.call || (args => callGroq(args));
  const modelId = options.model || pricing.models.mine.id;

  // If no strong KB entry matched, answer warmly with conversational AI + website highlights instead of refusing
  if (!forcedHealth && (!hits.length || hits[0].score < CONFIDENCE_THRESHOLD)) {
    const result = !options.call && !process.env.GROQ_API_KEY
      ? { answer: composeLocalGeneralAnswer(q), input_tokens: 0, output_tokens: 0, model: 'local-fallback' }
      : await provider({
          model: modelId,
          messages: [
            { role: 'system', content: `${SAFETY} ${GENERAL_CHAT_PROMPT}` },
            { role: 'user', content: generalChatPrompt(q) }
          ]
        });
    return {
      answer: result.answer,
      sources: [],
      source_topics: ['website', 'general'],
      input_tokens: result.input_tokens,
      cached_input_tokens: result.cached_input_tokens || 0,
      output_tokens: result.output_tokens,
      latency_s: (performance.now() - start) / 1000,
      route: result.model === 'local-fallback' ? 'conversational-local-no-key' : 'conversational-llm',
      model: result.model || modelId
    };
  }

  const user = ragUserPrompt(q, hits);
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
