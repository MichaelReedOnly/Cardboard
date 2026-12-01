import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalBoardRepository } from '../src/storage.js';
import { moveCard, nextProjectColor, postItBackground, POST_IT_COLORS, validateState, parseItems, parseYouTubeUrl } from '../src/model.js';
const initial = () => ({version:1,boards:[{id:'b',name:'All'}],projects:[],cards:[{id:'a',boardId:'b',title:'First',type:'note',projectId:null,date:'',pinned:false,items:[],body:'hello'},{id:'c',boardId:'b',title:'Second',type:'note',projectId:null,date:'',pinned:false,items:[],body:''}]});
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
test('YouTube links normalize supported formats and reject other destinations', () => {
  const id = 'M7lc1UVf-VE';
  const url = `https://www.youtube.com/watch?v=${id}`;
  for (const link of [url,`https://youtube.com/watch?v=${id}&t=14`,
    `https://m.youtube.com/watch?v=${id}`,`https://www.youtu.be/${id}?si=example`,
    `https://youtu.be/${id}`,`https://youtube.com/shorts/${id}`]) {
    assert.deepEqual(parseYouTubeUrl(link),{id,url});
  }
  for (const link of ['',`http://youtu.be/${id}`,`https://youtube.com.example/watch?v=${id}`,
    `https://user:password@youtube.com/watch?v=${id}`,`https://youtu.be:444/${id}`,
    'https://youtube.com/playlist?list=abc','https://youtube.com/@example',
    'https://youtube.com/watch?v=short',`https://youtu.be/${id}/extra`]) {
    assert.equal(parseYouTubeUrl(link),null);
  }
});

