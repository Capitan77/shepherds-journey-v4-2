/* Canvas 2D: dibuja los PNG aprobados, nunca reconstruye las articulaciones. */
'use strict';
const $=id=>document.getElementById(id), C=$('game'),ctx=C.getContext('2d');
const {W,H,PLAYER_X:P,LENGTH,START,TYPES,BARK_CD,BARK_RANGE,JUMP}=SJ,{terrain,animations}=SJ_DATA;
const layerNames=['01-cielo','02-montanas','03-granja-cultivos','04-vegetacion','05-camino'];
const props=['cerca','tronco','heno','rocas','rama','carreta','zanja','puente','barro','heno_rodante','rueda-heno','rama-completa','puente-tablas','tronco-aereo'];
const assets={},files=[...new Set([...layerNames.map(n=>'capas/'+n+'.png'),...props.map(n=>'obstaculos/'+n+'.png'),...Object.values(animations).flatMap(v=>v.frames)])];
let s=SJ.create(terrain),last=0,acc=0,ready=false,paused=false,modalType='',toastUntil=0,particles=[],input={jump:false,duck:false,bark:false},duckKeys=new Set(),toastText='',record=0,starsBest=0;
const audioDefaults={masterVolume:.8,musicVolume:.6,sfxVolume:.85};
let settings={music:true,sfx:true,hints:true,...audioDefaults,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches};try{const saved=JSON.parse(localStorage.getItem('sj-settings')||'{}');settings={...settings,...saved};record=+localStorage.getItem('sj-best')||0;starsBest=+localStorage.getItem('sj-stars')||0}catch{}
for(const k of Object.keys(audioDefaults)){const value=settings[k],n=Number(value);settings[k]=value!==null&&value!==''&&Number.isFinite(n)?SJ.clamp(n,0,1):audioDefaults[k];}
const audio=new SJAudio(name=>window.SJ_AUDIO_DATA[name],settings);
let mood=0,shake=0,cinema=null,healUntil=0;
function save(){try{localStorage.setItem('sj-settings',JSON.stringify(settings));localStorage.setItem('sj-best',record);localStorage.setItem('sj-stars',starsBest)}catch{}}
$('record').textContent='Récord '+record.toLocaleString('es-PE');
const span=terrain.ancho*H/terrain.alto;
function asset(k){return assets[k]}
// Compose mirrored adjacent tiles into one continuous repeat surface; no fractional-width draw seams.
const tileCache=new WeakMap();
function tile(im,off){let item=tileCache.get(im);if(!item){const c=document.createElement('canvas'),half=Math.min(im.width,2048);c.width=half*2;c.height=Math.round(im.height*half/im.width);const g=c.getContext('2d');g.drawImage(im,0,0,half,c.height);g.translate(half*2,0);g.scale(-1,1);g.drawImage(im,0,0,half,c.height);item={pattern:ctx.createPattern(c,'repeat-x'),width:half,height:c.height};tileCache.set(im,item);}
 const phase=((off%(2*span))+2*span)%(2*span),kx=span/item.width,ky=H/item.height;ctx.save();ctx.translate(-phase,0);ctx.scale(kx,ky);ctx.fillStyle=item.pattern;ctx.fillRect(phase/kx-1,0,W/kx+2,item.height);ctx.restore();}

