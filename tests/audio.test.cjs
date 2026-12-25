const {test}=require('node:test');
const assert=require('node:assert/strict');
class FakeAudio {
 constructor(){this.paused=true;this.ended=false;this.currentTime=0;this.volume=0;this.readyState=4;this.count=0;}
 addEventListener(){}
 play(){this.paused=false;this.count++;return Promise.resolve()}
 pause(){this.paused=true}
}
global.Audio=FakeAudio;require('../audio.js');
const create=()=>{const settings={masterVolume:.8,musicVolume:.6,sfxVolume:.85,music:true,sfx:true};return {settings,a:new SJAudio(n=>n+'.mp3',settings)}};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,`${x} != ${y}`);
test('volumen general afecta música y moneda; volúmenes independientes',()=>{const {a,settings}=create();a.tick(2,'play',null);a.effect('moneda',.78);near(a.inspect().music.campo.volume,.8*.6*.85);near(a.inspect().effects[0].volume,.8*.85*.78);settings.masterVolume=0;a.applyVolumes();assert.equal(a.inspect().music.campo.volume,0);assert.equal(a.inspect().effects[0].volume,0);settings.masterVolume=1;settings.musicVolume=.2;a.applyVolumes();near(a.inspect().music.campo.volume,.2*.85);near(a.inspect().effects[0].volume,.85*.78);});
test('monedas consecutivas tienen voces independientes y pausa',()=>{const {a}=create();a.effect('moneda');a.effect('moneda');a.effect('moneda');assert.equal(a.effects.length,3);assert.equal(new Set(a.effects.map(v=>v.el)).size,3);assert.ok(a.effects.every(v=>!v.el.paused));a.pause();assert.ok(a.effects.every(v=>v.el.paused));a.reset();assert.equal(a.effects.length,0);});
function fakeContext(){
 const c={currentTime:0,state:'running',destination:{},nodes:[],decodes:0,createGain:()=>({gain:{value:0},connect(){}}),decodeAudioData:async()=>{c.decodes++;return {duration:10}},createBufferSource(){const n={connect(){},disconnect(){},start(t,offset){this.offset=offset;this.playing=true},stop(){this.playing=false;this.onended?.()}};c.nodes.push(n);return n;}};return c;
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const buffered=()=>{const settings={masterVolume:.8,musicVolume:.6,sfxVolume:.85,music:true,sfx:true};const a=new SJAudio(()=>"data:audio/mpeg;base64,AA==",settings),context=fakeContext();a.attachContext(context);return {a,settings,context}};
test('AudioBuffer directo conserva señal y ganancia sin MediaElementSource',async()=>{const {a,settings,context}=buffered();a.tick(2,'play',null);await flush();assert.equal(a.music.campo.el.backend,'buffer');assert.equal(a.music.campo.el.native,null);assert.equal(a.music.campo.el.paused,false);near(a.music.campo.el.gainNode.gain.value,.8*.6*.85);assert.equal(context.decodes,9);settings.masterVolume=0;a.applyVolumes();assert.equal(a.music.campo.el.gainNode.gain.value,0);settings.masterVolume=1;a.applyVolumes();near(a.music.campo.el.gainNode.gain.value,.6*.85);});
test('pausa y continuación conservan posición de música; cambio al oso',async()=>{const {a,context}=buffered();a.tick(2,'play',null);await flush();context.currentTime=3;a.pause();assert.equal(a.music.campo.el.paused,true);near(a.music.campo.el.currentTime,3);context.currentTime=6;a.resume();a.tick(0,'play',null);await flush();near(a.music.campo.el.source.offset,3);a.tick(2,'play',{phase:'attack'});await flush();assert.equal(a.music.campo.el.paused,true);assert.equal(a.music.batalla.el.paused,false);assert.equal(a.music.batalla.el.backend,'buffer');});
test('reiniciar durante la decodificación no reproduce una pista cancelada',async()=>{const {a}=buffered();a.tick(2,'play',null);a.reset();await flush();assert.equal(a.music.campo.el.paused,true);assert.equal(a.music.campo.pending,false);a.tick(2,'play',null);await flush();assert.equal(a.music.campo.el.paused,false);});
test('si falla la decodificación, el MP3 se reproduce por audio nativo',async()=>{const {a,context}=buffered();context.decodeAudioData=async()=>{throw Error('decode')};a.tick(2,'play',null);await flush();assert.equal(a.music.campo.el.backend,'native');assert.equal(a.music.campo.el.paused,false);near(a.music.campo.el.native.volume,.8*.6*.85);});