test('YouTube backups preserve card properties and reject invalid video links', async () => {
  const state = initial();
  Object.assign(state.cards[0], {
    type:'youtube',title:'YouTube video',url:'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    body:'Watch later',date:'2026-11-29',pinned:true
  });
  const repo = new LocalBoardRepository(memory(),initial());
  await repo.importJSON(JSON.stringify(state));
  const backup = JSON.parse(await repo.exportJSON());
  assert.deepEqual(backup,state);
  for(const url of [undefined,'','https://example.com/']){
    state.cards[0].url = url;
    await assert.rejects(repo.importJSON(JSON.stringify(state)));
    assert.deepEqual(await repo.load(),backup);
  }
});
test('Month backups preserve task order and date entries', async () => {
  const state = initial();
  Object.assign(state.cards[0], {type:'month',items:[
    {id:'second',text:'Second',label:'task',done:true},
    {id:'first',text:'First',label:'task',done:false},
    {id:'date',text:'Deadline',label:'date',done:false,date:'2026-11-26'},
    {id:'pending',text:'Pending',label:'date',done:false,date:''}
  ]});
  const repo = new LocalBoardRepository(memory(),initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()),state);
  state.cards[0].items[2].date = '2026-02-30';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
});
test('Week cards preserve Sunday-first entries, completion and notes', async () => {
  const state = initial();
  const items = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((label,index)=>({
    id:label, label, text:index===0?'First\nSecond\nThird':'', done:index===0
  }));
  Object.assign(state.cards[0], {type:'week-card', items, body:'Weekly notes'});
  const repo = new LocalBoardRepository(memory(), initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()),state);
  items[0].text += '\nFourth';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
  assert.equal((await repo.load()).cards[0].items[0].text,'First\nSecond\nThird');
  items[0].text = '';
  items[0].label = 'Mon';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
});
test('Today cards round-trip with task order and completion intact', async () => {
  const state = initial();
  Object.assign(state.cards[0], {
    type:'today',
    items:['First','Second','Third','Later'].map((text,index)=>({
      id:`task-${index}`, text, done:index===0, label:index<3?'big-3':'rest'
    }))
  });
  const repo = new LocalBoardRepository(memory(),initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()),state);
  state.cards[0].items[3].label = 'big-3';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
  assert.equal((await repo.load()).cards[0].items[3].label,'rest');
});
test('Priorities backups preserve quadrants and reject unsupported quadrants', async () => {
  const state = initial();
  const items = ['do-now','plan','hand-off','drop'].map(quadrant => ({
    id:quadrant, text:`Task ${quadrant}`, done:false, quadrant
  }));
  Object.assign(state.cards[0], {type:'priorities', items});
  Object.assign(state.cards[1], {type:'priorities', items:[]});
  const repo = new LocalBoardRepository(memory(), initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()), state);
  items[0].quadrant = 'urgent';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
  assert.equal((await repo.load()).cards[0].items[0].quadrant, 'do-now');
});
test('job tracker backups preserve all three states and reject unknown states', async () => {
  const state = initial();
  const items = ['todo','doing','done'].map(jobState => ({
    id:jobState, text:`Job ${jobState}`, done:jobState==='done', jobState
  }));
  Object.assign(state.cards[0], {type:'job-tracker', items});
  Object.assign(state.cards[1], {type:'job-tracker', items:[]});
  const repo = new LocalBoardRepository(memory(), initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()), state);
  items[0].jobState = 'waiting';
  await assert.rejects(repo.importJSON(JSON.stringify(state)));
  assert.equal((await repo.load()).cards[0].items[0].jobState, 'todo');
});
test('Pomodoro backups preserve presets and reject invalid presets without replacing the board', async () => {
  const state = initial();
  const repo = new LocalBoardRepository(memory(), initial());
  assert.deepEqual(await repo.load(), initial());
  Object.assign(state.cards[0], {type:'pomodoro', pomodoroMinutes:45});
  state.cards[1].type = 'pomodoro';
  await repo.importJSON(JSON.stringify(state));
  const backup = JSON.parse(await repo.exportJSON());
  assert.deepEqual(backup, state);
  for (const minutes of ['25', 0, 30, null]) {
    state.cards[0].pomodoroMinutes = minutes;
    await assert.rejects(repo.importJSON(JSON.stringify(state)));
    assert.deepEqual(await repo.load(), backup);
  }
});
test('single to-do backup preserves completion and text beyond three lines',async()=>{
  const state = initial();
  const body = ['First line','Second line','Third line','Fourth line'].join('\n');
  Object.assign(state.cards[0], {type:'single-todo',body,todoDone:true});
  const repo = new LocalBoardRepository(memory(),initial());
  await repo.importJSON(JSON.stringify(state));
  assert.deepEqual(JSON.parse(await repo.exportJSON()).cards[0],state.cards[0]);
  state.cards[0].todoDone = 'true';
  await assert.rejects(()=>repo.save(state));
  assert.equal((await repo.load()).cards[0].body,body);
});
test('Photo backups preserve a device image and a separate URL photo',async()=>{
  const state = initial();
  Object.assign(state.cards[0], {
    type:'photo', photoSubtitle:'From my device', body:'A description',
    photoSource:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT1sAAAAASUVORK5CYII=',
  });
  Object.assign(state.cards[1], {
    type:'photo', photoSubtitle:'From the web', photoSource:'https://example.com/photo.jpg',
  });
  const original = new LocalBoardRepository(memory(),initial());
  await original.save(state);
  const restored = new LocalBoardRepository(memory(),initial());
  await restored.importJSON(await original.exportJSON());
  assert.deepEqual(await restored.load(),state);
});

test('a backup with an invalid Photo source preserves the saved board',async()=>{
  const repo = new LocalBoardRepository(memory(),initial());
  const bad = initial();
  bad.cards[0].type = 'photo';
  for (const photoSource of ['javascript:alert(1)','data:image/svg+xml;base64,PHN2Zz4=', 'https://', 'https://user:pass@example.com/image.jpg']) {
    bad.cards[0].photoSource = photoSource;
    await assert.rejects(()=>repo.importJSON(JSON.stringify(bad)));
  }
  assert.deepEqual(await repo.load(),initial());
});
test('Post-it text and styling survive backup and restore', async()=>{
  const state = initial();
  Object.assign(state.cards[0], {type:'post-it', body:'First line\nSecond line',
    postItColor:'lime', postItAlignment:'center'});
  const repo = new LocalBoardRepository(memory(),initial());
  await repo.save(state);
  const restored = new LocalBoardRepository(memory(),initial());
  await restored.importJSON(await repo.exportJSON());
  assert.deepEqual(await restored.load(),state);
});

