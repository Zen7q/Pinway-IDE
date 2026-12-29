const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'scripts/build-addons.mjs')], { cwd: root, stdio: 'inherit' });
const output = path.join(root, 'dist/tauri-ui');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const name of ['index.html', 'design-tokens.css', 'studio.css', 'style.css', 'ui.bundle.js', 'tauri-bridge.js']) {
  fs.copyFileSync(path.join(root, 'src', name), path.join(output, name));
}

fs.copyFileSync(path.join(root, 'assets/Pinway.png'), path.join(output, 'Pinway.png'));
const lvgl = path.join(root,'assets/lv-studio');
const lvglSource = JSON.parse(fs.readFileSync(path.join(lvgl,'source.json'),'utf8'));
for (const [name, expected] of Object.entries(lvglSource.sha256)) {
  const digest = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(lvgl,name))).digest('hex');
  if (digest !== expected) throw new Error('LV Studio resource checksum mismatch: '+name);
}
fs.cpSync(lvgl,path.join(output,'lv-studio'),{recursive:true});

fs.mkdirSync(path.join(root,"dist/mcp"),{recursive:true});
require("esbuild").buildSync({entryPoints:[path.join(root,"scripts/mcp/server.mjs")],bundle:true,platform:"node",format:"cjs",target:"node22",outfile:path.join(root,"dist/mcp/pinway-mcp.cjs")});
