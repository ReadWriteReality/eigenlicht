"""sound_threads.py: the threads beat. Every string you hear is a thread of the glove that the picture shows: the same file (data/thread.json), the same lamp, the same path, the same frame.
A thread sounds as loud as the light that falls on it: it swells as the lamp comes and fades as it goes; it is never struck. What is far outside the frame is not heard: so there are six strings when one cell fills the screen, and hundreds when the net does.
The net's walls run in three directions: three notes, A D E (only fifths: the thread knows nothing of skin). A wall a little longer than its neighbour is a little lower: that is the chorus. Yarns and outlines are longer strings, so they are lower ones.
Used by tools/sound_render.py; run alone it draws a map."""
import numpy as np, json, gzip, base64, os, sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load():
    J=json.load(open(ROOT+'/data/thread.json')); HW,HH=J['pane']; un=lambda s: np.frombuffer(gzip.decompress(base64.b64decode(s)),np.uint8)
    u16=lambda b,o,n: b[o:o+n].astype(np.int64)|(b[o+n:o+2*n].astype(np.int64)<<8); run=lambda a: np.cumsum(a)&65535; X=lambda q: (q/65535*2-1)*HW; Y=lambda q: (q/65535*2-1)*HH
    nv,nw=J['net']['verts'],J['net']['walls']; b=un(J['net']['gz']); x,y=X(run(u16(b,0,nv))),Y(run(u16(b,2*nv,nv))); a=run(u16(b,4*nv,nw)); c=(a+u16(b,4*nv+2*nw,nw))&65535; net=np.stack([x[a],y[a],x[c],y[c]],1)
    ns,npn=J['yarn']['strands'],J['yarn']['points']; b=un(J['yarn']['gz']); kind=b[:ns]; n=b[ns:2*ns].astype(int); o=2*ns; sx,sy=run(u16(b,o,ns)),run(u16(b,o+2*ns,ns)); o+=4*ns; nd=npn-ns; dx,dy,dr=b[o:o+nd].astype(np.int8),b[o+nd:o+2*nd].astype(np.int8),b[o+2*nd:o+2*nd+npn].astype(np.int8)
    w8=lambda a: ((a+128)&255)-128
    def steps(d,off):                                                                               # second differences -> steps. The packer of 25 Dec stores them with 128 added; if that is ever mended, the smoother reading wins
        k=np.repeat(np.r_[0,np.cumsum(n-1)[:-1]],n-1); c=np.cumsum(d.astype(np.int64)-off); base=np.r_[0,c][k]; return w8(c-base)
    n1=n[:4000]; lim=int((n1-1).sum()); keep=n; n=n1; tv=[np.abs(np.diff(steps(dx[:lim],o_))).mean() for o_ in (0,-128)]; n=keep; off=(0,-128)[int(np.argmin(tv))]; VX,VY=steps(dx,off),steps(dy,off)
    L=[]; j=0; i=0
    for s in range(ns):
        m=n[s]; vx,vy=VX[j:j+m-1],VY[j:j+m-1]; j+=m-1; r=np.cumsum(dr[i:i+m].astype(int))/1000; i+=m; L.append((int(kind[s]),np.stack([X(sx[s]+np.r_[0,np.cumsum(vx)]),Y(sy[s]+np.r_[0,np.cumsum(vy)])],1),r))
    return net,L,(HW,HH)
from numba import njit
@njit(cache=True,fastmath=True)
def crossings(px,py,qx,qy,Sg):                                                                       # how many threads stand between the lamp (p) and a place in the glass (q), at every instant
    n=len(px); o=np.zeros(n)
    for i in range(n):
        rx,ry=qx[i]-px[i],qy[i]-py[i]; c=0.
        for k in range(len(Sg)):
            sx,sy=Sg[k,2]-Sg[k,0],Sg[k,3]-Sg[k,1]; den=rx*sy-ry*sx
            if abs(den)<1e-9: continue
            wx,wy=Sg[k,0]-px[i],Sg[k,1]-py[i]; u=(wx*sy-wy*sx)/den; v=(wx*ry-wy*rx)/den
            if 0.<u<1. and 0.<=v<1.: c+=1.
        o[i]=c
    return o
