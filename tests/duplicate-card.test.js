import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateCardDraft,parseItems,validateState} from '../src/model.js';
import {LocalBoardRepository} from '../src/storage.js';

const checklist={id:'card',boardId:'board',projectId:'project',type:'checklist',title:'Checklist',
  body:'Notes',date:'2026-12-03',pinned:true,items:[
    {id:'first',text:'A',done:true},{id:'second',text:'B',done:false},
  ]};

test('duplicate checklist drafts use independent identities and preserve checked items on save',async()=>{
  let saved=null;
  const initial={
    version:1,boards:[{id:'board',name:'Board'}],
    projects:[{id:'project',name:'Project',color:'#ffd75e'}],cards:[checklist],
  };
  const repository=new LocalBoardRepository({getItem:()=>saved,setItem:(_key,value)=>{saved=value;}},initial);
  const workspace=await repository.load();
  const original=structuredClone(workspace.cards[0]);
  const draft=duplicateCardDraft(workspace.cards[0]);
  assert.deepEqual((await repository.load()).cards,[original]);
  assert.equal(draft.title,'Checklist (copy)');
  assert.equal(draft.projectId,original.projectId);
  assert.equal(draft.boardId,original.boardId);
  assert.equal(draft.date,original.date);
  assert.equal(draft.pinned,false);
  assert.notEqual(draft.id,original.id);
  assert.notDeepEqual(draft.items.map(item=>item.id),original.items.map(item=>item.id));
  draft.items=parseItems('A\nB','checklist',draft.items);
  assert.deepEqual(draft.items.map(item=>item.done),[true,false]);
  workspace.cards.push(draft);
  await repository.save(workspace);
  draft.items[0].done=false;
  assert.deepEqual((await repository.load()).cards[0],original);
  assert.equal((await repository.load()).cards[1].items[0].done,true);
});

test('duplicating the legacy Today card keeps its sections after changing the card ID',()=>{
  const original={...checklist,id:'today',items:Array.from({length:4},(_,i)=>({id:`item-${i}`,text:`Task ${i}`,done:false}))};
  const draft=duplicateCardDraft(original);
  assert.equal(draft.type,'today');
  assert.deepEqual(draft.items.map(item=>item.label),['big-3','big-3','big-3','rest']);
  assert.doesNotThrow(()=>validateState({
    version:1,boards:[{id:'board',name:'Board'}],
    projects:[{id:'project',name:'Project',color:'#ffd75e'}],cards:[original,draft],
  }));
});

test('the suggested title fits the editor and Pomodoro settings are copied',()=>{
  const draft=duplicateCardDraft({...checklist,title:'A'.repeat(192)+'🙂 extra',type:'pomodoro',items:[],pomodoroMinutes:25});
  assert.ok(draft.title.length<=200);
  assert.equal(draft.title,'A'.repeat(192)+' (copy)');
  assert.equal(draft.pomodoroMinutes,25);
});
