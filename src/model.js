import {FOCUS_MINUTES} from './pomodoro.js';

export const clone = value => structuredClone(value);
const youtubeHosts = new Set(['youtube.com','www.youtube.com','m.youtube.com']);
const youtubeShortHosts = new Set(['youtu.be','www.youtu.be']);

export function parseYouTubeUrl(value) {
  if(typeof value!=='string')return null;
  let link;
  try { link = new URL(value); } catch { return null; }
  if(link.protocol!=='https:' || link.username || link.password || link.port)return null;
  let id;
  if(youtubeShortHosts.has(link.hostname)){
    id = link.pathname.match(/^\/([^/]+)\/?$/)?.[1];
  }else if(youtubeHosts.has(link.hostname)){
    id = link.pathname==='/watch' ? link.searchParams.get('v')
      : link.pathname.match(/^\/shorts\/([^/]+)\/?$/)?.[1];
  }
  if(!id || !/^[A-Za-z0-9_-]{11}$/.test(id))return null;
  return {id,url:`https://www.youtube.com/watch?v=${id}`};
}
export const MAX_COLUMNS = 8;
export const MIN_CARD_TEXT = 12;
export const MAX_CARD_TEXT = 22;
export const JOB_STATES = Object.freeze({todo:'To do', doing:'Doing', done:'Done'});
export const TODAY_SECTIONS = Object.freeze({'big-3':'Big 3', rest:'The Rest'});
export const TODAY_BIG_LIMIT = 3;
export const MONTH_TASK_LIMIT = 3;
export const WEEK_DAYS = Object.freeze(['Sun','Mon','Tue','Wed','Thu','Fri','Sat']);
export const WEEK_DAY_LINE_LIMIT = 3;
export const weekDayLineCount = text => text.split(/\r\n?|\n/).length;
export const PRIORITY_QUADRANTS = Object.freeze({
  'do-now':'Do Now', plan:'Plan', 'hand-off':'Hand Off', drop:'Drop'
});
const PROJECT_LIGHT_BLUE = '#9bc8eb';
const PROJECT_BLUE = '#7399ff';
const PROJECT_COLORS = ['#ffd75e',PROJECT_LIGHT_BLUE,PROJECT_BLUE,'#ffa3be','#c7e59b','#c6b8f7','#ffa79e','#8fe0b0'];
const projectNameKey = name => name.trim().toLowerCase();

export function nextProjectColor(projects) {
  const used = new Set(projects.map(project=>project.color));
  const paletteColor = PROJECT_COLORS.find(color=>!used.has(color));
  if (paletteColor) return paletteColor;
  for (let index=0; index<0x1000000; index++) {
    const color = '#' + ((index * 0x9e3779 + 0xbdd7ee) % 0x1000000).toString(16).padStart(6,'0');
    if (!used.has(color)) return color;
  }
  throw Error('No project colors are available.');
}

export function setProjectName(projects,name,exceptId) {
  const trimmed = name.trim();
  if (!trimmed) throw Error('Enter a project name.');
  if (projects.some(project=>project.id!==exceptId && projectNameKey(project.name)===projectNameKey(trimmed))) {
    throw Error('A project with that name already exists.');
  }
  return trimmed;
}

export function deleteProject(state,id) {
  state.projects = state.projects.filter(project=>project.id!==id);
  for (const card of state.cards) {
    if (card.projectId===id) card.projectId=null;
  }
}

export function matchesProject(card,selection) {
  return selection===null || selection.has(card.projectId);
}

export function activeBoardCards(state,boardId) {
  return state.cards.filter(card=>card.boardId===boardId && card.archivedAt===undefined);
}

export function duplicateCardDraft(source) {
  const card=clone(source);
  if(card.id==='today' && card.type==='checklist'){
    card.type='today';
    card.items.forEach((item,index)=>{item.label=index<TODAY_BIG_LIMIT?'big-3':'rest';});
  }
  card.id=crypto.randomUUID();
  const suffix=' (copy)';
  card.title=card.title.slice(0,200-suffix.length).replace(/[\uD800-\uDBFF]$/u,'').trimEnd()+suffix;
  card.pinned=false;
  delete card.archivedAt;
  for(const item of card.items)item.id=crypto.randomUUID();
  return card;
}

