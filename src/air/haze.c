// haze.c: ground truth for the lit air. Thin homogeneous haze, one scattering, traced in three dimensions through the real hand and the real lace.
// Per line of sight: a lamp pixel is picked by its brightness, the depth by equiangular sampling (Kulla & Fajardo 2012), one shadow ray (thread is met with the probability of the coverage map).
// hand: bit 0 = it throws shadows, bit 1 = it hides the air behind it.
// Used only to check src/modules/air.js. gcc -O3 -march=native -ffast-math -shared -fPIC haze.c -o /tmp/libhaze.so -lm     (python: haze_ref.py)
#include "../../bake/transport.c"
static int clearTo(v3 p,v3 d,float len,uint32_t*s){ for(int k=0;k<24;k++){Hit h; h.t=len; if(!trace(p,d,&h))return 1; float c=cover(h.id,h.u,h.v); if(c>=1||rnd(s)<c)return 0; p=add(p,mul(d,h.t+2e-3f)); len-=h.t+2e-3f; if(len<=0)return 1;} return 0;}
// lamps: nl points (x y z), way (+1 shines towards +z, -1 towards -z), rgb = radiance x area (mm^2), cdf by luminance. out: npix x (nv x 3): airlight / sigma, in mm x radiance. g[v]: Henyey-Greenstein, ball[v]: radius (mm) at which gaussian haze has thinned to 1/e (0 = everywhere the same)
void haze(const float*eye,const float*dir,int npix,int spp,const float*lp,const float*way,const float*rgb,const float*cdf,int nl,const float*g,const float*ball,int nv,int hand,uint32_t seed,float*out){
  for(int i=0;i<npix;i++){ v3 e=V(eye[0],eye[1],eye[2]),d=V(dir[3*i],dir[3*i+1],dir[3*i+2]); uint32_t s=seed^(uint32_t)i*2654435761u; pcg(&s); float*o=out+(size_t)i*nv*3; for(int k=0;k<nv*3;k++)o[k]=0; float u0=rnd(&s),v0=rnd(&s);
    for(int j=0;j<spp;j++){ float far=4000; if(hand&2){v3 p=e; float at=0; for(int k=0;k<24;k++){Hit h; h.t=1e9f; if(!trace(p,d,&h))break; float c=cover(h.id,h.u,h.v); if(c>=1||rnd(&s)<c){far=at+h.t;break;} at+=h.t+2e-3f; p=add(e,mul(d,at));}}
      float a=u0+(j+.5f)*.7548776662466927f; a-=floorf(a); float b=v0+(j+.5f)*.5698402909980532f; b-=floorf(b); int lo=0,hi=nl-1; while(lo<hi){int m=(lo+hi)/2; if(cdf[m]<a)lo=m+1; else hi=m;} float pl=cdf[lo]-(lo?cdf[lo-1]:0); if(pl<=0)continue;
      v3 q=V(lp[3*lo],lp[3*lo+1],lp[3*lo+2]),w=sub(q,e); float tc=dot(w,d); v3 pc=sub(add(e,mul(d,tc)),q); float D=sqrtf(dot(pc,pc))+1e-3f,ta=atanf((0-tc)/D),tb=atanf((far-tc)/D),t=D*tanf(ta+(tb-ta)*b); v3 x=add(e,mul(d,tc+t)),r=sub(x,q); float r2=dot(r,r),len=sqrtf(r2); v3 k=mul(r,1/len); float cs=k.z*way[lo]; if(cs<=0)continue;
      float pt=D/((tb-ta)*(D*D+t*t)); if((hand&1)&&!clearTo(add(q,mul(k,.02f)),k,len-.02f,&s))continue; float f=cs/r2/(pt*pl)/spp,mu=-dot(k,d),rr=dot(x,x);
      for(int v=0;v<nv;v++){ float G=g[v],ph=(1-G*G)/(12.5663706f*powf(1+G*G-2*G*mu,1.5f)),den=ball[v]>0?expf(-rr/(ball[v]*ball[v])):1; for(int c=0;c<3;c++)o[3*v+c]+=f*ph*den*rgb[3*lo+c]; } } } }
