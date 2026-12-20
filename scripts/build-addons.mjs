import { build } from 'esbuild';
import { mkdir, copyFile, readFile, cp } from 'node:fs/promises';
for (const [id, source, css] of [['build', 'designer', 'designer.css'], ['display', 'display', 'display.css'], ['web', 'web', 'web.css']]) {
  const directory = `.toolchain/addons/${id}`;
  await mkdir(directory, { recursive: true });
  await build({ entryPoints: [`src/${source}/workspace.js`], bundle: true, format: 'esm',
    minify: true, loader:{'.svg':'text'}, target: 'safari15', outfile: `${directory}/workspace.js` });
  await copyFile(`src/${css}`, `${directory}/workspace.css`);
  if(id==='build'){
    await copyFile('assets/build-boards/ATTRIBUTION.md',`${directory}/BOARD-ATTRIBUTION.md`);
    await copyFile('assets/build-esp/README.md',`${directory}/ESP-BOARDS.md`);
    await cp('assets/build-esp/licenses',`${directory}/esp-board-licenses`,{recursive:true});
    await copyFile('licenses/fritzing-graphics-LICENSE.txt',`${directory}/fritzing-graphics-LICENSE.txt`);
  }
}
console.log('Built separate Build and Display modules.');