export function archiveCard(state,cardId,archivedAt=new Date().toISOString()) {
  const card=state.cards.find(card=>card.id===cardId && card.archivedAt===undefined);
  if(!card)throw Error('This card is no longer active.');
  card.archivedAt=archivedAt;
}

export function restoreCard(state,cardId,boardId) {
  const card=state.cards.find(card=>card.id===cardId && card.archivedAt!==undefined);
  if(!card)throw Error('This card is no longer in the archive.');
  if(!state.boards.some(board=>board.id===boardId))throw Error('Choose a board to restore this card to.');
  card.boardId=boardId;
  if(!state.projects.some(project=>project.id===card.projectId))card.projectId=null;
  delete card.archivedAt;
}

export function migrateProjects(input) {
  const state = clone(input);
  if (!Array.isArray(state?.projects)) return state;
  const legacy = state.projects.filter(project=>project && Object.hasOwn(project,'boardId'));
  if (!legacy.length) return state;
  const ordered = state.projects.filter(project=>project && !Object.hasOwn(project,'boardId'));
  const reserved = new Set(state.projects.filter(project=>typeof project?.name==='string').map(project=>projectNameKey(project.name)));
  const used = new Set(ordered.filter(project=>typeof project.name==='string').map(project=>projectNameKey(project.name)));
  if (!Array.isArray(state.boards) || !Array.isArray(state.cards)) return state;
  for (const project of legacy) {
    if (!state.boards.some(board=>board?.id===project.boardId) || typeof project.name!=='string' || !project.name.trim()) continue;
    const base = project.name.trim();
    let name = base;
    if (used.has(projectNameKey(name))) {
      let suffix = 2;
      do {
        name = `${base} (${suffix++})`;
      } while (used.has(projectNameKey(name)) || reserved.has(projectNameKey(name)));
    }
    project.name = name;
    project.color = nextProjectColor(ordered);
    delete project.boardId;
    ordered.push(project);
    used.add(projectNameKey(name));
  }
  for (const card of state.cards) if (card?.type==='single-todo') card.projectId=null;
  return state;
}
export const MAX_PHOTO_DATA_LENGTH = 650_000;

