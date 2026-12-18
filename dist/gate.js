'use strict'
// Startseite: Gäste ohne Ziel (#…) sehen die Landingpage, angemeldete Nutzer direkt die App.
try{if(!location.hash&&!/[?&](app|track)=/.test(location.search)&&localStorage.getItem('lh2gpx-acct')!=='1')document.documentElement.classList.add('landing-mode')}catch{}
