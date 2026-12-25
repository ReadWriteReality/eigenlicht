import numpy as np
from geo import *
g=Geo(); P=g.pos('skin'); N=g.nrm('skin')
def octd(e):
    e=np.maximum(e/127.,-1); n=np.concatenate([e,(1-np.abs(e).sum(1))[:,None]],1); t=np.maximum(-n[:,2],0); n[:,0]+=np.where(n[:,0]>=0,-t,t); n[:,1]+=np.where(n[:,1]>=0,-t,t); return n/np.linalg.norm(n,axis=1,keepdims=True)
for m,mm in (('skinD',g.M['uvsizeD']),('skinP',g.M['uvsizeP']),('skinA',17.8)):
    v=g.get(m+'.v').ravel(); I=g.get(m+'.i').reshape(-1,3); uv=g.attr(m,'uv')*mm; T=octd(g.get(m+'.tan').reshape(-1,2).astype(float)); p=P[v]; n=N[v]
    e1=p[I[:,1]]-p[I[:,0]]; e2=p[I[:,2]]-p[I[:,0]]; u1=uv[I[:,1]]-uv[I[:,0]]; u2=uv[I[:,2]]-uv[I[:,0]]; det=u1[:,0]*u2[:,1]-u1[:,1]*u2[:,0]; ok=np.abs(det)>1e-6
    dU=(e1*u2[:,1:]-e2*u1[:,1:])/det[:,None]; dV=(e2*u1[:,:1]-e1*u2[:,:1])/det[:,None]; t=T[I].mean(1); nn=n[I].mean(1); t-=nn*(t*nn).sum(1,keepdims=True); t/=np.linalg.norm(t,axis=1,keepdims=True); b=np.cross(nn,t); q=lambda x: np.percentile(x[ok],[5,50,95]).round(3)
    print(m,'|dP/du|',q(np.linalg.norm(dU,axis=1)),'|dP/dv|',q(np.linalg.norm(dV,axis=1)),'cos(dU,t)',q((dU*t).sum(1)/np.linalg.norm(dU,axis=1)),'cos(dV,cross(n,t))',q((dV*b).sum(1)/np.linalg.norm(dV,axis=1)),'det>0',(det>0).mean().round(3),'edge mm',np.percentile(np.linalg.norm(e1,axis=1),[5,50,95]).round(2))
