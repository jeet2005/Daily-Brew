const fs=require('node:fs');const path=require('node:path');const entries=require('../src/knowledge');const dir=path.join(__dirname,'..','kb');
for(const e of entries){const lines=[`id: ${e.id}`,`topic: ${e.topic}`,`aliases: ${JSON.stringify(e.aliases)}`,`text: ${JSON.stringify(e.text)}`];fs.writeFileSync(path.join(dir,`${e.id}.yaml`),lines.join('\n')+'\n')}
for(const name of fs.readdirSync(dir)){if(/^kb-\d+\.yaml$/.test(name)&&!entries.some(e=>`${e.id}.yaml`===name))fs.unlinkSync(path.join(dir,name))}
console.log(`Wrote ${entries.length} valid UTF-8 KB YAML entries.`);
