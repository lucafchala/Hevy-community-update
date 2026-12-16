const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,colorScheme:'dark'});
const p=await ctx.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/marketing/deload-video/work/video.html');
await p.waitForFunction(()=>document.getElementById('app').contentDocument.querySelector('#preview table'),{timeout:20000});
await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
const FPS=30,N=750,dir='/home/user/Hevy-community-update/marketing/deload-video/work/frames';fs.mkdirSync(dir,{recursive:true});
const only=process.argv[2]?process.argv[2].split(',').map(Number):null;
if(only){for(const t of only){ // stills: replay from 0 coarse so clicks fire
 await p.evaluate(()=>{});}}
for(let f=0;f<N;f++){const t=f/FPS;
 if(only&&!only.some(o=>Math.abs(o-t)<.017)){await p.evaluate(t=>window.render(t),t);continue}
 await p.evaluate(t=>window.render(t),t);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await p.screenshot({path:`${dir}/f${String(f).padStart(4,'0')}.png`});}
await b.close();})();
