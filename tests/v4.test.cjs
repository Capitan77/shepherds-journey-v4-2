const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');const SJ=require('../engine.js');const box={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../data.js'),'utf8'),box);const {terrain:t,animations}=box.window.SJ_DATA;
function near(type,dist){const s=SJ.create(t);SJ.start(s);const o=s.obs.find(o=>o.type===type);s.x=o.origin-dist;s.foot=SJ.terrainAt(t,s.x);s.obs=[o];s.coins=[];s.bones=[];return {s,o};}
test('todos los sprites y sus anclas existen; nuevas secuencias tienen fotogramas',()=>{for(const [k,c] of Object.entries(animations)){assert(c.frames.length>0,k);assert(c.anchor[0]>=0&&c.anchor[1]>=0);for(const f of c.frames)assert(fs.existsSync(path.join(__dirname,'../assets',f)),f);}for(const k of ['oso/rodar','oso/preparar_sismo','oso/recuperar_sismo','oso/preparar_tronco','oso/recuperar_tronco','lobo/atacar','jabali/atacar','cuervo/atacar','portada/gestos','final/reencuentro','pastor/derrota','heno/rodar','hueso/brillo'])assert(animations[k].frames.length>=4,k);});
test('jabalí, cuervo y lobo ya están animados y en movimiento antes de aparecer',()=>{for(const type of ['jabali','cuervos','lobo']){const {s,o}=near(type,1250);let lastX,wasOutside=false,entered=false;for(let i=0;i<120*5;i++){SJ.step(s,1/120,{});if(o.active&&SJ.screenX(s,o.x)>SJ.W+(o.w||0)/2){wasOutside=true;if(lastX!==undefined)assert(o.x<lastX);lastX=o.x;}if(SJ.screenX(s,o.x)<SJ.W+(o.w||0)/2){assert(o.active);assert(o.age>0);entered=true;break;}}assert(wasOutside&&entered,type);}});
test('cada enemigo ejecuta un ataque ofensivo, y al no responder causa exactamente una vida de daño',()=>{for(const type of ['jabali','cuervos','lobo']){const {s,o}=near(type,1000);let hit=0,states=new Set();for(let i=0;i<120*8&&!o.done;i++){SJ.step(s,1/120,{});states.add(o.state);hit+=s.events.filter(e=>e.type==='hurt').length;}assert(states.has('preparar'),type);assert(states.has('atacar'),type);assert(states.has('recuperar'),type);assert.equal(hit,1,type);assert.equal(s.lives,2,type);assert(o.done,type);}});
test('huesos recuperan una vida hasta tres, suman puntos cuando está completa y solo se recogen una vez',()=>{for(const lives of [1,2,3]){const s=SJ.create(t);SJ.start(s);s.obs=[];s.coins=[];s.bones=[{id:0,x:500,height:30,taken:false}];s.x=450;s.foot=SJ.terrainAt(t,s.x);s.lives=lives;let heals=0;for(let i=0;i<120;i++){SJ.step(s,1/120,{});heals+=s.events.filter(e=>e.type==='heal').length;}assert.equal(s.lives,Math.min(3,lives+1));assert.equal(heals,1);assert.equal(s.bonesTaken,1);if(lives===3)assert(s.score>=100);}});
test('el oso se reincorpora y corre mientras cada proyectil sigue visible; el reloj de la animación avanza',()=>{const s=SJ.create(t);SJ.start(s);s.obs=[];s.coins=[];s.bones=[];s.x=SJ.LENGTH-1;s.foot=SJ.terrainAt(t,s.x);let seen=new Set(),runAge=0;for(let i=0;i<120*100&&s.mode==='play';i++){const b=s.boss,a=s.attacks.find(a=>!a.done&&!a.resolved);const inp={};if(a&&a.action==='jump'&&SJ.attackCue(s,a)==='jump'&&s.grounded&&!a.jumped){inp.jump=true;a.jumped=true;}if(a&&a.action==='duck'&&SJ.attackCue(s,a)==='duck')inp.duck=true;if(b?.phase==='tired'&&b.age>.7)inp.bark=true;SJ.step(s,1/120,inp);if(s.boss?.phase==='chase'&&s.attacks.some(a=>!a.done)){assert.equal(s.boss.state,'correr');if(s.boss.animAge>.2){seen.add(s.boss.kind);runAge=Math.max(runAge,s.boss.animAge);}}}assert.equal(s.mode,'won');assert.equal(s.lives,3);assert.equal(seen.size,3);assert(runAge>.5);});
test('portada de pie, saludos alternados con calma, retorno al reposo',()=>{let frames=new Set();for(let t=0;t<100;t+=.03){const p=SJ.menuPose(t);frames.add(p.frame);assert.equal(p.name,'gestos');assert(p.frame>=0&&p.frame<16);}assert(frames.size>=14);assert.equal(SJ.menuPose(0).frame,0);assert.equal(SJ.menuPose(15.99).frame,0);assert.equal(SJ.menuPose(16).frame,0);assert.deepEqual(SJ.menuPose(30,true),{name:'gestos',frame:0});});
test('victoria y derrota tienen secuencias completas y final estable',()=>{for(const fn of [SJ.reunionPose,SJ.defeatPose]){let frames=new Set();for(let t=0;t<8;t+=.01){const f=fn(t);assert(f>=0&&f<16);frames.add(f);}assert.equal(frames.size,16);assert.equal(fn(8),15);}});

