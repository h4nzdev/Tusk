import fs from 'node:fs'; import path from 'node:path';
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)])}
for(const f of walk('src').filter(x=>x.endsWith('.jsx'))){
  let t=fs.readFileSync(f,'utf8'); if(!t.includes('Github'))continue;
  const rel=path.relative(path.dirname(f),'src/components/GithubIcon.jsx').replace(/\\/g,'/').replace(/^([^.])/,'./$1');
  // remove Github from lucide import
  t=t.replace(/\bGithub,\s*/g,'').replace(/,\s*Github\b/g,'').replace(/\bGithub\b,\s*/g,'');
  // if lucide import now empty braces, remove line later manually
  if(!t.includes('GithubIcon')){
    t=t.replace(/(from 'lucide-react')/, `$1\nimport { GithubIcon } from '${rel.startsWith('.')?rel:'./'+rel}'`);
  }
  t=t.replace(/\bGithub\b/g,'GithubIcon');
  // fix double import if GithubIcon already (GithubIcon contains Github? word boundary won't match inside GithubIcon)
  fs.writeFileSync(f,t); console.log('fixed',f,'rel',rel);
}
