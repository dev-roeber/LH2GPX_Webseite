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
 const api={btn,toast,empty,error,skeleton,sheet}
 if(typeof module==='object'&&module.exports)module.exports=api;else root.LH2GPXKit=api
})(typeof self!=='undefined'?self:globalThis)
/* Skip-Link: springt zum sichtbaren <main> (index.html hat mehrere, nur eins sichtbar) */
if(typeof document!=='undefined')document.addEventListener('click',e=>{
 const a=e.target.closest?.('.ui-skip');if(!a)return
 const m=document.querySelector('main:not([hidden])')||document.querySelector(a.getAttribute('href'));if(!m)return
 e.preventDefault();if(!m.hasAttribute('tabindex'))m.setAttribute('tabindex','-1');m.focus()
})
