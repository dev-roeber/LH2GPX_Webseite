'use strict'
// Regionale & globale 3D-Geodatenquellen (DGM1, LoD2, DOP20, Terrain, Gebäude)
// mit verbindlichen Abdeckungsgebieten und Lizenzangaben.
const Region3D=(()=>{
 const year=new Date().getFullYear()
 const sources=[
  {
   id:'ni-dop20',kind:'aerial',region:'Niedersachsen',provider:'LGLN OpenGeoData',
   label:'DOP20 Luftbilder (20 cm)',resolution:'20 cm/px',license:'CC BY 4.0',
   url:'https://ni-lgln-opengeodata.hub.arcgis.com/',
   attribution:'Luftbild © LGLN ('+year+') · CC BY 4.0',
   bounds:[6.6,51.28,11.6,53.9],live:true
  },
  {
   id:'ni-dgm1',kind:'dgm1',region:'Niedersachsen',provider:'LGLN OpenGeoData',
   label:'DGM1 Geländemodell (1 m)',resolution:'1 m Raster',license:'CC BY 4.0',
   url:'https://ni-lgln-opengeodata.hub.arcgis.com/',
   attribution:'DGM1 © LGLN ('+year+') · CC BY 4.0',
   bounds:[6.6,51.28,11.6,53.9],live:false
  },
  {
   id:'ni-lod2',kind:'lod2',region:'Niedersachsen',provider:'LGLN OpenGeoData',
   label:'LoD2 3D-Gebäude & Dachformen',resolution:'LoD2',license:'CC BY 4.0',
   url:'https://ni-lgln-opengeodata.hub.arcgis.com/',
   attribution:'LoD2 © LGLN ('+year+') · CC BY 4.0',
   bounds:[6.6,51.28,11.6,53.9],live:false
  },
  {
   id:'nrw-3d',kind:'dgm1',region:'Nordrhein-Westfalen',provider:'Geobasis NRW',
   label:'DGM1 & LoD2 (vorbereitet)',resolution:'1 m / LoD2',license:'dl-de/zero-2-0',
   url:'https://www.opengeodata.nrw.de/',
   attribution:'Geobasis NRW · Datenlizenz Deutschland – Zero 2.0',
   bounds:[5.86,50.32,9.46,52.53],live:false
  },
  {
   id:'global-dem',kind:'terrain',region:'Weltweit',provider:'Mapzen / AWS Terrain Tiles',
   label:'Terrarium DEM (~30 m)',resolution:'~30 m',license:'Quellenverzeichnis (Joerd)',
   url:'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
   attribution:'Mapzen Terrain · AWS Open Data',
   bounds:[-180,-85.05,180,85.05],live:true
  },
  {
   id:'global-b3d',kind:'buildings',region:'Weltweit',provider:'OpenFreeMap / OpenStreetMap',
   label:'3D-Gebäude (OSM-Höhen)',resolution:'Vektor',license:'ODbL 1.0',
   url:'https://www.openstreetmap.org/copyright',
   attribution:'© OpenStreetMap-Mitwirkende (ODbL) · OpenFreeMap',
   bounds:[-180,-85.05,180,85.05],live:true
  }
 ]
 /* Pilotgebiet mit echten 1-m-Daten. Erzeugt mit tools/dgm_pilot.py, Herkunft und Prüfsummen in docs/dgm-pilot.json.
    rows: je Zoomstufe y → [von x, bis x]. */
 const pilot=/*PILOT*/{"id":"ni-dgm1-harz","year":2018,"vertical":"DHHN2016","sourceRes":1,"maxzoom":16,"bounds":[10.58164,51.72963,10.63403,51.76216],"rows":{"14":{"5429":[8673,8676],"5430":[8673,8676],"5431":[8673,8676]},"15":{"10858":[17346,17352],"10859":[17346,17352],"10860":[17346,17352],"10861":[17346,17352],"10862":[17346,17352],"10863":[17346,17352]},"16":{"21717":[34693,34704],"21718":[34693,34704],"21719":[34693,34704],"21720":[34693,34704],"21721":[34693,34704],"21722":[34693,34704],"21723":[34693,34704],"21724":[34693,34704],"21725":[34693,34704],"21726":[34693,34704],"21727":[34693,34704]}}}/*END*/
 if(pilot)pilot.attribution='Gelände Harz: DGM1 © LGLN ('+pilot.year+'), bearbeitet · <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>'
 const has=(z,x,y)=>{const r=pilot?.rows[z]?.[y];return !!r&&x>=r[0]&&x<=r[1]}
 const covers=(lng,lat)=>{const b=pilot?.bounds;return !!b&&lng>=b[0]&&lng<=b[2]&&lat>=b[1]&&lat<=b[3]}
 // Amtliche Gebäude im selben Gebiet (tools/lod2_pilot.py, Herkunft in docs/lod2-pilot.json). Boden und Gelände teilen den Höhenbezug.
 const lod2=pilot?{file:'lod2-harz.json',bounds:pilot.bounds,attribution:'Gebäude Harz: LoD2 © LGLN (2024), bearbeitet · <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>'}:null
 const roofs=false
 const credit=''
 const inBounds=(b,lng,lat)=>Array.isArray(b)&&b.length===4&&lng>=b[0]&&lng<=b[2]&&lat>=b[1]&&lat<=b[3]
 function bounds(id){return sources.find(s=>s.id===id)?.bounds||null}
 function coverage(lng,lat){
  const hasCoord=Number.isFinite(lng)&&Number.isFinite(lat)
  const localDgm=hasCoord&&covers(lng,lat)
  const localRoofs=Boolean(roofs)
  const items=sources.filter(s=>!hasCoord||inBounds(s.bounds,lng,lat)).map(s=>{
   let active=s.live
   if(s.kind==='dgm1')active=localDgm&&s.id==='ni-dgm1'
   if(s.kind==='lod2')active=localRoofs||(!!lod2&&localDgm&&s.id==='ni-lod2')
   return {...s,active}
  })
  const terrain=items.find(s=>s.kind==='dgm1'&&s.active)||items.find(s=>s.id==='global-dem')
  const buildings=items.find(s=>s.kind==='lod2'&&s.active)||items.find(s=>s.id==='global-b3d')
  const aerial=items.find(s=>s.kind==='aerial'&&s.active)||null
  return {items,terrain,buildings,aerial,regionalDgm:localDgm,regionalRoofs:localRoofs||(!!lod2&&localDgm)}
 }
 return {pilot,lod2,has,covers,roofs,credit,sources,bounds,inBounds,coverage}
})()
if(typeof module!=='undefined')module.exports=Region3D
