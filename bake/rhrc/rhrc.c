// Reciprocal HRC, float32, RGB emission + scalar opacity. Written from the math (Orion Reed's R-HRC; docs/algorithm.md of rhrc-ts, MIT).
// scene: N*N*4 (S rgb, alpha per pixel length); out: N*N*3 mean radiance.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#ifdef _OPENMP
#include <omp.h>
#endif
static const double C0=0.96043387,C1=1.3582586;
typedef struct{float F[3],B[3],T;} Ray;
typedef struct{float g[3],h[3];} Adj;
static inline float bendw(int L,int R,int b){int r=abs(R); if(r>L||((R-b)&1))return 0; b=abs(b); if(b==0)return 1; if(b==1)return .5f; return 0;}
static inline long cnt(int N,int L){return (long)(N/L)*(2*L+1)*(N+L);}
static inline int slot(int N,int L,int row){int m=N+L; return row<0?row+m:(row>=m?row-m:row);}
static inline long idx(int N,int L,int b,int R,int row){return ((long)b*(2*L+1)+R+L)*(N+L)+slot(N,L,row);}
static inline int touches(int N,int R,int row){int a=row,b=row+R; if(a>b){int t=a;a=b;b=t;} return a<=N-1&&b>=0;}
static void cones(int N,double**lv,int nl){ // lv[l] for L=2^l
  double*top=lv[nl]; for(int i=0;i<=2*N;i++)top[i]=0; int S=1<<20;
  for(int i=0;i<S;i++){double s=tan((i+.5)*M_PI/(2.*S)-M_PI/4),u=N*(s+1);int k=(int)floor(u);double w=M_PI/(2.*S)/(C0+(C1-C0)*fabs(s)); if(k<0)k=0; if(k>=2*N)k=2*N-1; top[k]+=w*(k+1-u);top[k+1]+=w*(u-k);}
  for(int l=nl;l>0;l--){int L=1<<l,h=L/2; for(int a=-h;a<=h;a++){double s=0; for(int b=-1;b<=1;b++){int R=2*a+b; if(abs(R)<=L)s+=bendw(L,R,b)*lv[l][R+L];} lv[l-1][a+h]=s;}}
}
void solve(const float*sc,int N,float*out){
  int nl=0; while((1<<nl)<N)nl++;
  double*cn[16]; for(int l=0;l<=nl;l++)cn[l]=malloc(sizeof(double)*(2*(1<<l)+1)); cones(N,cn,nl);
  double*flu=calloc((size_t)N*N*3,sizeof(double));
  for(int ori=0;ori<2;ori++){
    size_t NN=(size_t)N*N; float*hr[2],*ht[2],*hD[2],*hs[2];
    for(int k=0;k<2;k++){hr[k]=malloc(NN*12);ht[k]=malloc(NN*4);hD[k]=malloc(NN*4);hs[k]=malloc(NN*4); float l=(k?C1:C0)/2;
      #pragma omp parallel for
      for(int c=0;c<N;c++)for(int r=0;r<N;r++){size_t w=ori?(size_t)c*N+r:(size_t)r*N+c,j=(size_t)c*N+r; float a=sc[4*w+3],T,D,own,e;
        if(a>=1){T=0;D=0;own=0;e=1;} else {float s=a<=0?0:-logf(1-a); float x=s*l; T=expf(-x); D=x<1e-3f?l*(1-x/2):(1-T)/s; e=1-T; own=x<1e-2f?s*l*l/2*l/l:l-D; own=l-D;}
        for(int h=0;h<3;h++)hr[k][3*j+h]=sc[4*w+h]*e; ht[k][j]=T;hD[k][j]=D;hs[k][j]=own;}}
    Ray*lv[16]={0}; 
    #define RD(L,l,b,R,row,o) do{ if(!touches(N,R,row)){memset(&o,0,sizeof o);o.T=1;} else if(L==1){int k_=abs(R),q_=(row)+(R); int pi=(row)>=0&&(row)<N,qi=q_>=0&&q_<N; size_t pj=(size_t)(b)*N+(row),qj=(size_t)(b)*N+q_; float pT=pi?ht[k_][pj]:1,qT=qi?ht[k_][qj]:1; for(int h_=0;h_<3;h_++){float p_=pi?hr[k_][3*pj+h_]:0,r_=qi?hr[k_][3*qj+h_]:0; o.F[h_]=r_+qT*p_; o.B[h_]=p_+pT*r_;} o.T=pT*qT;} else o=lv[l][idx(N,L,b,R,row)]; }while(0)
    for(int l=1;l<nl;l++){int L=1<<l,H=L/2; lv[l]=malloc(cnt(N,L)*sizeof(Ray));
      #pragma omp parallel for collapse(2) schedule(dynamic,8)
      for(int b=0;b<N/L;b++)for(int R=-L;R<=L;R++){int lo=R>=0?-R:0,hi=R>=0?N-1:N-1-R; for(int row=lo;row<=hi;row++){Ray s;memset(&s,0,sizeof s);
        for(int bd=-1;bd<=1;bd++){float w=bendw(L,R,bd); if(w==0)continue; int a=(R-bd)/2; Ray x,y; RD(H,l-1,2*b,a,row,x); RD(H,l-1,2*b+1,R-a,row+a,y);
          for(int h=0;h<3;h++){s.F[h]+=w*(y.F[h]+y.T*x.F[h]);s.B[h]+=w*(x.B[h]+x.T*y.B[h]);} s.T+=w*x.T*y.T;}
        lv[l][idx(N,L,b,R,row)]=s;}}}
    Adj*pa=NULL; 
    for(int l=nl-1;l>=0;l--){int L=1<<l,P=2*L; Adj*ad=calloc(cnt(N,L),sizeof(Adj));
      #pragma omp parallel for collapse(2) schedule(dynamic,8)
      for(int b=0;b<N/L;b++)for(int a=-L;a<=L;a++){int lo=a>=0?-a:0,hi=a>=0?N-1:N-1-a; for(int row=lo;row<=hi;row++){Adj s;memset(&s,0,sizeof s);
        for(int bd=-1;bd<=1;bd++){int R=2*a+bd; float w=bendw(P,R,bd); if(w==0)continue; float cone=cn[l+1][R+P]; Ray q; const Adj*m=NULL;
          if(!(b&1)){RD(L,l,b+1,R-a,row+a,q); if(pa)m=&pa[idx(N,P,b>>1,R,row)]; for(int h=0;h<3;h++){s.g[h]+=w*(cone*q.B[h]+(m?q.T*m->g[h]:0)); if(m)s.h[h]+=w*m->h[h];}}
          else{int st=row-(R-a); RD(L,l,b-1,R-a,st,q); if(pa)m=&pa[idx(N,P,b>>1,R,st)]; for(int h=0;h<3;h++){if(m)s.g[h]+=w*m->g[h]; s.h[h]+=w*(cone*q.F[h]+(m?q.T*m->h[h]:0));}}}
        ad[idx(N,L,b,a,row)]=s;}}
      free(pa);pa=ad; if(l>0){free(lv[l]);lv[l]=NULL;}}
    #pragma omp parallel for
    for(int c=0;c<N;c++)for(int r=0;r<N;r++){size_t w=ori?(size_t)c*N+r:(size_t)r*N+c,j=(size_t)c*N+r; if(sc[4*w+3]>=1){for(int h=0;h<3;h++)flu[3*w+h]+=M_PI*sc[4*w+h];continue;}
      for(int a=-1;a<=1;a++){int k=abs(a); float cone=cn[0][a+1]; int nx=r+a,st=r-a; const Adj*m=&pa[idx(N,1,c,a,r)],*n=&pa[idx(N,1,c,a,st)]; int ni=nx>=0&&nx<N,si=st>=0&&st<N; size_t nj=(size_t)c*N+nx,sj=(size_t)c*N+st; float nT=ni?ht[k][nj]:1,sT=si?ht[k][sj]:1;
        for(int h=0;h<3;h++){float f1=cone*(ni?hr[k][3*nj+h]:0)+nT*m->g[h]+m->h[h],f2=n->g[h]+cone*(si?hr[k][3*sj+h]:0)+sT*n->h[h]; flu[3*w+h]+=(f1+f2)*hD[k][j]+4*cone*hs[k][j]*sc[4*w+h];}}}
    free(pa); for(int k=0;k<2;k++){free(hr[k]);free(ht[k]);free(hD[k]);free(hs[k]);}
  }
  for(size_t i=0;i<(size_t)N*N*3;i++)out[i]=flu[i]/(2*M_PI);
  free(flu); for(int l=0;l<=nl;l++)free(cn[l]);
}
