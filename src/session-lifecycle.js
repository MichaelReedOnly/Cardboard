const VERIFICATION_INTERVAL_MS=15*60*1000;

/** Keep explicit import verification above any dialog opened while it runs. */
export function openDialogUnderSessionGate(dialog,gate,afterOpen) {
  dialog.showModal();afterOpen();
  // A late file/editor callback must not strand Retry beneath an invisible modal.
  if(dialog!==gate && gate.open){gate.close();gate.showModal();}
}

export function bindSessionLifecycle({auth,document=globalThis.document,now=Date.now,onStatus}) {
  let stopped=false,pending;
  let wasHidden=document.visibilityState==='hidden';
  async function revalidate(){
    const {status,userId,sessionId}=auth.state;
    if(stopped || status!=='verified')return false;
    if(pending && pending.userId===userId && pending.sessionId===sessionId)return pending.result;
    const check={userId,sessionId};
    pending=check;
    check.result=(async()=>{
      await auth.revalidate();
      const current=auth.state;
      return !stopped && current.status==='verified' && !current.suspended &&
        current.userId===userId && current.sessionId===sessionId;
    })().finally(()=>{if(pending===check)pending=null;});
    return check.result;
  }
  const visible=()=>{
    const returned=wasHidden && document.visibilityState==='visible';
    wasHidden=document.visibilityState==='hidden';
    const state=auth.state;
    if(returned && state.status==='verified' && now()-state.verifiedAt>=VERIFICATION_INTERVAL_MS)void revalidate();
  };
  document.addEventListener('visibilitychange',visible);
  const unsubscribe=auth.subscribe(state=>{
    if(!stopped)onStatus(state.status==='verified' && state.suspended);
  });
  return {revalidate,dispose(){stopped=true;unsubscribe();document.removeEventListener('visibilitychange',visible);}};
}
