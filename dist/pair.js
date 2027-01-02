'use strict'
/* Ziel des Kopplungs-QR-Codes (/pair#CODE), wenn ihn die normale Kamera-App öffnet. Die Adresse /pair liefert der Server
   als „nicht gefunden“ aus, 404.html leitet hierher weiter. Der Code steht nur hinter dem #, er wird nie übertragen. */
;(()=>{
 if(location.pathname==='/pair')return location.replace('/pair.html'+location.hash)
 const box=document.getElementById('pairCode');if(!box)return
 const code=location.hash.slice(1).toUpperCase(),text=document.getElementById('pairText')
 if(!/^[A-Z2-7]{20}$/.test(code)){text.textContent='Hier fehlt der Code. Erstelle auf der Website unter „Meine Daten“, „Geräte verwalten“ einen QR-Code und scanne ihn in der App.';return}
 box.hidden=false
 document.getElementById('pairOpen').href='lh2gpx://pair#'+code
 document.getElementById('pairValue').textContent=code
 const b=document.getElementById('pairCopy')
 b.onclick=()=>navigator.clipboard?.writeText(code).then(()=>{b.textContent='Kopiert'},()=>{b.textContent='Code bitte gedrückt halten'})
})()