@njit(cache=True)
def ringing(a,k):                                                                                   # the string goes on for a while after the light has gone: rises with the light, falls at its own pace
    o=np.empty_like(a); y=0.
    for i in range(len(a)): y=max(a[i],y*k); o[i]=y
    return o
def path(G):
    """where the lamp is (mm on the pane). From the film if the film moves it, else a slow line of my own through the same net"""
    t=G['tc']; x,y=G['fl']('key',0),G['fl']('key',1); m=(t>15)&(t<29)
    if np.ptp(x[m])+np.ptp(y[m])<.5: q=G['S'](13.5,31,t); x=x+11*q; y=y-3.2*q+1.1*np.sin(q*6.3); return x,y,False
    return x,y,True
def pieces(net,L,cx,cy,reach):
    """every thread near the path as short straight strings: x0 y0 x1 y1 kind"""
    from scipy.spatial import cKDTree
    T=cKDTree(np.stack([cx,cy],1)); o=[]; c=(net[:,:2]+net[:,2:])/2; d,_=T.query(c); o.append(np.c_[net[d<reach],np.zeros((d<reach).sum())])
    for k,P,r in L:
        if k==5: continue
        if T.query(P.mean(0))[0]>reach+4: continue
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; n=max(1,int(round(s[-1]/.8))); u=np.linspace(0,s[-1],n+1); Q=np.c_[np.interp(u,s,P[:,0]),np.interp(u,s,P[:,1])]; m=(Q[1:]+Q[:-1])/2; ok=T.query(m)[0]<reach; o.append(np.c_[Q[:-1],Q[1:],np.full(n,k)][ok])
    return np.concatenate(o)
T_IN,T_OUT=9.0,37.0
def cover(G):
    """a thread that passes over the three lamps darkens red, then green, then blue: 3 x time (control rate), 1 = free"""
    tc=G['tc']; x,y,_=path(G); net,L,_=load(); on=(tc>T_IN)&(tc<41); W=pieces(net,L,x[on][::40],y[on][::40],.6); st=slice(int(T_IN*G['CR']),int(41*G['CR']),8); o=np.ones((3,len(tc))); t=tc[st]
    for s in range(3):
        X,Y=x[st]+(s-1)*.11,y[st]; m=np.full(len(t),9.)
        for w in W: ux,uy=w[2]-w[0],w[3]-w[1]; q=np.clip(((X-w[0])*ux+(Y-w[1])*uy)/(ux*ux+uy*uy+1e-12),0,1); m=np.minimum(m,np.hypot(w[0]+q*ux-X,w[1]+q*uy-Y))
        o[s]=1-np.interp(tc,t,.72*np.exp(-(m/.06)**2),left=0,right=0)*G['S'](10,13,tc)*(1-G['S'](30,34,tc))
    return o
def near_strings(net,L,cx,cy,reach):
    """whole threads, each one string: (points n x 2, kind, length mm)"""
    from scipy.spatial import cKDTree
    T=cKDTree(np.stack([cx,cy],1)); o=[]; c=(net[:,:2]+net[:,2:])/2; d,_=T.query(c)
    for w in net[d<reach]: Q=w.reshape(2,2); o.append((Q,0,np.linalg.norm(Q[1]-Q[0])))
    for k,P,r in L:
        if k==5 or T.query(P[::2])[0].min()>reach: continue
        o.append((P,k,np.linalg.norm(np.diff(P,axis=0),axis=1).sum()))
    return o
