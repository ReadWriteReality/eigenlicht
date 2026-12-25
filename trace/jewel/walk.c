// walk.c: light inside the pearl. Random walks from every vertex until they come out again.
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
static const float*G; static int R; static float lo[3],iv[3];
static inline float f_(const float*p){float x=(p[0]-lo[0])*iv[0],y=(p[1]-lo[1])*iv[1],z=(p[2]-lo[2])*iv[2]; if(x<0||y<0||z<0||x>=R-1||y>=R-1||z>=R-1)return 1; int i=x,j=y,k=z; float a=x-i,b=y-j,c=z-k; const float*q=G+(i*R+j)*(long)R+k; long s=(long)R*R,t=R;
  return ((q[0]*(1-a)+q[s]*a)*(1-b)+(q[t]*(1-a)+q[s+t]*a)*b)*(1-c)+((q[1]*(1-a)+q[s+1]*a)*(1-b)+(q[t+1]*(1-a)+q[s+t+1]*a)*b)*c;}
static inline uint32_t pcg(uint64_t*s){uint64_t x=*s;*s=x*6364136223846793005ULL+1442695040888963407ULL; uint32_t a=((x>>18)^x)>>27; int r=x>>59; return (a>>r)|(a<<((-r)&31));}
static inline float rnd(uint64_t*s){return (pcg(s)>>8)*(1.f/16777216.f);}
static inline float fres(float c,float eta){float s2=eta*eta*(1-c*c); if(s2>=1)return 1; float ct=sqrtf(1-s2),a=(eta*c-ct)/(eta*c+ct),b=(eta*ct-c)/(eta*ct+c); return .5f*(a*a+b*b);}
void walk(const float*P,const float*N,int n,const float*grid,int res,const float*lo_,const float*iv_,const int32_t*tab,int T,const float*PC,const float*PS,float SS,const float*SA,float ETA,int M,float*K,float*steps){
  G=grid;R=res; memcpy(lo,lo_,12); memcpy(iv,iv_,12);
  #pragma omp parallel for schedule(dynamic,16)
  for(int v=0;v<n;v++){uint64_t s=0x9E3779B97F4A7C15ULL*(v+1); pcg(&s); long st=0; const float*nn=N+3*v; float t1[3],t2[3]; {float t[3]={fabsf(nn[2])<.9f?0.f:1.f,0,fabsf(nn[2])<.9f?1.f:0.f}; t1[0]=t[1]*nn[2]-t[2]*nn[1];t1[1]=t[2]*nn[0]-t[0]*nn[2];t1[2]=t[0]*nn[1]-t[1]*nn[0]; float l=1/sqrtf(t1[0]*t1[0]+t1[1]*t1[1]+t1[2]*t1[2]); for(int i=0;i<3;i++)t1[i]*=l; t2[0]=nn[1]*t1[2]-nn[2]*t1[1];t2[1]=nn[2]*t1[0]-nn[0]*t1[2];t2[2]=nn[0]*t1[1]-nn[1]*t1[0];}
    float*k0=K+(size_t)v*n,*k1=k0+(size_t)n*n,*k2=k1+(size_t)n*n;
    for(int m=0;m<M;m++){float a=rnd(&s),ph=6.2831853f*rnd(&s),si=sqrtf(a)/ETA,ci=sqrtf(1-si*si),w0=1-fres(ci,ETA),co=cosf(ph)*si,sn=sinf(ph)*si,d[3],p[3],L=0; for(int i=0;i<3;i++){d[i]=-nn[i]*ci+t1[i]*co+t2[i]*sn;p[i]=P[3*v+i]-nn[i]*.012f;}
      for(int k=0;k<2000;k++){st++; float l=-logf(1-rnd(&s))/SS,q[3]={p[0]+d[0]*l,p[1]+d[1]*l,p[2]+d[2]*l};
        if(f_(q)<0){memcpy(p,q,12);L+=l; float z=2*rnd(&s)-1,f=6.2831853f*rnd(&s),r=sqrtf(1-z*z); d[0]=r*cosf(f);d[1]=r*sinf(f);d[2]=z; continue;}
        float a0=0,b0=l; for(int i=0;i<12;i++){float h=.5f*(a0+b0),x[3]={p[0]+d[0]*h,p[1]+d[1]*h,p[2]+d[2]*h}; if(f_(x)<0)a0=h; else b0=h;}
        for(int i=0;i<3;i++)p[i]+=d[i]*a0; L+=a0; float g[3],gl=0; for(int i=0;i<3;i++){float x[3]={p[0],p[1],p[2]},y[3]={p[0],p[1],p[2]}; x[i]+=.12f;y[i]-=.12f; g[i]=f_(x)-f_(y); gl+=g[i]*g[i];} gl=1/sqrtf(gl+1e-18f); for(int i=0;i<3;i++)g[i]*=gl;
        float c=d[0]*g[0]+d[1]*g[1]+d[2]*g[2]; if(c<=0){for(int i=0;i<3;i++)d[i]=-g[i]; continue;}
        if(rnd(&s)<fres(c,ETA)){for(int i=0;i<3;i++){d[i]-=2*c*g[i];p[i]-=g[i]*.004f;} continue;}
        float e[3]; for(int i=0;i<3;i++)e[i]=(p[i]-PC[i])/PS[i]; float l1=1/(fabsf(e[0])+fabsf(e[1])+fabsf(e[2])),x=e[0]*l1,y=e[1]*l1; if(e[2]<0){float x_=(1-fabsf(y))*(x>=0?1:-1),y_=(1-fabsf(x))*(y>=0?1:-1); x=x_;y=y_;}
        int i=(x*.5f+.5f)*T,j=(y*.5f+.5f)*T; i=i<0?0:i>=T?T-1:i; j=j<0?0:j>=T?T-1:j; int o=tab[i*T+j]; k0[o]+=w0*expf(-SA[0]*L);k1[o]+=w0*expf(-SA[1]*L);k2[o]+=w0*expf(-SA[2]*L); break;}}
    steps[v]=(float)st/M; float iM=1.f/M; for(int i=0;i<n;i++){k0[i]*=iM;k1[i]*=iM;k2[i]*=iM;}}}
