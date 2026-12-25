import numpy as np, sys; sys.path.insert(0,'/tmp/pane'); from slab import *
pic,gain,mul=load(tag='_new'); pn=pic/gain; rng=np.random.default_rng(3); SIG=np.array([.0048,.0023,.0030]); LEAK=.3; tr=1+LEAK*mul
P=np.array([74.8,-108.6]); n=200000
# trapped light passing under the spot on the front face (z=79): cosine weighted over the lower half space, only directions that are caught
a=rng.random(n); ph=rng.random(n)*2*np.pi; r=np.sqrt(a); D=np.stack([r*np.cos(ph),r*np.sin(ph),-np.sqrt(1-a)],1); crit=np.cos(np.arcsin(1/N)); ok=abs(D[:,2])<crit; s=np.maximum(-D[:,2],1e-7)
tx=np.where(D[:,0]>0,(hw-P[0])/np.maximum(D[:,0],1e-9),(hw+P[0])/np.maximum(-D[:,0],1e-9)); ty=np.where(D[:,1]>0,(hh-P[1])/np.maximum(D[:,1],1e-9),(hh+P[1])/np.maximum(-D[:,1],1e-9)); tend=np.minimum(tx,ty); c=np.zeros((n,3)); op=np.ones(n)
for k in range(60):
    t=(4+8*k)/s; on=ok&(t<tend)
    if not on.any(): break
    q=P+D[:,:2]*t[:,None]; p=look(pn,np.clip(q[:,0],-hw,hw),np.clip(q[:,1],-hh,hh)); c+=(on*op)[:,None]*p*np.exp(-SIG*t[:,None]); op=np.where(on,op*.8,op)
print('trapped light at the stamp, E/pi * 0.5 * (1+LEAK mul), units of gain:',np.round(c.mean(0)*.5*tr,4))
# the lit hand behind the glass, taken as the picture at 67 mm behind the front face
X,Y=np.meshgrid(((np.arange(432)+.5)/432*2-1)*hw,(1-(np.arange(540)+.5)/540*2)*hh); h=67.; r2=(X-P[0])**2+(Y-P[1])**2; w=h*h/(np.pi*(r2+h*h)**2)*(2*hw/432)**2; print('light of the hand on it, E/pi * 0.5 * 0.8:',np.round((pn*w[...,None]).sum((0,1))*.4,4))