test('Post-it styling is optional and invalid styles are rejected',()=>{
  const state = initial();
  state.cards[0].type = 'post-it';
  assert.doesNotThrow(()=>validateState(state));
  state.cards[0].postItColor = 'constructor';
  assert.throws(()=>validateState(state));
  state.cards[0].postItColor = 'amber';
  state.cards[0].postItAlignment = 'right';
  assert.throws(()=>validateState(state));
});
test('Post-it swatches cover the default project colors and preserve legacy shades',()=>{
  const projects=[];
  for(let i=0;i<8;i++){
    const color=nextProjectColor(projects);
    assert.ok(Object.values(POST_IT_COLORS).includes(color));
    projects.push({color});
  }
  assert.equal(postItBackground('cobalt'),'#8fc5f7');
  assert.equal(postItBackground('slate'),'#d2d2d8');
});

test('Post-it project color follows the assigned shade and survives backup and restore',async()=>{
  const state=initial();
  Object.assign(state.cards[0],{type:'post-it',postItColor:'project'});
  const repo=new LocalBoardRepository(memory(),initial());
  await repo.save(state);
  const restored=await repo.importJSON(await repo.exportJSON());
  assert.equal(restored.cards[0].postItColor,'project');
  assert.equal(postItBackground('project','#123456'),'#123456');
  assert.equal(postItBackground('project','#654321'),'#654321');
  assert.equal(postItBackground('project'),POST_IT_COLORS.amber);
});
test('saved edits survive a new repository instance',async()=>{const store=memory();const repo=new LocalBoardRepository(store,initial());let s=await repo.load();s.cards[0].title='Changed';await repo.save(s);assert.equal((await new LocalBoardRepository(store,initial()).load()).cards[0].title,'Changed');});
test('reads are isolated from unsaved edits',async()=>{const repo=new LocalBoardRepository(memory(),initial());const s=await repo.load();s.cards[0].title='Unsaved';assert.equal((await repo.load()).cards[0].title,'First');});
test('invalid imports preserve existing data',async()=>{const repo=new LocalBoardRepository(memory(),initial());await repo.save(initial());const bad=initial();bad.cards[0].boardId='missing';await assert.rejects(()=>repo.importJSON(JSON.stringify(bad)));assert.equal((await repo.load()).cards[0].boardId,'b');});
test('duplicate IDs and invalid items are rejected',()=>{let s=initial();s.cards[1].id='a';assert.throws(()=>validateState(s));s=initial();s.cards[0].items=[{id:'i',text:3,done:false}];assert.throws(()=>validateState(s));});
test('write failures propagate and preserve last saved state',async()=>{const store=memory();const repo=new LocalBoardRepository(store,initial());await repo.save(initial());store.setItem=()=>{throw Error('Storage full')};const next=initial();next.cards[0].title='Lost';await assert.rejects(()=>repo.save(next),/Storage full/);assert.equal((await repo.load()).cards[0].title,'First');});
test('corrupt saved data is reported rather than reset',async()=>{const store=memory();store.setItem('cardboard.v1','{bad');await assert.rejects(()=>new LocalBoardRepository(store,initial()).load(),/saved board/i);});
test('reorder preserves card IDs and pinned grouping',()=>{const s=initial();s.cards.unshift({...s.cards[0],id:'pin',pinned:true});const next=moveCard(s,'c','a');assert.deepEqual(next.cards.map(c=>c.id),['pin','c','a']);assert.deepEqual(s.cards.map(c=>c.id),['pin','a','c']);assert.throws(()=>moveCard(s,'a','pin'));});
test('export import round trip preserves content',async()=>{const repo=new LocalBoardRepository(memory(),initial());await repo.importJSON(JSON.stringify(initial()));assert.deepEqual(JSON.parse(await repo.exportJSON()),initial());});
test('malformed link imports are rejected before replacing saved data',async()=>{const repo=new LocalBoardRepository(memory(),initial());await repo.save(initial());const bad=initial();bad.cards[0].url='https://';await assert.rejects(()=>repo.importJSON(JSON.stringify(bad)));assert.equal((await repo.load()).cards[0].url,undefined);});
test('duplicate checklist lines get distinct IDs and preserve individual completion',()=>{const old=[{id:'i1',text:'Repeat',label:'',done:true},{id:'i2',text:'Repeat',label:'',done:false}];const items=parseItems('Repeat\nRepeat\nRepeat','checklist',old);assert.equal(new Set(items.map(x=>x.id)).size,3);assert.deepEqual(items.slice(0,2).map(x=>x.done),[true,false]);assert.equal(items[2].done,false);});