LADDER=np.array([4.5,6,6.75,9,12,13.5,18,36,48,54,72,96,108])                                       # A D E and their octaves. The octave of the lamps themselves is left free
def note(P,k,l):
    """which string this thread is (in units of 440/36 Hz)"""
    if k: return float(LADDER[np.argmin(np.abs(np.log(LADDER/(36*1.3/max(l,.35)))))])                # a yarn: twice as long, an octave lower. 1.3 mm = A 440
    a=(np.degrees(np.arctan2(P[-1][1]-P[0][1],P[-1][0]-P[0][0]))-11)%180; return (36.,54.,48.)[int(np.argmin([min(abs(a-q),180-abs(a-q)) for q in (30,150,90)]))]      # a wall of the net: one of three directions (the glove lies 11 degrees askew)
def render(G):
    out=G['zeros'](); tc,NC,CR,F0,S,pan,partial,glide,rng=(G[k] for k in ('tc','NC','CR','F0','S','pan','partial','glide','rng')); x,y,own=path(G); half=G['half']; net,L,_=load(); on=(tc>T_IN)&(tc<T_OUT); W=near_strings(net,L,x[on][::40],y[on][::40],4.6)
    i0,i1=int(T_IN*CR),int(T_OUT*CR); st=slice(i0,i1,8); t=tc[st]; X,Y,H=x[st],y[st],half[st]; fx=G['fl']('win',0)[st]; d0=np.clip(.55*H,.26,2.6); dt=8/CR; A=np.zeros((len(W),len(t)),np.float32); PX=np.zeros_like(A); hit=[]
    for i,(Q,k,l) in enumerate(W):                                                                  # light on each string through time: from its nearest point, more if the light meets it squarely
        best=np.full(len(t),1e9); face=np.zeros(len(t)); bx=np.zeros(len(t)); Q=Q if len(Q)<9 else Q[np.r_[0:len(Q)-1:3,len(Q)-1]]
        for (ax,ay),(ex,ey) in zip(Q[:-1],Q[1:]):
            ux,uy=ex-ax,ey-ay; n=np.hypot(ux,uy)+1e-9; q=np.clip(((X-ax)*ux+(Y-ay)*uy)/n**2,0,1); dx,dy=ax+q*ux-X,ay+q*uy-Y; d2=dx*dx+dy*dy; m=d2<best; best[m]=d2[m]; face[m]=(np.abs(dx*uy-dy*ux)/(n*np.sqrt(d2)+1e-3))[m]; bx[m]=(ax+q*ux)[m]
        lit=(d0**2/(best+d0**2))**1.6+.85*(.20**2/(best+.20**2))**1.35                               # all that the frame holds, and once more the one that the lamp is just passing
        A[i]=ringing(lit*(.35+.65*face)*{0:1.,1:.5,2:.55,3:.9,4:1.}[k],np.exp(-dt/(1.2 if k<3 else 2.2))); PX[i]=np.clip((bx-fx)/(H*.8),-1.2,1.2); hit.append(best.min())
    hit=np.array(hit); P=(A**2).sum(0); many=np.interp(t,[9,13,17,22,26,30,34],[.34,.46,.62,.95,1.3,1.6,1.6]); A*=(many/np.sqrt(P+.12))[None]; g=np.where((tc>T_IN)&(tc<T_OUT),S(9.4,14.5,tc)*(1-S(30.5,36.8,tc)),0); r=rng(4000); used=[]; med=np.median([l for _,k,l in W if k==0])
    for i,(Q,k,l) in enumerate(W):
        if (A[i]*np.interp(t,tc,g)).max()<.012: continue
        n=note(Q,k,l); f=n*F0*((med/l)**.055 if k==0 else 1+.002*r.uniform(-1,1)); used.append(n); e=np.interp(tc,t,A[i],left=0,right=0)*g*.040*(36/n)**(.35 if n>=36 else .22)*(1. if n>=36 else .62); px=np.interp(tc,t,PX[i])*.85; gl,gr=pan(px); ph=r.uniform(0,6.283); on_=np.where(e>1.5e-5)[0]
        if len(on_)==0: continue
        for h,b in ((1,1.),(2,.30),(3,.15),(4,.07),(5,.04)) if n<36 else ((1,1.),(2,.15),(3,.045)):
            if f*h>6500: break
            z=e*(e/e.max())**(.25*(h-1))*b/(1+(f*h/2600)**2); partial(out,(z*gl).astype(np.complex64),(z*gr).astype(np.complex64),f*h*(1+3e-5*h*h),ph*h,int(on_[0]),int(on_[-1])+1)
    # light goes wherever nothing stops it: the partials of the three lamps, each on its way through the threads in its own direction. They part and close with the lamps
    Sg=np.concatenate([np.c_[Q[:-1],Q[1:]] for Q,_,_ in W]).astype(np.float64); X=X.astype(float); Y=Y.astype(float); kinds=np.bincount([k for _,k,_ in W],minlength=5); sub=.11; R=np.minimum(.8*H,2.4); space=G['lamp_space'](); j=0
    for h,lv in ((2,1.),(3,.7),(4,.42),(6,.24)):
        for s_ in (-1,0,1):
            th=2*np.pi*(j*.381966); j+=1; c=crossings(X+s_*sub,Y,X+R*np.cos(th),Y+R*np.sin(th),Sg); v=.55**c; ref=np.convolve(np.pad(v,150,'edge'),np.ones(301)/301,'valid')+1e-6; v=np.minimum(v/ref,1.8); kn=np.hanning(9); v=np.convolve(np.pad(v,4,'edge'),kn/kn.sum(),'valid')        # 80 ms: the lamp is not a point
            e=np.interp(tc,t,v,left=0,right=0)*g*lv*.0036; gl,gr=pan(np.cos(th)*.9); glide(out,27*F0+s_*space,e*gl,e*gr,r.uniform(0,6.283),i0,i1,float(h))
    print('   threads near the lamp',len(W),'by kind',kinds.tolist(),'that sound',len(used),'crossed closer than 0.1 mm',int((hit<.01).sum()),'notes',dict(zip(*[q.tolist() for q in np.unique(used,return_counts=True)])),"the film's own path" if own else 'my own path (film.js gives none yet)',flush=True); print('   strings heard at once (within 12 dB of the loudest):',{int(q):int((A[:,int((q-T_IN)/dt)]>A[:,int((q-T_IN)/dt)].max()*.25).sum()) for q in (12,14,17,20,24,28)},flush=True)
    return out
