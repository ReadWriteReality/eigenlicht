"""sound_look.py: I cannot hear it, so I look at it.
  python3 tools/sound_look.py [file.wav|mix.npy] [--out name] [--from s --to s] [--fmin 30 --fmax 12000]   -> work/sound/look/<name>.png  (spectrogram on a log axis, beats, loudness) + a table per beat"""
import numpy as np, sys, os, json, subprocess, wave, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.signal import lfilter, sosfilt, butter
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WK=ROOT+'/work/sound/'; os.makedirs(WK+'look',exist_ok=True); SR=48000
arg=lambda k,d: type(d)(sys.argv[sys.argv.index('--'+k)+1]) if '--'+k in sys.argv else d
def read(p):
    if p.endswith('.npy'): return np.load(p)
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar','48000','-'],capture_output=True).stdout; return np.frombuffer(r,np.float32).reshape(-1,2).T
def kweight(x): y=lfilter([1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585],x); return lfilter([1,-2,1],[1,-1.99004745483398,.99007225036621],y)
def momentary(x,win=.4,step=.1):                                                                      # LUFS-like, every 100 ms
    p=np.stack([np.add.reduceat(kweight(c)**2,np.arange(0,x.shape[1],int(step*SR))) for c in x]).sum(0)/(step*SR); k=int(win/step); q=np.convolve(np.r_[p[-k:],p],np.ones(k)/k,'full')[k:k+len(p)]; return -.691+10*np.log10(q+1e-12)
BEAT=[('dark',0),('pixel',2),('closer',6),('threads',14),('pattern',30),('depth',40),('alone',54),('rule',58),('alive',72),('side',82),('edge',94),('home',103.2),('pearl',106.6),('dive',116.6),('end',128)]
def spect(x,t0,t1,fmin,fmax,rows=520,cols=1500):
    out=np.zeros((rows,cols)); fr=np.geomspace(fmin,fmax,rows); ts=np.linspace(t0,t1,cols); m=x.mean(0) if x.ndim==2 else x; m=np.pad(m,32768)
    for nfft,lo,hi in ((32768,0,140),(16384,140,420),(8192,420,1600),(4096,1600,1e9)):                    # long windows for low tones, short ones for high
        sel=np.where((fr>=lo)&(fr<hi))[0]
        if len(sel)==0: continue
        w=np.hanning(nfft); w/=w.sum()/2; b=fr[sel]/SR*nfft; i=b.astype(int); f=b-i
        for a in range(0,cols,100):
            c=np.arange(a,min(cols,a+100)); idx=(ts[c]*SR).astype(int)+32768-nfft//2; X=np.abs(np.fft.rfft(np.stack([m[k:k+nfft] for k in idx])*w,axis=1)); out[np.ix_(sel,c)]=np.maximum(X[:,i]*(1-f),X[:,i+1]*f).T if False else (X[:,i]*(1-f)+X[:,i+1]*f).T
    return 20*np.log10(out+1e-9),fr,ts
def picture(x,name,t0=0,t1=130,fmin=30,fmax=12000,lo=-105,hi=-28,notes=True):
    Z,fr,ts=spect(x,t0,t1,fmin,fmax); fig,ax=plt.subplots(2,1,figsize=(19,11.5),gridspec_kw=dict(height_ratios=[4,1.25],hspace=.06),facecolor='#0b0a0c'); a,b=ax
    a.imshow(Z,origin='lower',aspect='auto',extent=[t0,t1,0,1],vmin=lo,vmax=hi,cmap='inferno'); yt=[f for f in (36.7,48.9,55,73.3,97.8,110,146.7,171.1,220,256.7,293.3,330,440,586.7,880,1173,2000,4000,8000) if fmin<=f<=fmax]; y=lambda f: np.log(f/fmin)/np.log(fmax/fmin); a.set_yticks([y(f) for f in yt]); a.set_yticklabels([f'{f:g}' for f in yt],fontsize=8)
    L=momentary(x); tt=np.arange(len(L))*.1+.1; b.plot(tt,L,color='#ffcf8a',lw=1); ph=sosfilt(butter(3,420,'hp',fs=SR,output='sos'),x.mean(0)); b.plot(tt,momentary(np.stack([ph,ph]))-0,color='#7fb4ff',lw=.8); [b.plot(np.load(WK+'fader.npz')['t'],np.load(WK+'fader.npz')[k],color=c,lw=.8,ls=l) for k,c,l in (('want','#fff',':'),)] if os.path.exists(WK+'fader.npz') and notes else 0; b.set_ylim(-70,-8); b.set_xlim(t0,t1); b.grid(alpha=.15); b.text(t0+.3,-66,'loudness, 400 ms (LUFS); blue: mono through a phone speaker (3rd order high pass, 420 Hz)',color='#aaa',fontsize=8)
    for n,t in BEAT:
        if t0<=t<=t1:
            for q in ax: q.axvline(t,color='#fff',alpha=.28,lw=.7)
            a.text(t+.15,.985,n,color='#eee',fontsize=9,va='top',transform=a.get_xaxis_transform())
    for q in ax: q.set_facecolor('#0b0a0c'); q.tick_params(colors='#aaa'); [s.set_color('#444') for s in q.spines.values()]
    a.set_xticks([]); p=WK+f'look/{name}.png'; plt.savefig(p,dpi=68,bbox_inches='tight',facecolor=fig.get_facecolor()); plt.close(); return p
