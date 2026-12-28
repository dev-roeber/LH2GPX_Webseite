'use strict'
/* LH2GPX · Komponenten-Helfer zu components.css. Global als window.LH2GPXKit,
   in Node per require (Tests). Erzeugt nur DOM, keine Seitenlogik. */
;(root=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
 const btn=(label,kind='primary',onClick)=>{const b=el('button','ui-btn ui-btn--'+kind,label);b.type='button';if(onClick)b.addEventListener('click',onClick);return b}
 let region
 const toast=(text,{kind='info',action,onAction,ms=4200}={})=>{
  if(!region||!region.isConnected){region=el('div','ui-toasts');region.setAttribute('role','status');region.setAttribute('aria-live','polite');document.body.append(region)}
  const t=el('div','ui-toast'+(kind==='error'?' ui-toast--error':''));t.append(el('span',null,text))
  if(action){const b=el('button',null,action);b.type='button';b.addEventListener('click',()=>{onAction?.();t.remove()});t.append(b)}
  region.append(t);if(ms)setTimeout(()=>t.remove(),action?ms*2:ms);return t
 }
 const empty=({icon='',title,text,action,onAction})=>{
  const n=el('div','ui-empty');if(icon){const i=el('span','ui-empty__icon',icon);i.setAttribute('aria-hidden','true');n.append(i)}
  n.append(el('strong','ui-empty__title',title));if(text)n.append(el('p',null,text));if(action)n.append(btn(action,'primary',onAction));return n
 }
 const error=({title='Das hat nicht geklappt',text,retry='Erneut versuchen',onRetry})=>{
  const n=el('div','ui-error');n.setAttribute('role','alert');n.append(el('strong','ui-error__title',title));if(text)n.append(el('p',null,text));if(onRetry)n.append(btn(retry,'secondary',onRetry));return n
 }
 const skeleton=(lines=3,kind='line')=>{const n=el('div');n.setAttribute('aria-busy','true');n.append(el('span','ui-sr','Lädt …'));for(let i=0;i<lines;i++){const s=el('span','ui-skeleton ui-skeleton--'+kind);if(kind==='line')s.style.width=(92-i*14%40)+'%';n.append(s)}return n}
 const sheet=({title,body,actions=[]})=>{
  const d=el('dialog','ui-sheet');const h=el('h2',null,title);h.id='ui-sheet-'+Math.random().toString(36).slice(2,8);d.setAttribute('aria-labelledby',h.id);d.append(h)
  if(body)d.append(typeof body==='string'?el('p',null,body):body)
  if(actions.length){const f=el('div');f.style.cssText='display:flex;gap:var(--s2);justify-content:flex-end;margin-top:var(--s4)';for(const a of actions)f.append(btn(a.label,a.kind||'secondary',()=>{a.onClick?.();if(a.close!==false)d.close()}));d.append(f)}
  d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d
 }
 const fmtDur=ms=>{const s=Math.max(0,Math.round(ms/1000));if(s<60)return s+' s';const m=Math.floor(s/60);return m+' min '+(s%60)+' s'}
 const progress=({title='',steps=[],phase=0,ratio=null,detail='',meta=[],state='running',dismissible=false,collapsible=false,expanded=false,onDismiss}={})=>{
  const root=el('div','ui-prog')
  if(collapsible)root.dataset.collapsible='1'
  let isOpen=!collapsible||expanded
  root.dataset.expanded=isOpen?'1':'0'
  const head=el('div','ui-prog__head'),titleWrap=el('div','ui-prog__title'),dot=el('span','ui-prog__dot'),titleEl=el('span','ui-prog__name',title),inlineDetail=el('span','ui-prog__inline','')
  titleEl.id='ui-prog-'+Math.random().toString(36).slice(2,8)
  dot.setAttribute('aria-hidden','true');titleWrap.append(dot,titleEl,inlineDetail)
  const right=el('div','ui-prog__actions')
  const waveEl=el('span','ui-prog__wave');waveEl.setAttribute('aria-hidden','true');waveEl.append(el('i'),el('i'),el('i'))
  const pctEl=el('span','ui-prog__pct','');right.append(waveEl,pctEl)
  let ticker=0
  const stopTick=()=>{if(ticker){clearInterval(ticker);ticker=0}}
  let toggleBtn=null
  const setOpen=v=>{
   isOpen=Boolean(v)
   root.dataset.expanded=isOpen?'1':'0'
   if(toggleBtn){toggleBtn.setAttribute('aria-expanded',String(isOpen));toggleBtn.setAttribute('aria-label',isOpen?'Details einklappen':'Details anzeigen');toggleBtn.textContent=isOpen?'▴':'▾'}
  }
  if(collapsible){
   toggleBtn=el('button','ui-prog__toggle',isOpen?'▴':'▾')
   toggleBtn.type='button'
   toggleBtn.setAttribute('aria-expanded',String(isOpen))
   toggleBtn.setAttribute('aria-label',isOpen?'Details einklappen':'Details anzeigen')
   toggleBtn.addEventListener('click',e=>{e.stopPropagation();setOpen(!isOpen)})
   head.addEventListener('click',e=>{if(!e.target.closest('button'))setOpen(!isOpen)})
   right.append(toggleBtn)
  }
  if(dismissible){const closeBtn=el('button','ui-prog__close','×');closeBtn.type='button';closeBtn.setAttribute('aria-label','Ausblenden');closeBtn.addEventListener('click',e=>{e.stopPropagation();stopTick();root.remove();onDismiss?.()});right.append(closeBtn)}
  head.append(titleWrap,right)
  const track=el('div','ui-prog__track'),fill=el('div','ui-prog__fill');track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-labelledby',titleEl.id);track.append(fill)
  const body=el('div','ui-prog__body')
  const stepsEl=el('div','ui-prog__steps'),detailEl=el('p','ui-prog__detail',''),metaEl=el('div','ui-prog__meta')
  detailEl.setAttribute('role','status');detailEl.setAttribute('aria-live','polite')
  body.append(stepsEl,detailEl,metaEl)
  root.append(head,track,body)
  const started=Date.now()
  let finishedAt=null,durNode=null,etaNode=null
  let cur={title,steps:steps.slice(),phase,ratio,detail,meta:meta.slice(),state}
  const calcEta=elapsedMs=>{
   if(cur.state!=='running'||cur.ratio==null||cur.ratio<0.04||cur.ratio>=0.995||elapsedMs<800)return null
   const rem=(elapsedMs/cur.ratio)*(1-cur.ratio)
   return Number.isFinite(rem)&&rem>=500?fmtDur(rem):'< 1 s'
  }
  const render=()=>{
   root.dataset.state=cur.state||'running'
   titleEl.textContent=cur.title||''
   inlineDetail.textContent=cur.detail?'· '+cur.detail:''
   const indet=cur.ratio==null&&cur.state==='running'
   root.dataset.indeterminate=indet?'1':'0'
   const clamped=cur.state==='done'?1:(cur.ratio==null?0:Math.max(0,Math.min(1,cur.ratio)))
   const pct=Math.round(clamped*100)
   fill.style.width=(indet?38:pct)+'%'
   if(indet)track.removeAttribute('aria-valuenow');else track.setAttribute('aria-valuenow',String(pct))
   pctEl.textContent=cur.state==='done'?'Fertig':cur.state==='error'?'Fehler':cur.state==='paused'?'Pausiert':indet?'…':pct+' %'
   stepsEl.hidden=!cur.steps.length
   if(cur.steps.length){
    stepsEl.replaceChildren(...cur.steps.map((label,i)=>{
     const st=cur.state==='done'?'done':cur.state==='error'&&i===cur.phase?'error':cur.state==='paused'&&i===cur.phase?'paused':i<cur.phase?'done':i===cur.phase?'active':'pending'
     const chip=el('span','ui-prog__step',(st==='done'?'✓ ':st==='error'?'! ':st==='paused'?'⏸ ':st==='active'?'● ':'○ ')+label)
     chip.dataset.step=st;return chip
    }))
   }
   detailEl.hidden=!cur.detail;detailEl.textContent=cur.detail||''
   const items=cur.meta.slice()
   const elapsedMs=(finishedAt??Date.now())-started
   const hasOwnDur=items.some(m=>m[0]==='Dauer')
   const hasOwnEta=items.some(m=>m[0]==='Restzeit'||m[0]==='ETA')
   durNode=null;etaNode=null
   const etaVal=hasOwnEta?null:calcEta(elapsedMs)
   if(etaVal)items.push(['Restzeit',etaVal])
   if(!hasOwnDur&&(elapsedMs>=1000||cur.state==='running'))items.push(['Dauer',fmtDur(elapsedMs)])
   metaEl.hidden=!items.length
   metaEl.replaceChildren(...items.map(([k,v])=>{
    const s=el('div','ui-prog__stat'),val=el('b',null,String(v))
    if(k==='Dauer'&&!hasOwnDur)durNode=val
    if(k==='Restzeit'&&!hasOwnEta)etaNode=val
    s.append(el('span',null,k),val);return s
   }))
   if((cur.state==='running'||cur.state==='paused')&&!ticker&&typeof setInterval==='function'){
    ticker=setInterval(()=>{
     if(!root.isConnected||(cur.state!=='running'&&cur.state!=='paused')){stopTick();return}
     const ms=Date.now()-started
     if(durNode)durNode.textContent=fmtDur(ms)
     if(etaNode){const e=calcEta(ms);if(e)etaNode.textContent=e}
    },1000)
   }else if(cur.state!=='running'&&cur.state!=='paused'){stopTick()}
  }
  const update=(patch={})=>{
   cur={...cur,...patch}
   if(patch.steps)cur.steps=patch.steps.slice()
   if(patch.meta)cur.meta=patch.meta.slice()
   if(cur.state==='running')finishedAt=null
   else if(finishedAt==null)finishedAt=Date.now()
   render();return handle
  }
  const handle={el:root,update,stop:stopTick,done:(detail,meta)=>{finishedAt=Date.now();return update({state:'done',ratio:1,phase:Math.max(0,cur.steps.length-1),...(detail!=null?{detail}:{}),...(meta?{meta}:{})})},fail:(detail,meta)=>{finishedAt=Date.now();return update({state:'error',...(detail!=null?{detail}:{}),...(meta?{meta}:{})})}}
  render();return handle
 }
 let dock
 const activeTasks=new Map()
 const mountDock=()=>{
  if(dock&&dock.isConnected)return dock
  dock=el('div','ui-activity-dock')
  dock.setAttribute('aria-label','Laufende Vorgänge')
  const anchor=document.getElementById('session')||document.querySelector('body > header')
  if(anchor)anchor.after(dock)
  else document.body.prepend(dock)
  return dock
 }
 /* Die Leiste schiebt die Seite. Zwischen Drücken und Loslassen rutschte sonst der Knopf unter dem Finger weg,
    und der Klick ginge verloren: bis zum Loslassen warten. */
 let held=null,rolling=0,waiting=[]
 if(typeof addEventListener==='function'&&typeof document!=='undefined'){
  addEventListener('pointerdown',()=>{held??=[]},true)
  for(const t of ['pointerup','pointercancel'])addEventListener(t,()=>{const jobs=held;held=null;if(jobs?.length)setTimeout(()=>jobs.forEach(calm),100)},true)
  // Während die Seite scrollt, ebenfalls warten: Der Ausgleich unten bräche sanftes Scrollen mittendrin ab.
  addEventListener('scroll',()=>{clearTimeout(rolling);rolling=setTimeout(()=>{rolling=0;const jobs=waiting;waiting=[];jobs.forEach(calm)},150)},{passive:true})
 }
 // Ist die Seite gescrollt, wandert die Scrollposition mit: Der sichtbare Inhalt bleibt stehen.
 const still=f=>{
  const m=document.querySelector('main:not([hidden])'),top=()=>m.getBoundingClientRect().top,from=m&&scrollY>0?top():null;f()
  if(from!=null){const by=top()-from;if(by)scrollBy({top:by,behavior:'instant'})}
 }
 const calm=f=>{if(held)held.push(f);else if(rolling)waiting.push(f);else still(f)}
 const activity={
  start(id,opts={}){
   if(typeof document==='undefined')return {update(){},done(){},fail(){},remove(){}}
   mountDock()
   const prev=activeTasks.get(id);if(prev){clearTimeout(prev.timer);prev.handle.stop?.();calm(()=>prev.handle.el.remove())}
   const rec={handle:null,timer:null}
   const cleanup=()=>{clearTimeout(rec.timer);rec.handle?.stop?.();if(activeTasks.get(id)===rec)activeTasks.delete(id)}
   const handle=progress({...opts,dismissible:true,collapsible:true,expanded:false,onDismiss:cleanup})
   rec.handle=handle
   activeTasks.set(id,rec)
   calm(()=>{if(activeTasks.get(id)===rec)dock.append(handle.el)})
   return {
    update:p=>{if(activeTasks.get(id)!==rec)return;clearTimeout(rec.timer);handle.update(p)},
    done:(detail,meta,ms=3200)=>{if(activeTasks.get(id)!==rec)return;handle.done(detail,meta);clearTimeout(rec.timer);if(ms)rec.timer=setTimeout(()=>{calm(()=>handle.el.remove());cleanup()},ms)},
    fail:(detail,meta,ms=8000)=>{if(activeTasks.get(id)!==rec)return;handle.fail(detail,meta);clearTimeout(rec.timer);if(ms)rec.timer=setTimeout(()=>{calm(()=>handle.el.remove());cleanup()},ms)},
    remove:()=>{clearTimeout(rec.timer);calm(()=>handle.el.remove());cleanup()}
   }
  }
 }
 const errText=(code,fallback='Ein Fehler ist aufgetreten.')=>{
  if(!code)return fallback
  const raw=String(code).trim()
  const key=raw.toLowerCase()
  const map={
   invalid_credentials:'E-Mail oder Passwort stimmt nicht.',
   rate_limited:'Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.',
   too_many_requests:'Zu viele Anfragen. Bitte warte kurz.',
   database_unavailable:'Der Dienst ist kurzzeitig nicht erreichbar. Bitte gleich noch einmal versuchen.',
   account_disabled:'Dieses Konto ist derzeit gesperrt.',
   email_taken:'Diese E-Mail-Adresse ist bereits registriert.',
   email_exists:'Diese E-Mail-Adresse ist bereits registriert.',
   registration_closed:'Die Registrierung ist derzeit geschlossen.',
   weak_password:'Das Passwort erfüllt nicht die Mindestanforderungen (mindestens 10 Zeichen).',
   invalid_email:'Bitte gib eine gültige E-Mail-Adresse ein.',
   not_authenticated:'Bitte melde dich zuerst an.',
   unauthorized:'Bitte melde dich zuerst an.',
   session_expired:'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.',
   forbidden:'Für diese Aktion fehlt die Berechtigung.',
   admin_required:'Diese Ansicht ist nur für Administratoren verfügbar.',
   last_login_method:'Der letzte aktive Anmeldeweg kann nicht entfernt werden.',
   reauth_required:'Bitte melde dich für diese Sicherheitsaktion erneut an.',
   quota_exceeded:'Dein Speicherlimit im Webkonto ist erreicht.',
   provider_not_configured:'Dieser Anmeldeanbieter ist derzeit nicht aktiviert.',
   oidc_failed:'Anmeldung über den externen Anbieter fehlgeschlagen.',
   oidc_state_invalid:'Anmeldesitzung abgelaufen. Bitte starte die Anmeldung neu.',
   oidc_email_unverified:'Die E-Mail-Adresse dieses Kontos ist beim Anbieter nicht bestätigt.',
   oidc_account_conflict:'Dieser Anmeldeweg ist bereits mit einem anderen Konto verknüpft.',
   passkey_failed:'Passkey-Anmeldung fehlgeschlagen.',
   invalid_challenge:'Sicherheitsanfrage abgelaufen. Bitte erneut versuchen.',
   not_found:'Der angeforderte Eintrag wurde nicht gefunden.',
   conflict:'Die Aktion steht im Konflikt mit dem aktuellen Zustand.',
   bad_request:'Ungültige Eingabe. Bitte prüfe deine Angaben.'
  }
  return map[key]||(raw.includes(' ')?raw:fallback)
 }
 // Der Dienst nennt nur den Status. Welche Aktion gemeint war, weiß die Seite.
 const REASONS=[
  [/^PATCH .*\/account\/profile/,{400:'invalid_email',409:'email_taken'}],
  [/^POST .*\/account\/password/,{400:'Das neue Passwort braucht 10 bis 128 Zeichen. Ohne E-Mail-Adresse im Profil lässt sich kein Passwort anlegen.',401:'Das aktuelle Passwort stimmt nicht.'}],
  [/^DELETE .*\/account\/identities/,{409:'last_login_method'}],
  [/^POST .*\/passkey\/register\/verify/,{400:'Der Passkey konnte nicht geprüft werden. Bitte versuche es erneut.',401:'invalid_challenge',409:'Dieser Passkey ist bereits eingerichtet.'}],
  [/^POST .*\/admin\/users/,{400:'Bitte prüfe E-Mail-Adresse, Rolle und Passwort (10 bis 128 Zeichen).',409:'email_taken'}],
  [/^PATCH .*\/admin\/users/,{409:'Das geht nicht: Das eigene Konto bleibt aktiv und Admin, und das Kontingent darf nicht unter dem belegten Speicher liegen.'}],
  [/^DELETE .*\/admin\/users/,{409:'Das eigene Admin-Konto lässt sich hier nicht löschen.'}]]
 const STATUS={400:'bad_request',401:'not_authenticated',403:'forbidden',404:'not_found',409:'conflict',413:'quota_exceeded',422:'bad_request',429:'rate_limited'}
 const statusText=(status,method,path)=>errText(REASONS.find(([r])=>r.test((method||'GET')+' '+path))?.[1][status]||STATUS[status]||(status>=500?'database_unavailable':''),'Anfrage fehlgeschlagen ('+status+')')
 const api={btn,toast,empty,error,skeleton,sheet,progress,activity,errText,statusText}
 if(typeof module==='object'&&module.exports)module.exports=api;else root.LH2GPXKit=api
})(typeof self!=='undefined'?self:globalThis)
/* Skip-Link: springt zum sichtbaren <main> (index.html hat mehrere, nur eins sichtbar) */
if(typeof document!=='undefined')document.addEventListener('click',e=>{
 const a=e.target.closest?.('.ui-skip');if(!a)return
 const m=document.querySelector('main:not([hidden])')||document.querySelector(a.getAttribute('href'));if(!m)return
 e.preventDefault();if(!m.hasAttribute('tabindex'))m.setAttribute('tabindex','-1');m.focus()
})
