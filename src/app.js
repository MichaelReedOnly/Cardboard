import {createSeed} from './seed.js';
import {startBoard,loadLocalBoard} from './board-startup.js';
import {mountAuthScreen} from './auth-view.js';
import {createWorkspaceSession,createEmptyWorkspace} from './workspace-session.js';
import {SaveController,saveSummary,shouldWarnBeforeLeaving,snapshotsEqual} from './save-controller.js';
import {createPendingControlLock,dirtyFormForEvent} from './save-controls.js';
import {parseYouTubeUrl} from './model.js';
import {activeBoardCards,archiveCard,duplicateCardDraft,postItBackground,restoreCard} from './model.js';
import {MONTH_TASK_LIMIT,WEEK_DAYS,WEEK_DAY_LINE_LIMIT,weekDayLineCount} from './model.js';
import {renderRecoveryDialog,recoveryChoicePrompt} from './recovery-view.js';
import {bindSessionLifecycle,openDialogUnderSessionGate} from './session-lifecycle.js';
import {readLocalWorkspaceJSON} from './storage.js';
import {WorkspaceMigration,captureMigrationOwner} from './workspace-migration.js';
import {renderMigrationDialog,migrationConfirmation} from './migration-view.js';
import {createPomodoroStore,DEFAULT_FOCUS_MINUTES,FOCUS_MINUTES,getTimerDisplay,transitionTimer} from './pomodoro.js';
import {createPomodoroView,playPomodoroChime} from './pomodoro-view.js';
import {balanceColumns,cardTextSize,clone,displayColumnCount,getColumns,isPhotoSource,JOB_STATES,MAX_PHOTO_DATA_LENGTH,MAX_CARD_TEXT,MAX_COLUMNS,MIN_CARD_TEXT,POST_IT_COLORS,PRIORITY_QUADRANTS,TODAY_BIG_LIMIT,TODAY_SECTIONS,moveCardToColumnEnd,moveInColumns,parseItems,reconcileLayouts,swapCardsInColumns,deleteProject,matchesProject,migrateProjects,nextProjectColor,setProjectName,validateState} from './model.js';

const paths={photo:'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M11 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M6 21l8-8a2 2 0 0 1 3 0l4 4',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',more:'M5 12h.01 M12 12h.01 M19 12h.01',user:'M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',plus:'M12 4v16 M4 12h16',down:'M6 9l6 6 6-6',close:'M6 6l12 12 M18 6L6 18',check:'M5 12l4 4L19 6',sun:'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',calendar:'M4 5h16v16H4z M8 2v6 M16 2v6 M4 10h16 M8 14h2 M14 14h2 M8 17h2',note:'M6 2h9l4 4v16H6z M14 2v6h5 M9 12h7 M9 15h7 M9 18h5',link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',pin:'M9 3h6 M10 3v6l-4 5h12l-4-5V3 M12 14v7',up:'M6 14l6-6 6 6'};
paths.trash = 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7';
paths.grip = 'M9 6h.01 M15 6h.01 M9 12h.01 M15 12h.01 M9 18h.01 M15 18h.01';
paths.play = 'M8 5l12 7-12 7z';
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]||paths.note);svg.append(p);return svg;}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(label,cls,action,iconName){const b=el('button',cls,iconName?undefined:label);b.type='button';b.setAttribute('aria-label',label);if(label==='Cancel'||cls?.split(' ').includes('close')||cls==='quick-close')b.dataset.saveAllowed='true';if(iconName)b.append(icon(iconName));b.onclick=action;return b;}
function showError(e){
 const dialogError = settings.open && settings.querySelector('.project-save-error');
 if (dialogError) dialogError.textContent = e.message || String(e);
 else toast(e.message||String(e),true);
}
let toastTimer;function toast(text,error=false){const e=document.querySelector('#toast');e.textContent=text;e.className='visible';e.setAttribute('role',error?'alert':'status');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.className='',error?9000:2800);}
let repository,state,boardId,dateFilter='',projectSelection=null,query='',sort='manual',showSearch=false,busy=false,dragId=null;
let storageMode='local',accountInfo=null,boardAuth=null,workspaceSession=null;
let sessionLifecycle=null;
let saveController=null;
let migrationSession=null,pendingImportTicket=null;
let pomodoroStore,pomodoroInterval,pomodoroAudio,pomodoroReplacement;
let pendingPomodoroTestId;
let pomodoroChime=false;
const pomodoroViews=new Map();
const pomodoroTests=new Map();
const dirtyForms=new Set(),lockSaveControls=createPendingControlLock();
const app=document.querySelector('#app'),editor=document.querySelector('#editor'),settings=document.querySelector('#settings');
const saveFeedback=el('section','save-feedback');saveFeedback.hidden=true;saveFeedback.setAttribute('aria-label','Unsaved changes');
const saveAnnouncement=el('div','visually-hidden');saveAnnouncement.setAttribute('role','status');saveAnnouncement.setAttribute('aria-live','polite');
const recoveryDialog=el('dialog','recovery-dialog');
const sessionGate=el('dialog','session-gate');sessionGate.setAttribute('aria-label','Checking your session');
const migrationDialog=el('dialog','migration-dialog');
 migrationDialog.addEventListener('cancel',event=>{event.preventDefault();closeMigration();});
sessionGate.addEventListener('cancel',event=>event.preventDefault());
document.body.append(saveFeedback,saveAnnouncement,recoveryDialog,sessionGate,migrationDialog);
const quickActions = el('dialog','quick-actions');
quickActions.id = 'quick-actions';
quickActions.setAttribute('aria-label','Quick actions');
document.body.append(quickActions);
const openDialogs=new Set();
const sessionNotice=el('section','session-notice');
const sessionNoticeText='Cardboard couldn’t check your session. Edits stay in this tab. Retry to resume saving.';
const sessionMessage=el('p','',sessionNoticeText);
sessionMessage.setAttribute('role','status');
const retrySession=button('Retry','secondary',async()=>{
 if(retrySession.hasAttribute('aria-disabled'))return;
 retrySession.setAttribute('aria-disabled','true');
 try{await sessionLifecycle?.revalidate();}
 finally{retrySession.removeAttribute('aria-disabled');}
});
retrySession.setAttribute('aria-label','Retry account check');
sessionNotice.append(sessionMessage,retrySession);
for(const dialog of [editor,settings,quickActions,recoveryDialog,migrationDialog]){
 dialog.addEventListener('close',()=>{
  if(!dialog.open)openDialogs.delete(dialog);
  syncSessionNotice();
 });
}

const newCardAction = button('New card','quick-pill',()=>{
  quickActions.close();
  openEditor();
});
const columnControls = el('div','column-controls');
columnControls.setAttribute('role','group');
columnControls.setAttribute('aria-label','Column count');
const countOutput = el('output','column-value');
countOutput.setAttribute('aria-live','polite');
const fewer = button('Decrease columns','column-step',()=>setColumnPreference(columnCount()-1));
fewer.textContent = '−';
const more = button('Increase columns','column-step',()=>setColumnPreference(columnCount()+1));
more.textContent = '+';
const auto = button('Auto','quick-pill auto-columns',()=>setColumnPreference(null));
auto.setAttribute('aria-label','Automatic column count');
columnControls.append(fewer,countOutput,more);
const columnRow = el('div','quick-column-row');
columnRow.append(columnControls,auto);
const textControls = el('div','quick-text-controls');
const textLabel = el('label','', 'Card text size');
textLabel.htmlFor = 'card-text-size';
const textSlider = el('input');
textSlider.id = 'card-text-size';
textSlider.type = 'range';
textSlider.min = MIN_CARD_TEXT;
textSlider.max = MAX_CARD_TEXT;
textSlider.step = 1;
const textValue = el('span','text-size-value');
textValue.setAttribute('aria-hidden','true');
const resetText = button('Auto text','quick-pill auto-columns',()=>saveTextSize(null));
textControls.append(textLabel,textValue,textSlider,resetText);
quickActions.append(newCardAction,columnRow,textControls,button('Close quick actions','quick-close',()=>quickActions.close(),'close'));

function previewTextSize(grid,size) {
  if(!grid)return;
  grid.style.setProperty('--card-text',`${size / 16}rem`);
  textValue.textContent = `${size}`;
  textSlider.setAttribute('aria-valuetext',`Size ${size}`);
}

async function saveTextSize(size) {
  const grid = app.querySelector('.board');
  if(!grid||!state)return;
  const active=repository;
  const count = Number(grid.dataset.columns);
  const activeBoardId = boardId;
  const saved = await change(next=>{
    const board = next.boards.find(board=>board.id===activeBoardId);
    if (size === null) {
      if (board.cardTextSizes) delete board.cardTextSizes[count];
    } else {
      (board.cardTextSizes ??= {})[count] = size;
    }
  });
  if (!saved && repository===active && state) render();
}

textSlider.oninput = () => previewTextSize(app.querySelector('.board'),textSlider.valueAsNumber);
textSlider.onchange = () => saveTextSize(textSlider.valueAsNumber);
quickActions.addEventListener('close',()=>{
  if (!editor.open) app.querySelector('.fab')?.focus();
});

function setColumnPreference(preference) {
  const currentBoard = boardId;
  return change(next=>{
    next.boards.find(board=>board.id===currentBoard).columnPreference = preference;
  });
}