export function isPhotoSource(value) {
  if (typeof value !== 'string') return false;
  if (value.startsWith('data:')) {
    return value.length <= MAX_PHOTO_DATA_LENGTH
      && /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}
export const POST_IT_COLORS = Object.freeze({
  amber: '#ffd75e',
  magenta: '#ffa3be',
  cobalt: '#8fc5f7',
  lime: '#c7e59b',
  purple: '#c6b8f7',
  red: '#ffa79e',
  green: '#8fe0b0',
  slate: '#d2d2d8',
  'light blue': PROJECT_LIGHT_BLUE,
  'project blue': PROJECT_BLUE,
});

export function postItBackground(color,projectColor) {
  if(color==='project')return projectColor??POST_IT_COLORS.amber;
  return Object.hasOwn(POST_IT_COLORS,color)?POST_IT_COLORS[color]:POST_IT_COLORS.amber;
}

export function cardTextSize(board, count, columnWidth) {
  return board.cardTextSizes?.[count] ?? Math.max(MIN_CARD_TEXT, Math.min(16, Math.round(columnWidth / 18)));
}

export function displayColumnCount(preference, visibleCount, width) {
  if (preference != null) return preference;
  const capacity = width <= 460 ? 1 : width <= 740 ? 2 : width <= 1000 ? 3
    : width < 1450 ? 4 : Math.min(MAX_COLUMNS, 5 + Math.floor((width - 1450) / 240));
  return Math.max(1, Math.min(visibleCount, capacity));
}
export function parseItems(text,type,previous){
  const remaining=[...previous];
  return text.split('\n').filter(x=>x.trim()).map((line,i)=>{
    let label='',value=line;
    if(type==='week'){const split=line.indexOf('|');if(split>=0){label=line.slice(0,split).trim();value=line.slice(split+1).trim();}else label=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i%7];}
    value=value.replaceAll(' ⏎ ','\n');
    const index=remaining.findIndex(x=>x.text===value&&(!label||x.label===label));
    const old=index<0?null:remaining.splice(index,1)[0];
    return {id:old?.id||crypto.randomUUID(),text:value,label,done:old?.done||false};
  });
}
export function validateState(s) {
  const fail = () => { throw new Error('Invalid board file. Please choose a Cardboard version 1 export.'); };
  if (!s || s.version !== 1 || !Array.isArray(s.boards) || !s.boards.length || !Array.isArray(s.projects) || !Array.isArray(s.cards)) fail();
  const ids = new Set();
  const id = v => { if (typeof v !== 'string' || !v || ids.has(v)) fail(); ids.add(v); };
  const str = v => {if(typeof v !== 'string') fail();};
  for(const b of s.boards){id(b.id);str(b.name);if(!b.name.trim())fail();}
  const boards=new Set(s.boards.map(b=>b.id));
  const names = new Set();
  const colors = new Set();
  for (const p of s.projects) {
    id(p.id);
    str(p.name);
    const key = projectNameKey(p.name);
    if (!key || names.has(key) || typeof p.color!=='string' || !/^#[0-9a-f]{6}$/.test(p.color)
        || colors.has(p.color) || Object.hasOwn(p,'boardId')) fail();
    names.add(key);
    colors.add(p.color);
  }
  for(const c of s.cards){
    id(c.id);str(c.title);str(c.body);str(c.date);
    const archived=c.archivedAt!==undefined;
    if(archived){
      if(typeof c.archivedAt!=='string')fail();
      const time=Date.parse(c.archivedAt);
      if(!Number.isFinite(time)||new Date(time).toISOString()!==c.archivedAt)fail();
    }
    if(typeof c.boardId!=='string'||!c.boardId||!c.title.trim()||(!archived&&!boards.has(c.boardId))||!['note','checklist','today','week','week-card','month','link','youtube','post-it','photo','single-todo','pomodoro','job-tracker','priorities'].includes(c.type)||typeof c.pinned!=='boolean'||!Array.isArray(c.items))fail();
    if (c.type === 'pomodoro' && c.pomodoroMinutes !== undefined && !FOCUS_MINUTES.includes(c.pomodoroMinutes)) fail();
    if (c.type === 'single-todo' && c.todoDone !== undefined && typeof c.todoDone !== 'boolean') fail();
    if (c.type === 'photo') {
      if (c.photoSubtitle !== undefined && (typeof c.photoSubtitle !== 'string' || c.photoSubtitle.length > 160)) fail();
      if (c.photoSource !== undefined && c.photoSource !== '' && !isPhotoSource(c.photoSource)) fail();
    }
    if (c.postItColor !== undefined && c.postItColor!=='project'
      && (typeof c.postItColor !== 'string' || !Object.hasOwn(POST_IT_COLORS,c.postItColor))) fail();
    if (c.postItAlignment !== undefined && !['left','center'].includes(c.postItAlignment)) fail();
    if(c.date && (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)||Number.isNaN(Date.parse(c.date))))fail();
    if (c.projectId!==null && (typeof c.projectId!=='string'||!c.projectId||c.type==='single-todo' || (!archived&&!s.projects.some(p=>p.id===c.projectId)))) fail();
    if(c.url!==undefined){str(c.url);if(c.url){try{const u=new URL(c.url);if(!['https:','http:'].includes(u.protocol)||!u.hostname)fail();}catch{fail();}}}
    if(c.type==='youtube' && !parseYouTubeUrl(c.url))fail();
    for(const item of c.items){
      id(item.id);str(item.text);if(typeof item.done!=='boolean')fail();if(item.label!==undefined)str(item.label);
      if(c.type==='job-tracker' && (!item.text.trim() || typeof item.jobState!=='string'
        || !Object.hasOwn(JOB_STATES,item.jobState) || item.done!==(item.jobState==='done')))fail();
      if(c.type==='priorities' && (!item.text.trim() || typeof item.quadrant!=='string'
        || !Object.hasOwn(PRIORITY_QUADRANTS,item.quadrant) || item.done))fail();
      if(c.type==='today' && (!item.text.trim() || !Object.hasOwn(TODAY_SECTIONS,item.label)))fail();
      if(c.type==='week-card' && (!WEEK_DAYS.includes(item.label) || weekDayLineCount(item.text)>WEEK_DAY_LINE_LIMIT))fail();
      if(c.type==='month'){
        if(!item.text.trim() || !['task','date'].includes(item.label))fail();
        if(item.label==='date'){
          str(item.date);
          if(item.done || (item.date && !isMonthDate(item.date)))fail();
        }
      }
    }
    if(c.type==='today' && c.items.filter(item=>item.label==='big-3').length>TODAY_BIG_LIMIT)fail();
    if(c.type==='week-card' && new Set(c.items.map(item=>item.label)).size!==c.items.length)fail();
    if(c.type==='month' && c.items.filter(item=>item.label==='task').length>MONTH_TASK_LIMIT)fail();
  }
  for (const board of s.boards) {
    if (board.cardTextSizes !== undefined) {
      const sizes = board.cardTextSizes;
      if (!sizes || typeof sizes !== 'object' || Array.isArray(sizes)) fail();
      for (const [count, size] of Object.entries(sizes)) {
        if (!/^[1-8]$/.test(count) || !Number.isInteger(size)
            || size < MIN_CARD_TEXT || size > MAX_CARD_TEXT) fail();
      }
    }
    if (board.columnPreference != null && (!Number.isInteger(board.columnPreference)
      || board.columnPreference < 1 || board.columnPreference > MAX_COLUMNS)) fail();
    if (board.layouts === undefined) continue;
    if (!board.layouts || typeof board.layouts !== 'object' || Array.isArray(board.layouts)) fail();
    const cards = new Set(activeBoardCards(s,board.id).map(card => card.id));
    for (const [count, columns] of Object.entries(board.layouts)) {
      if (!/^[1-8]$/.test(count) || !Array.isArray(columns) || columns.length !== Number(count)
          || !columns.every(Array.isArray)) fail();
      const ids = columns.flat();
      if (ids.length !== cards.size || new Set(ids).size !== cards.size || !ids.every(id => cards.has(id))) fail();
    }
  }
  return s;
}