test('V4.2: la meta, el dueño y la cámara mantienen sus coordenadas al pasar a victoria',()=>{
 const s=SJ.create(t);SJ.start(s);s.obs=[];s.coins=[];s.bones=[];s.x=SJ.LENGTH+4000;s.foot=SJ.terrainAt(t,s.x);
 s.boss={phase:'flee',state:'huir',age:0,animAge:0,x:s.x-560,hp:0,index:0,round:2};Object.assign(s.boss,SJ.chooseFinish(s));
 const b=s.boss,flag=b.finishX,owner=b.ownerX,meet=b.meetX;let lastX=s.x,previousSpeed=0,slow=false;
 for(let i=0;i<120*8&&s.mode==='play';i++){
   SJ.step(s,1/120,{jump:true,duck:true,bark:true});assert.equal(b.finishX,flag);assert.equal(b.ownerX,owner);assert.equal(b.meetX,meet);
   assert(s.x>=lastX-1e-7);assert(s.grounded);if(previousSpeed>0&&s.speed<previousSpeed)slow=true;lastX=s.x;previousSpeed=s.speed;
 }
 assert.equal(s.mode,'won');assert.equal(s.x,meet);assert.equal(s.foot,SJ.terrainAt(t,meet));assert(slow);
 const camera=SJ.cameraShift(s),screenFlag=SJ.screenX(s,flag),screenOwner=SJ.screenX(s,owner);
 for(let i=0;i<120*6;i++){SJ.step(s,1/120,{});assert.equal(s.x,meet);assert.equal(SJ.cameraShift(s),camera);assert.equal(SJ.screenX(s,flag),screenFlag);assert.equal(SJ.screenX(s,owner),screenOwner);}
 assert.equal(screenOwner-SJ.screenX(s,meet),SJ.REUNION_OWNER_OFFSET);
});
test('V4.2: la portada no se congela durante varios segundos y el reencuentro termina sin salto',()=>{
 let run=0,max=0,prev=-1;for(let i=0;i<16*120;i++){const f=SJ.menuPose(i/120).frame;run=f===prev?run+1:1;max=Math.max(max,run);prev=f;}
 assert(max/120<1.6);assert.equal(SJ.menuPose(0).frame,SJ.menuPose(16).frame);
 assert.equal(SJ.reunionPose(0),0);assert.equal(SJ.reunionPose(SJ.REUNION_DURATION),15);
});
test('V4.2: dueño de espera y escena final comparten pivote, dimensiones y escala base',()=>{
 const a=animations['final/espera'],b=animations['final/reencuentro'];assert.deepEqual(a.canvas,b.canvas);assert.deepEqual(a.anchor,b.anchor);assert.equal(b.frames.length,16);
});
