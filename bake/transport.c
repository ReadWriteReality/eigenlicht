// transport.c: the light-transport matrix of the scene, by path tracing.
// Row    = one side of one vertex. Column = one tent function of the screen's light (12 x 15 grid on the pane) x 6 channels.
// Entry  = mean radiance arriving on that side when that tent shines with radiance 1 (E/pi): r,g,b after up to 4 bounces, then the first moment
//          (x,y,z) of the direct light, for relief shading. Lace is stochastic: a ray meets thread with the probability of the coverage map.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC transport.c -o transport.so -lm
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
typedef struct { float x,y,z; } v3;
static inline v3 V(float x,float y,float z){v3 a={x,y,z};return a;}
static inline v3 add(v3 a,v3 b){return V(a.x+b.x,a.y+b.y,a.z+b.z);} static inline v3 sub(v3 a,v3 b){return V(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline v3 mul(v3 a,float s){return V(a.x*s,a.y*s,a.z*s);} static inline float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline v3 cross(v3 a,v3 b){return V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);} static inline v3 nrm(v3 a){return mul(a,1.f/sqrtf(dot(a,a)+1e-20f));}
typedef struct { float lo[3]; int32_t left; float hi[3]; int32_t n; } Node;          // n>0: leaf, left = first tri
typedef struct { float v0[3],e1[3],e2[3]; int32_t id; float pad[2]; } Tri;
static Node*nodes; static Tri*tris; static int nnode, ntri;
static float*uvs; static uint8_t*matid; static v3*fn;
static const uint8_t*tex[4]; static int tw[4],th[4];
static const float ALB[9][3]={{.80f,.50f,.38f},{.86f,.60f,.54f},{.93f,.90f,.86f},{.93f,.90f,.86f},{.93f,.90f,.86f},{.93f,.90f,.86f},{.93f,.90f,.86f},{.60f,.42f,.18f},{.86f,.81f,.75f}};
static inline int texOf(int m){return m==2?0:(m==3||m==4)?1:m==5?2:m==6?3:-1;}
static float cx_(const Tri*t,int a){return t->v0[a]+(t->e1[a]+t->e2[a])/3.f;}
static void bounds(int s,int e,float*lo,float*hi){for(int a=0;a<3;a++){lo[a]=1e9f;hi[a]=-1e9f;} for(int i=s;i<e;i++)for(int a=0;a<3;a++){float p=tris[i].v0[a],q=p+tris[i].e1[a],r=p+tris[i].e2[a];
  lo[a]=fminf(lo[a],fminf(p,fminf(q,r)));hi[a]=fmaxf(hi[a],fmaxf(p,fmaxf(q,r)));}}
static float area(const float*lo,const float*hi){float x=hi[0]-lo[0],y=hi[1]-lo[1],z=hi[2]-lo[2];return x<0?0:x*y+y*z+z*x;}
static void buildn(int ni,int s,int e){Node*n=&nodes[ni]; bounds(s,e,n->lo,n->hi); int c=e-s; if(c<=3){n->left=s;n->n=c;return;}
  float clo[3]={1e9f,1e9f,1e9f},chi[3]={-1e9f,-1e9f,-1e9f}; for(int i=s;i<e;i++)for(int a=0;a<3;a++){float q=cx_(&tris[i],a);clo[a]=fminf(clo[a],q);chi[a]=fmaxf(chi[a],q);}
  enum{B=16}; float best=1e30f;int ba=-1,bb=0;
  for(int a=0;a<3;a++){float w=chi[a]-clo[a]; if(w<1e-7f)continue; float bl[B][3],bh[B][3];int cn[B]={0}; for(int b=0;b<B;b++)for(int k=0;k<3;k++){bl[b][k]=1e9f;bh[b][k]=-1e9f;}
    for(int i=s;i<e;i++){int b=(int)((cx_(&tris[i],a)-clo[a])/w*B); if(b>=B)b=B-1; cn[b]++; for(int k=0;k<3;k++){float p=tris[i].v0[k],q=p+tris[i].e1[k],r=p+tris[i].e2[k]; bl[b][k]=fminf(bl[b][k],fminf(p,fminf(q,r)));bh[b][k]=fmaxf(bh[b][k],fmaxf(p,fmaxf(q,r)));}}
    float la[B],ra[B];int lc[B],rc[B]; float lo[3]={1e9f,1e9f,1e9f},hi[3]={-1e9f,-1e9f,-1e9f};int c0=0; for(int b=0;b<B;b++){for(int k=0;k<3;k++){lo[k]=fminf(lo[k],bl[b][k]);hi[k]=fmaxf(hi[k],bh[b][k]);} c0+=cn[b];la[b]=area(lo,hi);lc[b]=c0;}
    float l2[3]={1e9f,1e9f,1e9f},h2[3]={-1e9f,-1e9f,-1e9f};c0=0; for(int b=B-1;b>=0;b--){for(int k=0;k<3;k++){l2[k]=fminf(l2[k],bl[b][k]);h2[k]=fmaxf(h2[k],bh[b][k]);} c0+=cn[b];ra[b]=area(l2,h2);rc[b]=c0;}
    for(int b=0;b<B-1;b++){if(!lc[b]||!rc[b+1])continue; float k=la[b]*lc[b]+ra[b+1]*rc[b+1]; if(k<best){best=k;ba=a;bb=b;}}}
  int m; if(ba<0)m=(s+e)/2; else{float w=chi[ba]-clo[ba]; int i=s,j=e-1; while(i<=j){int b=(int)((cx_(&tris[i],ba)-clo[ba])/w*B); if(b>=B)b=B-1; if(b<=bb)i++; else{Tri t=tris[i];tris[i]=tris[j];tris[j]=t;j--;}} m=i; if(m==s||m==e)m=(s+e)/2;}
  int l=nnode; nnode+=2; n->left=l;n->n=0; buildn(l,s,m); buildn(l+1,m,e);}
typedef struct{float t,u,v;int id;}Hit;
static inline float boxd(const Node*n,v3 o,v3 id,float tm){float x0=(n->lo[0]-o.x)*id.x,x1=(n->hi[0]-o.x)*id.x,y0=(n->lo[1]-o.y)*id.y,y1=(n->hi[1]-o.y)*id.y,z0=(n->lo[2]-o.z)*id.z,z1=(n->hi[2]-o.z)*id.z;
  float a=fmaxf(fmaxf(fminf(x0,x1),fminf(y0,y1)),fmaxf(fminf(z0,z1),0.f)),b=fminf(fminf(fmaxf(x0,x1),fmaxf(y0,y1)),fminf(fmaxf(z0,z1),tm)); return a<=b?a:1e30f;}
static int trace(v3 o,v3 d,Hit*h){v3 id=V(1.f/(fabsf(d.x)>1e-9f?d.x:1e-9f),1.f/(fabsf(d.y)>1e-9f?d.y:1e-9f),1.f/(fabsf(d.z)>1e-9f?d.z:1e-9f)); int st[64],sp=0,ni=0; h->id=-1; if(boxd(&nodes[0],o,id,h->t)>1e29f)return 0;
  for(;;){const Node*n=&nodes[ni]; if(n->n){for(int i=n->left;i<n->left+n->n;i++){const Tri*t=&tris[i]; v3 e1=V(t->e1[0],t->e1[1],t->e1[2]),e2=V(t->e2[0],t->e2[1],t->e2[2]),p=cross(d,e2); float det=dot(e1,p); if(fabsf(det)<1e-12f)continue; float iv=1.f/det; v3 s=V(o.x-t->v0[0],o.y-t->v0[1],o.z-t->v0[2]);
        float u=dot(s,p)*iv; if(u<0||u>1)continue; v3 q=cross(s,e1); float v=dot(d,q)*iv; if(v<0||u+v>1)continue; float tt=dot(e2,q)*iv; if(tt>1e-4f&&tt<h->t){h->t=tt;h->u=u;h->v=v;h->id=t->id;}} }
    else{int a=n->left,b=a+1; float da=boxd(&nodes[a],o,id,h->t),db=boxd(&nodes[b],o,id,h->t); if(da>db){float q=da;da=db;db=q;int z=a;a=b;b=z;} if(da<1e29f){if(db<1e29f)st[sp++]=b; ni=a; continue;}}
    if(!sp)break; ni=st[--sp];}
  return h->id>=0;}
static inline uint32_t pcg(uint32_t*s){uint32_t x=*s;*s=x*747796405u+2891336453u; uint32_t w=((x>>((x>>28)+4))^x)*277803737u; return (w>>22)^w;}
static inline float rnd(uint32_t*s){return (pcg(s)>>8)*(1.f/16777216.f);}
static inline v3 cosdir(v3 n,float a,float b){float r=sqrtf(a),p=6.2831853f*b,x=r*cosf(p),y=r*sinf(p),z=sqrtf(fmaxf(0,1-a)); float s=n.z>=0?1.f:-1.f,q=-1.f/(s+n.z),c=n.x*n.y*q; v3 t=V(1+s*n.x*n.x*q,s*c,-s*n.x),u=V(c,s+n.y*n.y*q,-n.y); return add(add(mul(t,x),mul(u,y)),mul(n,z));}
void scene(const float*P,const int32_t*F,const float*UV,const uint8_t*M,int nt,const uint8_t*t0,const uint8_t*t1,const uint8_t*t2,const uint8_t*t3,const int32_t*dim){
  free(nodes);free(tris);free(fn); ntri=nt; uvs=(float*)UV; matid=(uint8_t*)M; tex[0]=t0;tex[1]=t1;tex[2]=t2;tex[3]=t3; for(int i=0;i<4;i++){tw[i]=dim[2*i];th[i]=dim[2*i+1];}
  tris=aligned_alloc(64,((size_t)nt*sizeof(Tri)+63)/64*64); fn=malloc(nt*sizeof(v3)); nodes=aligned_alloc(64,((size_t)nt*2*sizeof(Node)+63)/64*64);
  for(int i=0;i<nt;i++){for(int a=0;a<3;a++){float p=P[3*F[3*i]+a];tris[i].v0[a]=p;tris[i].e1[a]=P[3*F[3*i+1]+a]-p;tris[i].e2[a]=P[3*F[3*i+2]+a]-p;} tris[i].id=i; fn[i]=nrm(cross(V(tris[i].e1[0],tris[i].e1[1],tris[i].e1[2]),V(tris[i].e2[0],tris[i].e2[1],tris[i].e2[2])));}
  nnode=1; buildn(0,0,nt);}
static inline float cover(int id,float u,float v){int m=matid[id],t=texOf(m); if(t<0)return 1; const float*q=&uvs[6*id]; float w=1-u-v,x=q[0]*w+q[2]*u+q[4]*v,y=q[1]*w+q[3]*u+q[5]*v; int X=(int)floorf(x*tw[t]),Y=(int)floorf(y*th[t]); X%=tw[t]; if(X<0)X+=tw[t]; if(Y<0)Y=0; if(Y>=th[t])Y=th[t]-1; return tex[t][Y*tw[t]+X]/255.f;}
// gather for rows [0,nr): positions, normals; out nr x (GX*GY) x 6
void gather(const float*RP,const float*RN,int nr,int spp,int GX,int GY,float hw,float hh,float z0,float*out,int maxb,uint32_t seed){
  #pragma omp parallel for schedule(dynamic,64)
  for(int r=0;r<nr;r++){float*o=out+(size_t)r*GX*GY*6; memset(o,0,sizeof(float)*GX*GY*6); v3 p0=V(RP[3*r],RP[3*r+1],RP[3*r+2]),n0=nrm(V(RN[3*r],RN[3*r+1],RN[3*r+2])); uint32_t s=seed^(uint32_t)r*2654435761u; pcg(&s); float ra=rnd(&s),rb=rnd(&s);
    for(int i=0;i<spp;i++){float a=ra+(i+.5f)*0.7548776662466927f,b=rb+(i+.5f)*0.5698402909980532f; a-=floorf(a);b-=floorf(b);
      v3 d=cosdir(n0,a,b),p=add(p0,mul(n0,.03f)); float w[3]={1,1,1}; int bounce=0;
      for(int seg=0;seg<14;seg++){Hit h; h.t=1e9f; int hit=trace(p,d,&h);
        if(!hit){ if(d.z>1e-4f){float t=(z0-p.z)/d.z; float x=(p.x+d.x*t+hw)/(2*hw)*GX-.5f,y=(hh-(p.y+d.y*t))/(2*hh)*GY-.5f; if(t>0&&x>-.5f&&x<GX-.5f&&y>-.5f&&y<GY-.5f){int X=(int)floorf(x),Y=(int)floorf(y); float fx=x-X,fy=y-Y; float lw=bounce?0:1;
              for(int k=0;k<4;k++){int xx=X+(k&1),yy=Y+(k>>1); float q=((k&1)?fx:1-fx)*((k>>1)?fy:1-fy); xx=xx<0?0:xx>=GX?GX-1:xx; yy=yy<0?0:yy>=GY?GY-1:yy; float*c=o+((size_t)yy*GX+xx)*6; c[0]+=q*w[0];c[1]+=q*w[1];c[2]+=q*w[2];c[3]+=q*d.x*lw;c[4]+=q*d.y*lw;c[5]+=q*d.z*lw;}}} break;}
        v3 q=add(p,mul(d,h.t)); int m=matid[h.id]; float cv=cover(h.id,h.u,h.v); if(cv<1&&rnd(&s)>=cv){p=add(q,mul(d,2e-3f));continue;}
        if(++bounce>maxb)break; v3 n=fn[h.id]; if(dot(n,d)>0)n=mul(n,-1); if(texOf(m)>=0&&rnd(&s)<.35f)n=mul(n,-1); for(int k=0;k<3;k++)w[k]*=ALB[m][k];
        p=add(q,mul(n,3e-3f)); d=cosdir(n,rnd(&s),rnd(&s));}}
    float iv=1.f/spp; for(int k=0;k<GX*GY*6;k++)o[k]*=iv;}}
// surface diffusion under the skin: T <- K_c T for channel c, over a neighbour list in CSR form
void diffuse(const int64_t*ptr,const int32_t*idx,const float*wt,int nv,int cols,const float*in,float*out){
  #pragma omp parallel for schedule(dynamic,64)
  for(int i=0;i<nv;i++){float*o=out+(size_t)i*cols; memset(o,0,sizeof(float)*cols); for(int64_t e=ptr[i];e<ptr[i+1];e++){const float*q=in+(size_t)idx[e]*cols; float w=wt[e]; for(int c=0;c<cols;c++)o[c]+=w*q[c];}}}
