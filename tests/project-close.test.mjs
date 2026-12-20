import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../src/ui.js',import.meta.url),'utf8');
const lifecycle=source.slice(source.indexOf('function save(all ='),source.indexOf('async function acceptProject('));
function harness({choice=0,result={},failure}={}) {
  const calls=[];
  const state={project:{archive:'/missing/old.pw'},archiveDirty:true,archiveRevision:1,
    files:new Map(),display:{dirty:false,async save(){},discardChanges(){}},web:{dirty:false,async save(){},discardChanges(){}},designer:{async flushProject(){}},
    projectProfiles:new Map(),localStorage:{setItem(){}},
    async acceptProject(value,session,offerWorkspaces){calls.push(['acceptProject',{value,offerWorkspaces}]);},
    saveQueue:Promise.resolve(),document:{documentElement:{dataset:{workspace:'build'}}},
    isDirty:()=>false,archivePreferences:()=>({}),renderTabs(){},async rememberSession(){},
    markArchiveDirty(){},clearArchiveDirty(){state.archiveDirty=false;},error(e){calls.push(['error',e.message]);},
    async call(action,p){calls.push([action,p]);if(action==='dirtyPrompt')return choice;
      if(action==='projectArchiveDiscard')return {archive:'/missing/old.pw'};
      if(action==='projectArchiveSave'){if(failure)throw Error(failure);return result;}}
  };
  vm.createContext(state);vm.runInContext(lifecycle,state);
  return {state,calls,close:()=>vm.runInContext('canClose()',state)};
}
test('Save closes only after archive write and adopts its replacement path',async()=>{
  const h=harness({result:{archive:'/saved/new.pw',archiveHash:'new'}});
  assert.equal(await h.close(),true);
  assert.equal(h.state.project.archive,'/saved/new.pw');
  assert.equal(h.calls.find(([a])=>a==='projectArchiveSave')[1].recoverMissing,true);
  assert.equal(h.state.archiveDirty,false);
});
test('cancelling replacement Save dialog keeps project open and archive dirty',async()=>{
  const h=harness({result:{cancelled:true}});
  assert.equal(await h.close(),false);
  assert.equal(h.state.archiveDirty,true);
  assert.equal(h.state.project.archive,'/missing/old.pw');
});
test('save failure keeps project open and shows the reason in a native dialog',async()=>{
  const h=harness({failure:'Disk is full'});
  assert.equal(await h.close(),false);
  assert.equal(h.state.archiveDirty,true);
  assert.deepEqual(h.calls.find(([a])=>a==='saveError'),['saveError','Disk is full']);
});

test('Don’t save allows leaving a missing archive without optional workspace installation prompts',async()=>{
  const h=harness({choice:1});
  assert.equal(await h.close(),true);
  assert.equal(h.state.archiveDirty,false);
  assert.equal(h.calls.find(([a])=>a==='acceptProject')[1].offerWorkspaces,false);
  assert.equal(h.calls.some(([a])=>a==='projectArchiveSave'),false);
});
