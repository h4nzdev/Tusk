import fs from 'node:fs'; import path from 'node:path';
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)])}
const files=walk('src').filter(f=>/\.(jsx|js)$/.test(f));
const used=new Set();
for(const f of files){const t=fs.readFileSync(f,'utf8');
 // template literals and strings inside className
 for(const m of t.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|"([^"]*)")/g)){let s=m[1]||m[2]||''; s=s.replace(/\$\{[^}]*\}/g,' '); s.split(/\s+/).forEach(c=>{if(/^[a-zA-Z0-9_:-]+$/.test(c))used.add(c)})}
 // template literal parts like `badge--${x}` -> add prefix handled by static patterns below
 for(const m of t.matchAll(/`([a-z][a-z0-9_-]*(?:__|--)[a-z0-9_-]*)[^`]*\$\{/g)) used.add(m[1]);
 // quoted strings that look like classes
 for(const m of t.matchAll(/"([a-z][a-z0-9_-]*(?:__[a-z0-9_-]+|--[a-z0-9_-]+)[a-z0-9_-]*)"/g)) used.add(m[1]);
}
const css=['src/styles/layout.css','src/styles/ui.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
const styled=new Set([...css.matchAll(/\.([a-zA-Z][a-zA-Z0-9_-]*)/g)].map(m=>m[1]));
// dynamic prefixes: classes ending -- will be matched by prefix
const dynPrefixes=new Set([...css.matchAll(/\.([a-zA-Z][a-zA-Z0-9_-]*)(?=\s*[,{:])/g)].map(m=>m[1]));
function covered(c){ if(styled.has(c))return true; // prefix--* dynamic
 for(const s of styled){ if(c.startsWith(s+'--')||c.startsWith(s+'__')) { /* need exact base? */ } }
 // check css contains c as prefix before -- or __ or :
 if(new RegExp('\\\\.'+c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=[\\\\s{:.,])').test(css))return true;
 return false;}
const missing=[...used].filter(c=>!covered(c)&&!c.startsWith('is-')&&!['active'].includes(c)).sort();
console.log('USED',used.size,'STYLED',styled.size);
console.log('MISSING:\n'+missing.join('\n'));
