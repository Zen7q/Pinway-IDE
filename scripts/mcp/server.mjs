#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import tools from '../../src/mcp-tools.json' with {type:'json'};
const server=new Server({name:'Pinway IDE',version:'0.5.0'},{capabilities:{tools:{}},instructions:'Control the open Pinway app. Start with pinway_project state and pinway_guide. Read documents before changing them; pass their base token to replace. Save the whole project after edits. Code generation does not flash a board. Pinway must be running with AI & MCP enabled.'});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools}));
server.setRequestHandler(CallToolRequestSchema,async(request,extra)=>{
 try{
  if(!tools.some(t=>t.name===request.params.name))throw Error('Unknown Pinway tool.');
  const {endpoint,token}=JSON.parse(await readFile(process.env.PINWAY_MCP_CONNECTION,'utf8'));
  const url=new URL(endpoint);if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.pathname!=='/tools'||!url.port)throw Error('Invalid local Pinway connection.');
  const response=await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({name:request.params.name,arguments:request.params.arguments||{}}),signal:AbortSignal.any([extra.signal,AbortSignal.timeout(125000)]),redirect:'error'});
  if(!response.ok)throw Error(`Pinway connection rejected (${response.status}). Check AI & MCP settings.`);
  const reply=await response.json();if(reply.error)throw Error(reply.error);
  return {content:[{type:'text',text:JSON.stringify(reply.result)}]};
 }catch(error){return {isError:true,content:[{type:'text',text:error.message}]};}
});
server.connect(new StdioServerTransport()).catch(error=>{console.error(error.message);process.exitCode=1;});
