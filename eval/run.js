const fs=require('node:fs');
const {evaluate,summarize,answer,retrieve}=require('../src/brew-buddy');
const questions=fs.readFileSync(__dirname+'/questions.txt','utf8').split(/\r?\n/).filter(Boolean);
const rows=evaluate(questions);
const expected=fs.readFileSync(__dirname+'/expected.md','utf8');
fs.writeFileSync(__dirname+'/results.json',JSON.stringify({summary:summarize(rows),rows},null,2));
console.log(JSON.stringify(summarize(rows),null,2));
console.log('\nSample routes:');
for(const q of ['How do I make cold brew at home?','Is coffee safe during pregnancy?','Where is my order?','Who won the IPL?']){const a=answer(q);console.log(`- ${q}\n  [${a.route}] ${a.answer} (sources ${a.sources.join(', ')||'none'})`)}
console.log(`\n${rows.length} questions scored for review; no LLM run or human good-answer score is claimed.`);
