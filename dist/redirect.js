'use strict'
const local=new URLSearchParams(location.search).get('track')==='local'
location.replace(local?'tour.html?track=local#tour':location.hash==='#tour'?'tour.html#tour':location.hash==='#datenschutz'?'datenschutz.html':location.hash==='#faq'||location.hash==='#anleitung'?'./#mehr':'./#karte')
