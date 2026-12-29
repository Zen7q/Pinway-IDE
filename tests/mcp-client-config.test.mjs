import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mcpClientConfig} from '../src/mcp-client-config.mjs';
test('Codex TOML preserves Windows/macOS paths, spaces, quotes and Unicode',()=>{
 for(const path of ['/Applications/Pinway IDE.app/Contents/Resources/mcp/pinway-mcp.cjs','C:\\Users\\Андрій\\Pinway IDE\\mcp\\server.cjs','/tmp/a"quoted"file.cjs']){
  const server={command:'node',args:[path],env:{PINWAY_MCP_CONNECTION:path+'.json'}},configuration={mcpServers:{pinway:server}};
  const text=mcpClientConfig(configuration,'codex');const parsed=JSON.parse(execFileSync('python3',['-c','import sys,tomllib,json;print(json.dumps(tomllib.loads(sys.stdin.read())))'],{input:text,encoding:'utf8'}));assert.deepEqual(parsed.mcp_servers.pinway,server);
 }
});
test('Claude Desktop receives complete JSON and disabled access never copies stale config',()=>{
 const configuration={mcpServers:{pinway:{command:'node',args:['/test/server.cjs'],env:{PINWAY_MCP_CONNECTION:'/test/connection.json'}}}};
 assert.deepEqual(JSON.parse(mcpClientConfig(configuration,'claude')),configuration);assert.equal(mcpClientConfig(null,'codex'),'');assert.equal(mcpClientConfig(undefined,'claude'),'');
});