function isMonthDate(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().startsWith(value);
}

export function balanceColumns(cards, count) {
  const columns = Array.from({length:count}, () => []);
  const heights = Array(count).fill(0);
  for (const card of cards) {
    const index = heights.indexOf(Math.min(...heights));
    columns[index].push(card.id);
    if (card.type === 'single-todo') {
      heights[index] += 65 + Math.min(40, card.body.length * .34);
    } else {
      heights[index] += 130 + card.body.length * .34
        + card.items.reduce((height, item) => height + Math.max(43, item.text.length * .6), 0)
        + (card.type === 'week' ? 100 : 0)
        + (card.type === 'week-card' ? 90 + (WEEK_DAYS.length-card.items.length)*43 : 0)
        + (card.type === 'month' ? 90 : 0)
        + (card.type === 'youtube' ? 140 : 0)
        + (card.type === 'priorities' ? 100 : 0)
        + (card.type === 'today' ? 88 : 0)
        + (card.type === 'pomodoro' ? 150 : 0)
        + (card.type === 'post-it' || card.type === 'photo' ? 200 : 0);
    }
  }
  return columns;
}

function pinnedFirst(columns, cards) {
  const pinned = new Set(cards.filter(card => card.pinned).map(card => card.id));
  return columns.map(column => [...column].sort((a,b) => Number(pinned.has(b)) - Number(pinned.has(a))));
}

