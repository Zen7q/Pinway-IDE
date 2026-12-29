import {checkBase,version,relativePath} from './automation-version.mjs';
import {guide} from './automation-guide.mjs';
export function createAutomation(host){
 let queue=Promise.resolve();
 async function execute(name,args){
  if(name==='pinway_guide')return guide;
  if(name==='pinway_project'&&args.action==='state')return host.state();
  if(host.busy())throw Error('Pinway is busy. Finish the current dialog or operation and retry.');
  if(name==='pinway_project'){
   if(args.action==='state')return host.state();
   if(['create','open'].includes(args.action)){if(host.dirty())throw Error('Save the current project before switching.');return host.projectAction(args);}
  }
  const project=host.project();if(!project||args.root!==project.root)throw Error('Active project changed. Read pinway_project state and use its root.');
  if(name==='pinway_project')return host.projectAction(args);
  if(name==='pinway_files'){
   if(args.action==='list')return host.call('projectFiles');
   const path=relativePath(args.path),file=project.root+'/'+path;
   if(path.split('/').some(p=>p.startsWith('.')||['node_modules','build','dist'].includes(p)))throw Error('This project path is managed by Pinway. Use workspace tools.');
   if(args.action==='read')return host.readFile(file);
   if(args.action==='write'){
    if(typeof args.content!=='string'||new TextEncoder().encode(args.content).length>4*1024*1024)throw Error('Code file must be text up to 4 MB.');
    return host.writeFile(file,args.content,args.base);
   }
   if(args.action==='rename'||args.action==='trash'){
    const current=await host.readFile(file);await checkBase(current.content,args.base);
    return host.fileAction(args.action,file,args.name,current.content);
   }
   throw Error('Unknown Code operation.');
  }
  const workspace={pinway_build:'build',pinway_display:'display',pinway_web:'web'}[name];
  if(!workspace)throw Error('Unknown Pinway tool.');
  await host.loadWorkspace(workspace);
  if(project!==host.project())throw Error('Active project changed.');
  return host.workspace(workspace).automation(args.action,args);
 }
 return {
  execute,
  receive(request){
   const pending=queue.catch(()=>{}).then(async()=>{
    if(!await host.call('mcpActive',request.id))return;
    try{const result=await execute(request.name,request.arguments);await host.call('mcpReply',{id:request.id,result:result??null});}
    catch(error){await host.call('mcpReply',{id:request.id,error:error.message||String(error)});}
   });queue=pending;return pending;
  }
 };
}
export {version};