function ground(x){return SJ.terrainAt(terrain,x)}
function cameraShift(){return SJ.cameraShift(s)}
function sx(x){return x-s.x+P+cameraShift()}
function ellipse(x,y,w,h,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill()}
// All props use the same sampled terrain as collision. Wide ground objects follow its local slope.
function slopeAt(x,width=100){return (ground(x+width/2)-ground(x-width/2))/width}
function drawProp(name,x,y,w,h,flip=false,slope=0){const im=asset('obstaculos/'+name+'.png');if(!im)return;ctx.save();ctx.translate(x,y);ctx.transform(1,slope,0,1,0,0);if(flip)ctx.scale(-1,1);ctx.drawImage(im,-w/2,-h,w,h);ctx.restore()}
function sprite(kind,anim,t,x,y,scale,frameOverride,flip=false){const cfg=animations[kind+'/'+anim];if(!cfg)return;let i=frameOverride??Math.floor(t*cfg.fps);i=cfg.loop?i%cfg.frames.length:Math.min(i,cfg.frames.length-1);i=Math.max(0,i);const im=asset(cfg.frames[i]);if(im){ctx.save();ctx.translate(x,y);if(flip)ctx.scale(-1,1);ctx.drawImage(im,-cfg.anchor[0]*scale,-cfg.anchor[1]*scale,cfg.canvas[0]*scale,cfg.canvas[1]*scale);ctx.restore()}}
// The terrain has a real opening of exactly the same width used by the simulation.
function gapDraw(o){const half=o.hit/2,l=sx(o.x-half),r=sx(o.x+half),yl=ground(o.x-half),yr=ground(o.x+half),deep=Math.max(yl,yr)+100;
 ctx.save();ctx.beginPath();ctx.moveTo(l,yl);ctx.lineTo(r,yr);ctx.lineTo(r,H);ctx.lineTo(l,H);ctx.closePath();ctx.clip();
 const g=ctx.createLinearGradient(0,Math.min(yl,yr),0,deep);g.addColorStop(0,'#52604c');g.addColorStop(.45,'#34473e');g.addColorStop(1,'#1e3331');ctx.fillStyle=g;ctx.fillRect(l,Math.min(yl,yr)-2,r-l,H-Math.min(yl,yr)+2);
 if(o.type==='zanja'){const water=Math.max(yl,yr)+71;ctx.fillStyle='#6b8980';ctx.fillRect(l,water,r-l,H-water);ctx.strokeStyle='#a9b6a588';ctx.lineWidth=2;for(let i=0;i<3;i++){let x=l+20+((s.time*12+i*45)%Math.max(30,r-l-40));ctx.beginPath();ctx.moveTo(x,water+5+i*8);ctx.lineTo(Math.min(r-15,x+24),water+5+i*8);ctx.stroke()}}
 ctx.restore();
 // Earth faces blend into the dark foreground instead of carrying a rectangular picture of the old soil.
 ctx.fillStyle='#776145';ctx.beginPath();ctx.moveTo(l,yl);ctx.lineTo(l+18,yl+25);ctx.lineTo(l+25,deep-22);ctx.lineTo(l+18,deep);ctx.lineTo(l,deep);ctx.closePath();ctx.fill();ctx.fillStyle='#655840';ctx.beginPath();ctx.moveTo(r,yr);ctx.lineTo(r-15,yr+27);ctx.lineTo(r-24,deep-25);ctx.lineTo(r-14,deep);ctx.lineTo(r,deep);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#e1c48a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(l,yl);ctx.lineTo(l+6,yl+18);ctx.moveTo(r,yr);ctx.lineTo(r-6,yr+18);ctx.stroke();
 if(o.type==='puente'){
  // Retain the original painted bridge planks, removing the baked soil blocks. Anchor each end at its own bank height.
  const im=asset('obstaculos/puente-tablas.png');ctx.save();ctx.translate(l,yl);ctx.transform(1,(yr-yl)/(r-l),0,1,0,0);ctx.beginPath();ctx.rect(0,-55,r-l,110);ctx.clip();
  const sw=im.width,sh=im.height;ctx.drawImage(im,0,0,sw,sh,-10,-29,r-l+20,83);ctx.restore();
  // Clearly marked broken center; the whole ravine is unsafe to run across.
  ctx.strokeStyle='#c6a46c';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(l-10,yl);ctx.lineTo(l+4,yl);ctx.moveTo(r-4,yr);ctx.lineTo(r+10,yr);ctx.stroke();
 }
}
function drawBackground(){const speeds=[0,.12,.30,1,1],d=s.mode==='menu'?0:s.x,shift=cameraShift();for(let i=0;i<3;i++)tile(asset('capas/'+layerNames[i]+'.png'),START+(d-shift)*speeds[i]);
 // Decorative wagons occupy the field BEHIND the path, never the collision plane.
 for(const o of s.obs){if(o.type==='carreta'&&sx(o.x)>-240&&sx(o.x)<W+240){const x=sx(o.x),y=ground(o.x)-8;ellipse(x,y,64,4,'#263d3430');drawProp('carreta',x,y,o.w*.77,o.h*.77,false,slopeAt(o.x,150));}}
 const gaps=s.obs.filter(o=>o.action==='gap'&&Math.abs(sx(o.x)-W/2)<W/2+250);
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);for(const o of gaps){const l=sx(o.x-o.hit/2),r=sx(o.x+o.hit/2),yl=ground(o.x-o.hit/2),yr=ground(o.x+o.hit/2);ctx.moveTo(l,yl-2);ctx.lineTo(r,yr-2);ctx.lineTo(r,H+1);ctx.lineTo(l,H+1);ctx.closePath()}ctx.clip('evenodd');tile(asset('capas/'+layerNames[3]+'.png'),START+d-shift);tile(asset('capas/'+layerNames[4]+'.png'),START+d-shift);ctx.restore();gaps.forEach(gapDraw);
}
function paw(x,y,scale=1){ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.shadowColor='#ffda80';ctx.shadowBlur=10;ctx.fillStyle='#f7cf75';for(const [a,b,r] of [[-8,-3,3.7],[-3,-8,3.8],[3,-8,3.8],[8,-3,3.7]]){ctx.beginPath();ctx.ellipse(a,b,r,r+1,0,0,7);ctx.fill()}ctx.beginPath();ctx.moveTo(-8,5);ctx.quadraticCurveTo(-8,-2,0,-3);ctx.quadraticCurveTo(8,-2,8,5);ctx.quadraticCurveTo(7,12,0,8);ctx.quadraticCurveTo(-7,12,-8,5);ctx.fill();ctx.restore()}
// The mud texture is warped along the sampled ground, not suspended above it.
function drawMud(o){const im=asset('obstaculos/barro.png');if(!im)return;const n=96,w=o.hit+10,l=o.x-w/2,dx=w/n,srcW=im.width/n;
 ctx.save();for(let i=0;i<n;i++){const xx=l+i*dx,y=ground(xx+dx/2);ctx.drawImage(im,i*srcW,0,srcW+1,im.height,sx(xx),y-5,dx+.45,18);}ctx.restore();}
function drawBones(){for(const c of s.bones){const x=sx(c.x);if(x<-80||x>W+80||c.taken)continue;const y=ground(c.x)-c.height+Math.sin(s.time*3.7+c.id)*3;
 ctx.save();ctx.shadowColor='#ffd57a';ctx.shadowBlur=9+5*Math.sin(s.time*3+c.id);sprite('hueso','brillo',s.time+c.id*.15,x,y,.36);ctx.restore();}}

