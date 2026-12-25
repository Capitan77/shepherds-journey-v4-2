const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
test('el audio original de la huella contiene señal PCM audible, no silencio',()=>{
 const context={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/audio/sonidos.js'),'utf8'),context);
 const clip=context.window.SJ_AUDIO_DATA.moneda;
 assert.ok(clip.startsWith('data:audio/wav;base64,'));
 const b=Buffer.from(clip.split(',')[1],'base64');
 assert.equal(b.toString('ascii',0,4),'RIFF'); assert.equal(b.toString('ascii',8,12),'WAVE');
 let data,format;
 for(let i=12;i+8<=b.length;){const id=b.toString('ascii',i,i+4),n=b.readUInt32LE(i+4);if(id==='fmt ')format=b.subarray(i+8,i+8+n);if(id==='data')data=b.subarray(i+8,i+8+n);i+=8+n+(n%2);}
 assert.ok(data&&format); assert.equal(format.readUInt16LE(0),1);assert.equal(format.readUInt16LE(2),1);assert.equal(format.readUInt16LE(14),16);
 const duration=data.length/2/format.readUInt32LE(4);assert.ok(duration>.2&&duration<.5);
 let peak=0,sum=0;for(let i=0;i<data.length;i+=2){let v=data.readInt16LE(i)/32768;peak=Math.max(peak,Math.abs(v));sum+=v*v;}
 assert.ok(peak>.25&&peak<.99); assert.ok(Math.sqrt(sum/(data.length/2))>.05);
});
