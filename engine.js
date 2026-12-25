/* Shepherd's Journey 4.2 — determinista, sin DOM. Todas las medidas son unidades de mundo y segundos. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.SJ=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const W=1280,H=720,PLAYER_X=300,LENGTH=38400,START=530,JUMP=690,GRAVITY=1100,BARK_RANGE=430,BOSS_BARK_RANGE=650,BOSS_WARN=1.9,BARK_CD=.95,PLAYER_HALF=28,STAND_H=78,DUCK_H=40;
const TYPES={
 cerca:{action:'jump',w:135,h:52,hit:105,label:'Cerca'},tronco:{action:'jump',w:142,h:38,hit:111,label:'Tronco'},
 heno:{action:'jump',w:116,h:58,hit:85,label:'Heno'},rocas:{action:'jump',w:112,h:49,hit:83,label:'Rocas'},
 rama:{action:'duck',w:300,h:176,hit:106,clear:56,label:'Rama baja'},barrera:{action:'duck',w:150,h:15,hit:126,clear:56,label:'Barrera elevada'},
 carreta:{action:'decor',w:208,h:95,label:'Carreta'},molino:{action:'decor',w:200,h:140,label:'Molino'},
 zanja:{action:'gap',w:152,h:85,hit:152,label:'Canal de riego'},puente:{action:'gap',w:172,h:106,hit:172,label:'Puente roto'},
 barro:{action:'mud',w:166,h:24,hit:135,label:'Barro'},heno_rodante:{action:'jump',w:65,h:65,hit:53,move:-42,label:'Heno rodante'},
 cuervos:{action:'duck',w:92,h:90,hit:59,clear:61,move:-70,label:'Cuervo'},jabali:{action:'jump',w:125,h:78,hit:95,move:-72,label:'Jabalí'},
 lobo:{action:'wolf',w:150,h:80,hit:72,label:'Lobo'}
};
const OLD_COURSE=[[1150,'cerca'],[2160,'rama'],[3240,'lobo'],[4350,'tronco'],[5400,'rocas'],[6500,'zanja'],[7550,'heno'],[8700,'cuervos'],[9900,'carreta'],[10950,'barro'],[12000,'lobo'],[13100,'barrera'],[14200,'heno_rodante'],[15400,'puente'],[16500,'jabali'],[17600,'rama'],[18600,'cerca'],[19700,'lobo'],[20800,'zanja'],[21900,'tronco'],[23000,'cuervos'],[24100,'heno'],[24900,'barrera'],[26000,'lobo'],[27200,'rocas'],[28000,'rama'],[29100,'jabali'],[30200,'puente'],[31300,'carreta'],[32400,'lobo'],[33500,'heno_rodante'],[34300,'cerca'],[35400,'cuervos'],[36500,'zanja'],[37600,'lobo'],[38600,'barro'],[39600,'rama'],[40350,'heno'],[41400,'lobo'],[42500,'puente'],[43250,'barrera'],[44300,'jabali'],[45300,'heno_rodante'],[46100,'lobo'],[47000,'cerca']];
// Recorrido más compacto, conservando los encuentros diseñados manualmente.
const COURSE=OLD_COURSE.map(([x,type])=>[Math.round(x*.80),type]);
const MOBILE={lobo:.10,jabali:.22,cuervos:.18,heno_rodante:.13};
const BONE_X=[8500,18030,27940,38050];
const ATTACKS={sismo:{action:'jump',w:84,hit:60,h:30,relative:285,label:'Onda sísmica'},rodante:{action:'jump',w:98,hit:75,h:50,relative:265,label:'Tronco rodante'},aereo:{action:'duck',w:93,hit:74,h:37,clear:55,relative:275,label:'Tronco elevado'}};
const SEQUENCES=[['sismo','rodante','aereo'],['aereo','sismo','rodante'],['rodante','aereo','sismo']];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function terrainAt(terrain,x){const scale=H/terrain.alto,span=terrain.ancho*scale,q=START+PLAYER_X+x,k=Math.floor(q/span);let v=q-k*span;if(k%2!==0)v=span-v;const u=clamp(v/scale/terrain.paso,0,terrain.sueloY.length-1),i=Math.floor(u);return (terrain.sueloY[i]+((terrain.sueloY[i+1]??terrain.sueloY[i])-terrain.sueloY[i])*(u-i))*scale;}
function makeLevel(){const obs=COURSE.map(([x,type],i)=>({id:i,x,origin:x,type,...TYPES[type],state:type==='lobo'?'acechar':type==='jabali'?'correr':type==='cuervos'?'volar':'normal',age:0,active:false,done:false,resolved:false,damage:false}));const coins=[];for(const o of obs){if(o.action==='decor')continue;if(o.action==='jump'||o.action==='gap'){for(let k=-1;k<=1;k++)coins.push({x:o.origin+k*60,height:235-Math.abs(k)*27,taken:false,link:o.move?o.id:null,offset:k*60});}else if(o.action==='duck'){for(let k=-1;k<=1;k++)coins.push({x:o.origin+k*36,height:24,taken:false,link:o.move?o.id:null,offset:k*36});}else if(o.action==='wolf'||o.action==='mud'){for(let k=0;k<3;k++)coins.push({x:o.origin+170+k*55,height:28,taken:false});}}
const bones=BONE_X.map((x,id)=>({id,x,height:30,taken:false}));return {obs,coins,bones};}
function create(terrain){const l=makeLevel();return {terrain,mode:'menu',time:0,x:0,speed:0,foot:terrainAt(terrain,0),vy:0,grounded:true,anim:'reposo',animTime:0,lives:3,farm:100,score:0,paws:0,cleared:0,scared:0,bark:0,cooldown:0,invul:0,stumble:0,land:0,mud:0,duck:false,events:[],obs:l.obs,coins:l.coins,bones:l.bones,bonesTaken:0,section:0,boss:null,attacks:[],jumpBuffer:0};}
function start(s){s.mode='play';s.anim='correr';s.animTime=0;}
function event(s,type,text='',x=s.x,id=null){s.events.push({type,text,x,id});}
function cameraShift(s){return s.boss?420*clamp((s.x-LENGTH)/650,0,1):0;}
function screenX(s,x){return x-s.x+PLAYER_X+cameraShift(s);}
function offLeft(s,x,w){return screenX(s,x)+w/2 < -30;}
function offRight(s,x,w){return screenX(s,x)-w/2 > W+30;}
function attackCue(s,a){const d=s.x-a.x;if(a.resolved||a.done)return 'passed';if(a.action==='duck')return d>180?'prepare':d>-(a.hit/2+PLAYER_HALF+18)?'duck':'passed';return d>a.relative*.60?'prepare':d>0?'jump':'passed';}
function state(o,name){if(o.state!==name){o.state=name;o.age=0;}}
function hurt(s,why){if(s.invul>0)return false;s.lives=Math.max(0,s.lives-1);s.invul=1.45;s.stumble=.42;s.bark=0;s.land=0;event(s,'hurt',why);return true;}
function rescue(s,o){if(o.resolved)return;o.resolved=true;s.scared++;s.score+=150;event(s,'scare','Lobo ahuyentado · +150',o.x);state(o,'huir');o.flee=true;}
function harmFarm(s,o){if(o.damage||o.resolved)return;o.damage=true;s.farm=clamp(s.farm-20,0,100);event(s,'farm','Cultivos dañados · −20%',o.x);}
function floorAt(s,x){return terrainAt(s.terrain,x);}
function gapAt(s,x){return s.obs.find(o=>o.action==='gap'&&Math.abs(x-o.x)<o.hit/2);}
function animation(s,dt){const a=s.mode==='menu'?'reposo':s.stumble>0?'tropezar':!s.grounded?'saltar':s.duck?'agacharse':s.bark>0?'ladrar':s.land>0?'aterrizar':'correr';if(a!==s.anim){s.anim=a;s.animTime=0;}else s.animTime+=dt*(a==='correr'?clamp(s.speed/285,.85,1.5):1);}
function progress(s){if(s.mode==='won')return 100;if(!s.boss)return Math.min(82,s.x/LENGTH*82);return Math.min(99,82+(3-s.boss.hp)*5+(s.boss.state==='huir'?2:0));}
function bossStart(s){s.boss={state:'correr',age:0,animAge:0,x:s.x-850,hp:3,round:0,index:0,kind:null,phase:'entry',fired:false,defeated:false};event(s,'boss','¡Un oso se acerca por detrás!');}
// Independent clocks: phase age controls gameplay; animAge controls frame playback.
function bossAnim(b,anim){if(b.state!==anim){b.state=anim;b.animAge=0;}}
function bossPhase(b,phase,anim){b.phase=phase;b.age=0;b.fired=false;bossAnim(b,anim);}
function bossNext(s){const b=s.boss;b.kind=SEQUENCES[b.round%3][b.index];bossPhase(b,'warn','rugir');event(s,'bossWarn','¡El oso prepara un ataque!',b.x);}
function bossBark(s){const b=s.boss;if(!b||b.phase!=='tired'||b.age<.6||s.x-b.x>BOSS_BARK_RANGE||b.defeated)return false;b.hp--;s.score+=300;event(s,'bossHit','¡Ladrido efectivo! · +300',b.x);bossPhase(b,'recoil','retroceder');return true;}
const REUNION_OWNER_OFFSET=132,REUNION_FLAG_OFFSET=82;
function chooseFinish(s){
  let meetX=s.x+450,best=Infinity;
  for(let d=450;d<=800;d+=5){const x=s.x+d;const samples=[];
    for(let q=-84;q<=225;q+=14)samples.push(floorAt(s,x+q));
    const spread=Math.max(...samples)-Math.min(...samples);
    const cost=spread+.014*(d-450);
    if(cost<best){best=cost;meetX=x;}
  }
  return {meetX,ownerX:meetX+REUNION_OWNER_OFFSET,finishX:meetX+REUNION_OWNER_OFFSET+REUNION_FLAG_OFFSET};
}
function bossStep(s,dt){const b=s.boss;if(!b)return;b.age+=dt;b.animAge+=dt;
 const target=b.phase==='recoil'?-570:b.phase==='tired'?-545:-500;
 if(b.phase==='flee'){b.x-=120*dt;
  if(s.x>=b.meetX&&offLeft(s,b.x,310)){
    // Same world position and ground point in the last gameplay frame and the first cinematic frame.
    s.x=b.meetX;s.foot=floorAt(s,s.x);s.vy=0;s.grounded=true;s.duck=false;s.bark=0;s.land=0;
    b.defeated=true;s.mode='won';s.score+=500;event(s,'end');
  }return;}

 // A planted bear loses a little ground, then catches up with an actual running loop.
 const moving=b.state==='correr';const factor=moving?1:.91;
 b.x+=(s.speed*factor+clamp((s.x+target-b.x)*4,-250,250))*dt;
 if(b.phase==='entry'&&b.age>=2.6)bossNext(s);
 else if(b.phase==='warn'){
   if(b.age>=BOSS_WARN){bossPhase(b,'prepare',b.kind==='sismo'?'preparar_sismo':'preparar_tronco');}
   else if(b.age>=.75)bossAnim(b,'correr');
 }else if(b.phase==='prepare'&&b.age>=.42)bossPhase(b,'attack',b.kind==='sismo'?'golpear':b.kind==='rodante'?'rodar':'lanzar');
 else if(b.phase==='attack'){
  const release=b.kind==='sismo'?.52:b.kind==='rodante'?.49:.70;
  const duration=b.kind==='rodante'?.74:1.06;
  if(!b.fired&&b.age>=release){b.fired=true;const cfg=ATTACKS[b.kind];s.attacks.push({id:s.time,kind:b.kind,...cfg,x:b.x+110,age:0,done:false,resolved:false,hitPlayer:false});event(s,b.kind==='sismo'?'slam':'throw','',b.x+110);}
  // Do not keep the attack's last frame frozen until the projectile reaches the dog.
  if(b.fired&&b.age>=duration){bossPhase(b,'recover',b.kind==='sismo'?'recuperar_sismo':'recuperar_tronco');}
 }else if(b.phase==='recover'&&b.age>=.42)bossPhase(b,'chase','correr');
 else if(b.phase==='chase'&&b.age>=.42&&s.attacks.every(a=>a.resolved||a.done)){b.index++;if(b.index===3){bossPhase(b,'tired','agotado');event(s,'tired','¡El oso está agotado!');}else bossNext(s);}
 else if(b.phase==='tired'&&b.age>=4.0){b.index=0;bossNext(s);}
 else if(b.phase==='recoil'&&b.age>=.64){if(b.hp===0){bossPhase(b,'flee','huir');Object.assign(b,chooseFinish(s));event(s,'bossWin','¡El oso huye! La granja está a salvo.');}else{b.round++;b.index=0;bossPhase(b,'chaseAfter','correr');}}
 else if(b.phase==='chaseAfter'&&b.age>=.60)bossNext(s);
}
function approachSpeed(s,o){return s.speed*(1+(MOBILE[o.type]||0));}
function jumpDistance(s,o){return approachSpeed(s,o)*.60;}
function hitbox(s){return {top:s.foot-(s.duck?DUCK_H:STAND_H),bottom:s.foot-7};}
function intersects(s,ox,half,top,bottom){const p=hitbox(s);return Math.abs(ox-s.x)<half+PLAYER_HALF&&p.bottom>top&&p.top<bottom;}
function step(s,dt,input={}){s.events=[];if(s.mode!=='play'){if(s.mode==='menu')s.animTime+=dt;return s;}dt=clamp(dt,0,.05);s.time+=dt;
 for(const k of ['bark','cooldown','invul','stumble','land','mud','jumpBuffer'])s[k]=Math.max(0,s[k]-dt);
 if(input.jump)s.jumpBuffer=.12;
 if(s.boss?.phase==='flee'&&Number.isFinite(s.boss.meetX)){
  // Finish approach is automatic. Do not start a new jump or crouch immediately before the reunion.
  input={};s.jumpBuffer=0;
}
 s.duck=!!input.duck&&s.grounded&&s.stumble<=0;
 if(s.jumpBuffer>0&&s.grounded&&!s.duck&&s.stumble<=0){s.jumpBuffer=0;s.vy=-JUMP;s.grounded=false;s.land=0;s.bark=0;event(s,'jump');}
 if(input.bark&&s.cooldown<=0&&s.grounded&&!s.duck&&s.stumble<=0){s.bark=.40;s.cooldown=BARK_CD;event(s,'bark');bossBark(s);for(const o of s.obs){const d=o.x-s.x;if(d>=-18&&d<=BARK_RANGE&&o.action==='wolf'&&!o.done&&!o.resolved&&o.state!=='huir')rescue(s,o);}}
 const prev=s.x;s.speed=(275+125*clamp(s.x/LENGTH,0,1))*(s.stumble>0?.55:s.mud>0?.70:s.duck?.96:1);
 // Slow only on the safe finishing stretch, letting the scenery settle with Thorfinn.
 if(s.boss?.phase==='flee'&&Number.isFinite(s.boss.meetX))s.speed*=.25+.75*clamp((s.boss.meetX-s.x)/200,0,1);
 s.x+=s.speed*dt;s.score+=(s.x-prev)*.025;
 const gap=gapAt(s,s.x),floor=floorAt(s,s.x);
 if(s.grounded&&gap){s.grounded=false;s.vy=0;s.fallingGap=gap;}
 if(s.grounded)s.foot=floor;else{s.vy+=GRAVITY*dt;s.foot+=s.vy*dt;
  if(s.fallingGap&&(!gap||s.foot>floor+55)){const g=s.fallingGap;hurt(s,'Caída · −1 vida');g.hitPlayer=true;g.done=true;s.x=Math.max(s.x,g.x+g.hit/2+30);s.foot=floorAt(s,s.x);s.vy=0;s.grounded=true;s.fallingGap=null;}
  else if(!gap&&s.vy>=0&&s.foot>=floor){s.foot=floor;s.vy=0;s.grounded=true;s.land=.25;event(s,'land');}
  else if(gap&&s.foot>floor+75){hurt(s,'Caída · −1 vida');s.x=gap.x+gap.hit/2+30;gap.done=true;gap.hitPlayer=true;s.foot=floorAt(s,s.x);s.vy=0;s.grounded=true;s.fallingGap=null;}}
 // Mobile enemies move before entering the viewport. Their planned meeting position is origin.
 // Visual lifecycle is independent of damage/rewards, and is never frozen while visible.
 for(const o of s.obs){if(o.done||o.action==='decor')continue;
  const moving=MOBILE[o.type], isAnimal=['lobo','jabali','cuervos'].includes(o.type);
  if(moving&&!o.flee)o.x=o.origin+moving*(o.origin-s.x);
  let d=o.x-s.x;
  if(!o.active&&d<W-PLAYER_X+300&&d>-300)o.active=true;
  if(!o.active)continue;
  o.age+=dt;
  if(o.flee){o.x+=(s.speed+180)*dt;if(offRight(s,o.x,225))o.done=true;continue;}
  if(o.resolved){
    if(isAnimal&&o.state!=='recuperar'&&o.state!=='correr'&&o.state!=='volar')state(o,'recuperar');
    if(isAnimal&&o.state==='recuperar'&&o.age>=.40)state(o,o.type==='cuervos'?'volar':'correr');
    if(offLeft(s,o.x,Math.max(o.w||0,220)))o.done=true;continue;
  }
  if(o.type==='lobo'){
   if(o.state==='acechar'&&d<720)state(o,'correr');
   if(o.state==='correr'&&d<540){state(o,'grunir');event(s,'growl','¡Lobo cerca!',o.x,o.id);}
   if(o.state==='grunir'&&o.age>=.46)state(o,'preparar');
   if(o.state==='preparar'&&d<220){state(o,'cultivos');harmFarm(s,o);}
   if(o.state==='cultivos'&&d<120){state(o,'atacar');event(s,'enemyAttack','',o.x,o.id);}
  }else if(o.type==='jabali'||o.type==='cuervos'){
   if(!o.announced&&d<=540&&d>0){o.announced=true;event(s,o.type==='jabali'?'boarNear':'birdNear','',o.x,o.id);}
   if((o.state==='correr'||o.state==='volar')&&d<480)state(o,'preparar');
   if(o.state==='preparar'&&d<jumpDistance(s,o)+25){state(o,'atacar');event(s,'enemyAttack','',o.x,o.id);}
  }
  const y=floorAt(s,o.x);
  if(o.action==='mud'&&Math.abs(d)<o.hit/2+18&&s.grounded){s.mud=.18;if(!o.muddy){o.muddy=true;event(s,'mud','Barro · velocidad reducida',o.x);}}
  else if(!['gap','mud'].includes(o.action)&&(!isAnimal||o.state==='atacar')){
   let top=y-o.h*.94,bottom=y-2;if(o.action==='duck'){top=y-o.clear-(o.type==='cuervos'?37:18);bottom=y-o.clear;}if(o.type==='lobo'){top=y-65;bottom=y-4;}
   if(!o.hitPlayer&&intersects(s,o.x,o.hit/2,top,bottom)&&hurt(s,o.label+' · −1 vida')){o.hitPlayer=true;if(o.type==='lobo')harmFarm(s,o);}
  }
  if(d<-Math.max(125,(o.hit||0)/2+PLAYER_HALF+12)){
   if(o.type==='lobo')harmFarm(s,o);
   else if(!o.hitPlayer&&o.action!=='mud'){s.cleared++;s.score+=45;event(s,'clear');}
   o.resolved=true;if(isAnimal)state(o,'recuperar');if(offLeft(s,o.x,Math.max(o.w||0,220)))o.done=true;
  }
 }
 for(const c of s.coins){if(c.link!=null&&!c.taken)c.x=s.obs[c.link].x+c.offset;if(c.taken||Math.abs(c.x-s.x)>38)continue;const y=floorAt(s,c.x)-c.height;if(y>=s.foot-(s.duck?44:92)&&y<=s.foot+8){c.taken=true;s.paws++;s.score+=25;event(s,'coin','',c.x);}}
 for(const c of s.bones){if(c.taken||Math.abs(c.x-s.x)>41)continue;const y=floorAt(s,c.x)-c.height;if(y>=s.foot-(s.duck?44:92)&&y<=s.foot+8){c.taken=true;c.collectedAt=s.time;s.bonesTaken++;if(s.lives<3){s.lives++;event(s,'heal','¡Una vida recuperada!',c.x);}else{s.score+=100;event(s,'heal','Vida completa · +100',c.x);}}}
 if(!s.boss&&s.x>=LENGTH)bossStart(s);
 bossStep(s,dt);
 for(const a of s.attacks){if(a.done)continue;a.age+=dt;a.x+=(s.speed+a.relative)*dt;const y=floorAt(s,a.x);let bottom=y-2,top=y-a.h;if(a.action==='duck'){bottom=y-a.clear;top=bottom-a.h;}
  if(!a.resolved&&!a.hitPlayer&&intersects(s,a.x,a.hit/2,top,bottom)){if(hurt(s,a.label+' · −1 vida'))a.hitPlayer=true;}
  if(!a.resolved&&a.x-s.x>160){a.resolved=true;if(!a.hitPlayer){s.cleared++;s.score+=70;event(s,'clear','Ataque esquivado · +70');}}if(a.resolved&&offRight(s,a.x,Math.max(a.w,180)))a.done=true;
 }
 s.section=s.boss?4:s.x/LENGTH<.2?0:s.x/LENGTH<.5?1:s.x/LENGTH<.8?2:3;animation(s,dt);
 if(s.lives<=0||s.farm<=0){s.mode='lost';event(s,'end');}return s;
}
// The approved new cover is aligned by the boots and paws. Never interpolate two full images,
// because that could produce a ghost arm. Select only coherent poses in temporal order.
const MENU_IDLE=[0,1,14,15,14,1];
const MENU_WAVE_A=[0,13,12,3,4,5,6,5,4,7,8,9,10,12,13,14,15,0];
const MENU_WAVE_B=[0,13,12,10,9,7,8,7,8,7,9,10,12,13,14,15,0];
function menuPose(t,reduced=false){
 if(reduced)return {name:'gestos',frame:0};
 const u=((t%16)+16)%16;
 const sample=(list,age,fps)=>list[Math.min(list.length-1,Math.floor(Math.max(0,age)*fps))];
 const idle=age=>MENU_IDLE[Math.floor(Math.max(0,age)*2.2)%MENU_IDLE.length];
 let f;
 if(u<2.1)f=idle(u);
 else if(u<4.35)f=sample(MENU_WAVE_A,u-2.1,8);
 else if(u<9.1)f=idle(u-4.35);
 else if(u<11.225)f=sample(MENU_WAVE_B,u-9.1,8);
 else if(u<15.55)f=idle(u-11.225);else f=0;
 return {name:'gestos',frame:f};
}
// One continuous approach, leap, greeting/licks, then settling down. No scene repositioning.
const REUNION_TIMELINE=[[0,.18],[1,.16],[2,.18],[3,.16],[4,.13],[5,.13],[6,.13],[7,.16],
 [8,.16],[9,.16],[10,.16],[11,.16],[10,.16],[9,.16],[10,.16],[11,.18],[12,.19],[13,.23],[14,.26],[15,.90]];
const REUNION_DURATION=REUNION_TIMELINE.reduce((n,p)=>n+p[1],0)+.3;
function reunionPose(t){let elapsed=Math.max(0,t);for(const [frame,duration] of REUNION_TIMELINE){if(elapsed<duration)return frame;elapsed-=duration;}return 15;}
function defeatPose(t){if(t<1.2)return Math.min(8,Math.floor(t*7.5));if(t<2.0)return 9+Math.min(2,Math.floor((t-1.2)/.8*3));if(t<2.9)return 12+Math.min(3,Math.floor((t-2)/.9*4));return 15;}
return {menuPose,reunionPose,REUNION_DURATION,REUNION_OWNER_OFFSET,REUNION_FLAG_OFFSET,chooseFinish,defeatPose,W,H,PLAYER_X,LENGTH,START,JUMP,GRAVITY,TYPES,COURSE,ATTACKS,BARK_RANGE,BOSS_BARK_RANGE,BOSS_WARN,BARK_CD,PLAYER_HALF,STAND_H,DUCK_H,terrainAt,create,start,step,clamp,progress,cameraShift,screenX,attackCue,approachSpeed,jumpDistance,BONE_X,MOBILE};
});
