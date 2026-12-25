// sss.c: light that enters the skin at one place leaves at another. T <- K_c T with Burley's normalised diffusion profile, red travels furthest.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
void sss(const float*P,const float*N,const float*A,int nv,const float*d,const float*rad,const float*in,float*out,int tents){
  float lo[3]={1e9f,1e9f,1e9f},hi[3]={-1e9f,-1e9f,-1e9f}; for(int i=0;i<nv;i++)for(int k=0;k<3;k++){lo[k]=fminf(lo[k],P[3*i+k]);hi[k]=fmaxf(hi[k],P[3*i+k]);}
  const float cs=3.f; int g[3]; for(int k=0;k<3;k++)g[k]=(int)((hi[k]-lo[k])/cs)+1; size_t nc=(size_t)g[0]*g[1]*g[2]; int*st=calloc(nc+1,4),*id=malloc(nv*4),*ce=malloc(nv*4);
  for(int i=0;i<nv;i++){int c=0; for(int k=2;k>=0;k--){int q=(int)((P[3*i+k]-lo[k])/cs); c=c*g[k]+q;} ce[i]=c; st[c+1]++;} for(size_t c=0;c<nc;c++)st[c+1]+=st[c]; int*pos=malloc(nc*4); memcpy(pos,st,nc*4); for(int i=0;i<nv;i++)id[pos[ce[i]]++]=i;
  int C=tents*6;
  #pragma omp parallel for schedule(dynamic,64)
  for(int i=0;i<nv;i++){float*o=out+(size_t)i*C; const float*s=in+(size_t)i*C; memcpy(o,s,sizeof(float)*C); float acc[3][400]; float ws[3]={0,0,0}; memset(acc,0,sizeof acc); int q[3]; for(int k=0;k<3;k++)q[k]=(int)((P[3*i+k]-lo[k])/cs); int R=(int)ceilf(rad[0]/cs);
    for(int z=q[2]-R;z<=q[2]+R;z++)for(int y=q[1]-R;y<=q[1]+R;y++)for(int x=q[0]-R;x<=q[0]+R;x++){ if(x<0||y<0||z<0||x>=g[0]||y>=g[1]||z>=g[2])continue; size_t c=((size_t)z*g[1]+y)*g[0]+x;
      for(int e=st[c];e<st[c+1];e++){int j=id[e]; float dx=P[3*j]-P[3*i],dy=P[3*j+1]-P[3*i+1],dz=P[3*j+2]-P[3*i+2],r=sqrtf(dx*dx+dy*dy+dz*dz); if(r>rad[0])continue; float a=dx*N[3*i]+dy*N[3*i+1]+dz*N[3*i+2],b=-(dx*N[3*j]+dy*N[3*j+1]+dz*N[3*j+2]),lim=.35f*r+.5f; if(a>lim||b>lim)continue;
        float rr=fmaxf(r,.25f); const float*t=in+(size_t)j*C; for(int h=0;h<3;h++){if(r>rad[h])continue; float w=A[j]*(expf(-rr/d[h])+expf(-rr/(3*d[h])))/(8*3.14159265f*d[h]*rr); ws[h]+=w; float*ac=acc[h]; for(int k=0;k<tents;k++)ac[k]+=w*t[6*k+h];}}}
    for(int h=0;h<3;h++){float iv=1.f/fmaxf(ws[h],1e-9f); for(int k=0;k<tents;k++)o[6*k+h]=acc[h][k]*iv;}}
  free(st);free(id);free(ce);free(pos);}
