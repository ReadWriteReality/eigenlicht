"""pane_exact.py: the light in the glass, exact and without a renderer. Every crossing of the zigzag, no mips; and the light arriving at an edge or at the stamp by brute force.
python3 bake/pane_exact.py            prints the light at places along the edges and at the stamp, in units of the exposure gain, as pane_glow.wgsl should have it (compare: E.pane.glow)
Reads pic.f16 and lamp.f32 from $PANE_DUMP (default work/), see bake/pane_look.mjs --dump. Checked against Blender Cycles (bake/pane_check.py): the edge at -62 degrees within 10 % at every height."""
import numpy as np, os
hw,hh,z0,z1,N=95.31,119.14,75.,79.,1.52; SIG=np.array([.0048,.0023,.0030]); LEAK,FILL=.3,.2; STAMP=np.array([74.8,-108.6])
def load(d=os.environ.get('PANE_DUMP',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','work'))):
    pic=np.frombuffer(open(f'{d}/pic.f16','rb').read(),np.float16).reshape(540,432,4).astype(np.float32)[...,:3]; lamp=np.frombuffer(open(f'{d}/lamp.f32','rb').read(),np.float32); return pic,lamp[720:723],lamp[724:727]
def orb(az,el,d,at=(0,0,20)):
    a,e=np.radians([az,el]); at=np.array(at,float); eye=at+d*np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); z=(eye-at)/np.linalg.norm(eye-at); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); return eye,x,np.cross(z,x),-z
def rays(cam,W,H,zoom=1,shift=(0,0),ss=1,fov=20):
    eye,x,y,f=cam; t=np.tan(np.radians(fov)/2); u=(np.arange(W*ss)+.5)/(W*ss)*2-1; v=1-(np.arange(H*ss)+.5)/(H*ss)*2; U,V=np.meshgrid(u/zoom+shift[0],v/zoom+shift[1]); d=f+U[...,None]*t*W/H*x+V[...,None]*t*y; return eye,d/np.linalg.norm(d,axis=-1,keepdims=True)
def fresnel(ci,ct): a=(ci-N*ct)/(ci+N*ct); b=(N*ci-ct)/(N*ci+ct); return .5*(a*a+b*b)
def mirror(q,h): m=np.mod(q+h,4*h); return np.where(m>2*h,4*h-m,m)-h
def look(pic,x,y):
    u=(x*1.00205/hw*.5+.5)*432-.5; v=(-y*1.00205/hh*.5+.5)*540-.5; i=np.clip(np.floor(u).astype(int),0,430); j=np.clip(np.floor(v).astype(int),0,538); fu=np.clip(u-i,0,1)[...,None]; fv=np.clip(v-j,0,1)[...,None]
    return (pic[j,i]*(1-fu)+pic[j,i+1]*fu)*(1-fv)+(pic[j+1,i]*(1-fu)+pic[j+1,i+1]*fu)*fv
def walk(pic,P,D,h0,s,tend):
    """add up the picture at every crossing of the layer"""
    c=np.zeros((len(D),3)); op=np.ones(len(D))
    for k in range(60):
        t=(h0+8*k)/s; on=t<tend
        if not on.any(): break
        q=P[...,:2]+D[:,:2]*t[:,None]; p=look(pic,mirror(q[:,0],hw),mirror(q[:,1],hh)); c+=(on*op)[:,None]*p*np.exp(-SIG*t[:,None]); op=np.where(on,op*(1-FILL),op)
    return c
