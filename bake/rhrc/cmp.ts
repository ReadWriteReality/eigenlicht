import { readFileSync } from 'node:fs';
import { solveCPU } from '/home/claude/src/rhrc-ts/src/cpu.ts';
import { referenceCPU } from '/home/claude/src/rhrc-ts/src/reference.ts';
const f=(p:string)=>{const b=readFileSync(p);return new Float32Array(b.buffer,b.byteOffset,b.byteLength/4)};
for (const [n,s,c] of [[64,'chk_scene.f32','chk_c.f32'],[128,'disc.f32','disc_c.f32']] as const){
  const o=solveCPU(f(s),n).output, m=f(c); let e=0,t=0,mx=0; for(let i=0;i<n*n;i++)for(let h=0;h<3;h++){const d=Math.abs(o[4*i+h]-m[3*i+h]);e+=d;t+=o[4*i+h];mx=Math.max(mx,d)} console.log(s,'mean rel diff vs rhrc-ts CPU',e/t,'max abs',mx);
  if(n===128){for(const r of [10,20,40]){console.log('r',r,'rhrc-ts',o[4*(63*128+63+r)],'mine',m[3*(63*128+63+r)])}}
}
const sc=f('chk_scene.f32'); const ref=referenceCPU(sc,64,{angles:720,points:2}) as any; const R=ref.output??ref; const o=solveCPU(sc,64).output; let e=0,t=0; for(let i=0;i<64*64;i++){ if(sc[4*i+3]>=1)continue; for(let h=0;h<3;h++){e+=Math.abs(o[4*i+h]-R[4*i+h]);t+=R[4*i+h]}} console.log('R-HRC vs brute force, mean rel L1',e/t);
