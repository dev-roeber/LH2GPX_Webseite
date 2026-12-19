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
 const progress=({title='',steps=[],phase=0,ratio=null,detail='',meta=[],state='running',dismissible=false,onDismiss}={})=>{
  const root=el('div','ui-prog');root.setAttribute('role','status');root.setAttribute('aria-live','polite')
  const head=el('div','ui-prog__head'),titleWrap=el('div','ui-prog__title'),dot=el('span','ui-prog__dot'),titleEl=el('span',null,title)
  dot.setAttribute('aria-hidden','true');titleWrap.append(dot,titleEl)
  const right=el('div');right.style.cssText='display:flex;align-items:center;gap:8px;flex:none'
  const pctEl=el('span','ui-prog__pct','');right.append(pctEl)
  let closeBtn=null
  if(dismissible){closeBtn=el('button','ui-prog__close','×');closeBtn.type='button';closeBtn.setAttribute('aria-label','Ausblenden');closeBtn.addEventListener('click',()=>{root.remove();onDismiss?.()});right.append(closeBtn)}
  head.append(titleWrap,right)
  const track=el('div','ui-prog__track'),fill=el('div','ui-prog__fill');track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.append(fill)
  const stepsEl=el('div','ui-prog__steps'),detailEl=el('p','ui-prog__detail',''),metaEl=el('div','ui-prog__meta')
  root.append(head,track,stepsEl,detailEl,metaEl)
  const started=Date.now()
  let cur={title,steps:steps.slice(),phase,ratio,detail,meta:meta.slice(),state}
  const render=()=>{
   root.dataset.state=cur.state||'running'
   titleEl.textContent=cur.title||''
   const indet=cur.ratio==null&&cur.state==='running'
   root.dataset.indeterminate=indet?'1':'0'
   const clamped=cur.state==='done'?1:(cur.ratio==null?0:Math.max(0,Math.min(1,cur.ratio)))
   const pct=Math.round(clamped*100)
   fill.style.width=(indet?38:pct)+'%'
   track.setAttribute('aria-valuenow',String(pct))
   pctEl.textContent=cur.state==='done'?'Fertig':cur.state==='error'?'Fehler':indet?'…':pct+' %'
   stepsEl.hidden=!cur.steps.length
   if(cur.steps.length){
    stepsEl.replaceChildren(...cur.steps.map((label,i)=>{
     const st=cur.state==='done'?'done':cur.state==='error'&&i===cur.phase?'error':i<cur.phase?'done':i===cur.phase?'active':'pending'
     const chip=el('span','ui-prog__step',(st==='done'?'✓ ':st==='error'?'! ':st==='active'?'● ':'○ ')+label)
     chip.dataset.step=st;return chip
    }))
   }
   detailEl.hidden=!cur.detail;detailEl.textContent=cur.detail||''
   const items=cur.meta.slice()
   if(Date.now()-started>=1000&&!items.some(m=>m[0]==='Dauer'))items.push(['Dauer',fmtDur(Date.now()-started)])
   metaEl.hidden=!items.length
   metaEl.replaceChildren(...items.map(([k,v])=>{const s=el('span');s.append(el('span',null,k+':'),el('b',null,String(v)));return s}))
  }
  const update=(patch={})=>{cur={...cur,...patch};if(patch.steps)cur.steps=patch.steps.slice();if(patch.meta)cur.meta=patch.meta.slice();render();return handle}
  const handle={el:root,update,done:(detail,meta)=>update({state:'done',ratio:1,phase:Math.max(0,cur.steps.length-1),...(detail!=null?{detail}:{}),...(meta?{meta}:{})}),fail:(detail,meta)=>update({state:'error',...(detail!=null?{detail}:{}),...(meta?{meta}:{})})}
  render();return handle
 }
 let dock
 const activeTasks=new Map()
 const activity={
  start(id,opts={}){
   if(typeof document==='undefined')return {update(){},done(){},fail(){},remove(){}}
   if(!dock||!dock.isConnected){dock=el('div','ui-activity-dock');dock.setAttribute('aria-label','Laufende Vorgänge');document.body.append(dock)}
   const prev=activeTasks.get(id);if(prev){clearTimeout(prev.timer);prev.handle.el.remove()}
   const handle=progress({...opts,dismissible:true,onDismiss:()=>activeTasks.delete(id)})
   dock.append(handle.el)
   const rec={handle,timer:null}
   activeTasks.set(id,rec)
   return {
    update:p=>{clearTimeout(rec.timer);handle.update(p)},
    done:(detail,meta,ms=3600)=>{handle.done(detail,meta);clearTimeout(rec.timer);if(ms)rec.timer=setTimeout(()=>{handle.el.remove();activeTasks.delete(id)},ms)},
    fail:(detail,meta,ms=8000)=>{handle.fail(detail,meta);clearTimeout(rec.timer);if(ms)rec.timer=setTimeout(()=>{handle.el.remove();activeTasks.delete(id)},ms)},
    remove:()=>{clearTimeout(rec.timer);handle.el.remove();activeTasks.delete(id)}
   }
  }
 }
 const api={btn,toast,empty,error,skeleton,sheet,progress,activity}
 if(typeof module==='object'&&module.exports)module.exports=api;else root.LH2GPXKit=api
})(typeof self!=='undefined'?self:globalThis)
/* Skip-Link: springt zum sichtbaren <main> (index.html hat mehrere, nur eins sichtbar) */
if(typeof document!=='undefined')document.addEventListener('click',e=>{
 const a=e.target.closest?.('.ui-skip');if(!a)return
 const m=document.querySelector('main:not([hidden])')||document.querySelector(a.getAttribute('href'));if(!m)return
 e.preventDefault();if(!m.hasAttribute('tabindex'))m.setAttribute('tabindex','-1');m.focus()
})
