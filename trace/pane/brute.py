import numpy as np, sys; sys.path.insert(0,'/tmp/pane'); from slab import *
pic,gain,mul=load(tag='_new'); rng=np.random.default_rng(1); pn_=pic/gain
def E_over_pi(P,nu,n=200000,fill=.2,normal=None):
    """light arriving inside the glass at a point P of an edge, over the half space round `normal` (default: the edge's own), E/pi"""
    nu=np.array(nu,float); nn=nu if normal is None else np.array(normal,float)/np.linalg.norm(normal); a=rng.random(n); b=rng.random(n)*2*np.pi; r=np.sqrt(a); t=np.array([0,0,1.]) if abs(nn[2])<.9 else np.array([1.,0,0]); u=np.cross(nn,t); u/=np.linalg.norm(u); w=np.cross(nn,u); D=(r*np.cos(b))[:,None]*u+(r*np.sin(b))[:,None]*w+np.sqrt(1-a)[:,None]*nn
    crit=np.cos(np.arcsin(1/N)); trapped=abs(D[:,2])<crit; s=np.maximum(abs(D[:,2]),1e-7); up=D[:,2]>0; h0=np.where(up,2*(z1-P[2])+P[2]-z0,P[2]-z0)
    ax=0 if abs(nu[0])>.5 else 1; tend=np.where(D@nu>0,2*(hw,hh)[ax]/np.maximum(D@nu,1e-9),0); c=np.zeros((n,3)); op=np.ones(n)
    for k in range(60):
        tk=(h0+8*k)/s; on=(tk<tend)&(trapped|(k==0));
        if not on.any(): break
        q=P[:2]+D[:,:2]*tk[:,None]; p=look(pn_,mirror(q[:,0],hw),mirror(q[:,1],hh)); c+=(on*op)[:,None]*p*np.exp(-SIG*tk[:,None]); op=np.where(on,op*(1-fill),op)
    return c.mean(0), c[trapped].mean(0), trapped.mean()
for name,P,nu in (('top x=30',(30,119.1,78.8),(0,-1,0)),('top x=60',(60,119.1,78.8),(0,-1,0)),('left y=0',(-95.3,0,78.8),(1,0,0)),('left y=-100',(-95.3,-100,78.8),(1,0,0)),('right y=0',(95.3,0,78.8),(-1,0,0)),('bottom x=-50',(-50,-119.1,78.8),(0,1,0))):
    m,t,f=E_over_pi(np.array(P),nu); b,_,_=E_over_pi(np.array(P),nu,normal=np.array(nu)+np.array([0,0,-1.])); print(name,'E/pi',np.round(m,4),'trapped share',round(f,3),' on the 45 deg bevel',np.round(b,4))
