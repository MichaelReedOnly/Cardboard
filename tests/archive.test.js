import test from 'node:test';
import assert from 'node:assert/strict';
import {activeBoardCards,archiveCard,deleteProject,getColumns,reconcileLayouts,restoreCard,validateState} from '../src/model.js';
import {LocalBoardRepository} from '../src/storage.js';

const archivedAt='2026-12-01T13:00:00.000Z';
const original={id:'card',boardId:'board',projectId:'project',type:'note',title:'Fifth',
  body:'Keep me',date:'2026-12-03',pinned:true,items:[]};
const makeWorkspace=()=>({
  version:1,boards:[{id:'board',name:'Board',layouts:{2:[['card'],[]]}}],
  projects:[{id:'project',name:'Project',color:'#ffd75e'}],cards:[{...original}],
});

test('archive stays out of the active layout and survives saving, reload, and backup import',async()=>{
  let saved=null;
  const repository=new LocalBoardRepository({getItem:()=>saved,setItem:(_key,value)=>{saved=value;}},makeWorkspace());
  const state=await repository.load();
  archiveCard(state,'card',archivedAt);
  reconcileLayouts(state);
  await repository.save(state);
  const reloaded=await repository.load();
  assert.deepEqual(activeBoardCards(reloaded,'board'),[]);
  assert.deepEqual(getColumns(reloaded,'board',2),[[],[]]);
  assert.deepEqual(reloaded.cards,[{...original,archivedAt}]);
  const imported=await repository.importJSON(await repository.exportJSON());
  restoreCard(imported,'card','board');
  reconcileLayouts(imported);
  await repository.save(imported);
  assert.deepEqual(activeBoardCards(await repository.load(),'board'),[original]);
  assert.deepEqual(getColumns(await repository.load(),'board',2),[['card'],[]]);
});

test('restoring to a new board preserves the card and clears deleted project assignments',()=>{
  const state=makeWorkspace();
  archiveCard(state,'card',archivedAt);
  deleteProject(state,'project');
  state.boards=[{id:'new',name:'New board'}];
  assert.doesNotThrow(()=>validateState(state));
  assert.throws(()=>restoreCard(state,'card','board'),/Choose a board/);
  restoreCard(state,'card','new');
  assert.deepEqual(validateState(state).cards,[{...original,boardId:'new',projectId:null}]);
});

test('invalid archive timestamps and duplicate transitions are rejected',()=>{
  const state=makeWorkspace();
  assert.throws(()=>restoreCard(state,'card','board'),/no longer in the archive/);
  archiveCard(state,'card',archivedAt);
  assert.throws(()=>archiveCard(state,'card',archivedAt),/no longer active/);
  reconcileLayouts(state);
  state.cards[0].archivedAt='invalid';
  assert.throws(()=>validateState(state),/Invalid board file/);
});
