const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],reduce=matchMedia('(prefers-reduced-motion: reduce)')
const paths={
expand:"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",folder:"M2 5h8l2 3h10v12H2zM2 11h20",target:"M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 11v2",
cube:"M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10",orbit:"M20 5v6h-6M20 11a8 8 0 1 0-1 6",sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",reset:"M4 4v6h6M4 10a8 8 0 1 1 1 7",
mount:'M1 19 9 5l5 8 3-5 6 11ZM6 11l3 2 3-2',
map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
route:'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h9M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',
export:'M12 15V2m-5 5 5-5 5 5M7 10H4v12h16V10h-3',
layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
menu:'M2 7h20M2 16h20',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
play:'M6 3v18l15-9Z',pause:'M6 4h3v16H6zm9 0h3v16h-3z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i))
function mark(s,i){all(s).forEach((b,j)=>b.setAttribute('aria-pressed',j===i))}