def voices(name='voices'):
    L=np.load(WK+'loud.npz'); F=np.load(WK+'fader.npz'); g=20*np.log10(float(np.load(WK+'gain.npy'))); fig,ax=plt.subplots(2,1,figsize=(19,9),gridspec_kw=dict(height_ratios=[3,1]),facecolor='#0b0a0c'); t=F['t']
    for (k,c) in zip(L.files,['#ffcf8a','#ffffff','#7fb4ff','#8fe3a0','#ff9d6b','#ff6b6b','#d59bff','#63d6d0','#e8e08a','#888888','#bbbbbb']): ax[0].plot(t,L[k]+g+F['moved'],color=c,lw=1.1,label=k)
    ax[0].set_ylim(-75,-8); ax[0].legend(loc='lower right',ncol=6,fontsize=9,facecolor='#111',labelcolor='#ddd'); ax[1].plot(t,F['moved'],color='#ffcf8a'); ax[1].set_ylabel('fader dB',color='#aaa'); ax[1].set_ylim(-13,10)
    for q in ax:
        q.set_facecolor('#0b0a0c'); q.tick_params(colors='#aaa'); q.grid(alpha=.15); q.set_xlim(0,130)
        for n,b in BEAT: q.axvline(b,color='#fff',alpha=.25,lw=.7)
    for n,b in BEAT: ax[0].text(b+.2,-10.5,n,color='#eee',fontsize=8)
    plt.tight_layout(); plt.savefig(WK+f'look/{name}.png',dpi=62); plt.close(); return WK+f'look/{name}.png'
if __name__=='__main__':
    src=sys.argv[1] if len(sys.argv)>1 and not sys.argv[1].startswith('--') else ROOT+'/work/score.wav'; x=read(src); g=float(np.load(WK+'gain.npy')) if src.endswith('.npy') else 1.; x=x*g
    print(picture(x,arg('out','score'),arg('from',0.),arg('to',130.),arg('fmin',30.),arg('fmax',12000.)))
    print(voices(arg('out','score')+'_voices')) if os.path.exists(WK+'loud.npz') and '--from' not in sys.argv else 0
    L=momentary(x); m=x.mean(0); ph=sosfilt(butter(3,420,'hp',fs=SR,output='sos'),m); LP=momentary(np.stack([ph,ph])); f=np.fft.rfftfreq
    print(f"{'beat':9}{'from':>7}{'to':>7}{'mean':>8}{'max':>7}{'min':>7}{'phone':>8}{'centroid':>9}{'L-R corr':>9}")
    for (n,a),(_,b) in zip(BEAT,BEAT[1:]+[('',130)]):
        i,j=int(a*10),int(b*10); s=x[:,int(a*SR):int(b*SR)]; X=np.abs(np.fft.rfft(s.mean(0)))**2; fr=f(s.shape[1],1/SR); c=(X*fr)[fr>20].sum()/(X[fr>20].sum()+1e-20); cor=np.corrcoef(s)[0,1] if s.std()>1e-7 else 0
        e=lambda q: -.691+10*np.log10(np.mean(10**((q+.691)/10))); print(f"{n:9}{a:7.1f}{b:7.1f}{e(L[i:j]):8.1f}{L[i:j].max():7.1f}{L[i:j].min():7.1f}{e(LP[i:j]):8.1f}{c:9.0f}{cor:9.2f}")
    hp=sosfilt(butter(4,9000,'hp',fs=SR,output='sos'),m); e=np.abs(hp); q=480; pk=e[:len(e)//q*q].reshape(-1,q).max(1); med=np.array([np.median(pk[max(0,i-30):i+30]) for i in range(len(pk))]); bad=np.where((pk>10**(-66/20))&(pk>med*5))[0]*q/SR; bad=[round(float(b),2) for i,b in enumerate(bad) if i==0 or b-bad[i-1]>.03]; print('jumps above 9 kHz at',bad[:40])
    k=int(.05*SR); print('join: last 50 ms rms',f'{20*np.log10(np.sqrt((x[:,-k:]**2).mean())+1e-9):.1f}','first 50 ms rms',f'{20*np.log10(np.sqrt((x[:,:k]**2).mean())+1e-9):.1f}','step',f'{np.abs(x[:,0]-x[:,-1]).max():.2e}','samples',x.shape[1])
