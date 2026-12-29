// Codex uses TOML; Claude Desktop uses the standard mcpServers JSON object.
export function mcpClientConfig(configuration,client='codex'){
 const server=configuration?.mcpServers?.pinway;
 if(!server)return '';
 if(client==='claude')return JSON.stringify(configuration,null,2);
 const quote=value=>JSON.stringify(value);
 return ['[mcp_servers.pinway]',`command = ${quote(server.command)}`,`args = ${quote(server.args)}`,'','[mcp_servers.pinway.env]',...Object.entries(server.env||{}).map(([key,value])=>`${quote(key)} = ${quote(value)}`)].join('\n');
}