if __name__=='__main__':
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    net,L,_=load(); print('net walls',len(net),'strands',len(L),'kinds',np.bincount([k for k,_,_ in L]))
    fig,ax=plt.subplots(1,2,figsize=(20,10),facecolor='k'); C={1:'#8fa8ff',2:'#ff9d6b',3:'#8fe3a0',4:'#ffffff',5:'#666666',0:'#c9b48a'}
    for q,(cx,cy,h) in zip(ax,((0,0,122),(-52,26,20))):
        m=(np.abs(net[:,0]-cx)<h)&(np.abs(net[:,1]-cy)<h)
        for s in net[m][:: 6 if h>60 else 1]: q.plot(s[[0,2]],s[[1,3]],color=C[0],lw=.3 if h>60 else .8)
        for k,P,r in L:
            if abs(P[:,0].mean()-cx)<h and abs(P[:,1].mean()-cy)<h and (h<60 or k in (3,4)): q.plot(P[:,0],P[:,1],color=C[k],lw=.4 if h>60 else 1.2)
        q.set_xlim(cx-h,cx+h); q.set_ylim(cy-h,cy+h); q.set_aspect('equal'); q.set_facecolor('k'); q.tick_params(colors='#999'); q.plot([-52],[26],'r+',ms=14)
    plt.tight_layout(); plt.savefig(ROOT+'/work/sound/look/threads_map.png',dpi=55)
