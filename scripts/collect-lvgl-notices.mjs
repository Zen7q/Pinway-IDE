// Mechanical notice collection for the bundled WASM engine, from its build tree.
import {execFileSync} from 'node:child_process';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
const source=resolve(process.argv[2]||''),out=resolve('assets/lv-studio/notices');
const meta=JSON.parse(execFileSync('cargo',['metadata','--format-version','1','--locked','--filter-platform','wasm32-unknown-unknown'],{cwd:source,maxBuffer:32*1024*1024}));
const ids=new Set(meta.resolve.nodes.map(n=>n.id)),seen=new Set();let text='Dependency notices for the Pinway Display LV Studio WASM engine.\n\n';
for(const p of meta.packages.filter(p=>ids.has(p.id)&&p.source).sort((a,b)=>a.name.localeCompare(b.name))){
 const dir=dirname(p.manifest_path);text+=`\n===== ${p.name} ${p.version} (${p.license||'see source'}) =====\n${p.repository||''}\n`;
 for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.isFile()&&/^(licen[cs]e|copying|notice|copyright)/i.test(entry.name)){const content=await readFile(join(dir,entry.name),'utf8');if(!seen.has(content)){text+=`\n${entry.name}\n${content}\n`;seen.add(content);}}}
}
await mkdir(out,{recursive:true});await writeFile(join(out,'Rust-dependencies.txt'),text);