def edge(pic,eye,d,axis=0,side=-1):
    """what a polished edge face (axis 0: x, 1: y; side -1 or 1) shows the rays d from eye: colour, mask. Picture side only, times 1 + LEAK mul for the whole"""
    h=(hw,hh); o=1-axis; t=(side*h[axis]-eye[axis])/d[...,axis]; P=eye+d*t[...,None]; ok=(t>0)&(abs(P[...,o])<h[o])&(P[...,2]>z0)&(P[...,2]<z1)&(d[...,axis]*side<0); P=P[ok]; v=d[ok]
    ci=abs(v[:,axis]); T=v/N; T[:,axis]=0; ct=np.sqrt(1-(T**2).sum(1)); D=T.copy(); D[:,axis]=-side*ct; s=np.maximum(abs(D[:,2]),1e-7); h0=np.where(D[:,2]>0,2*(z1-P[:,2])+P[:,2]-z0,P[:,2]-z0)
    out=np.zeros(d.shape,np.float32); out[ok]=walk(pic,P,D,h0,s,2*h[axis]/abs(D[:,axis]))*(1-fresnel(ci,ct))[:,None]; return out,ok
def arriving(pic,P,nu,n=200000,seed=1):
    """light arriving inside the glass at a point P of an edge with inward normal nu, E/pi"""
    rng=np.random.default_rng(seed); nu=np.array(nu,float); a=rng.random(n); b=rng.random(n)*2*np.pi; r=np.sqrt(a); u=np.array([0,0,1.]); w=np.cross(nu,u); D=(r*np.cos(b))[:,None]*u+(r*np.sin(b))[:,None]*w+np.sqrt(1-a)[:,None]*nu
    caught=abs(D[:,2])<np.cos(np.arcsin(1/N)); s=np.maximum(abs(D[:,2]),1e-7); h0=np.where(D[:,2]>0,2*(z1-P[2])+P[2]-z0,P[2]-z0); ax=0 if abs(nu[0])>.5 else 1; return (walk(pic,np.array(P,float),D,h0,s,np.where(caught,2*(hw,hh)[ax]/np.maximum(D@nu,1e-9),0))).mean(0)
def stamp(pic,mul,n=200000,seed=3):
    rng=np.random.default_rng(seed); a=rng.random(n); f=rng.random(n)*2*np.pi; r=np.sqrt(a); D=np.stack([r*np.cos(f),r*np.sin(f),-np.sqrt(1-a)],1); caught=abs(D[:,2])<np.cos(np.arcsin(1/N)); s=np.maximum(-D[:,2],1e-7)
    tx=np.where(D[:,0]>0,(hw-STAMP[0])/np.maximum(D[:,0],1e-9),(hw+STAMP[0])/np.maximum(-D[:,0],1e-9)); ty=np.where(D[:,1]>0,(hh-STAMP[1])/np.maximum(D[:,1],1e-9),(hh+STAMP[1])/np.maximum(-D[:,1],1e-9)); c=walk(pic,STAMP,D,np.full(n,4.),s,np.where(caught,np.minimum(tx,ty),0)).mean(0)*.5*(1+LEAK*mul)
    X,Y=np.meshgrid(((np.arange(432)+.5)/432*2-1)*hw,(1-(np.arange(540)+.5)/540*2)*hh); h=67.; w=h*h/(np.pi*((X-STAMP[0])**2+(Y-STAMP[1])**2+h*h)**2)*(2*hw/432)**2; return c,(pic*w[...,None]).sum((0,1))*.4
if __name__=='__main__':
    pic,gain,mul=load(); pn=pic/gain; tr=1+LEAK*mul; print('gain',gain,'lamp/picture',mul)
    for name,P,nu in (('left   y=0',(-hw+.01,0,78.8),(1,0,0)),('left   y=-100',(-hw+.01,-100,78.8),(1,0,0)),('right  y=0',(hw-.01,0,78.8),(-1,0,0)),('bottom x=0',(0,-hh+.01,78.8),(0,1,0)),('top    x=0',(0,hh-.01,78.8),(0,-1,0)),('top    x=50',(50,hh-.01,78.8),(0,-1,0))): print(name,'bevel (0.35 E/pi)',np.round(arriving(pn,P,nu)*.35*tr,4))
    a,b=stamp(pn,mul); print('stamp: caught light',np.round(a,4),' the hand behind it',np.round(b,4),' together',np.round(a+b,4))