export function getColumns(state, boardId, count) {
  const board = state.boards.find(board => board.id === boardId);
  const cards = activeBoardCards(state,boardId);
  const layouts = board.layouts ?? {};
  if (layouts[count]) return pinnedFirst(layouts[count], cards);
  const wider = Object.keys(layouts).map(Number).sort((a,b)=>a-b).find(size=>size>count);
  if (wider) {
    const columns = Array.from({length:count}, () => []);
    layouts[wider].forEach((column,index) => columns[Math.min(index,count-1)].push(...column));
    return pinnedFirst(columns, cards);
  }
  return balanceColumns([...cards].sort((a,b)=>Number(b.pinned)-Number(a.pinned)), count);
}

export function reconcileLayouts(state) {
  for (const board of state.boards) {
    if (!board.layouts) continue;
    const cards = activeBoardCards(state,board.id);
    const valid = new Set(cards.map(card=>card.id));
    for (const [count, layout] of Object.entries(board.layouts)) {
      const columns = layout.map(column=>column.filter(id=>valid.has(id)));
      const placed = new Set(columns.flat());
      for (const card of cards) {
        if (placed.has(card.id)) continue;
        const shortest = columns.reduce((a,b)=>a.length<=b.length?a:b);
        shortest.push(card.id);
      }
      board.layouts[count] = pinnedFirst(columns, cards);
    }
  }
}

export function moveCardToColumnEnd(state, boardId, count, cardId, destination) {
  return moveInColumns(state, boardId, count, cardId, destination);
}

export function swapCardsInColumns(state, boardId, count, sourceId, targetId) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_COLUMNS) throw Error('Column not found.');
  const board = state.boards.find(board => board.id === boardId);
  const cards = activeBoardCards(state,boardId);
  const source = cards.find(card => card.id === sourceId);
  const target = cards.find(card => card.id === targetId);
  if (!board || !source || !target) throw Error('Card not found on this board.');
  if (source.pinned !== target.pinned) throw Error('Swap cards within the same pinned group.');
  if (sourceId === targetId) return false;

  const columns = getColumns(state, boardId, count);
  (board.layouts ??= {})[count] = columns.map(column =>
    column.map(id => id === sourceId ? targetId : id === targetId ? sourceId : id));
  return true;
}

export function moveInColumns(state, boardId, count, cardId, destination, beforeId) {
  if (!Number.isInteger(count) || count<1 || count>MAX_COLUMNS
      || !Number.isInteger(destination) || destination<0 || destination>=count) throw Error('Column not found.');
  const board = state.boards.find(board=>board.id===boardId);
  const cards=activeBoardCards(state,boardId);
  const card = cards.find(card=>card.id===cardId);
  if (!board || !card) throw Error('Card not found on this board.');
  const columns = getColumns(state, boardId, count);
  const target = columns[destination];
  if (beforeId === undefined) {
    if (card.pinned) throw Error('Unpin this card before moving it to a column.');
    if (target.at(-1) === cardId) return false;
  } else {
    const before = cards.find(card=>card.id===beforeId);
    if (!target.includes(beforeId) || before?.pinned !== card.pinned) throw Error('Move cards within the same pinned group.');
    if (beforeId === cardId) return false;
  }
  const source = columns.find(column=>column.includes(cardId));
  source.splice(source.indexOf(cardId),1);
  target.splice(beforeId === undefined ? target.length : target.indexOf(beforeId),0,cardId);
  (board.layouts ??= {})[count] = columns;
  return true;
}
export function moveCard(state,cardId,targetId){
  const next=clone(state),from=next.cards.findIndex(c=>c.id===cardId),target=next.cards.find(c=>c.id===targetId);
  if(from<0||!target)throw Error('Card not found');
  const card=next.cards[from];
  if(card.boardId!==target.boardId||card.pinned!==target.pinned)throw Error('Move cards within the same board and pinned group.');
  next.cards.splice(from,1);next.cards.splice(next.cards.findIndex(c=>c.id===targetId),0,card);return next;
}