function updateColumnControls(count) {
  countOutput.textContent = count;
  fewer.disabled = count<=1;
  more.disabled = count>=MAX_COLUMNS;
  auto.setAttribute('aria-pressed',String(state.boards.find(board=>board.id===boardId).columnPreference==null));
}
async function change(fn,message,afterSave){
 if(!state||!repository||!saveController)return false;
 if(busy){showError({message:'A save is in progress. Wait for it to finish, then try that action again.'});return false;}
 try{const next=clone(state);if(fn(next)===false)return true;reconcileLayouts(next);return await persistSnapshot(next,message,afterSave);}
 catch(e){showError(e);return false;}
}
async function persistSnapshot(next,message,afterSave,replacePomodoros=false){
 const active=repository,controller=saveController;
 if(!active||!controller)return false;
 if(!accountRequestsReady())return false;
 if(busy){showError({message:'A save is in progress. Wait for it to finish, then try that action again.'});return false;}
 const previous=controller.acknowledgedSnapshot;
 if(replacePomodoros)pomodoroReplacement=next;
 try{
  const saved=await controller.save(next);
  if(repository!==active||saveController!==controller)return false;
  updatePomodoroAfterSave(previous,saved);
  state=saved;afterSave?.();render();if(message)toast(message);return true;
 }catch{
  if(repository!==active||saveController!==controller)return false;
  const retained=controller.recoverySnapshot;
  if(retained){state=retained;if(!state.boards.some(b=>b.id===boardId)){boardId=state.boards[0].id;resetFilters();}render();}
  showError({message:controller.status.message||'These changes could not be saved. Your editor values are still here.'});
  return false;
 }
}
function initializeSaveController(){
 const active=repository;
 saveController=new SaveController({repository:active,initialState:state,mode:storageMode,onChange:status=>{
  if(repository!==active)return;busy=status.pending;syncSaveUi();
 }});
}
function downloadJSON(json,name){
 const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const link=el('a');link.href=url;link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadRecovery(controller=saveController){
 if(!controller||controller!==saveController||!sessionUiReady())return;
 const retained=controller.recoverySnapshot;
 if(retained)downloadJSON(JSON.stringify(retained,null,2),`cardboard-unsaved-${dateKey()}.json`);
}
function openRecovery(controller=saveController){
 if(!controller||controller!==saveController)return;
 if(!recoveryDialog.open)showDialog(recoveryDialog);
 syncSaveUi();
}
function applyRecoveredSnapshot(snapshot,closeEditors=false){
 state=snapshot??createEmptyWorkspace();
 if(!state.boards.some(board=>board.id===boardId))boardId=state.boards[0].id;
 resetFilters();
 if(closeEditors){closeMigration(true);dirtyForms.clear();for(const dialog of [editor,settings,quickActions,recoveryDialog])if(dialog.open)dialog.close();}
 else for(const dialog of [editor,settings])for(const error of dialog.querySelectorAll('.error'))error.textContent='';
 render();
}
async function performRecovery(controller,action,onResult){
 const active=repository;
 if(!controller||controller!==saveController||!active)return;
 if(!accountRequestsReady())return;
 if(controller.status.pending){toast('Wait for the current workspace request to finish.',true);return;}
 try{
  const result=await action();
  if(controller!==saveController||repository!==active)return;
  onResult(result);syncSaveUi();
 }catch{
  if(controller!==saveController||repository!==active)return;
  toast(controller.status.message||'Recovery could not finish. Your retained changes have not been discarded.',true);syncSaveUi();
 }
}
function checkLatestRecovery(controller){
 const previous=controller.acknowledgedSnapshot;
 return performRecovery(controller,()=>controller.checkLatest(),result=>{
  if(result.matched){updatePomodoroAfterSave(previous,result.snapshot);applyRecoveredSnapshot(result.snapshot);toast('Your submitted changes are present in the saved workspace.');}
 });
}
function chooseRecovery(controller,choice){
 if(controller!==saveController||controller.status.pending)return;
 const details=controller.recoveryDetails;
 if(!details.latest||!details.candidate)return;
 if(!window.confirm(recoveryChoicePrompt(details,choice,dirtyForms.size>0)))return;
 const previous=controller.acknowledgedSnapshot;
 return performRecovery(controller,()=>choice==='replace'
  ? controller.replaceLatest({confirmed:true,revision:details.latest.revision})
  : controller.useLatest({confirmed:true,revision:details.latest.revision}),snapshot=>{
   updatePomodoroAfterSave(previous,snapshot);
   applyRecoveredSnapshot(snapshot,true);toast(choice==='replace'?'Your changes replaced the checked saved version.':'Checked saved version loaded.');
  });
}
function refreshRecoveryDialog(controller){
 renderRecoveryDialog(recoveryDialog,{
  status:controller.status,details:controller.recoveryDetails,
  onCheck:()=>checkLatestRecovery(controller),onUseLatest:()=>chooseRecovery(controller,'latest'),onReplace:()=>chooseRecovery(controller,'replace'),
  onDownload:()=>downloadRecovery(controller),onClose:()=>{if(controller===saveController)recoveryDialog.close();},
 });
}
function showSessionGate(){
 stopPomodoroTicks();
 document.documentElement.classList.add('session-check-pending');
 sessionGate.replaceChildren(el('h2','','Checking your account'),el('p','','Verifying your account before importing…'));
 if(!sessionGate.open)sessionGate.showModal();
}
function resumeSessionUi(){
 document.documentElement.classList.remove('session-check-pending');
 if(sessionGate.open)sessionGate.close();sessionGate.replaceChildren();
 refreshPomodoroTimers();
}
function sessionUiReady(){return !sessionGate.open && (storageMode==='local'||boardAuth?.state.status==='verified');}
function syncSessionNotice(){
 if(boardAuth?.state.status!=='verified'||!boardAuth.state.suspended){sessionNotice.remove();return;}
 const target=[...openDialogs].findLast(dialog=>dialog.open)??app;
 if(sessionNotice.parentNode!==target)target.prepend(sessionNotice);
}
function accountRequestsReady(){
 if(!sessionUiReady())return false;
 if(!boardAuth?.state.suspended)return true;
 syncSessionNotice();
 showError({message:sessionNoticeText});
 return false;
}
async function verifyImport(ticket){
 const lifecycle=sessionLifecycle;
 if(!lifecycle || sessionGate.open || !ticket.matches(importOwnerContext()))return false;
 showSessionGate();
 try{return await lifecycle.revalidate() && ticket.matches(importOwnerContext());}
 finally{if(sessionLifecycle===lifecycle)resumeSessionUi();}
}
function importOwnerContext(){return {auth:storageMode==='database'?boardAuth:null,repository,saveController};}
function canStartImport(){
 if(!repository||!saveController||!sessionUiReady())return false;
 if(hasUnsavedChanges()){showError({message:'Save, close, or recover your current edits before importing.'});return false;}
 return true;
}
function chooseBackupFile(){
 if(!canStartImport())return;
 pendingImportTicket=captureMigrationOwner(importOwnerContext());document.querySelector('#import-file').click();
}
function closeMigration(force=false){
 if(!force && migrationSession?.details.phase==='saving')return false;
 const previous=migrationSession;migrationSession=null;previous?.dispose();
 if(migrationDialog.open)migrationDialog.close();migrationDialog.replaceChildren();return true;
}
function migrationStillActive(current){return current===migrationSession && storageMode==='database' && accountRequestsReady();}
function refreshMigrationDialog(){
 const current=migrationSession;if(!current)return;
 renderMigrationDialog(migrationDialog,{
  details:current.details,
  onSourceBackup:()=>{if(migrationStillActive(current))downloadJSON(current.sourceJSON(),`cardboard-source-${dateKey()}.json`);},
  onDestinationBackup:()=>{if(migrationStillActive(current))downloadJSON(current.destinationJSON(),`cardboard-account-before-import-${dateKey()}.json`);},
  onConfirm:()=>commitMigration(current),
  onRetry:async()=>{if(!migrationStillActive(current))return;try{await current.retry();}catch{if(current===migrationSession)refreshMigrationDialog();}},
  onRecover:()=>{if(migrationStillActive(current))openRecovery(saveController);},
  onChooseBackup:()=>{if(migrationStillActive(current) && closeMigration())chooseBackupFile();},
  onClose:()=>{if(current===migrationSession)closeMigration();},
 });
 syncSessionNotice();
}
async function beginMigration(text,label,ticket){
 if(!ticket.matches(importOwnerContext())||storageMode!=='database'||!canStartImport()||!closeMigration())return;
 const current=new WorkspaceMigration({auth:boardAuth,saveController,onChange:()=>{if(current===migrationSession)syncSaveUi();}});
 migrationSession=current;showDialog(migrationDialog);
 try{await current.prepare(text,label);}catch{if(current===migrationSession)refreshMigrationDialog();}
}
async function importLocalWorkspace(){
 if(storageMode!=='database'||!canStartImport())return;
 const ticket=captureMigrationOwner(importOwnerContext());
 if(!await verifyImport(ticket)||!canStartImport())return;
 let raw;try{raw=readLocalWorkspaceJSON(window.localStorage);}catch{showError({message:'This browser’s local Cardboard data could not be read. Import a JSON backup instead.'});return;}
 if(raw===null){
  if(!closeMigration())return;
  migrationDialog.replaceChildren(el('h2','','Import local cards'),el('p','','No saved local workspace was found at this web address. Cards from another browser, device or address require a JSON export from there.'),button('Choose a JSON backup','primary',()=>{closeMigration();chooseBackupFile();}),button('Close','secondary',()=>closeMigration()));
  showDialog(migrationDialog);return;
 }
 void beginMigration(raw,'Local cards from this browser',ticket);
}
async function commitMigration(current){
 if(!migrationStillActive(current)||!canStartImport())return;
 const details=current.details;if(details.phase!=='preview'||details.tooLarge)return;
 if(!window.confirm(migrationConfirmation(details)))return;
 const active=repository,controller=saveController;
 try{
  const saved=await current.commit({confirmed:true,revision:details.destination.revision});
  if(current!==migrationSession||repository!==active||saveController!==controller)return;
  pomodoroStore?.clear();pomodoroTests.clear();pomodoroReplacement=undefined;pendingPomodoroTestId=undefined;
  state=saved;boardId=state.boards[0].id;resetFilters();closeMigration(true);
  for(const dialog of [settings,quickActions])if(dialog.open)dialog.close();render();toast('Imported into your account. The source is unchanged.');
 }catch{
  if(current!==migrationSession||repository!==active||saveController!==controller)return;
  const retained=controller.recoverySnapshot;
  pomodoroReplacement=retained ?? undefined;
  if(retained){state=retained;boardId=state.boards[0].id;resetFilters();render();}
  refreshMigrationDialog();showError({message:controller.status.message||current.details.message});
 }
}
function hasUnsavedChanges(){return shouldWarnBeforeLeaving(saveController?.status,dirtyForms.size>0);}
function syncSaveUi(){
 const controller=saveController,status=controller?.status;
 const phase=dirtyForms.size && status && !status.pending && !status.dirty?'editing':status?.phase;
 const footer=app.querySelector('.footer.saved');
 if(footer && state && status)footer.textContent=saveSummary(activeBoardCards(state,boardId).length,storageMode,phase);
 const announcement=status?saveSummary(0,storageMode,phase).split(' · ')[1]:'';
 if(saveAnnouncement.textContent!==announcement)saveAnnouncement.textContent=announcement;
 app.setAttribute('aria-busy',String(status?.pending||false));
 saveFeedback.hidden=!status?.dirty||status.pending;
 saveFeedback.replaceChildren();
 if(!saveFeedback.hidden){
  saveFeedback.append(el('p','',status.message));
  if(status.canRetry)saveFeedback.append(button('Retry save','primary',()=>{if(controller===saveController)return persistSnapshot(controller.recoverySnapshot,'Changes saved');}));
  saveFeedback.append(button('Review save recovery','secondary',()=>openRecovery(controller)),button('Download unsaved changes','secondary',()=>downloadRecovery(controller)));
 }
 for(const dialog of [editor,settings]){
  dialog.querySelector('.inline-recovery')?.remove();
  if(dialog.open && status?.dirty && !status.pending){
   const controls=el('section','inline-recovery');
   controls.append(el('p','hint',status.message),button('Review save recovery','secondary',()=>openRecovery(controller)),button('Download unsaved changes','secondary',()=>downloadRecovery(controller)));
   dialog.append(controls);
  }
 }
 if(recoveryDialog.open && controller)refreshRecoveryDialog(controller);
 if(migrationDialog.open && migrationSession)refreshMigrationDialog();
 syncSessionNotice();
 lockSaveControls([app,editor,settings,quickActions,saveFeedback,recoveryDialog,migrationDialog],!!status?.pending);
}
function showDialog(dialog){
 openDialogs.delete(dialog);openDialogs.add(dialog);
 openDialogUnderSessionGate(dialog,sessionGate,syncSaveUi);
}
function clearDirtyForms(dialog){for(const form of dirtyForms)if(dialog.contains(form))dirtyForms.delete(form);}
function markFormSaved(form){dirtyForms.delete(form);syncSaveUi();}
function requestDialogClose(dialog){
 if([...dirtyForms].some(form=>dialog.contains(form)) && !window.confirm('Close without saving these editor changes?'))return;
 dialog.close();
}
for(const dialog of [editor,settings]){
 dialog.addEventListener('close',()=>{clearDirtyForms(dialog);syncSaveUi();});
 dialog.addEventListener('cancel',event=>{if([...dirtyForms].some(form=>dialog.contains(form)) && !window.confirm('Close without saving these editor changes?'))event.preventDefault();});
}
for(const eventName of ['input','change','click'])document.addEventListener(eventName,event=>{
 const form=dirtyFormForEvent(event,[editor,settings]);
 if(form){dirtyForms.add(form);syncSaveUi();}
},true);
window.addEventListener('beforeunload',event=>{if(hasUnsavedChanges()){event.preventDefault();event.returnValue='';}});
function columnCount(visibleCount = visibleCards().length) {
  const board = state.boards.find(board=>board.id===boardId);
  return displayColumnCount(board.columnPreference,visibleCount,window.innerWidth);
}

function endDrag() {
  dragId = null;
  app.classList.remove('drag-active');
  app.querySelectorAll('.dragging,.drag-over').forEach(node=>node.classList.remove('dragging','drag-over'));
}

function acceptDrop(event, allowed) {
  if (!allowed) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('drag-over');
}

function moveToColumn(cardId, count, destination) {
  if (sort !== 'manual' || count !== columnCount()) return false;
  return change(next=>moveCardToColumnEnd(next,boardId,count,cardId,destination),'Card moved');
}

function columnDropTarget(count, index) {
  const target = el('div','column-drop-target',`Drop at bottom of column ${index+1}`);
  const canDrop = () => dragId && state.cards.some(card=>card.id===dragId && !card.pinned);
  target.ondragover = event => acceptDrop(event,canDrop());
  target.ondragleave = () => target.classList.remove('drag-over');
  target.ondrop = event => {
    if (!canDrop()) return;
    event.preventDefault();
    const cardId = dragId;
    endDrag();
    moveToColumn(cardId,count,index);
  };
  return target;
}

function chooseColumn(card, count) {
  dialogHead(settings,'Move to column');
  settings.setAttribute('aria-label','Move to column');
  for (let index=0; index<count; index++) {
    settings.append(button(`Bottom of column ${index+1}`,'menu-row',async()=>{
      if (await moveToColumn(card.id,count,index)) {
        settings.close();
        const moved = Array.from(app.querySelectorAll('.card')).find(node=>node.dataset.id===card.id);
        moved?.querySelector('.move-column')?.focus();
      }
    }));
  }
  showDialog(settings);
}
const dateKey=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
function boardCards() {
  return activeBoardCards(state,boardId).sort((a,b)=>
    Number(b.pinned)-Number(a.pinned)
    || (sort==='title' ? a.title.localeCompare(b.title) : sort==='date' ? (a.date||'9999').localeCompare(b.date||'9999') : 0));
}

function visibleCards(cards = boardCards()) {
  const date = dateFilter==='today' ? dateKey() : dateFilter==='tomorrow' ? dateKey(1) : '';
  const search = query.toLowerCase();
  return cards.filter(card=>matchesProject(card,projectSelection)
    && (!dateFilter || card.date===date)
    && [card.title,card.body,card.photoSubtitle,...card.items.map(item=>item.text),
      state.projects.find(project=>project.id===card.projectId)?.name].join(' ').toLowerCase().includes(search));
}

function sortedProjects() {
  return [...state.projects].sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
}

function resetFilters() {
  dateFilter = '';
  projectSelection = null;
  query = '';
}

function toggleProject(id) {
  projectSelection ??= new Set();
  if (projectSelection.has(id)) projectSelection.delete(id);
  else projectSelection.add(id);
  render();
}

function newProject(onCreated) {
  nameDialog('New project', async name=>{
    const id = crypto.randomUUID();
    return change(next=>next.projects.push({
      id,name:setProjectName(next.projects,name),color:nextProjectColor(next.projects)
    }), 'Project created', ()=>onCreated?.(id));
  });
}

function projectOptions(project) {
  dialogHead(settings,project.name);
  settings.append(
    button('Rename project','menu-row',()=>nameDialog('Rename project',name=>change(next=>{
      next.projects.find(item=>item.id===project.id).name = setProjectName(next.projects,name,project.id);
    },'Project renamed'),project.name)),
    button('Delete project','menu-row danger',()=>confirmProjectDelete(project))
  );
  showDialog(settings);
}

function confirmProjectDelete(project) {
  const affected = state.cards.filter(card=>card.projectId===project.id).length;
  dialogHead(settings,'Delete project?');
  settings.append(el('p','hint',`“${project.name}” will be removed. ${affected} ${affected===1?'card':'cards'} across all boards will be kept under No project.`));
  const actions = el('div','dialog-actions');
  actions.append(button('Cancel','secondary',()=>settings.close()),button('Delete project','primary',async()=>{
    if (await change(next=>deleteProject(next,project.id),'Project deleted',()=>projectSelection?.delete(project.id))) {
      settings.close();
    }
  }));
  settings.append(actions);
}

function renderFilters() {
  const filters = el('nav','filters');
  filters.setAttribute('aria-label','Filter cards');
  const pill = (label,active,action,color,extra='',focusKey=label)=>{
    const control = button(label,`pill ${extra}${active?' active':''}`,action);
    control.setAttribute('aria-pressed',String(active));
    control.dataset.filterKey = focusKey;
    if (color) {
      const dot = el('span','dot');
      dot.style.setProperty('--dot',color);
      control.prepend(dot);
    }
    return control;
  };
  for (const [label,key] of [['Today','today'],['Tomorrow','tomorrow'],['No date','undated']]) {
    filters.append(pill(label,dateFilter===key,()=>{
      dateFilter = dateFilter===key ? '' : key;
      render();
    },null,key==='today'?'today':''));
  }
  filters.append(pill('All',projectSelection===null,()=>{ projectSelection=null; render(); }));
  for (const project of sortedProjects()) {
    const group = el('div','project-chip');
    group.append(
      pill(project.name,projectSelection?.has(project.id) ?? false,()=>toggleProject(project.id),project.color,'','project:'+project.id),
      button(`Options for ${project.name}`,'project-options',()=>projectOptions(project),'more')
    );
    filters.append(group);
  }
  filters.append(
    pill('No project',projectSelection?.has(null) ?? false,()=>toggleProject(null)),
    button('＋ New project','new-project',()=>newProject())
  );
  return filters;
}
function updatePomodoroAfterSave(previous,saved){
 if(pomodoroReplacement && snapshotsEqual(pomodoroReplacement,saved)){
   pomodoroStore?.clear();
   pomodoroTests.clear();
 }else{
   const remaining=new Set(saved?.cards.filter(card=>card.type==='pomodoro'&&card.archivedAt===undefined).map(card=>card.id));
   for(const card of previous.cards){
     if(card.type==='pomodoro' && !remaining.has(card.id)){
       pomodoroStore?.remove(card.id);
       pomodoroTests.delete(card.id);
     }
   }
   if(remaining.has(pendingPomodoroTestId) && !previous.cards.some(card=>card.id===pendingPomodoroTestId)){
     pomodoroChime=true;
     pomodoroTests.set(pendingPomodoroTestId,transitionTimer(null,{type:'start-test'},Date.now()));
   }
 }
 pomodoroReplacement=undefined;
 pendingPomodoroTestId=undefined;
}
function startPomodoroStore(owner){
 let storage;
 try{storage=window.localStorage;}catch{}
 pomodoroStore=createPomodoroStore(storage,owner);
}
function stopPomodoroTicks(){
 clearInterval(pomodoroInterval);
 pomodoroInterval=undefined;
}
function refreshPomodoroTimers(sound=false){
 if(!pomodoroStore || !sessionUiReady() || document.hidden){stopPomodoroTicks();return;}
 const now=Date.now();
 let running=false;
 for(const [id,view] of pomodoroViews){
   const previous=pomodoroTests.get(id)??pomodoroStore.read(id);
   const session=transitionTimer(previous,{type:'tick'},now);
   if(session!==previous){
     if(session.phase==='test')pomodoroTests.set(id,session);
     else pomodoroStore.write(id,session);
     if(sound && pomodoroChime)playPomodoroChime(pomodoroAudio);
   }
   view.update(getTimerDisplay(session,now),pomodoroChime);
   if(session?.status==='running')running=true;
 }
 if(running && pomodoroInterval===undefined)pomodoroInterval=setInterval(()=>refreshPomodoroTimers(true),250);
 if(!running)stopPomodoroTicks();
}
document.addEventListener('visibilitychange',()=>refreshPomodoroTimers());
async function preparePomodoroAudio(){
 try{
   pomodoroAudio??=new AudioContext();
   await pomodoroAudio.resume();
 }catch{}
}
async function togglePomodoroChime(){
 if(!sessionUiReady())return;
 if(pomodoroChime){pomodoroChime=false;refreshPomodoroTimers();return;}
 const store=pomodoroStore;
 await preparePomodoroAudio();
 if(store!==pomodoroStore || !sessionUiReady())return;
 pomodoroChime=pomodoroAudio?.state==='running';
 refreshPomodoroTimers();
}
function mountPomodoro(card){
 const store=pomodoroStore;
 const view=createPomodoroView({
   defaultMinutes:card.pomodoroMinutes??DEFAULT_FOCUS_MINUTES,
   onToggleChime:togglePomodoroChime,
   onAction(action){
     if(store!==pomodoroStore || !sessionUiReady() || pomodoroViews.get(card.id)!==view)return;
     const test=pomodoroTests.get(card.id);
     if(test?.status==='running'){
       if(action.type==='reset')pomodoroTests.delete(card.id);
       refreshPomodoroTimers();
       return;
     }
     pomodoroTests.delete(card.id);
     const previous=store.read(card.id);
     const next=transitionTimer(previous,action,Date.now());
     if(next?.phase==='test')pomodoroTests.set(card.id,next);
     else if(next!==previous)store.write(card.id,next);
     refreshPomodoroTimers();
   },
 });
 pomodoroViews.set(card.id,view);
 return view.element;
}
function render(){
 if(!state)return;
 endDrag();
 pomodoroViews.clear();
 const focusedFilter = document.activeElement?.dataset.filterKey;
 const focusSearch=document.activeElement?.id==='search';const cursor=focusSearch?document.activeElement.selectionStart:null;
 app.replaceChildren();const header=el('header');const brand=el('div','brand');brand.setAttribute('aria-hidden','true');for(let i=0;i<4;i++)brand.append(el('i'));header.append(brand);
 const title=button(state.boards.find(b=>b.id===boardId)?.name||'All','board-select',()=>openSettings('boards'));title.append(icon('down'));header.append(title);
 const profile=button(storageMode==='database'?`Account: ${accountInfo.label}`:'About this local board',`icon-button profile${storageMode==='database'?' account-profile':''}`,()=>storageMode==='database'?openAccount():openSettings('about'),'user');
 if(storageMode==='database')profile.dataset.saveAllowed='true';
 const actions=el('div','header-actions');actions.append(button('Search cards','icon-button',()=>{showSearch=!showSearch;if(!showSearch)query='';render();document.querySelector('#search')?.focus();},'search'),button('Board options','icon-button',()=>openSettings(),'more'),profile);header.append(actions);app.append(header);
 app.append(renderFilters());
 const allCards=boardCards();const cards=visibleCards(allCards);if(showSearch){const search=el('div','search-wrap');const input=el('input');input.id='search';input.type='search';input.placeholder='Search your cards';input.setAttribute('aria-label','Search cards');input.value=query;input.oninput=()=>{query=input.value;render();};search.append(icon('search'),input,el('span','search-count',`${cards.length} cards`));app.append(search);}
 const grid=el('main','board');grid.setAttribute('aria-label','Cards board');
 const count = columnCount(cards.length);
 updateColumnControls(count);
 grid.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
 grid.dataset.columns = count;
 const manual = sort === 'manual';
 const visible = new Map(cards.map(card=>[card.id,card]));
 const compactFilteredView = state.boards.find(board=>board.id===boardId).columnPreference == null
   && cards.length < allCards.length;
 const savedLayout = manual ? getColumns(state,boardId,count) : null;
 let layout = savedLayout ?? balanceColumns(allCards,count);
 if(compactFilteredView){
   const ordered = manual
     ? savedLayout.flat().map(id=>visible.get(id)).filter(Boolean).sort((a,b)=>Number(b.pinned)-Number(a.pinned))
     : cards;
   layout = balanceColumns(ordered,count);
 }
 const canArrangeColumns = manual && !compactFilteredView;
 const columns = layout.map((ids,index)=>{
   const column = el('section','column');
   column.setAttribute('aria-label',`Column ${index+1}`);
   for (const id of ids) {
     if (visible.has(id)) column.append(renderCard(visible.get(id),count,canArrangeColumns));
   }
   if (canArrangeColumns) column.append(columnDropTarget(count,index));
   return column;
 });
 if(cards.length)grid.append(...columns);else{const empty=el('div','empty');empty.append(el('h2','',query||dateFilter||projectSelection!==null?'No matching cards':'A little space for your thoughts'),el('p','',query||dateFilter||projectSelection!==null?'Try another search or clear your filters.':'Start with a note, a list, or a plan for the week.'),button(query||dateFilter||projectSelection!==null?'Clear filters':'Create a card','primary',()=>{if(query||dateFilter||projectSelection!==null){resetFilters();render();}else openEditor();}));grid.append(empty);}
 const fab = button('Quick actions','fab',()=>showDialog(quickActions),'plus');
 fab.setAttribute('aria-haspopup','dialog');
 fab.setAttribute('aria-controls',quickActions.id);
 app.append(grid,fab,el('div','footer saved',''));
 const columnWidth = columns[0].getBoundingClientRect().width;
 const board = state.boards.find(board=>board.id===boardId);
 const textSize = cardTextSize(board,count,columnWidth);
 textSlider.value = textSize;
 resetText.setAttribute('aria-pressed',String(board.cardTextSizes?.[count] == null));
 previewTextSize(grid,textSize);
 if (columnWidth > 0 && columnWidth < 210) {
   grid.classList.add('compact-columns');
   grid.style.setProperty('--card-scale',columnWidth/210);
 }
 if (focusedFilter) Array.from(app.querySelectorAll('[data-filter-key]')).find(control=>control.dataset.filterKey===focusedFilter)?.focus();
 if(focusSearch){const input=document.querySelector('#search');input?.focus();try{input?.setSelectionRange(cursor,cursor);}catch{}}
 if(settings.open && settings.querySelector('.archive-list'))renderArchiveList();
 syncSaveUi();
 refreshPomodoroTimers();
}
function todoCheckbox(done, onToggle) {
  const check = button('To-do completed','check todo-check',onToggle);
  check.setAttribute('role','checkbox');
  updateTodoCheckbox(check,done);
  return check;
}

function updateTodoCheckbox(check,done) {
  check.setAttribute('aria-checked',String(done));
  check.replaceChildren(...(done ? [icon('check')] : []));
}

const jobTrackerTitle = 'To do · Doing · Done';
const todaySections = Object.entries(TODAY_SECTIONS);
const isTodayCard = card => card.type==='today' || (card.id==='today' && card.type==='checklist');

function todayItems(card) {
  return card.type==='today' ? card.items : card.items.map((item,index)=>({
    ...item, label:index<TODAY_BIG_LIMIT?'big-3':'rest'
  }));
}

function todayEditor(card) {
  const panel = el('div','today-editor');
  const items = todayItems(card);
  const inputs = new Map();
  for(const [section,label] of todaySections){
    const tasks = items.filter(item=>item.label===section);
    const input = field(panel,`${label} · one task per line`,section,
      tasks.map(task=>task.text.replaceAll('\n',' ⏎ ')).join('\n'),'textarea');
    input.placeholder = section==='big-3' ? 'Up to three tasks' : '';
    inputs.set(section,input);
  }
  return {panel, inputs, values:()=>Array.from(inputs).flatMap(([label,input])=>
    parseItems(input.value,'today',items.filter(item=>item.label===label))
      .map(item=>({...item,label})))};
}

function renderChecklistRow(card,item,weekday) {
  const row = el('div',`check-row ${item.done?'done':''}`);
  if(weekday!==undefined)row.append(el('span','week-label',weekday));
  const check = button(`${item.done?'Uncheck':'Complete'} ${item.text}`,'check',()=>change(snapshot=>{
    const task = snapshot.cards.find(entry=>entry.id===card.id).items.find(entry=>entry.id===item.id);
    task.done = !task.done;
  }));
  check.setAttribute('role','checkbox');
  check.setAttribute('aria-checked',String(item.done));
  check.replaceChildren(...(item.done ? [icon('check')] : []));
  row.append(check,el('div','item-text',item.text));
  return row;
}

function weekRow(day,check,text) {
  const row = el('div','week-card-row');
  check.setAttribute('aria-label',`Complete ${day}`);
  row.append(el('span','week-label',day),check,text);
  return row;
}

function renderWeekCard(card) {
  const rows = el('div','week-card-rows');
  for(const day of WEEK_DAYS){
    const item = card.items.find(entry=>entry.label===day);
    const check = todoCheckbox(item?.done ?? false,async()=>{
      if(await change(snapshot=>{
        const saved = snapshot.cards.find(entry=>entry.id===card.id);
        const task = saved.items.find(entry=>entry.label===day);
        if(task)task.done = !task.done;
        else saved.items.push({id:crypto.randomUUID(),label:day,text:'',done:true});
      })){
        app.querySelector(`.week-card[data-id="${CSS.escape(card.id)}"] [data-day="${day}"]`)?.focus();
      }
    });
    check.dataset.day = day;
    const text = button(`Edit ${day}`,'week-card-text item-text',()=>openEditor(card.id,day));
    text.textContent = item?.text || '';
    rows.append(weekRow(day,check,text));
  }
  rows.append(el('h3','section-label','NOTES'),
    el('div',card.body?'note-body':'blank-note',card.body));
  return rows;
}

function weekCardEditor(card) {
  const panel = el('div','week-card-editor');
  const drafts = new Map();
  for(const day of WEEK_DAYS){
    const item = ['week','week-card'].includes(card.type) ? card.items.find(entry=>entry.label===day) : undefined;
    const input = el('textarea','week-card-text item-text');
    input.rows = WEEK_DAY_LINE_LIMIT;
    input.value = item?.text ?? '';
    input.setAttribute('aria-label',`${day} tasks`);
    let done = item?.done ?? false;
    const check = todoCheckbox(done,()=>{
      done = !done;
      updateTodoCheckbox(check,done);
    });
    drafts.set(day,{input,value:()=>({id:item?.id ?? crypto.randomUUID(),label:day,text:input.value,done})});
    panel.append(weekRow(day,check,input));
  }
  const notes = field(panel,'Notes','weekNotes',card.body,'textarea');
  notes.placeholder = 'Anything else this week';
  return {panel,drafts,notes};
}

function monthSection(title) {
  const section = el('section','month-section');
  section.append(el('h3','section-label',title));
  return section;
}

function monthDateLabel(value) {
  if(!value)return 'Pick a date';
  const parts = new Intl.DateTimeFormat(undefined,{
    weekday:'short', day:'numeric', month:'short'
  }).formatToParts(new Date(`${value}T12:00:00`));
  return ['weekday','day','month'].map(type=>parts.find(part=>part.type===type)?.value).join(' ');
}

function monthDatePicker(value) {
  const input = el('input','month-native-date');
  input.type = 'date';
  input.value = value;
  input.tabIndex = -1;
  input.setAttribute('aria-label','Date that matters');
  const pick = button('Pick a date','month-date',()=>{
    try {
      input.showPicker();
    } catch {
      input.classList.add('month-native-date-visible');
      input.tabIndex = 0;
      input.focus();
    }
  });
  const updateLabel = () => {
    pick.textContent = monthDateLabel(input.value);
    pick.setAttribute('aria-label',input.value ? `Change date, ${pick.textContent}` : 'Pick a date');
  };
  input.addEventListener('input',updateLabel);
  updateLabel();
  const wrapper = el('div','month-date-picker');
  wrapper.append(pick,input);
  return {wrapper,input,pick};
}

function monthReorder(group,move) {
  let dragging = null;
  const rows = () => Array.from(group.querySelectorAll('.month-task-row'));
  return row => {
    const grip = button('Reorder task','month-grip',()=>{},'grip');
    grip.draggable = true;
    grip.onkeydown = event=>{
      if(!['ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      const positions = rows();
      const target = positions[positions.indexOf(row)+(event.key==='ArrowUp'?-1:1)];
      if(target)move(row,target);
    };
    grip.ondragstart = event=>{
      event.stopPropagation();
      dragging = row;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain',row.dataset.monthItem);
    };
    grip.ondragend = event=>{
      event.stopPropagation();
      dragging = null;
    };
    row.ondragover = event=>{
      if(!dragging)return;
      event.stopPropagation();
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    };
    row.ondrop = event=>{
      if(!dragging)return;
      event.stopPropagation();
      event.preventDefault();
      const source = dragging;
      dragging = null;
      if(source!==row)move(source,row);
    };
    return grip;
  };
}

function monthEditor(card) {
  const panel = el('div','month-editor');
  const tasks = monthSection('THREE THINGS THIS MONTH');
  const dates = monthSection('DATES THAT MATTER');
  const drafts = new Map();
  const dirty = () => panel.dispatchEvent(new Event('change',{bubbles:true}));
  const reorder = monthReorder(tasks,(source,target)=>{
    if(source.compareDocumentPosition(target)&Node.DOCUMENT_POSITION_FOLLOWING)target.after(source);
    else target.before(source);
    source.querySelector('.month-grip').focus();
    dirty();
  });
  const addTask = button('＋ Add task','add-item',()=>{
    if(addTask.getAttribute('aria-disabled')!=='true')add('task').input.focus();
  });
  const addDate = button('＋ Add date','add-item',()=>add('date').input.focus());
  tasks.append(addTask);
  dates.append(addDate);
  panel.append(tasks,dates);
  function updateLimit() {
    const atLimit = tasks.querySelectorAll('.month-task-row').length>=MONTH_TASK_LIMIT;
    addTask.setAttribute('aria-disabled',String(atLimit));
    addTask.title = atLimit ? 'Remove a task to add another' : '';
  }
  function add(label, saved={}) {
    const isTask = label==='task';
    const row = el('div',isTask?'month-task-row':'month-date-row');
    const id = saved.id ?? crypto.randomUUID();
    row.dataset.monthItem = id;
    const input = el('input','month-text item-text');
    input.type = 'text';
    input.value = saved.text ?? '';
    input.setAttribute('aria-label',isTask?'Task':'Date description');
    let done = saved.done ?? false;
    const remove = button(isTask?'Delete task':'Delete date','month-remove',()=>{
      drafts.delete(id);
      row.remove();
      updateLimit();
      (isTask?addTask:addDate).focus();
      dirty();
    },'trash');
    let picker;
    if(isTask){
      const check = todoCheckbox(done,()=>{
        done = !done;
        updateTodoCheckbox(check,done);
      });
      check.setAttribute('aria-label','Task completed');
      row.append(check,input,remove,reorder(row));
    }else{
      picker = monthDatePicker(saved.date ?? '');
      row.append(input,picker.wrapper,remove);
    }
    (isTask?addTask:addDate).before(row);
    const draft = {input,picker,value:()=>({id,label,text:input.value.trim(),done,
      ...(picker?{date:picker.input.value}:{})})};
    drafts.set(id,draft);
    updateLimit();
    return draft;
  }
  if(card.type==='month')for(const item of card.items)add(item.label,item);
  updateLimit();
  return {panel,drafts,addTask,addDate,values:()=>Array.from(panel.querySelectorAll('[data-month-item]'),
    row=>drafts.get(row.dataset.monthItem).value()).filter(item=>item.text)};
}

function renderMonth(card) {
  const panel = el('div','month-card-content');
  const tasks = monthSection('THREE THINGS THIS MONTH');
  const dates = monthSection('DATES THAT MATTER');
  const edit = (mutation,message) => change(snapshot=>{
    const saved = snapshot.cards.find(entry=>entry.id===card.id);
    mutation(saved);
  },message);
  const reorder = monthReorder(tasks,async(source,target)=>{
    if(await edit(saved=>{
      const from = saved.items.findIndex(item=>item.id===source.dataset.monthItem);
      const to = saved.items.findIndex(item=>item.id===target.dataset.monthItem);
      saved.items.splice(to,0,saved.items.splice(from,1)[0]);
    },'Tasks reordered')){
      app.querySelector(`.month[data-id="${CSS.escape(card.id)}"] [data-month-item="${CSS.escape(source.dataset.monthItem)}"] .month-grip`)?.focus();
    }
  });
  for(const item of card.items){
    const isTask = item.label==='task';
    const row = el('div',isTask?'month-task-row':'month-date-row');
    row.dataset.monthItem = item.id;
    const text = button(`Edit ${item.text}`,'month-text item-text',()=>openEditor(card.id,`month-item:${item.id}`));
    text.textContent = item.text;
    const remove = button(`Delete ${item.text}`,'month-remove',()=>edit(saved=>{
      saved.items = saved.items.filter(entry=>entry.id!==item.id);
    },isTask?'Task deleted':'Date deleted'),'trash');
    if(isTask){
      const check = todoCheckbox(item.done,()=>edit(saved=>{
        const task = saved.items.find(entry=>entry.id===item.id);
        task.done = !task.done;
      }));
      check.setAttribute('aria-label',`Complete ${item.text}`);
      row.append(check,text,remove,reorder(row));
      tasks.append(row);
    }else{
      const pick = button(`Pick a date for ${item.text}`,'month-date',()=>openEditor(card.id,`month-picker:${item.id}`));
      pick.textContent = monthDateLabel(item.date);
      row.append(text,pick,remove);
      dates.append(row);
    }
  }
  const addTask = button('＋ Add task','add-item',()=>openEditor(card.id,'month-task'));
  addTask.setAttribute('aria-disabled',String(tasks.querySelectorAll('.month-task-row').length>=MONTH_TASK_LIMIT));
  if(addTask.getAttribute('aria-disabled')==='true'){
    addTask.onclick = null;
    addTask.title = 'Remove a task to add another';
  }
  tasks.append(addTask);
  dates.append(button('＋ Add date','add-item',()=>openEditor(card.id,'month-date')));
  panel.append(tasks,dates);
  return panel;
}
const jobStateOrder = Object.keys(JOB_STATES);
const prioritiesTitle = 'Priorities';
const priorityQuadrants = Object.entries(PRIORITY_QUADRANTS);
const priorityDescriptions = {
  'do-now':'Urgent and important',
  plan:'Important and not urgent',
  'hand-off':'Urgent and not important',
  drop:'Neither urgent nor important'
};

function prioritiesMatrix() {
  const matrix = el('div','priorities-matrix');
  matrix.setAttribute('role','group');
  matrix.setAttribute('aria-label','Urgency and importance matrix');
  return matrix;
}

function renderPriorities(card) {
  const matrix = prioritiesMatrix();
  for(const [quadrant,label] of priorityQuadrants){
    const box = el('section',`priority-box priority-${quadrant}`);
    const heading = el('h3','priority-heading',label);
    heading.title = priorityDescriptions[quadrant];
    box.append(heading);
    for(const item of card.items.filter(item=>item.quadrant===quadrant)){
      box.append(el('div','priority-task',item.text));
    }
    const add = button(`Add task to ${label}`,'add-item',()=>openEditor(card.id,quadrant));
    add.textContent = '＋ Add';
    box.append(add);
    matrix.append(box);
  }
  return matrix;
}

function prioritiesEditor(card) {
  const panel = prioritiesMatrix();
  const inputs = new Map();
  const items = card.type==='priorities' ? card.items : [];
  for(const [quadrant,label] of priorityQuadrants){
    const box = el('div',`priority-box priority-${quadrant}`);
    const tasks = items.filter(item=>item.quadrant===quadrant);
    const input = field(box,label,quadrant,tasks.map(task=>task.text.replaceAll('\n',' ⏎ ')).join('\n'),'textarea');
    input.placeholder = 'One task per line';
    input.title = priorityDescriptions[quadrant];
    inputs.set(quadrant,input);
    panel.append(box);
  }
  return {panel, inputs, values:()=>Array.from(inputs).flatMap(([quadrant,input])=>
    parseItems(input.value,'priorities',items.filter(item=>item.quadrant===quadrant))
      .map(({id,text})=>({id,text,done:false,quadrant})))};
}

function jobStateButton(job, onCycle) {
  const control = button('','job-state',()=> {
    const next = jobStateOrder[(jobStateOrder.indexOf(control.dataset.state)+1)%jobStateOrder.length];
    onCycle(next);
  });
  function showState(value) {
    control.dataset.state = value;
    control.textContent = JOB_STATES[value];
    control.setAttribute('aria-label', `State: ${JOB_STATES[value]}. Cycle state`);
  }
  showState(job.jobState);
  return {control, showState};
}

function jobTrackerRows() {
  const rows = el('div','job-tracker-rows');
  const headings = el('div','job-tracker-row job-tracker-headings');
  headings.append(el('span','','Job Name'),el('span','','State'));
  rows.append(headings);
  return rows;
}

function jobTrackerEditor(card) {
  const panel = el('div','job-tracker-editor');
  const rows = jobTrackerRows();
  const drafts = new Map();
  const markChanged = () => panel.dispatchEvent(new Event('change',{bubbles:true}));
  function addJob(job) {
    const row = el('div','job-tracker-row');
    const name = el('input','job-name');
    name.type = 'text';
    name.value = job.text;
    name.setAttribute('aria-label','Job Name');
    const stateButton = jobStateButton(job,next=>{
      job.jobState = next;
      stateButton.showState(next);
      markChanged();
    });
    const remove = button('Remove job','job-remove',()=>{
      drafts.delete(job.id);
      row.remove();
      add.focus();
      markChanged();
    });
    remove.textContent = '×';
    row.append(name,stateButton.control,remove);
    rows.append(row);
    drafts.set(job.id,{job,name});
    return name;
  }
  const add = button('＋ Add job','add-item',()=>{
    addJob({id:crypto.randomUUID(),text:'',jobState:'todo'}).focus();
  });
  if(card.type==='job-tracker') card.items.forEach(job=>addJob({...job}));
  panel.append(rows,add);
  return {panel, add, values:()=>Array.from(drafts.values(),({job,name})=>({
    id:job.id,text:name.value.trim(),jobState:job.jobState,done:job.jobState==='done'
  })).filter(job=>job.text)};
}

function renderYouTube(card) {
  const video = parseYouTubeUrl(card.url);
  const content = el('div','youtube-content');
  if(video){
    const link = el('a','youtube-link');
    link.href = video.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const preview = el('span','youtube-thumbnail');
    const image = el('img');
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error',()=>image.remove(),{once:true});
    image.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
    preview.append(icon('play'),image);
    link.append(preview,el('span','youtube-link-label','Open on YouTube'));
    content.append(link);
  }
  if(card.body)content.append(el('div','note-body',card.body));
  return content;
}

function cardForeground(background){
 const [red,green,blue]=background.slice(1).match(/../g).map(hex=>{
  const channel=parseInt(hex,16)/255;
  return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
 });
 const luminance=0.2126*red+0.7152*green+0.0722*blue;
 return luminance>=Math.sqrt(0.05*1.05)-0.05?'#000':'#fff';
}

function renderCard(c,count,canArrangeColumns){
 const card=el('article',`card ${c.type}`);card.dataset.id=c.id;card.draggable=canArrangeColumns;card.setAttribute('aria-label',c.title);
 const project=state.projects.find(project=>project.id===c.projectId);
 if(project && c.type!=='post-it'){
   card.classList.add('project-colored');
   card.style.setProperty('--project-background',project.color);
   card.style.setProperty('--project-foreground',cardForeground(project.color));
 }
 const canSwap = () => dragId && dragId!==c.id
   && state.cards.some(card=>card.id===dragId && card.pinned===c.pinned);
 card.ondragstart = event => {
   if (!canArrangeColumns || event.target.closest('button:not(.photo-open),a,.pomodoro-timer')) {
     event.preventDefault();
     return;
   }
   dragId = c.id;
   event.dataTransfer.effectAllowed = 'move';
   event.dataTransfer.setData('text/plain',c.id);
   card.classList.add('dragging');
   if (!c.pinned) app.classList.add('drag-active');
 };
 card.ondragend = endDrag;
 card.ondragover = event => acceptDrop(event,canSwap());
 card.ondragleave = () => card.classList.remove('drag-over');
 card.ondrop = event => {
   if (!canSwap() || count!==columnCount()) return;
   event.preventDefault();
   const cardId = dragId;
   endDrag();
   change(next=>swapCardsInColumns(next,boardId,count,cardId,c.id),'Cards swapped');
 };
 const isWeek = ['week','week-card'].includes(c.type);
 const type = isTodayCard(c) ? 'sun' : isWeek || c.type==='month' ? 'calendar'
   : c.type==='youtube' ? 'play' : c.type==='link' ? 'link'
   : c.type==='photo' ? 'photo' : c.type==='single-todo' ? 'check' : 'note';
 const badge=el('span','card-icon');
 badge.append(icon(type));
 if (c.type === 'photo') {
   const open = button(`Edit ${c.title}`,'photo-open',()=>openEditor(c.id));
   open.replaceChildren(photoPreview(c.photoSource,c.title),badge);
   card.append(open);
   return card;
 }
 if (c.type === 'single-todo') {
   card.append(badge);
   const row = el('div','todo-row');
   if (c.date) {
     const date = new Date(`${c.date}T12:00:00`);
     const label = date.toLocaleDateString(undefined,{dateStyle:'long'});
     const badge = button(`Edit date, ${label}`,'todo-date',()=>openEditor(c.id,'date'));
     badge.replaceChildren(
       el('span','',date.toLocaleDateString(undefined,{month:'short'})),
       el('strong','',date.toLocaleDateString(undefined,{day:'numeric'}))
     );
     row.classList.add('todo-row-dated');
     row.append(badge);
   }
   const task = el('h2','todo-text',c.body || 'One thing to do');
   task.onclick = ()=>openEditor(c.id);
   const check = todoCheckbox(c.todoDone ?? false,async()=>{
     if (await change(next=>{
       const todo = next.cards.find(card=>card.id===c.id);
       todo.todoDone = !todo.todoDone;
     })) {
       const updated = Array.from(app.querySelectorAll('.single-todo')).find(card=>card.dataset.id===c.id);
       updated?.querySelector('.todo-check')?.focus();
     }
   });
   row.append(task,check);
   card.append(row);
 } else {
 const top = el('div','card-top');
 const head = el('div','card-header');
 head.append(badge,el('h2','card-title',c.title));
 head.onclick = ()=>openEditor(c.id);
 const subtitle = project?.name || (isTodayCard(c) ? 'Three things. The rest can wait.'
     : isWeek ? 'Three things a day. No more.'
     : c.type==='month' ? 'What has to be done before it ends.'
     : c.type==='link' ? 'Save a page. See it at a glance.'
     : c.type==='checklist' ? 'A little progress, one thing at a time.'
     : c.type==='job-tracker' ? 'Every job and where it stands.' : '');
 const subtitleLine=el('p','subtitle',subtitle);
 if(c.type==='post-it' && project){
   subtitleLine.classList.add('post-it-project');
   const dot=el('span','dot');
   dot.setAttribute('aria-hidden','true');
   dot.style.setProperty('--dot',project.color);
   subtitleLine.prepend(dot);
 }
 top.append(head,subtitleLine);
 card.append(top);
 if(isTodayCard(c)){
   const items = todayItems(c);
   for(const [section,label] of todaySections){
     const group = el('section','today-section');
     group.append(el('h3','section-label',label.toUpperCase()));
     for(const task of items.filter(item=>item.label===section))group.append(renderChecklistRow(c,task));
     const add = button(`Add task to ${label}`,'add-item',()=>openEditor(c.id,section));
     add.textContent = '＋ Add';
     group.append(add);
     card.append(group);
   }
   if(c.body)card.append(el('div','note-body',c.body));
 }else if(c.type==='youtube'){
   card.append(renderYouTube(c));
 }else if(c.type==='month'){
   card.append(renderMonth(c));
   if(c.body)card.append(el('div','note-body',c.body));
 }else if(c.type==='week-card'){
   card.append(renderWeekCard(c));
 }else if(c.type==='priorities'){
   card.append(renderPriorities(c));
   if(c.body)card.append(el('div','note-body',c.body));
 }else if(c.type==='job-tracker'){
   const rows = jobTrackerRows();
   for(const job of c.items){
     const row = el('div','job-tracker-row');
     const {control} = jobStateButton(job,async next=>{
       if(await change(snapshot=>{
         const savedJob = snapshot.cards.find(item=>item.id===c.id)?.items.find(item=>item.id===job.id);
         if(!savedJob)return false;
         savedJob.jobState = next;
         savedJob.done = next==='done';
       },'Job state updated')){
         app.querySelector(`.job-tracker[data-id="${CSS.escape(c.id)}"] .job-state[data-job-id="${CSS.escape(job.id)}"]`)?.focus();
       }
     });
     control.dataset.jobId = job.id;
     row.append(el('span','job-name',job.text),control);
     rows.append(row);
   }
   card.append(rows,button('＋ Add job','add-item',()=>openEditor(c.id,'job')));
 }else if(c.type==='week'||c.type==='checklist'){
   c.items.forEach((item,i)=>{
     const weekday = c.type==='week' ? item.label||['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i%7]||'' : undefined;
     card.append(renderChecklistRow(c,item,weekday));
   });
   if(c.type==='week'){card.append(el('div','section-label','NOTES'),el('div',c.body?'note-body':'blank-note',c.body));}
   card.append(button('＋ Add an item','add-item',()=>openEditor(c.id)));
 }else{
   if(c.type==='link'&&c.url){const link=el('a','link-preview');link.href=c.url;link.target='_blank';link.rel='noopener noreferrer';link.append(el('small','',new URL(c.url).hostname),el('strong','',c.url));card.append(link,el('div','section-label','WHY I SAVED IT'));}
   if (c.type === 'pomodoro') {
     card.append(mountPomodoro(c));
     if(c.body)card.append(el('div','note-body',c.body));
   } else if (c.type === 'post-it') {
     const surface = el('div','post-it-surface');
     stylePostIt(surface,c.postItColor,c.postItAlignment,project?.color);
     surface.append(el('div','post-it-copy',c.body || 'What’s on your mind?'));
     card.append(surface);
   } else {
     card.append(el('div','note-body',c.body||'A little space for a thought…'));
   }
 }
 }
 if(c.pinned){const pin=el('span','pin-mark');pin.title='Pinned';pin.append(icon('pin'));card.append(pin);}
 if(c.date && c.type!=='single-todo'){const date=el('div','date-tag');date.append(icon('calendar'),document.createTextNode(c.date===dateKey()?'Today':c.date===dateKey(1)?'Tomorrow':new Date(`${c.date}T12:00:00`).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})));card.append(date);}
 const tools=el('div','card-tools');tools.append(button(`Edit ${c.title}`,'',()=>openEditor(c.id)));const group=el('div');group.append(button(c.pinned?`Unpin ${c.title}`:`Pin ${c.title}`,'',()=>change(s=>{const x=s.cards.find(x=>x.id===c.id);x.pinned=!x.pinned;}), 'pin'),button(`Move ${c.title} earlier`,'',()=>moveEarlier(c),'up'));tools.append(group);
 if (canArrangeColumns && !c.pinned) {
   const move = button('Move to column','move-column',()=>chooseColumn(c,count));
   move.setAttribute('aria-label',`Move ${c.title} to column`);
   tools.append(move);
 }
 card.append(tools);return card;
}
function moveEarlier(card) {
  if (sort!=='manual') { toast('Choose Manual sort to reorder cards.'); return; }
  const count = columnCount();
  const columns = getColumns(state,boardId,count);
  const visible = new Set(visibleCards().filter(peer=>peer.pinned===card.pinned).map(peer=>peer.id));
  const peers = columns.flat().filter(id=>visible.has(id));
  const before = peers[peers.indexOf(card.id)-1];
  if (!before) { toast('This card is already first in its group.'); return; }
  const destination = columns.findIndex(column=>column.includes(before));
  change(next=>moveInColumns(next,boardId,count,card.id,destination,before),'Card moved');
}
function dialogHead(dialog,title){clearDirtyForms(dialog);dialog.replaceChildren();dialog.setAttribute('aria-label',title);const head=el('div','dialog-head');head.append(el('h2','',title),button('Close','icon-button close',()=>requestDialogClose(dialog),'close'));dialog.append(head);}
function field(form,label,name,value,tag='input',options){const wrap=el('label','field',label);const input=el(tag);input.name=name;if(tag==='select')for(const [v,t]of options){const o=el('option','',t);o.value=v;input.append(o);}input.value=value??'';wrap.append(input);form.append(wrap);return input;}
function stylePostIt(surface, color = 'amber', alignment = 'left', projectColor) {
  const background=postItBackground(color,projectColor);
  surface.style.setProperty('--post-it-color',background);
  surface.style.color=color==='project'?cardForeground(background):'';
  surface.style.textAlign = alignment;
}

function postItEditor(card, body, getProjectColor) {
  let color = card.postItColor ?? 'amber';
  let alignment = card.postItAlignment ?? 'left';
  const panel = el('div','post-it-editor');
  const surface = el('div','post-it-surface');
  const writing = el('textarea','post-it-writing');
  writing.rows = 1;
  writing.value = body.value;
  writing.placeholder = 'What’s on your mind?\nWrite it here.';
  writing.setAttribute('aria-label','Post-it text');
  const sizing = el('div','post-it-sizing');
  sizing.setAttribute('aria-hidden','true');
  const writingArea = el('div','post-it-writing-area');
  writingArea.append(sizing,writing);
  surface.append(writingArea);

  const colors = el('div','post-it-options');
  const alignments = el('div','post-it-options');
  colors.setAttribute('role','group');
  colors.setAttribute('aria-label','Post-it color');
  alignments.setAttribute('role','group');
  alignments.setAttribute('aria-label','Post-it alignment');
  const swatches = Object.entries(POST_IT_COLORS).map(([name,hex])=>{
    const swatch = button(name,'post-it-swatch',()=>{ color = name; update(); });
    swatch.title = name;
    swatch.style.setProperty('--swatch-color',hex);
    colors.append(swatch);
    return [name,swatch];
  });
  const projectSwatch=button('Use project color','post-it-swatch post-it-project-swatch',()=>{color='project';update();});
  colors.append(projectSwatch);
  const alignmentButtons = ['left','center'].map(name=>{
    const control = button(name==='left'?'Left':'Center','post-it-align',()=>{ alignment = name; update(); });
    alignments.append(control);
    return [name,control];
  });
  function update() {
    const projectColor=getProjectColor();
    stylePostIt(surface,color,alignment,projectColor);
    projectSwatch.disabled=!projectColor;
    projectSwatch.title=projectColor?'Follow the assigned project’s color':'Choose a project first. Without one, the project color uses amber.';
    projectSwatch.style.setProperty('--swatch-color',projectColor??POST_IT_COLORS.amber);
    projectSwatch.style.color=cardForeground(projectColor??POST_IT_COLORS.amber);
    projectSwatch.setAttribute('aria-pressed',String(color==='project'));
    for (const [name,swatch] of swatches) swatch.setAttribute('aria-pressed',String(name===color));
    for (const [name,control] of alignmentButtons) control.setAttribute('aria-pressed',String(name===alignment));
  }
  function updateWriting() {
    sizing.textContent = (writing.value || writing.placeholder) + '\u200b';
  }
  writing.oninput = () => { body.value = writing.value; updateWriting(); };
  body.addEventListener('input',()=>{ writing.value = body.value; updateWriting(); });
  panel.append(surface,colors,alignments);
  update();
  updateWriting();
  return {panel,update,values:()=>({postItColor:color,postItAlignment:alignment})};
}

function photoPreview(source, title) {
  const preview = el('div','photo-preview');
  const placeholder = el('div','photo-placeholder');
  placeholder.append(icon('photo'),el('span','',source ? 'Photo unavailable' : 'Add a photo'));
  if (source) {
    const image = el('img');
    image.alt = title || 'Selected photo';
    image.draggable = false;
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error',()=>preview.replaceChildren(placeholder));
    image.src = source;
    preview.append(image);
  } else {
    preview.append(placeholder);
  }
  return preview;
}

async function photoFromFile(file) {
  if (!/^image\/(?:jpeg|png|webp|gif|avif|bmp|heic|heif)$/.test(file.type) || file.size > 25_000_000) {
    throw Error('Choose a supported image file up to 25 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = el('canvas');
    const scale = Math.min(1,1200 / Math.max(bitmap.width,bitmap.height));
    canvas.width = Math.max(1,Math.round(bitmap.width * scale));
    canvas.height = Math.max(1,Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    for (const quality of [.85,.68,.48,.3]) {
      const source = canvas.toDataURL('image/webp',quality);
      if (isPhotoSource(source)) return source;
    }
    throw Error('This photo is too large to save. Try a smaller image.');
  } finally {
    bitmap.close();
  }
}

function photoEditor(card) {
  const panel = el('div','photo-editor');
  const subtitle = field(panel,'Subtitle','photoSubtitle',card.photoSubtitle);
  subtitle.placeholder = 'One picture. One line about it.';
  subtitle.maxLength = 160;
  let localSource = card.photoSource?.startsWith('data:') ? card.photoSource : '';
  let pending = false;
  const preview = el('div');
  const file = field(panel,'Choose a photo from your device','photoFile','');
  file.type = 'file';
  file.accept = 'image/*';
  // Resetting an unopened file input is valid. Never set it to a saved file path.
  const url = field(panel,'Image URL','photoUrl',localSource ? '' : card.photoSource);
  url.placeholder = 'https://';
  url.inputMode = 'url';
  const status = el('p','photo-status');
  status.setAttribute('role','status');
  function refresh() {
    const address = url.value.trim();
    const valid = !address || (isPhotoSource(address) && /^https?:\/\//i.test(address));
    status.textContent = valid ? '' : 'Enter an HTTP or HTTPS image URL.';
    preview.replaceChildren(photoPreview(valid ? address || localSource : '',card.title));
  }
  url.addEventListener('change',()=>{
    if (url.value.trim() && isPhotoSource(url.value.trim()) && /^https?:\/\//i.test(url.value.trim())) localSource = '';
    refresh();
  });
  file.onchange = async ()=>{
    const [selected] = file.files;
    if (!selected) return;
    file.value = '';
    pending = true;
    file.disabled = true;
    url.disabled = true;
    remove.disabled = true;
    status.textContent = 'Preparing photo…';
    try {
      localSource = await photoFromFile(selected);
      url.value = '';
      refresh();
    } catch (error) {
      status.textContent = error instanceof DOMException ? 'This image could not be opened. Try a JPEG, PNG, or WebP photo.' : error.message;
    } finally {
      pending = false;
      file.disabled = false;
      url.disabled = false;
      remove.disabled = false;
      syncSaveUi();
    }
  };
  const remove = button('Remove photo','add-item photo-remove',()=>{
    localSource = '';
    url.value = '';
    refresh();
  });
  panel.insertBefore(preview,file.parentElement);
  panel.append(remove,status);
  refresh();
  return {
    panel,
    values() {
      if (pending) throw Error('Wait for the photo to finish preparing.');
      const address = url.value.trim();
      if (address && (!isPhotoSource(address) || !/^https?:\/\//i.test(address))) {
        throw Error('Enter an HTTP or HTTPS image URL.');
      }
      return {photoSubtitle:subtitle.value.trim(),photoSource:address || localSource};
    }
  };
}

function openEditor(id,focusField,copyDraft){
 const existing=state.cards.find(c=>c.id===id);const c=existing||copyDraft||{id:crypto.randomUUID(),title:'',type:'note',projectId:projectSelection?.size===1?[...projectSelection][0]:null,date:dateFilter==='today'?dateKey():dateFilter==='tomorrow'?dateKey(1):'',pinned:false,body:'',items:[],boardId};
 dialogHead(editor,existing?'Your card':copyDraft?'Duplicate card':'A new card');const form=el('form');const title=field(form,'Title','title',c.title);title.required=true;title.maxLength=200;field(form,'Card type','type',c.type,'select',[['note','Note'],['checklist','Checklist'],['week','Week planner'],['link','Link'],['post-it','Post-it'],['photo','Photo'],['single-todo','To-do'],['pomodoro','Pomodoro']]);
 form.elements.type.add(new Option(jobTrackerTitle,'job-tracker',false,c.type==='job-tracker'));
 form.elements.type.add(new Option(prioritiesTitle,'priorities',false,c.type==='priorities'));
 form.elements.type.add(new Option('Today','today',false,isTodayCard(c)));
 form.elements.type.add(new Option('Week','week-card',false,c.type==='week-card'));
 form.elements.type.add(new Option('Month','month',false,c.type==='month'));
 form.elements.type.add(new Option('YouTube','youtube',false,c.type==='youtube'));
 const pomodoroMinutes=field(form,'Default focus duration','pomodoroMinutes',c.pomodoroMinutes??DEFAULT_FOCUS_MINUTES,'select',
   FOCUS_MINUTES.map(minutes=>[minutes,`${minutes} min`]));
 const row = el('div','field-row');
 const projectField = el('div','card-project-field');
 const project = field(projectField,'Project','projectId',c.projectId || '','select',
   [['','No project'],...sortedProjects().map(item=>[item.id,item.name])]);
 const createProject = button('＋ New project','add-item',()=>newProject(id=>{
   project.replaceChildren();
   for (const [value,name] of [['','No project'],...sortedProjects().map(item=>[item.id,item.name])]) {
     const option = el('option','',name);
     option.value = value;
     project.append(option);
   }
   project.value = id;
   project.dispatchEvent(new Event('change',{bubbles:true}));
 }));
 projectField.append(createProject);
 row.append(projectField);
 const date = field(row,'Date','date',c.date);
 date.type = 'date';
 form.append(row);
 const body=field(form,'Notes','body',c.body,'textarea');body.placeholder='Write it down. Make a little space.';
 const postIt = postItEditor(c,body,()=>state.projects.find(item=>item.id===project.value)?.color);
 project.addEventListener('change',postIt.update);
 form.append(postIt.panel);
 const photo = photoEditor(c);
 form.insertBefore(photo.panel,body.parentElement);
 const list=field(form,'Checklist · one item per line','items',c.items.map(i=>(c.type==='week'?`${i.label||''} | `:'')+i.text.replaceAll('\n',' ⏎ ')).join('\n'),'textarea');list.className='checklist-editor';
 const listHint=el('p','hint','Week planner: use “Mon | Your plan”. Use ⏎ for a line break within an item.');form.append(listHint);
 const jobTracker = jobTrackerEditor(c);
 const priorities = prioritiesEditor(c);
 const today = todayEditor(c);
 const week = weekCardEditor(c);
 const month = monthEditor(c);
 form.append(jobTracker.panel,priorities.panel,today.panel,week.panel,month.panel);
 const url=field(form,'Link address','url',c.url||'');url.type='url';url.placeholder='https://';
 let todoDone = c.type === 'single-todo' && (c.todoDone ?? false);
 const todoCheck = todoCheckbox(todoDone,()=>{
   todoDone = !todoDone;
   updateTodoCheckbox(todoCheck,todoDone);
 });
 const bodyLabel = body.parentElement;
 const taskRow = el('div','todo-editor-row');
 form.insertBefore(taskRow,bodyLabel);
 taskRow.append(bodyLabel,todoCheck);
 const updateType = () => {
   const type = form.elements.type.value;
   const isTodo = type === 'single-todo';
   const isPhoto = type === 'photo';
   const defaultTitle = type==='job-tracker' ? jobTrackerTitle : type==='priorities' ? prioritiesTitle : type==='today' ? 'Today' : type==='week-card' ? 'Week' : type==='month' ? 'Month' : type==='youtube' ? 'YouTube video' : '';
   title.required = !isTodo && !defaultTitle;
   title.placeholder = defaultTitle;
   title.parentElement.hidden = isTodo;
   postIt.panel.hidden = type !== 'post-it';
   photo.panel.hidden = !isPhoto;
   pomodoroMinutes.parentElement.hidden = type !== 'pomodoro';
   taskRow.hidden = ['post-it','week-card','month'].includes(type);
   taskRow.classList.toggle('todo-editor-active',isTodo);
   todoCheck.hidden = !isTodo;
   project.disabled = isTodo;
   createProject.hidden = isTodo;
   if (isTodo) project.value = '';
   body.required = isTodo;
   bodyLabel.firstChild.textContent = isTodo ? 'Task' : isPhoto ? 'Description' : 'Notes';
   body.placeholder = isTodo ? 'One thing to do' : isPhoto ? 'One line about this photo' : 'Write it down. Make a little space.';
   list.parentElement.hidden = !['week','checklist'].includes(type);
   listHint.hidden = type !== 'week';
   jobTracker.panel.hidden = type!=='job-tracker';
   priorities.panel.hidden = type!=='priorities';
   today.panel.hidden = type!=='today';
   week.panel.hidden = type!=='week-card';
   month.panel.hidden = type!=='month';
   url.parentElement.hidden = !['link','youtube'].includes(type);
   url.parentElement.firstChild.textContent = type==='youtube' ? 'YouTube video URL' : 'Link address';
   url.type = type==='youtube' ? 'text' : 'url';
   url.inputMode = 'url';
   url.placeholder = type==='youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://';
 };
 form.elements.type.onchange = () => {
   if (form.elements.type.value === 'photo' && !title.value.trim()) title.value = 'Photo';
   updateType();
 };
 updateType();
 const pinLabel=el('label','form-check');const pin=el('input');pin.type='checkbox';pin.checked=c.pinned;pinLabel.append(pin,document.createTextNode('Pin to the top'));form.append(pinLabel);
 const error=el('p','error');error.setAttribute('role','alert');form.append(error);const actions=el('div','dialog-actions');
 if(existing){
  actions.classList.add('existing-card-actions');
  actions.append(button('Delete','danger delete-card',()=>confirmDelete(c)),
   button('Archive','secondary archive-card-action',async()=>{
    if(dirtyForms.has(form)&&!window.confirm('Archive the last saved version of this card and discard unsaved edits?'))return;
    if(await change(s=>archiveCard(s,c.id),`“${c.title}” moved to Archive`))editor.close();
   }),
   button('Duplicate','secondary duplicate-card-action',()=>{
    const source=saveController?.acknowledgedSnapshot.cards.find(card=>card.id===c.id&&card.archivedAt===undefined);
    if(!source){error.textContent='Save this card before duplicating it.';return;}
    if(dirtyForms.has(form)&&!window.confirm('Duplicate the last saved version and discard unsaved edits?'))return;
    openEditor(undefined,undefined,duplicateCardDraft(source));
   }));
 }
 actions.append(button('Cancel','secondary',()=>requestDialogClose(editor)));const save=el('button','primary card-save-action','Save');save.type='submit';actions.append(save);form.append(actions);
 form.onsubmit=async e=>{
  e.preventDefault();
  const type = form.elements.type.value;
  const task = body.value.trim();
  if (type === 'single-todo' && !task) { error.textContent = 'Enter one thing to do.'; return; }
  if (title.required && !title.value.trim()) { error.textContent = 'Give your card a title.'; return; }
  if (type === 'link' && url.value && !/^https?:\/\//i.test(url.value)) { error.textContent = 'Use an https:// or http:// address.'; return; }
  const video = type==='youtube' ? parseYouTubeUrl(url.value.trim()) : null;
  if(type==='youtube' && !video){
    error.textContent = 'Enter an HTTPS link to a YouTube video or Short.';
    url.focus();
    return;
  }
  let photoValues = {};
  if (type==='photo') {
    try { photoValues = photo.values(); } catch (err) { error.textContent = err.message; return; }
  }
  const cardTitle = type === 'single-todo' && (!copyDraft || task!==c.body.trim())
   ? task.replace(/\s+/g,' ').slice(0,200) : title.value.trim() || title.placeholder;
  const updated={...c,...photoValues,...(type==='single-todo'?{todoDone}:{}),...(type==='post-it'?postIt.values():{}),title:cardTitle,type,projectId:type==='single-todo'?null:project.value||null,date:date.value,body:body.value,pinned:pin.checked,url:type==='link'?url.value:'',items:['week','checklist'].includes(type)?parseItems(list.value,type,c.items):[]};
  if(video)updated.url=video.url;
  if(type==='pomodoro')updated.pomodoroMinutes=Number(pomodoroMinutes.value);
  else delete updated.pomodoroMinutes;
  if(type==='job-tracker')updated.items=jobTracker.values();
  if(type==='priorities')updated.items=priorities.values();
  if(type==='today'){
    updated.items=today.values();
    if(updated.items.filter(item=>item.label==='big-3').length>TODAY_BIG_LIMIT){
      error.textContent = 'Big 3 holds up to three tasks. Move any extras to The Rest.';
      today.inputs.get('big-3').focus();
      return;
    }
  }
  if(type==='week-card'){
    for(const [day,{input}] of week.drafts){
      if(weekDayLineCount(input.value)>WEEK_DAY_LINE_LIMIT){
        error.textContent = `${day} can hold up to ${WEEK_DAY_LINE_LIMIT} lines.`;
        input.focus();
        return;
      }
    }
    updated.items = Array.from(week.drafts.values(),draft=>draft.value());
    updated.body = week.notes.value;
  }
  if(type==='month'){
    const unnamedDate = Array.from(month.drafts.values()).find(draft=>draft.picker?.input.value && !draft.input.value.trim());
    if(unnamedDate){
      error.textContent = 'Add a description for the selected date.';
      unnamedDate.input.focus();
      return;
    }
    updated.items = month.values();
  }
  const active=repository,controller=saveController;save.disabled=true;
  const ok=await change(s=>{
   const i=s.cards.findIndex(x=>x.id===c.id);
   if(i>=0 && s.cards[i].archivedAt!==undefined)throw Error('Resolve the archive save before editing this card.');
   if(i<0){
    s.cards.push(updated);
    if(type==='pomodoro'&&!copyDraft){
     pendingPomodoroTestId=c.id;
     void preparePomodoroAudio();
    }
   }else s.cards[i]=updated;
  },'Card saved');save.disabled=false;if(repository!==active||saveController!==controller)return;
  if(ok){markFormSaved(form);editor.close();}else error.textContent=saveController?.status.message||'Could not save. Your changes are still here; try again.';
 };editor.append(form);showDialog(editor);
 const sectionInput = priorities.inputs.get(focusField) ?? today.inputs.get(focusField);
 const weekInput = week.drafts.get(focusField)?.input;
 const monthItem = focusField?.startsWith('month-item:') ? month.drafts.get(focusField.slice('month-item:'.length)) : undefined;
 const monthPicker = focusField?.startsWith('month-picker:') ? month.drafts.get(focusField.slice('month-picker:'.length))?.picker : undefined;
 if(focusField==='job')jobTracker.add.click();
 else if(focusField==='month-task')month.addTask.click();
 else if(focusField==='month-date')month.addDate.click();
 else if(monthItem)monthItem.input.focus();
 else if(monthPicker){monthPicker.pick.focus();monthPicker.pick.click();}
 else if(weekInput)weekInput.focus();
 else if(sectionInput){
   if(sectionInput.value && !sectionInput.value.endsWith('\n'))sectionInput.value += '\n';
   sectionInput.focus();
   sectionInput.setSelectionRange(sectionInput.value.length,sectionInput.value.length);
 }
 else (focusField==='date'?date:c.type==='single-todo'?body:title).focus();
}
function confirmDelete(c){dialogHead(settings,'Delete this card?');settings.append(el('p','hint',`“${c.title}” will be removed from ${storageMode==='database'?'your account':'this device'}.`));const actions=el('div','dialog-actions');actions.append(button('Keep card','secondary',()=>settings.close()),button('Delete card','primary',async()=>{if(await change(s=>s.cards=s.cards.filter(x=>x.id!==c.id),'Card deleted')){settings.close();editor.close();}}));settings.append(actions);showDialog(settings);}
function renderArchiveList(){
 const search=settings.querySelector('.archive-search');
 const list=settings.querySelector('.archive-list');
 const query=search.value.trim().toLowerCase();
 const cards=state.cards.filter(card=>card.archivedAt!==undefined&&card.title.toLowerCase().includes(query))
  .sort((a,b)=>Date.parse(b.archivedAt)-Date.parse(a.archivedAt));
 list.replaceChildren();
 if(!cards.length){list.append(el('p','hint',query?'No archived cards match your search.':'No archived cards.'));return;}
 for(const card of cards){
  const board=state.boards.find(board=>board.id===card.boardId);
  const row=el('li','archive-card');
  row.append(el('h3','',card.title),el('p','',`${board?.name??'Original board unavailable'} · ${new Date(card.archivedAt).toLocaleDateString()}`));
  let destination;
  if(!board)destination=field(row,'Restore to board','destination','','select',
   [['','Choose a board'],...state.boards.map(board=>[board.id,board.name])]);
  const restore=button('Restore','secondary',async()=>{
   if(await change(s=>restoreCard(s,card.id,board?.id??destination.value),`“${card.title}” restored`)&&settings.contains(search))search.focus();
  });
  restore.setAttribute('aria-label',`Restore ${card.title}`);
  if(destination){
   restore.disabled=true;
   destination.onchange=()=>{restore.disabled=!destination.value;};
  }
  row.append(restore);list.append(row);
 }
}
function openArchive(){
 dialogHead(settings,'Archive');
 const search=field(settings,'Search archived cards','archive-search','');
 search.type='search';search.className='archive-search';
 search.oninput=renderArchiveList;
 settings.append(el('ul','archive-list'));
 renderArchiveList();showDialog(settings);search.focus();
}
function openAccount(){
 if(!accountInfo||!boardAuth)return;
 dialogHead(settings,'Your account');settings.append(el('p','auth-account',accountInfo.label));
 settings.append(el('p','hint','Your boards and projects are private to this account.'));
 settings.append(button('Import local cards into my account','secondary',()=>{settings.close();importLocalWorkspace();}));
 const signOut=button('Sign out','secondary',signOutBoard);signOut.dataset.saveAllowed='true';settings.append(signOut);showDialog(settings);syncSaveUi();
}
async function signOutBoard(){
 const auth=boardAuth;if(!auth)return;
 if(hasUnsavedChanges() && !window.confirm('There are pending or unsaved changes. A pending save may still complete. Download unsaved changes before signing out. Sign out anyway?'))return;
 await auth.signOut(new URL(window.location.pathname,window.location.origin).href);
}
function nameDialog(title,onSave,value=''){dialogHead(settings,title);const form=el('form');const input=field(form,'Name','name',value);input.required=true;input.maxLength=100;const error=el('p','error project-save-error');error.setAttribute('role','alert');form.append(error);const actions=el('div','dialog-actions');const save=el('button','primary','Save');save.type='submit';actions.append(save);form.append(actions);form.onsubmit=async e=>{e.preventDefault();if(!input.value.trim())return;const active=repository,controller=saveController;save.disabled=true;const ok=await onSave(input.value.trim());save.disabled=false;if(repository!==active||saveController!==controller)return;if(ok){markFormSaved(form);settings.close();}};settings.append(form);showDialog(settings);input.focus();}
function openSettings(mode='options'){
 dialogHead(settings,mode==='boards'?'Your boards':mode==='about'?'A little space for everything':state.boards.find(b=>b.id===boardId).name);
 const menu=(label,fn,value)=>{const b=button(label,'menu-row',fn);if(value)b.append(el('span','hint',value));settings.append(b);};
 if(mode==='about'){settings.append(el('p','hint','Cardboard is your standalone local board. Your cards stay in this browser on this device. Export a backup to keep a portable copy. Sample cards are here to help you get started.'),el('p','hint','Built with a separate storage layer, ready for a future database and API. No account or connection to PAPEPPE is required.'));}
 else if(mode==='boards'){
  state.boards.forEach(b=>menu(b.name,()=>{boardId=b.id;resetFilters();render();settings.close();},b.id===boardId?'Selected':''));
  menu('＋ New board',()=>{settings.close();nameDialog('New board',name=>{const id=crypto.randomUUID();return change(s=>s.boards.push({id,name}),'Board created',()=>{boardId=id;resetFilters();});});});
 }else{
  const wrap=el('div');const select=field(wrap,'Sort cards','sort',sort,'select',[['manual','Manual'],['title','Title'],['date','Date']]);select.onchange=()=>{sort=select.value;render();};settings.append(wrap);
  menu('Rename board',()=>{settings.close();nameDialog('Rename board',name=>change(s=>s.boards.find(b=>b.id===boardId).name=name,'Board renamed'),state.boards.find(b=>b.id===boardId).name);});
  menu('New card',()=>{settings.close();openEditor();});
  menu('Archive',openArchive);
 }
 settings.append(el('p','menu-label','YOUR DATA'));menu('Export all boards',async()=>{const active=repository;try{const json=await active.exportJSON();if(repository!==active)return;if(!sessionUiReady()){toast('Verify your session, then export again.',true);return;}const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const a=el('a');a.href=url;a.download=`cardboard-${dateKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup exported');}catch(e){if(repository===active)showError(e);}});menu('Import a backup',()=>{settings.close();chooseBackupFile();});if(storageMode==='database')menu('Import local cards into my account',()=>{settings.close();importLocalWorkspace();});settings.append(el('p','hint',`Import replaces all boards ${storageMode==='database'?'in this account':'in this browser'}. You can export your current boards first.`));showDialog(settings);
}
document.querySelector('#import-file').onchange=async e=>{
 const ticket=pendingImportTicket;pendingImportTicket=null;const file=e.target.files[0];e.target.value='';
 if(!file||!ticket||!ticket.matches(importOwnerContext()))return;
 const active=ticket.repository;
 if(storageMode==='database'&&!await verifyImport(ticket))return;
 if(!ticket.matches(importOwnerContext())||!sessionUiReady())return;
 if(file.size>5_000_000){toast('Choose a backup smaller than 5 MB.',true);return;}
 try{
  const text=await file.text();if(!ticket.matches(importOwnerContext()))return;
  if(storageMode==='database'){await beginMigration(text,`JSON backup: ${file.name}`,ticket);return;}
  const parsed=validateState(migrateProjects(JSON.parse(text)));
  dialogHead(settings,'Replace your boards?');
  const destination=storageMode==='database'?`in account ${accountInfo.label}`:'in this browser';
  settings.append(el('p','hint',`Import ${parsed.cards.length} cards from “${file.name}”? This replaces all boards ${destination}.`));
  const actions=el('div','dialog-actions');
  actions.append(button('Cancel','secondary',()=>settings.close()),button('Import backup','primary',async()=>{
   if(repository!==active)return;
   if(await persistSnapshot(parsed,'Backup imported',()=>{boardId=state.boards[0].id;resetFilters();},true))settings.close();
  }));settings.append(actions);showDialog(settings);
 }catch(err){if(repository===active)toast(`Could not import: ${err.message}`,true);}
};
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(state)render();},150);});
document.addEventListener('keydown',e=>{if(!state)return;if(e.key==='Escape'&&showSearch&&!editor.open&&!settings.open){showSearch=false;query='';render();}if((e.ctrlKey||e.metaKey)&&e.key==='k'&&!editor.open&&!settings.open){e.preventDefault();showSearch=true;render();document.querySelector('#search')?.focus();}});
function clearPrivateState(){
 stopPomodoroTicks();pomodoroViews.clear();pomodoroTests.clear();pomodoroStore=undefined;pomodoroReplacement=undefined;
 pendingPomodoroTestId=undefined;
 pomodoroChime=false;
 if(pomodoroAudio){pomodoroAudio.close().catch(()=>{});pomodoroAudio=undefined;}
 closeMigration(true);pendingImportTicket=null;
 saveController?.dispose();saveController=null;dirtyForms.clear();
 endDrag();sort='manual';
 repository=undefined;state=undefined;boardId=undefined;accountInfo=null;busy=false;dragId=null;
 resetFilters();showSearch=false;clearTimeout(toastTimer);
 document.querySelector('#toast').textContent='';document.querySelector('#toast').className='';
 for(const dialog of [editor,settings,quickActions,recoveryDialog]){if(dialog.open)dialog.close();}
 editor.replaceChildren();settings.replaceChildren();document.querySelector('#import-file').value='';
 recoveryDialog.replaceChildren();
 syncSaveUi();
}
let unmountAuth,startupAttempt=0;
async function startLocalBoard(attempt){
 const {repository:current,snapshot:loaded}=await loadLocalBoard(window.localStorage,createSeed());
 if(attempt!==startupAttempt)return;
 repository=current;state=loaded;boardId=state.boards[0].id;startPomodoroStore('local');initializeSaveController();render();
}
function stopDatabaseSession(){
 sessionLifecycle?.dispose();sessionLifecycle=null;
 workspaceSession?.dispose();workspaceSession=null;boardAuth=null;
 resumeSessionUi();syncSessionNotice();
}
function showWorkspaceStatus(event){
 clearPrivateState();
 if(event.status==='ready'){
  repository=event.repository;state=event.snapshot;accountInfo=event.account;boardId=state.boards[0].id;
  startPomodoroStore(`account:${accountInfo.userId}`);initializeSaveController();render();return;
 }
 if(event.status==='auth')return;
 const panel=el('main','auth-preview');panel.append(el('h1','','Cardboard'));
 const status=el('p','',event.status==='loading'?'Loading your workspace…':event.message);status.setAttribute('role','status');panel.append(status);
 panel.append(el('p','auth-account',`Signed in as ${event.account.label}`));
 if(event.status==='error')panel.append(button('Retry','primary',()=>workspaceSession?.retry()));
 panel.append(button('Sign out','secondary',signOutBoard));app.replaceChildren(panel);
}
async function start(){
 const attempt=++startupAttempt;
 unmountAuth?.();unmountAuth=null;stopDatabaseSession();clearPrivateState();sort='manual';app.replaceChildren(el('p','fatal','Loading Cardboard…'));
 try{
  await startBoard({startLocal:()=>{if(attempt===startupAttempt){storageMode='local';return startLocalBoard(attempt);}},startDatabase:()=>{
   if(attempt!==startupAttempt)return;storageMode='database';
   unmountAuth=mountAuthScreen(app,{
    onSessionChange:account=>{if(account.status!=='verified'){stopDatabaseSession();clearPrivateState();}},
    onVerified:(auth,account)=>{
     boardAuth=auth;
     sessionLifecycle??=bindSessionLifecycle({auth,onStatus:syncSessionNotice});
     if(!account.suspended)workspaceSession??=createWorkspaceSession({auth,onChange:showWorkspaceStatus});
    },
   });
  }});
 }catch{
  if(attempt!==startupAttempt)return;
  clearPrivateState();const fatal=el('div','fatal');
  fatal.append(el('h1','','Your board needs attention'),el('p','error','Cardboard could not load its configuration or saved board.'),el('p','hint','Check your connection and server configuration. Existing saved data has not been replaced.'),button('Retry','primary',start));
  app.replaceChildren(fatal);
 }
}
window.addEventListener('pagehide',()=>{startupAttempt++;unmountAuth?.();unmountAuth=null;stopDatabaseSession();clearPrivateState();});
window.addEventListener('pageshow',event=>{if(event.persisted)void start();});
start();
