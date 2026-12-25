"""slab.py: the edge faces of the slab, exact: every crossing of the zigzag, no mips. Same model as pane_check.py (Cycles). numpy only."""
import numpy as np
hw,hh,z0,z1,N=95.31,119.14,75.,79.,1.52; SIG=np.array([.0080,.0038,.0050])
def load(d='/tmp/pane',tag=''):
    pic=np.frombuffer(open(f'{d}/pic{tag}.f16','rb').read(),np.float16).reshape(540,432,4).astype(np.float32)[...,:3]; lamp=np.frombuffer(open(f'{d}/lamp{tag}.f32','rb').read(),np.float32); return pic,lamp[720:723],lamp[724:727]
def orb(az,el,d,at=(0,0,20)):
    a,e=np.radians([az,el]); at=np.array(at,float); eye=at+d*np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); z=(eye-at)/np.linalg.norm(eye-at); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); return eye,x,np.cross(z,x),-z
def rays(cam,W,H,zoom=1,shift=(0,0),ss=1,fov=20):
    eye,x,y,f=cam; t=np.tan(np.radians(fov)/2); u=(np.arange(W*ss)+.5)/(W*ss)*2-1; v=1-(np.arange(H*ss)+.5)/(H*ss)*2; U,V=np.meshgrid(u/zoom+shift[0],v/zoom+shift[1]); d=f+U[...,None]*t*W/H*x+V[...,None]*t*y; return eye,d/np.linalg.norm(d,axis=-1,keepdims=True)
def fres(ci,ct): a=(ci-N*ct)/(ci+N*ct); b=(N*ci-ct)/(N*ci+ct); return .5*(a*a+b*b)
def mirror(q,h): m=np.mod(q+h,4*h); return np.where(m>2*h,4*h-m,m)-h
def look(pic,x,y):
    u=(x*1.00205/hw*.5+.5)*432-.5; v=(-y*1.00205/hh*.5+.5)*540-.5; i=np.clip(np.floor(u).astype(int),0,430); j=np.clip(np.floor(v).astype(int),0,538); fu=np.clip(u-i,0,1)[...,None]; fv=np.clip(v-j,0,1)[...,None]
    return (pic[j,i]*(1-fu)+pic[j,i+1]*fu)*(1-fv)+(pic[j+1,i]*(1-fu)+pic[j+1,i+1]*fu)*fv
def edge(pic,eye,d,axis=0,side=-1,fill=.2):
    """radiance of the edge face axis (0: x, 1: y) at side*half; returns colour, mask, place along the edge, height z"""
    h=(hw,hh); o=1-axis; t=(side*h[axis]-eye[axis])/d[...,axis]; P=eye+d*t[...,None]; ok=(t>0)&(abs(P[...,o])<h[o])&(P[...,2]>z0)&(P[...,2]<z1)&(d[...,axis]*side<0)
    P=P[ok]; v=d[ok]; ci=abs(v[:,axis]); T=v/N; T[:,axis]=0; ct=np.sqrt(1-(T**2).sum(1)); D=T.copy(); D[:,axis]=-side*ct; F=1-fres(ci,ct); s=np.maximum(abs(D[:,2]),1e-7); up=D[:,2]>0; h0=np.where(up,2*(z1-P[:,2])+P[:,2]-z0,P[:,2]-z0); tend=2*h[axis]/abs(D[:,axis]); c=np.zeros((len(P),3)); op=np.ones(len(P))
    for k in range(40):
        tk=(h0+8*k)/s; on=tk<tend
        if not on.any(): break
        q=P[:,:2]+D[:,:2]*tk[:,None]; p=look(pic,mirror(q[:,0],hw),mirror(q[:,1],hh)); c+=(on*op)[:,None]*p*np.exp(-SIG*tk[:,None]); op=np.where(on,op*(1-fill),op)
    out=np.zeros(d.shape,np.float32); out[ok]=c*F[:,None]; return out,ok
def show(c,gain,ex=.92):
    c=np.maximum(c,0)/gain*np.array([1,.86,.72])*ex; c=np.where(c<.72,c,.72+.28*(1-np.exp(-(c-.72)/.28))); s=np.where(c<.0031308,12.92*c,1.055*np.maximum(c,1e-6)**(1/2.4)-.055); return (np.clip(s,0,1)*255+.5).astype(np.uint8)
