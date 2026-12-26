// Rebuild the bundled Rust/WASM editor from the pinned MIT-licensed upstream.
// Needs wasm32-unknown-unknown, wasm-bindgen-cli 0.2.130 and WASI_SDK 35.
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,copyFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(fileURLToPath(new URL('..',import.meta.url))),out=join(root,'assets/lv-studio');
const revision='46820f46a577bcbad0b2c8a5cd1b5c603ecc3447';
if(!process.env.WASI_SDK)throw Error('Set WASI_SDK to wasi-sdk 35. Install wasm-bindgen-cli 0.2.130 and the wasm32-unknown-unknown Rust target first.');
const temp=await mkdtemp(join(tmpdir(),'pinway-lv-build-')),source=join(temp,'source');
const run=(command,args,cwd=source)=>execFileSync(command,args,{cwd,stdio:'inherit',env:{...process.env,CARGO_TARGET_DIR:join(root,'.toolchain/lv-studio-target')}});
try{
 run('git',['clone','--filter=blob:none','--no-checkout','https://github.com/georgewoodall82/lv-studio.git',source],root);
 run('git',['checkout','--detach',revision]);run('git',['apply',join(root,'scripts/lv-studio-pinway.patch')]);
 run('bash',['web/build.sh']);await mkdir(out,{recursive:true});
 run(process.execPath,[join(root,'scripts/collect-lvgl-notices.mjs'),source],root);
 const hashes={};for(const name of ['lv-studio.js','lv-studio_bg.wasm']){await copyFile(join(source,'web/dist',name),join(out,name));hashes[name]=createHash('sha256').update(await readFile(join(out,name))).digest('hex');}
 await writeFile(join(out,'source.json'),JSON.stringify({repository:'https://github.com/georgewoodall82/lv-studio',revision,version:'0.8.2',lvgl:'9.6.0',patch:'scripts/lv-studio-pinway.patch',sha256:hashes},null,2)+'\n');
 console.log('Built Pinway Display LVGL engine.');
}finally{await rm(temp,{recursive:true,force:true});}
