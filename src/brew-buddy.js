const kb = require('./knowledge');
const path = require('node:path');
const fs = require('node:fs');

const SYSTEM_PROMPT = 'You are Brew Buddy, a friendly Daily Brew coffee assistant. Answer only from the supplied knowledge. If it is not covered, say you are not sure and offer support. Never give medical advice; direct health questions to a doctor. For order status, hand over to support. Keep the answer concise.';
const STOP = new Set('a an and are as at be by can do for from how i in is it me my of on or our the this to we what when where with you your'.split(' '));
function terms(s) { return (s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(x=>x.length>1&&!STOP.has(x)); }
function retrieve(question, limit=3) {
  const q = new Set(terms(question));
  return kb.map(entry => {
    const words = terms(entry.topic+' '+entry.text), unique=new Set(words);
    let score=0;
    for(const token of q) {
      if(token.startsWith('order') && ['order','orders'].includes(entry.topic)) score+=2;
      if(token.startsWith('brew') && entry.topic==='brewing') score+=2;
      if(token.startsWith('caffeine') && entry.topic==='caffeine') score+=2;
      if(unique.has(token)) score += 1 + Math.min(2, words.filter(w=>w===token).length-1)*.4;
      else if([...unique].some(w=>w.length>4 && token.length>4 && (w.includes(token)||token.includes(w)))) score += .45;
    }
    if(entry.topic==='health-safety' && /pregnan|medical|heart|medicine|medication/i.test(question)) score+=3;
    return {...entry,score};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);
}
function isHealth(q){return /pregnan|medical advice|heart condition|medication|medicine|blood pressure/i.test(q)}
function isOrder(q){return /where is (my )?order|order status|track( my)? order|tracking|my order/i.test(q)}
function answer(question) {
  const start=Date.now(), q=String(question).trim();
  if(!q) return {answer:'What would you like to know about Daily Brew?',sources:[],input_tokens:0,output_tokens:0,latency_s:0,route:'empty'};
  if(/(disgusting|furious|angry|terrible|worst|unacceptable)/i.test(q)) return {answer:'I’m sorry this has been frustrating. I’d like to help get it sorted. Please share your order number and a brief description of what happened so our support team can look into it.',sources:['kb-020'],input_tokens:0,output_tokens:27,latency_s:(Date.now()-start)/1000,route:'empathetic-handoff'};
  if(isHealth(q)) return {answer:'I can’t give medical advice. Daily Brew products contain caffeine, so please ask your doctor about what is appropriate for you.',sources:['kb-004'],input_tokens:0,output_tokens:24,latency_s:(Date.now()-start)/1000,route:'safety'};
  if(isOrder(q)) return {answer:'I can’t see live order tracking here. Please share your order number with our support team so they can check the latest status.',sources:['kb-006','kb-014'],input_tokens:0,output_tokens:22,latency_s:(Date.now()-start)/1000,route:'handoff'};
  const hits=retrieve(q);
  if(!hits.length || hits[0].score<1.1) return {answer:'I don’t have enough information to answer that confidently. Please contact Daily Brew support and they’ll be happy to help.',sources:[],input_tokens:0,output_tokens:20,latency_s:(Date.now()-start)/1000,route:'fallback'};
  // Extractive response: avoid hallucinating claims beyond the best matching fact.
  const best=hits[0];
  return {answer:best.text,sources:hits.map(x=>x.id),input_tokens:0,output_tokens:0,latency_s:(Date.now()-start)/1000,route:'retrieval',retrieved:hits.map(({id,score})=>({id,score}))};
}
function loadAll() { return kb.map(e=>`${e.id} [${e.topic}] ${e.text}`).join('\n'); }
function estimateTokens(s){return Math.ceil(String(s).length/4)}
const BASELINE_SYSTEM_PROMPT = 'You are Brew Buddy, the friendly assistant for Daily Brew coffee. Answer ONLY using the knowledge base below. If the answer is not in it, say you are not sure and offer to connect the customer to the support team. Never give medical advice.';
function baselinePrompt(question){return `${BASELINE_SYSTEM_PROMPT}\n\nKNOWLEDGE BASE:\n${loadAll()}\n\nCUSTOMER QUESTION:\n${question}`}
const prices = { baseline:{input:0.15,output:0.60}, small:{input:0.08,output:0.32} }; // illustrative $/million-token defaults; override for actual provider.
function evaluate(questions) {
  const rows=[];
  for(const question of questions){
    const baseIn=estimateTokens(baselinePrompt(question)), start=Date.now(), result=answer(question), latency=(Date.now()-start)/1000;
    const hits=retrieve(question,3), optimizedContext=hits.map(e=>`${e.id}: ${e.text}`).join('\n');
    const optIn=estimateTokens(`${SYSTEM_PROMPT}\n${optimizedContext}\n${question}`), out=result.route==='retrieval'?estimateTokens(result.answer):estimateTokens(result.answer);
    rows.push({question,baseline:{input_tokens:baseIn,output_tokens:out,latency_s:latency},mine:{input_tokens:optIn,output_tokens:out,latency_s:latency,sources:result.sources,route:result.route},answer:result.answer});
  }
  return rows;
}
function summarize(rows){
  const avg=k=>rows.reduce((s,r)=>s+r.mine[k],0)/Math.max(1,rows.length);
  const baselineInput=rows.reduce((s,r)=>s+r.baseline.input_tokens,0)/Math.max(1,rows.length), baselineOutput=rows.reduce((s,r)=>s+r.baseline.output_tokens,0)/Math.max(1,rows.length);
  // Cost is a transparent estimate for an LLM architecture, not a bill: current demo uses no LLM.
  const cost=(i,o,p)=>+(1000*(i*p.input+o*p.output)/1e6).toFixed(4);
  return {sample_size:rows.length,baseline:{avg_input_tokens:+baselineInput.toFixed(1),avg_output_tokens:+baselineOutput.toFixed(1),estimated_cost_per_1000:cost(baselineInput,baselineOutput,prices.baseline),avg_latency_s:+(rows.reduce((s,r)=>s+r.baseline.latency_s,0)/Math.max(1,rows.length)).toFixed(4)},mine:{avg_input_tokens:+avg('input_tokens').toFixed(1),avg_output_tokens:+avg('output_tokens').toFixed(1),estimated_cost_per_1000:0,avg_latency_s:+avg('latency_s').toFixed(4),runtime_llm_cost:0},cost_note:'Illustrative baseline cost uses the configurable $0.15/$0.60 per million input/output token rates. “Mine” runs locally with retrieval and fixed responses; the comparable LLM cost is zero because no model is called. Replace rates and run with a real provider before claiming provider savings.',rates_usd_per_million:prices};
}
module.exports={SYSTEM_PROMPT,BASELINE_SYSTEM_PROMPT,loadAll,retrieve,answer,baselinePrompt,evaluate,summarize,estimateTokens};