function drawCoins(){for(const c of s.coins){let x=sx(c.x);if(c.taken||x<-30||x>W+30)continue;let y=ground(c.x)-c.height+Math.sin(s.time*4+c.x*.02)*2;ellipse(x,y,13,13,'#e5c27524');paw(x,y,.83)}}
function warning(o,x,y){if(!settings.hints)return;const d=o.x-s.x;if(d<50||d>540||o.done||o.resolved||o.state==='huir'||o.action==='decor')return;const t=o.action==='duck'?'↓':o.action==='wolf'?'F':'↑';ctx.save();ctx.font='600 15px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';const timing=o.action==='gap'||o.action==='jump'||o.action==='mud'?Math.abs(d-SJ.jumpDistance(s,o))<46:o.action==='wolf'?d<=BARK_RANGE:d<o.hit/2+170;ctx.fillStyle=timing?'#eac984':'#203c35d8';ctx.beginPath();ctx.roundRect(x-14,y-17,28,28,6);ctx.fill();ctx.fillStyle=timing?'#233831':'#ffe3a4';ctx.fillText(t,x,y-3);ctx.restore()}
function drawObstacles(){for(const o of s.obs){if(o.action==='decor'||o.action==='gap'||o.done)continue;let x=sx(o.x);if(x<-320||x>W+330)continue;const y=ground(o.x),sl=slopeAt(o.x,o.w||100);
 if(o.type==='lobo'){if(!o.active)continue;ellipse(x,y+1,48,4,'#0c1a1a35');sprite('lobo',o.state,o.age,x,y,.72,o.state==='atacar'?Math.floor(SJ.clamp((120-(o.x-s.x))/245,0,.999)*6):undefined);warning(o,x,y-100);continue;}
 if(o.type==='rama'){const root=o.x-134,ts=(ground(o.x)-ground(root))/134;drawProp('rama-completa',x-35,y-ts*35+1,o.w,o.h,false,ts);warning(o,x,y-100);continue;}
 if(o.type==='barrera'){ctx.save();ctx.translate(x,y);ctx.transform(1,sl,0,1,0,0);ctx.fillStyle='#78583e';ctx.fillRect(-o.w/2-5,-82,8,82);ctx.fillRect(o.w/2-3,-82,8,82);ctx.fillStyle='#bc8a65';ctx.fillRect(-o.w/2-4,-o.clear-15,o.w+8,15);ctx.fillStyle='#946347';ctx.fillRect(-o.w/2-4,-o.clear-4,o.w+8,4);ctx.restore();warning(o,x,y-o.clear-34);continue;}
 if(o.type==='heno_rodante'){sprite('heno','rodar',o.age,x,y,.345);warning(o,x,y-o.h-15);continue;}
 if(o.type==='cuervos'){if(!o.active)continue;
  // The bird descends before the strike; only the low attack is dangerous.
  const d=o.x-s.x;let altitude=95;
  if(o.state==='volar')altitude=o.resolved?145:148+Math.sin(o.age*2.7)*5;
  else if(o.state==='preparar')altitude=95+53*SJ.clamp((d-(SJ.jumpDistance(s,o)+25))/(480-(SJ.jumpDistance(s,o)+25)),0,1);
  else if(o.state==='recuperar')altitude=95+50*SJ.clamp(o.age/.4,0,1);
  sprite('cuervo',o.state,o.age,x,y-altitude,.53,o.state==='preparar'?Math.floor(SJ.clamp((480-d)/(480-(SJ.jumpDistance(s,o)+25)),0,.999)*4):undefined);warning(o,x,y-altitude-57);continue;}
 if(o.type==='jabali'){if(!o.active)continue;ellipse(x,y+1,44,4,'#0c1a1a32');sprite('jabali',o.state,o.age,x,y,.60,o.state==='preparar'?Math.floor(SJ.clamp((480-(o.x-s.x))/(480-(SJ.jumpDistance(s,o)+25)),0,.999)*4):undefined);warning(o,x,y-96);continue;}
 if(o.type==='barro'){drawMud(o);warning(o,x,y-45);continue;}
 drawProp(o.type,x,y,o.w,o.h,false,sl);warning(o,x,y-o.h-17);
 }for(const o of s.obs){if(o.action==='gap'&&Math.abs(sx(o.x)-W/2)<W/2+80)warning(o,sx(o.x),ground(o.x)-29)}
}
function drawBoss(){const b=s.boss;if(!b)return;const x=sx(b.x),y=ground(b.x);if(x>-240&&x<W+230){ellipse(x,y+1,77,7,'#0b201f55');let frame;if(b.state==='agotado')frame=b.age<.95?Math.floor(b.age*6):4+Math.floor(b.age*4)%2;const q=animations['oso/'+b.state];if(q&&!q.loop&&b.phase==='attack')frame=Math.min(q.frames.length-1,Math.floor(b.animAge/(b.kind==='rodante'?.74:1.06)*q.frames.length));sprite('oso',b.state,b.animAge,x,y,1.25,frame,b.state==='huir');
 if(b.phase==='tired'&&b.age>=.6){ctx.save();ctx.font='bold 16px system-ui';ctx.textAlign='center';ctx.fillStyle='#f7d58d';ctx.shadowColor='#102020';ctx.shadowBlur=5;ctx.fillText('F',x,y-157);ctx.restore()}}
 for(const a of s.attacks){if(a.done)continue;const ax=sx(a.x),ay=ground(a.x);if(ax<-160||ax>W+160)continue;if(a.kind!=='aereo'){ctx.save();ctx.globalAlpha=.22;ctx.fillStyle='#cba878';for(let i=0;i<4;i++){let xx=ax-35-i*16;ctx.beginPath();ctx.ellipse(xx,ay-5-2*Math.sin(a.age*10+i),14-i*2,3+i,0,0,Math.PI*2);ctx.fill()}ctx.restore()}if(a.kind==='sismo'){let n=1+Math.floor(a.age*13)%6;sprite('ataques','sismo',a.age,ax,ay,.60,n)}else if(a.kind==='rodante'){sprite('ataques','tronco',a.age,ax-12,ay,.86)}else{
   const im=asset('obstaculos/tronco-aereo.png');ctx.save();ctx.translate(ax,ay-a.clear-a.h/2);ctx.rotate(Math.sin(a.age*6)*.14);ctx.drawImage(im,-a.w/2,-a.h/2,a.w,a.h);ctx.restore();
   // Airborne trajectory is intentional and legible: no ground or dust embedded in this sprite.
   ctx.strokeStyle='#f1d6a088';ctx.lineWidth=2;for(let i=0;i<2;i++){ctx.beginPath();ctx.moveTo(ax-58-i*13,ay-a.clear-15+i*8);ctx.lineTo(ax-77-i*13,ay-a.clear-15+i*8);ctx.stroke();}
  }
  if(!a.resolved&&a.x<s.x&&a.x>s.x-420){ctx.save();ctx.textAlign='center';ctx.font='bold 17px system-ui';ctx.fillStyle='#ffe1a2';ctx.shadowColor='#20342f';ctx.shadowBlur=5;ctx.fillText(SJ.attackCue(s,a)==='prepare'?'· · ·':a.action==='duck'?'↓':'↑',ax,ay-108);ctx.restore();}
 }
}
// Fixed art/ground anchors; no object bounding-box resizing, no overlays of two poses.
function ambient(t){if(settings.reducedMotion)return;ctx.save();ctx.fillStyle='#e9cf8a';for(let i=0;i<12;i++){const x=(i*157+t*(5+i%3))%W,y=H*.30+(i*53)%Math.round(H*.40)+Math.sin(t*.7+i)*6;ctx.globalAlpha=.15+.12*Math.sin(t+i);ctx.beginPath();ctx.arc(x,y,1.3,0,Math.PI*2);ctx.fill()}ctx.restore();}
const MENU_SCALE=1.04,REUNION_SCALE=1.16;
function drawMenuScene(){const t=s.animTime,pose=SJ.menuPose(t,settings.reducedMotion),x=W*.585;
 const humanX=x+(95-140)*MENU_SCALE,dogX=x+(193-140)*MENU_SCALE;
 const hy=ground(humanX-P),dy=ground(dogX-P),y=(hy+dy)/2;
 ambient(t);ellipse(humanX,hy+1,41,4,'#13252135');ellipse(dogX,dy+1,31,3.5,'#13252132');
 sprite('portada','gestos',0,x,y,MENU_SCALE,pose.frame);
}
function ownerPosition(){const b=s.boss;return {x:sx(b.ownerX),y:ground(b.ownerX)};}
function drawWaitingOwner(){if(!s.boss||s.boss.phase!=='flee'||!Number.isFinite(s.boss.ownerX))return;
 const {x,y}=ownerPosition();if(x<-210||x>W+200)return;
 ellipse(x+17,y+1,46,4,'#14292330');sprite('final','espera',0,x,y,REUNION_SCALE,0);
}
function drawReunion(){const t=cinema.time;const {x,y}=ownerPosition();
 // The same owner pivot is visible in gameplay before the meeting and all sixteen poses afterwards.
 const f=SJ.reunionPose(t);ellipse(x+16,y+1,48,4,'#14292330');
 if(f<6){const cx=x-132+(f<2?0:f<4?18:f===4?33:55);ellipse(cx,y+1,43,3.5,'#14292327');}
 sprite('final','reencuentro',0,x,y,REUNION_SCALE,f);
 if(t>2.8){ctx.save();ctx.globalAlpha=SJ.clamp((t-2.8)/.7,0,1);const g=ctx.createLinearGradient(0,H*.82,0,H);g.addColorStop(0,'#12272400');g.addColorStop(1,'#122724b0');ctx.fillStyle=g;ctx.fillRect(0,H*.82,W,H*.18);ctx.textAlign='center';ctx.fillStyle='#f2dcaa';ctx.font='600 13px system-ui';ctx.fillText('THORFINN · DE VUELTA A CASA',W/2,H-59);ctx.font='28px Georgia,serif';ctx.fillStyle='#fff2d8';ctx.fillText('Al final de cada viaje, estás tú.',W/2,H-26);ctx.restore();}
}
function drawDefeat(){const t=cinema.time,x=cinema.x+Math.min(1,t/.7)*48,y=ground(s.x+x-sx(s.x));const f=SJ.defeatPose(t);ellipse(x,y+1,50,4,'#13252140');sprite('pastor','derrota',0,x,y,.72,f);
 if(t>1.8){ctx.save();ctx.textAlign='center';ctx.fillStyle='#fff0c8';ctx.font='600 14px system-ui';ctx.shadowColor='#16322b';ctx.shadowBlur=5;ctx.fillText('¡Un pequeño tropiezo!',x,y-166);ctx.restore();}}

