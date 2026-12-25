/* Shepherd's Journey 3.3 — audio local, sin MediaElementSource ni CORS.
   Los MP3 originales están codificados en sonidos.js; no se modifica su sonido.
   AudioBufferSourceNode controla el volumen incluso en iOS. Audio nativo de respaldo. */
(function(root){
'use strict';
class Voice{
 constructor(owner,name,loop){this.owner=owner;this.name=name;this.loop=loop;this.native=null;this.source=null;this.gainNode=null;this.buffer=null;this.backend='waiting';this.offset=0;this.started=0;this.endedFlag=false;this.level=0;this.serial=0;}
 get paused(){return this.backend==='native'?this.native.paused:!this.source;}
 get ended(){return this.backend==='native'?this.native.ended:this.endedFlag;}
 get readyState(){return this.backend==='native'?this.native.readyState:(this.buffer?4:0);}
 get volume(){return this.level;}
 set volume(v){this.level=Math.max(0,Math.min(1,Number.isFinite(v)?v:0));if(this.gainNode)this.gainNode.gain.value=this.level;if(this.native){try{this.native.volume=this.level}catch{}this.native.muted=this.level===0;}}
 get currentTime(){if(this.backend==='native')return this.native.currentTime;let t=this.offset+(this.source?this.owner.context.currentTime-this.started:0);return this.buffer?(this.loop?t%this.buffer.duration:Math.min(t,this.buffer.duration)):t;}
 set currentTime(v){this.offset=v;this.endedFlag=false;if(this.native){try{this.native.currentTime=v}catch{}}}
 nativePlay(){if(!this.native){const el=new Audio();el.preload='auto';el.loop=this.loop;el.src=this.owner.resolve(this.name);el.addEventListener('error',()=>this.owner.noteError(this.name));this.native=el;this.volume=this.level;}this.backend='native';if(this.native.ended){try{this.native.currentTime=0}catch{}}return this.native.play();}
 play(){
  if(!this.paused)return Promise.resolve();
  if(this.backend==='native'||!this.owner.context)return this.nativePlay();
  const serial=++this.serial;
  return this.owner.load(this.name).then(buffer=>{
   if(serial!==this.serial||this.owner.paused)return;
   if(!buffer)return this.nativePlay();
   const c=this.owner.context;this.buffer=buffer;
   try{
    if(!this.gainNode){this.gainNode=c.createGain();this.gainNode.gain.value=this.level;this.gainNode.connect(c.destination);}
    const node=c.createBufferSource();node.buffer=buffer;node.loop=this.loop;node.connect(this.gainNode);
    if(this.offset>=buffer.duration)this.offset=0;
    this.started=c.currentTime;this.endedFlag=false;this.source=node;this.backend='buffer';
    node.onended=()=>{if(this.source!==node)return;this.source=null;this.offset=buffer.duration;this.endedFlag=true;try{node.disconnect()}catch{}};
    node.start(0,this.offset);
   }catch{this.source=null;this.gainNode=null;return this.nativePlay();}
  });
 }
 pause(){++this.serial;if(this.native)this.native.pause();if(this.source){this.offset=this.currentTime;const node=this.source;this.source=null;try{node.stop();node.disconnect()}catch{}}}
}
class AudioManager{
 constructor(resolve,settings){this.settings=settings;this.resolve=resolve;this.context=null;this.buffers=new Map();this.errors=[];this.paused=false;this.weights={campo:0,batalla:0};this.effects=[];this.music={campo:this.make('campo',true),batalla:this.make('batalla',true)};this.clipBank=Object.fromEntries(['ladrido','salto','lobo','jabali','buitre','oso'].map(k=>[k,this.make(k)]));this.coinVoices=Array.from({length:4},()=>this.make('moneda'));this.coinIndex=0;}
 make(name,loop=false){return {el:new Voice(this,name,loop),name,pending:false,blocked:false,volume:0,request:0};}
 noteError(name){if(!this.errors.includes(name))this.errors.push(name);}
 load(name){if(this.buffers.has(name))return this.buffers.get(name);const ctx=this.context;if(!ctx)return Promise.resolve(null);const p=Promise.resolve().then(()=>{const data=this.resolve(name);if(typeof data!=='string'||!data.startsWith('data:'))throw new Error('Audio local no disponible');const raw=atob(data.slice(data.indexOf(',')+1)),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return new Promise((resolve,reject)=>{const p=ctx.decodeAudioData(bytes.buffer,resolve,reject);if(p&&typeof p.then==='function')p.then(resolve,reject)});}).catch(()=>null);this.buffers.set(name,p);return p;}
 attachContext(context){if(!context||this.context===context)return;this.context=context;this.buffers.clear();for(const name of ['campo','ladrido','salto','moneda','lobo','jabali','buitre','oso','batalla'])this.load(name);}
 setVolume(a,v){a.volume=Math.min(1,Math.max(0,Number.isFinite(v)?v:0));a.el.volume=a.volume;}
 masterVolume(){return this.settings.masterVolume??1;}
 applyVolumes(){for(const [k,a] of Object.entries(this.music))this.setVolume(a,this.settings.music?this.weights[k]*this.settings.musicVolume*this.masterVolume()*.85:0);for(const a of this.effects)this.applyEffect(a);}
 unlock(){for(const a of [...Object.values(this.music),...Object.values(this.clipBank),...this.coinVoices])a.blocked=false;}
 play(a){if(a.pending||a.blocked||!a.el.paused||this.paused)return;const request=++a.request;try{const p=a.el.play();if(p&&typeof p.then==='function'){a.pending=true;p.then(()=>{if(a.request!==request)return;a.pending=false;if(this.paused||a.stopRequested)a.el.pause();}).catch(()=>{if(a.request!==request)return;a.pending=false;a.blocked=true;});}}catch{a.blocked=true;}}
 halt(a,reset=false){a.stopRequested=true;++a.request;a.pending=false;a.el.pause();if(reset){try{a.el.currentTime=0}catch{}}}
 reset(){this.paused=false;this.unlock();for(const k of Object.keys(this.music)){this.weights[k]=0;this.halt(this.music[k],true);this.setVolume(this.music[k],0)}for(const a of this.effects)this.halt(a,true);this.effects=[];this.coinIndex=0;}
 pause(){this.paused=true;for(const a of [...Object.values(this.music),...this.effects])this.halt(a);}
 resume(){this.paused=false;this.unlock();for(const a of this.effects){a.stopRequested=false;if(this.settings.sfx&&!a.el.ended)this.play(a)}}
 effect(name,gain=1,position=null){if(!this.settings.sfx||this.paused)return;let a;if(name==='moneda'){a=this.coinVoices.find(v=>!this.effects.includes(v)||v.el.ended)||this.coinVoices[this.coinIndex++%this.coinVoices.length];this.effects=this.effects.filter(v=>v!==a&&!v.el.ended);}else{for(const v of this.effects.filter(v=>v.name===name))this.halt(v,true);this.effects=this.effects.filter(v=>v.name!==name&&!v.el.ended);a=this.clipBank[name];}if(!a)return;this.halt(a,true);a.blocked=false;a.finished=false;a.gain=gain;a.position=position;a.stopRequested=false;this.effects.push(a);this.applyEffect(a);this.play(a);}
 applyEffect(a){const distance=a.position?Math.abs(a.position()):0,proximity=a.position?Math.max(0,1-distance/850):1;this.setVolume(a,(this.settings.sfx?this.settings.sfxVolume:0)*this.masterVolume()*a.gain*proximity);}
 tick(dt,mode,boss){if(this.paused)return;const battle=mode==='play'&&boss&&boss.phase!=='flee';const calm=mode==='play'&&!battle||mode==='won';const targets={campo:this.settings.music&&calm?(mode==='won'?.48:1):0,batalla:this.settings.music&&battle?(boss.phase==='tired'?.45:1):0};for(const k of Object.keys(this.music)){const a=this.music[k],goal=targets[k],w=this.weights[k];this.weights[k]=w+Math.sign(goal-w)*Math.min(Math.abs(goal-w),dt/1.35);this.setVolume(a,this.settings.music?this.weights[k]*this.settings.musicVolume*this.masterVolume()*.85:0);if(goal>0||this.weights[k]>.002){a.stopRequested=false;this.play(a)}else if(!a.el.paused||a.pending)this.halt(a);}
  for(const a of this.effects){if(a.el.ended||a.blocked){this.halt(a);continue;}this.applyEffect(a);if(!this.settings.sfx){this.halt(a,true);a.finished=true}else if(!a.stopRequested)this.play(a)}this.effects=this.effects.filter(a=>!a.el.ended&&!a.blocked&&!a.finished);}
 inspect(){return {music:Object.fromEntries(Object.entries(this.music).map(([k,a])=>[k,{paused:a.el.paused,time:a.el.currentTime,volume:a.volume,ready:a.el.readyState,weight:this.weights[k],blocked:a.blocked,backend:a.el.backend}])),effects:this.effects.map(a=>({name:a.name,paused:a.el.paused,volume:a.volume,time:a.el.currentTime,backend:a.el.backend})),paused:this.paused,context:this.context?.state??'native',errors:this.errors.slice()};}
}
root.SJAudio=AudioManager;
})(typeof globalThis!=='undefined'?globalThis:this);
