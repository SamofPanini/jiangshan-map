const {S, sleep} = require('../P1-S_browser/wd.js');
const [W,H,PORT,Q]=[+process.argv[2],+process.argv[3],+process.argv[4],process.argv[5]];
(async()=>{const s=await S.create(W,H); try{ await s.go(`http://127.0.0.1:${PORT}/index.html?${Q}`); await sleep(6000);
 console.log(PORT, JSON.stringify(await s.js(`const o={}; for (const sel of ['#canvas-br-dock','#scrubber-handle','#dynasty-summary','#mobile-dock-bar','#mobile-peek-text']) { const e=document.querySelector(sel); if(!e){o[sel]=null; continue;} const r=e.getBoundingClientRect(); const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); o[sel]={r:[r.left,r.top,r.width,r.height].map(Math.round), top: t? (t.id||'')+'.'+(t.getAttribute('class')||'')+'<'+t.tagName : null, pe:getComputedStyle(e).pointerEvents}; } return o;`)));
 }finally{await s.quit();}})();