function drawDog(){let y=s.foot,x=sx(s.x);if(s.mode==='menu'){x=W*.72;y=ground(x-P)}
 const gy=ground(s.mode==='menu'?x-P:s.x),height=Math.max(0,gy-y);ellipse(x,gy+1,Math.max(14,59-height*.18),5,'#13252155');ctx.save();if(s.invul>0&&s.stumble<=0&&Math.floor(s.time*9)%2===0)ctx.globalAlpha=.58;const scale=s.mode==='menu'?.92:.70;let f;
 if(s.anim==='saltar'){const n=animations['pastor/saltar'].frames.length;f=Math.floor(SJ.clamp((s.vy+JUMP)/(2*JUMP),0,.999)*n)}else if(s.anim==='agacharse'){f=2+Math.floor(s.animTime*12)%3;}
 sprite('pastor',s.anim,s.animTime,x,y,scale,f);ctx.restore();
 if(s.bark>0){const p=1-s.bark/.4;ctx.strokeStyle=`rgba(255,222,149,${(1-p)*.82})`;ctx.lineWidth=2.5;for(let i=0;i<3;i++){const r=18+i*24+p*95;ctx.beginPath();ctx.arc(x+54,y-48,r,-.48,.48);ctx.stroke();if(s.boss){const d=Math.min(SJ.BOSS_BARK_RANGE,s.x-s.boss.x),rr=18+i*24+p*d;ctx.beginPath();ctx.arc(x-20,y-48,rr,Math.PI-.22,Math.PI+.22);ctx.stroke();}}}
}
function drawFinish(){if(!s.boss||s.boss.phase!=='flee')return;const x=sx(s.boss.finishX);if(x<-180||x>W+180)return;const y=ground(s.boss.finishX);ctx.fillStyle='#76573d';ctx.fillRect(x-5,y-135,10,135);ctx.fillStyle='#e8c786';ctx.beginPath();ctx.moveTo(x+5,y-132);ctx.lineTo(x+83,y-117);ctx.lineTo(x+5,y-94);ctx.closePath();ctx.fill();ctx.fillStyle='#263a32';ctx.font='600 13px system-ui';ctx.fillText('META',x+14,y-115)}
function drawParticles(dt){for(const p of particles){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=25*dt;if(p.age>p.life)continue;ctx.globalAlpha=1-p.age/p.life;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(sx(p.x),p.y,p.r*(1+p.age),0,7);ctx.fill()}ctx.globalAlpha=1;particles=particles.filter(p=>p.age<p.life)}
function dust(x,y,color,count=6){for(let i=0;i<count;i++)particles.push({x:x+(Math.random()-.5)*14,y:y-2,vx:-35-Math.random()*45,vy:-10-Math.random()*25,age:0,life:.3+Math.random()*.3,r:1+Math.random()*3,color})}
function burst(x,y,color,count=18){for(let i=0;i<count;i++)particles.push({x:x+(Math.random()-.5)*45,y:y-3,vx:(Math.random()-.5)*210,vy:-35-Math.random()*100,age:0,life:.5+Math.random()*.5,r:2+Math.random()*4,color})}
function draw(dt){const tense=s.mode==='play'&&s.boss&&s.boss.phase!=='flee';const target=tense?(s.boss.phase==='tired'?.58:1):0;mood+=(target-mood)*Math.min(1,dt*1.8);shake=Math.max(0,shake-dt*11);ctx.clearRect(0,0,W,H);ctx.save();if(shake>0&&!settings.reducedMotion){const amt=Math.min(5,shake);ctx.translate(W/2+Math.sin(s.time*73)*amt,H/2+Math.cos(s.time*91)*amt*.6);ctx.scale(1.012,1.012);ctx.translate(-W/2,-H/2)}drawBackground();if(mood>.003){ctx.fillStyle=`rgba(39,32,46,${mood*.19})`;ctx.fillRect(0,0,W,H)}if(s.mode==='menu'){drawMenuScene();}else if(cinema){if(cinema.type==='lost')drawDefeat();else{drawCoins();drawBones();drawObstacles();drawFinish();drawReunion();}}else{drawCoins();drawBones();drawObstacles();drawFinish();drawWaitingOwner();drawBoss();drawDog();}drawParticles(dt);ctx.restore();if(mood>.003){const v=ctx.createRadialGradient(W*.53,H*.49,H*.38,W*.53,H*.49,W*.67);v.addColorStop(0,'rgba(18,25,30,0)');v.addColorStop(1,`rgba(18,22,30,${mood*.42})`);ctx.fillStyle=v;ctx.fillRect(0,0,W,H)}}
// Audios proporcionados por el usuario; síntesis únicamente para efectos complementarios.
let ac=null,master=null,lastStep=-10;
function unlockAudio(){try{if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=settings.sfx?settings.masterVolume*settings.sfxVolume*.60:0;master.connect(ac.destination)}audio.attachContext(ac);if(ac.state!=='running'&&ac.state!=='closed')ac.resume().catch(()=>{})}catch{}audio.unlock()}
function tone(freq,duration,gain,type='sine',end=freq,delay=0){if(!ac||ac.state!=='running')return;let t=ac.currentTime+delay;const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),t+Math.min(duration*.24,.07));g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(master);o.start(t);o.stop(t+duration+.02)}
function noise(duration,gain,freq,type='lowpass'){if(!ac||ac.state!=='running')return;const len=Math.floor(ac.sampleRate*duration),buf=ac.createBuffer(1,len,ac.sampleRate),a=buf.getChannelData(0);for(let i=0;i<len;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.8);const src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();src.buffer=buf;f.type=type;f.frequency.value=freq;g.gain.value=gain;src.connect(f);f.connect(g);g.connect(master);src.start()}
function sound(type){if(!settings.sfx)return;switch(type){case'land':noise(.09,.09,430);break;case'hurt':tone(180,.25,.09,'triangle',62);noise(.2,.07,400);break;case'scare':tone(440,.18,.05,'triangle',660);tone(660,.24,.03,'sine',880,.12);break;case'farm':tone(110,.34,.045,'triangle',75);break;case'slam':noise(.48,.17,220);tone(78,.48,.12,'sine',30);break;case'throw':noise(.24,.095,680);tone(160,.14,.025,'triangle',80);break;case'bossHit':tone(440,.22,.06,'triangle',700);break;case'tired':noise(.34,.045,170);break;case'lose':tone(146,.40,.07,'triangle',55);break;case'win':tone(440,.22,.055,'sine',554);tone(554,.28,.045,'sine',659,.20);tone(659,.55,.055,'sine',880,.40);break;}}
function audioTick(){if(master)master.gain.value=settings.sfx?settings.masterVolume*settings.sfxVolume*.60:0;if(settings.sfx&&s.grounded&&s.time-lastStep>(s.duck?.29:.19)){lastStep=s.time;noise(.045,.022,260)}}
function eventAudio(e){const follows=e.id!=null?()=>s.obs[e.id].x-s.x:null;switch(e.type){case'heal':case'coin':audio.effect('moneda',.78);break;case'bark':audio.effect('ladrido',.95);break;case'jump':audio.effect('salto',.74);break;case'growl':audio.effect('lobo',.88,follows);break;case'boarNear':audio.effect('jabali',.94,follows);break;case'birdNear':audio.effect('buitre',.88,follows);break;case'boss':audio.effect('oso',1);break;case'bossWarn':audio.effect('oso',.92,()=>s.boss? (s.boss.x-s.x)*.5:900);break;default:sound(e.type)}}
const sections=['El comienzo','Los campos','La amenaza','Último tramo','El guardián y el oso'];
function ui(){if(s.mode==='menu')return;let pct=Math.floor(SJ.progress(s));$('hearts').textContent='♥ '.repeat(s.lives)+'♡ '.repeat(3-s.lives);$('hearts').setAttribute('aria-label',s.lives+' vidas');$('farm').textContent='Cultivos '+s.farm+'%';$('paws').textContent='✦ '+s.paws;$('score').textContent=String(Math.floor(s.score)).padStart(5,'0');$('chapter').textContent=sections[s.section];$('progressText').textContent=pct+'%';$('progressBar').style.width=pct+'%';$('barkBar').style.width=(100*(1-s.cooldown/BARK_CD))+'%';$('barkLabel').textContent=s.cooldown>0?'Recargando…':'Ladrido listo';
 let tip='';const b=s.boss;$('stage').classList.toggle('has-boss',!!b);$('bossHud').classList.toggle('hidden',!b);if(b){$('bossHearts').textContent='◆ '.repeat(b.hp)+'◇ '.repeat(3-b.hp);$('bossRound').textContent=b.phase==='flee'?'Amenaza ahuyentada':'Resistencia · '+b.hp+'/3';
  if(b.phase==='entry')tip='¡El oso viene por detrás!';else if(b.phase==='warn'||b.phase==='prepare')tip=b.kind==='sismo'?'Golpe sísmico · prepárate para saltar':b.kind==='rodante'?'Tronco rodante · prepárate para saltar':'Tronco elevado · prepárate para agacharte';else if(['attack','recover','chase'].includes(b.phase)){const a=s.attacks.find(a=>!a.done&&!a.resolved);tip=b.phase!=='attack'||b.fired?'Ataque superado · sigue corriendo':b.kind==='aereo'?'El oso lanza un tronco elevado · prepárate':'El oso ataca · prepárate para saltar';if(a){const d=s.x-a.x;const cue=SJ.attackCue(s,a);if(cue==='prepare')tip=a.action==='duck'?'Tronco elevado · prepárate':'Ataque en camino · espera el momento';else if(cue==='jump')tip=s.grounded?'↑ · SALTA AHORA':'Mantén el salto';else if(cue==='duck')tip='↓ · AGÁCHATE AHORA';else tip='Ataque superado · sigue corriendo';}}else if(b.phase==='tired')tip=b.age<.6?'El oso se está agotando…':'F · ¡LADRA AHORA!';else if(b.phase==='recoil')tip='¡Bien hecho!';else if(b.phase==='flee')tip='El oso huye. ¡La granja está a salvo!';
 }else if(settings.hints){if(s.x<440)tip='Thorfinn corre solo · prepárate para saltar';else{const o=s.obs.find(o=>!o.resolved&&!o.done&&o.action!=='decor'&&o.x>s.x-60&&o.x-s.x<510);if(o){const d=o.x-s.x;if(o.action==='wolf')tip=d<=BARK_RANGE?'F · ¡Ladra!':'El lobo se acerca · prepara el ladrido';else if(o.action==='duck')tip=d<o.hit/2+170?'↓ · AGÁCHATE':'↓ · Prepárate para agacharte';else if(['jump','gap','mud'].includes(o.action))tip=d<=SJ.jumpDistance(s,o)+40?'↑ · SALTA':'↑ · Prepárate para saltar';}}}
 $('tip').textContent=tip;$('tip').classList.toggle('hidden',!tip);if(s.time>toastUntil)$('toast').classList.add('hidden');
}
function notify(text,good=true){if(!text)return;toastUntil=s.time+1.6;$('toast').textContent=text;$('toast').className='toast '+(good?'good':'bad');}
function handleEvents(){for(const e of s.events){eventAudio(e);if(e.text)notify(e.text,!['hurt','farm','mud','growl'].includes(e.type));if(e.type==='land'||e.type==='hurt')dust(s.x,s.foot,'#c8b27e',10);if(e.type==='coin')dust(e.x,ground(e.x)-40,'#f7d587',5);if(e.type==='heal'){healUntil=s.time+.85;burst(e.x,ground(e.x)-30,'#f9d78c',23);$('hearts').classList.remove('healflash');void $('hearts').offsetWidth;$('hearts').classList.add('healflash');}if(e.type==='boss'){shake=3.4;burst(s.boss.x,ground(s.boss.x),'#b4a079',24)}if(e.type==='slam'){shake=6;burst(e.x,ground(e.x),'#c5ab79',26)}if(e.type==='throw')burst(e.x,ground(e.x)-45,'#b39467',10);if(e.type==='bossHit'){shake=1.8;burst(e.x,ground(e.x),'#d2bc86',12)}if(e.type==='end')endGame();}}
function showPlay(on){$('stage').classList.toggle('playing',on);if(!on)$('stage').classList.remove('has-boss');for(const id of ['hud','barkHud','controls'])$(id).classList.toggle('hidden',!on);if(!on){$('bossHud').classList.add('hidden');$('tip').classList.add('hidden');$('toast').classList.add('hidden')}}
function resetInput(){input.jump=input.bark=input.duck=false;duckKeys.clear();heldControls.clear();clearTimeout(keyboardDuckTimer);document.querySelectorAll('[data-action]').forEach(b=>b.classList.remove('active'))}
function startGame(){if(!ready)return;$('stage').classList.remove('reunion');cinema=null;healUntil=0;unlockAudio();audio.reset();mood=0;shake=0;hideModal();s=SJ.create(terrain);SJ.start(s);particles=[];paused=false;lastStep=-10;toastUntil=0;resetInput();$('menu').classList.add('hidden');$('toast').classList.add('hidden');showPlay(true);ui();audio.tick(.02,s.mode,s.boss);}
function menu(){$('stage').classList.remove('reunion');cinema=null;healUntil=0;audio.reset();mood=0;shake=0;hideModal();s=SJ.create(terrain);particles=[];paused=false;resetInput();showPlay(false);$('menu').classList.remove('hidden');}
function modal(type,body){modalType=type;$('dialogContent').innerHTML=body;$('modal').classList.remove('hidden');$('close').classList.toggle('hidden',type==='end');const first=$('dialogContent').querySelector('button');$('modal').querySelector('.dialog').scrollTop=0;first?.focus({preventScroll:true});}
function hideModal(){$('modal').classList.add('hidden');modalType='';}
function pauseGame(){if(s.mode!=='play')return;paused=true;audio.pause();if(ac?.state==='running')ac.suspend().catch(()=>{});resetInput();modal('pause','<span class="eyebrow">Un momento de calma</span><h2>Viaje en pausa</h2><p>La granja te espera.</p><button class="primary" id="resume">Continuar <span>→</span></button><button class="secondary" id="retry">Reiniciar nivel</button><button class="secondary" id="pauseSettings">Ajustes de sonido</button><button class="secondary" id="home">Menú principal</button>');$('pauseSettings').onclick=()=>openSettings(true);$('resume').onclick=resume;$('retry').onclick=startGame;$('home').onclick=menu;}
function resume(){unlockAudio();audio.resume();paused=false;hideModal();resetInput();C.focus({preventScroll:true});audio.tick(0,s.mode,s.boss);}
function endGame(){if(cinema)return;resetInput();hideModal();cinema={time:0,shown:false,type:s.mode,x:sx(s.x),worldX:s.x,camera:cameraShift(),flagX:s.boss?.finishX??null};$('stage').classList.add('reunion');if(s.mode==='lost')sound('lose');}
function showResults(){let win=s.mode==='won',stars=win?1+(s.farm>=80?1:0)+(s.lives===3&&s.farm>=80?1:0):0;record=Math.max(record,Math.floor(s.score));starsBest=Math.max(starsBest,stars);save();$('record').textContent='Récord '+record.toLocaleString('es-PE');if(!cinema)showPlay(false);if(win){sound('win');s.anim='reposo';s.animTime=0;}else if(!cinema)sound('lose');modal('end',`<span class="eyebrow">Capítulo 01 · ${win?'Completado':'Fin del recorrido'}</span><h2>${win?'La granja está a salvo.':'El viaje termina aquí.'}</h2>${win?`<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</div>`:''}<p>${win?'Cada huella cuenta. Has completado tu primer viaje.':s.farm<=0?'Los cultivos necesitan protección. Inténtalo de nuevo.':'No te quedan vidas. Cada intento te acerca a la meta.'}</p><div class="stats"><div class="stat"><span>Puntuación</span><strong>${Math.floor(s.score)}</strong></div><div class="stat"><span>Cultivos a salvo</span><strong>${s.farm}%</strong></div><div class="stat"><span>Amenazas ahuyentadas</span><strong>${s.scared}</strong></div><div class="stat"><span>Huellas doradas</span><strong>${s.paws}</strong></div></div><button class="primary" id="retry">${win?'Volver a recorrer':'Reintentar'} <span>→</span></button><button class="secondary" id="home">Menú principal</button>`);$('retry').onclick=startGame;$('home').onclick=menu;}
$('play').onclick=startGame;$('pause').onclick=pauseGame;$('close').onclick=()=>{if(modalType==='pause')resume();else if(modalType==='pause-settings')pauseGame();else hideModal()};
$('levels').onclick=()=>{modal('levels',`<span class="eyebrow">Seleccionar recorrido</span><h2>El camino por delante</h2><div class="levelcard"><span>NIVEL 01 · DISPONIBLE</span><strong>La granja al amanecer</strong><span>${starsBest?'Mejor resultado: '+ '★'.repeat(starsBest)+'☆'.repeat(3-starsBest):'Aprox. 3 minutos · Jefe final'}</span></div><button class="primary" id="beginLevel">Jugar nivel 01 <span>→</span></button><div class="levelcard locked"><span>PRÓXIMAMENTE</span><strong>Nuevos horizontes</strong><span>Otros niveles aún no disponibles.</span></div>`);$('beginLevel').onclick=startGame};
function applyAudioSettings(){audio.applyVolumes();if(master)master.gain.value=settings.sfx?settings.masterVolume*settings.sfxVolume*.60:0;save();}
function openSettings(fromPause=false){
 const volumeRows=[['masterVolume','Volumen general'],['musicVolume','Volumen de música'],['sfxVolume','Volumen de efectos']];
 modal(fromPause?'pause-settings':'settings','<span class="eyebrow">Personaliza tu viaje</span><h2>Ajustes</h2>'+[['music','Música ambiental'],['sfx','Efectos sonoros'],['hints','Ayudas visuales'],['reducedMotion','Reducir temblores de cámara']].map(([k,label])=>`<label class="settingrow">${label}<input type="checkbox" id="set-${k}" ${settings[k]?'checked':''}></label>`).join('')+volumeRows.map(([k,label])=>`<label class="settingrow sliderrow"><span>${label} <b id="val-${k}">${Math.round(settings[k]*100)}%</b></span><input type="range" min="0" max="100" step="1" value="${Math.round(settings[k]*100)}" id="set-${k}" aria-label="${label}"></label>`).join('')+'<button class="secondary" id="resetVolume">Restablecer volumen</button><p>Música y sonidos aportados por Ismael. Ajustes guardados en este navegador.</p>'+(fromPause?'<button class="secondary" id="backPause">Volver a la pausa</button>':''));
 for(const k of ['music','sfx','hints','reducedMotion'])$('set-'+k).onchange=e=>{settings[k]=e.target.checked;applyAudioSettings()};
 for(const [k] of volumeRows)$('set-'+k).oninput=e=>{settings[k]=Number(e.target.value)/100;$('val-'+k).textContent=e.target.value+'%';applyAudioSettings()};
 $('resetVolume').onclick=()=>{Object.assign(settings,audioDefaults,{music:true,sfx:true});for(const [k] of volumeRows){$('set-'+k).value=Math.round(settings[k]*100);$('val-'+k).textContent=$('set-'+k).value+'%'}$('set-music').checked=true;$('set-sfx').checked=true;applyAudioSettings()};
 if(fromPause)$('backPause').onclick=pauseGame;
}
$('settings').onclick=()=>openSettings(false);
$('credits').onclick=()=>modal('credits','<span class="eyebrow">Detrás del viaje</span><h2>Shepherd\'s Journey</h2><p>Concepto y dirección artística: Ismael.<br>Protagonista: Thorfinn.<br>Prototipo desarrollado con HTML, CSS, JavaScript y Canvas 2D.</p><p>Personajes, obstáculos y paisaje creados para este proyecto. Animación mediante fotogramas consecutivos. Inspiración visual: paisajes atmosféricos de los runners 2D.</p>');
// V3.6: fullscreen del marco del juego, no del documento. Si Safari no lo
// admite, el mismo marco se amplía mediante CSS hasta el viewport visible.
const gameViewport=$('gameViewport'), fullscreenExit=$('fullscreenExit');
let fullscreenBusy=false, nativeGameFullscreen=false;
function currentFullscreen(){return document.fullscreenElement||document.webkitFullscreenElement||null;}
function updateImmersive(on){
 document.body.classList.toggle('immersive',on);
 $('fullscreen').setAttribute('aria-pressed',String(on));
 fullscreenExit.hidden=!on;
}
async function toggleGameFullscreen(){
 if(fullscreenBusy)return;
 fullscreenBusy=true;
 try{
  if(document.body.classList.contains('immersive')){
   if(currentFullscreen()===gameViewport){
    const exit=document.exitFullscreen||document.webkitExitFullscreen;
    if(exit)try{await exit.call(document)}catch{if(currentFullscreen()===gameViewport)return;}
   }
   nativeGameFullscreen=false;updateImmersive(false);
   $('fullscreen').focus({preventScroll:true});return;
  }
  updateImmersive(true);
  const request=gameViewport.requestFullscreen||gameViewport.webkitRequestFullscreen;
  if(request)try{await request.call(gameViewport);nativeGameFullscreen=currentFullscreen()===gameViewport;}catch{/* Alternativa CSS, especialmente iPhone. */}
  fullscreenExit.focus({preventScroll:true});
 }finally{fullscreenBusy=false;}
}
$('fullscreen').onclick=fullscreenExit.onclick=toggleGameFullscreen;
function syncGameFullscreen(){
 if(currentFullscreen()===gameViewport){nativeGameFullscreen=true;updateImmersive(true);}
 else if(nativeGameFullscreen){nativeGameFullscreen=false;updateImmersive(false);$('fullscreen').focus({preventScroll:true});}
}
document.addEventListener('fullscreenchange',syncGameFullscreen);
document.addEventListener('webkitfullscreenchange',syncGameFullscreen);
document.querySelector('.brand').onclick=e=>{e.preventDefault();if(s.mode==='play')pauseGame();else menu()};
function isPlaying(){return ready&&s.mode==='play'&&!paused}
addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','KeyF','Escape'].includes(e.code)&&!(e.target instanceof HTMLInputElement)){if(['Space','ArrowUp','ArrowDown'].includes(e.code)&&isPlaying())e.preventDefault();if(e.code==='Escape'){if(modalType==='pause')resume();else if(modalType==='pause-settings')pauseGame();else if(modalType&&modalType!=='end')hideModal();else if(isPlaying())pauseGame();return}if(!isPlaying())return;if(!e.repeat){unlockAudio();audio.tick(0,s.mode,s.boss)}if((e.code==='Space'||e.code==='ArrowUp')&&!e.repeat)input.jump=true;if(e.code==='KeyF'&&!e.repeat)input.bark=true;if(e.code==='ArrowDown'){duckKeys.add('key');input.duck=true}}});addEventListener('keyup',e=>{if(e.code==='ArrowDown'){duckKeys.delete('key');input.duck=duckKeys.size>0}});
// Controles táctiles: un identificador por dedo, sin selección ni menús del navegador.
const controlArea=$('controls'), heldControls=new Map();
let keyboardDuckTimer=0;
function pressControl(button,id){
 if(!isPlaying()||heldControls.has(id))return;
 const action=button.dataset.action;
 unlockAudio();heldControls.set(id,button);button.classList.add('active');
 if(action==='duck'){duckKeys.add(id);input.duck=true;}else input[action]=true;
}
function releaseControl(id){
 const button=heldControls.get(id);if(!button)return;
 heldControls.delete(id);
 if(![...heldControls.values()].includes(button))button.classList.remove('active');
 if(button.dataset.action==='duck'){duckKeys.delete(id);input.duck=duckKeys.size>0;}
}
for(const event of ['contextmenu','selectstart','dragstart'])controlArea.addEventListener(event,e=>e.preventDefault());
for(const b of controlArea.querySelectorAll('[data-action]')){
 const a=b.dataset.action;
 if(window.PointerEvent){
  b.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse'&&e.button!==0)return;
   e.preventDefault();if(!isPlaying())return;
   pressControl(b,'pointer:'+e.pointerId);
   try{b.setPointerCapture(e.pointerId)}catch{}
  },{passive:false});
  b.addEventListener('lostpointercapture',e=>releaseControl('pointer:'+e.pointerId));
  // iOS: cancelar también los gestos táctiles nativos; la acción ya se recibe por pointerdown.
  b.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  b.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
 }else{
  // Alternativa para navegadores sin Pointer Events.
  b.addEventListener('touchstart',e=>{e.preventDefault();for(const t of e.changedTouches)pressControl(b,'touch:'+t.identifier)},{passive:false});
  b.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
  b.addEventListener('mousedown',e=>{if(e.button===0){e.preventDefault();pressControl(b,'mouse')}},{passive:false});
 }
 b.addEventListener('click',e=>{
  // Activación por teclado o tecnología de asistencia, no un segundo toque.
  if(e.detail!==0||e.pointerType||e.sourceCapabilities?.firesTouchEvents||!isPlaying())return;
  if(a==='duck'){clearTimeout(keyboardDuckTimer);duckKeys.add('button-key');input.duck=true;keyboardDuckTimer=setTimeout(()=>{duckKeys.delete('button-key');input.duck=duckKeys.size>0},600);}
  else input[a]=true;
 });
}
if(window.PointerEvent){for(const event of ['pointerup','pointercancel'])addEventListener(event,e=>releaseControl('pointer:'+e.pointerId),true);}
else{for(const event of ['touchend','touchcancel'])addEventListener(event,e=>{for(const t of e.changedTouches)releaseControl('touch:'+t.identifier)},true);addEventListener('mouseup',()=>releaseControl('mouse'),true);}

