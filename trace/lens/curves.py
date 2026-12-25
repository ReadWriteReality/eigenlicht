"""curves.py: tone candidates on real light, before writing WGSL"""
import sys; sys.path.insert(0,'/home/claude/eigen/trace/lens')
from lib import *; import cv2
def v0(d): a=.72; return np.where(d<a,d,a+(1-a)*(1-np.exp(-(d-a)/(1-a))))
def lottes(x,a=1.10,d=.96,hdr=40.,mi=.18,mo=.18):
    b=(-mi**a+hdr**a*mo)/((hdr**(a*d)-mi**(a*d))*mo); c=(hdr**(a*d)*mi**a-hdr**a*mi**(a*d)*mo)/((hdr**(a*d)-mi**(a*d))*mo); x=np.minimum(x,hdr); return x**a/(x**(a*d)*b+c),(b,c)
def hue(d,T,norm='pow',k0=.9,p=1.0,lim=1.0):
    d=np.maximum(d,0)+1e-7; m=d.max(-1); n=(d**3).sum(-1)/(d**2).sum(-1) if norm=='pow' else m
    t=T(n); o=d/n[...,None]*t[...,None]; w=lim*(1-np.exp(-np.maximum(n/k0-0,0)**p)); return o,w,t
if __name__=='__main__':
    x=np.array([.001,.003,.01,.03,.05,.1,.18,.3,.5,.7,.86,1,1.5,2,2.8,4,8,16,32])
    print('x      ',x); print('v0     ',v0(x).round(3))
    for a,d,h,mo in [(1.10,.96,40,.18),(1.12,.93,40,.18),(1.15,.93,40,.19),(1.08,.95,40,.19),(1.15,.9,30,.2)]:
        t,(b,c)=lottes(x,a,d,h,.18,mo); print((a,d,h,mo),t.round(3),'b,c',round(b,3),round(c,3))
def film(x,a=.5,p=1.3,tau=.3,k=.03):
    u=np.maximum(x-a,0)/(1-a); s=u/(1+u**p)**(1/p); y=np.where(x<a,x,a+(1-a)*s); return y*(1-tau*np.exp(-x/k))
def hp(d,T,white=0.,norm='pow',wk=1.):
    """hue preserving: scale the colour by T(n)/n, then mix towards white by w(n)"""
    d=np.maximum(d,0)+1e-9; m=d.max(-1); n=(d**3).sum(-1)/(d**2).sum(-1) if norm=='pow' else m
    t=T(n)[...,None]; o=d/n[...,None]*t; w=(1-np.exp(-(n/wk)**1.5*white))[...,None]; return o*(1-w)+t*w