addEventListener('blur',()=>{if(isPlaying())pauseGame()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&isPlaying())pauseGame()});
function loop(t){let dt=last?Math.min((t-last)/1000,.05):0;last=t;if(ready){if(!paused&&(s.mode==='play'||s.mode==='menu')){acc+=dt;while(acc>=1/120){SJ.step(s,1/120,input);input.jump=false;input.bark=false;handleEvents();acc-=1/120;if(s.mode!=='play'&&s.mode!=='menu'){acc=0;break}}if(s.mode==='play'){if(s.grounded&&Math.random()<dt*16)dust(s.x-32,s.foot,'#d0b17d',1);if(s.boss&&['correr','huir'].includes(s.boss.state)&&Math.random()<dt*16)dust(s.boss.x-52,ground(s.boss.x),'#b8a47f',2);audioTick();ui()}}else acc=0;if(cinema&&!cinema.shown){cinema.time+=dt;const duration=cinema.type==='lost'?3.4:SJ.REUNION_DURATION;if(cinema.time>=duration){cinema.time=duration;cinema.shown=true;showResults();}}audio.tick(paused?0:dt,s.mode,s.boss);draw(paused?0:dt)}requestAnimationFrame(loop)}
let loaded=0;Promise.all(files.map(path=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{assets[path]=im;loaded++;$('loadBar').style.width=(loaded/files.length*100)+'%';resolve()};im.onerror=()=>reject(path);im.src='assets/'+path}))).then(()=>{ready=true;$('loading').classList.add('hidden');$('menu').classList.remove('hidden');requestAnimationFrame(loop)}).catch(path=>{$('loadText').textContent='No se pudo cargar '+path+'. Extrae el ZIP completo antes de abrir el juego.'});
// Punto de inspección para pruebas locales. No modifica el estado.
window.SJ_inspect=()=>({mode:s.mode,anim:s.anim,x:s.x,time:s.time,lives:s.lives,farm:s.farm,paws:s.paws,score:Math.floor(s.score),grounded:s.grounded,foot:s.foot,paused,cooldown:s.cooldown,bones:s.bonesTaken,cinema:cinema?{...cinema}:null,boss:s.boss?{phase:s.boss.phase,state:s.boss.state,animAge:s.boss.animAge,hp:s.boss.hp,kind:s.boss.kind,x:s.boss.x,finishX:s.boss.finishX,meetX:s.boss.meetX,ownerX:s.boss.ownerX}:null,attacks:s.attacks.filter(a=>!a.done).map(a=>({kind:a.kind,x:a.x})),audio:audio.inspect(),camera:cameraShift(),enemies:s.obs.filter(o=>o.active&&!o.done&&['jabali','cuervos','lobo'].includes(o.type)).map(o=>({type:o.type,x:o.x,age:o.age,resolved:o.resolved,state:o.state,screen:sx(o.x)})),next:s.obs.find(o=>!o.done&&!o.resolved&&o.x>s.x&&o.action!=='decor')?.type});
