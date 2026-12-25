"""sound_render.py: EIGENLICHT, the score. 130.000 s, stereo, 48 kHz, and every sample is arithmetic. No recordings, no presets.

The rules, in the order in which they are used (trace/sound.md says why):
  1  A place of the glass is a tone. The picture feeds itself through 12 x 15 places x 3 colours. Row = string (15 of them, just intonation on 440/36 Hz),
     place from left to right = 0.1 Hz of detuning per sub-lamp, and a place in the stereo picture. Light power is sound power.
  2  A pass is a multiplication by the picture's own matrix (tools/sound_room.npz, measured by tools/sound_room.mjs). Its dominant eigenvector is the chord.
  3  Nothing in the standing chord has an envelope. Tones 0.1 Hz apart with phases pi u^2/36 beat in the shape of the photograph: it is a hologram.
  4  The camera multiplies the spacing: closer = wider, edge-on = none, from behind = negative. So the scan slows down, stops and runs backwards by itself.
  5  Fifths are directions (E the point, A across, D up, G depth). The seventh harmonic (F, C) is skin. The fifth harmonic (F sharp) is white light opened.

  ./tools/slot.sh python3 tools/sound_render.py            -> work/score.wav, data/score.mp3, work/sound/stems.npz (for tools/sound_look.py)
  --draft : no mp3      --only photo,body : a few voices alone
"""
import numpy as np, json, os, sys, time, subprocess, wave
from numba import njit
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WK=ROOT+'/work/sound/'; os.makedirs(WK,exist_ok=True)
SR=48000; T=130; N=SR*T; HOP=60; CR=SR//HOP; NC=T*CR; tc=np.arange(NC)/CR; TAU=2*np.pi
T0=time.time(); log=lambda *a: print(f'{time.time()-T0:6.1f}s',*a,flush=True)
ONLY=set(sys.argv[sys.argv.index('--only')+1].split(',')) if '--only' in sys.argv else None; DRAFT='--draft' in sys.argv
F0=440/36                                                                                      # 12.222 Hz: everything is a multiple of this
STR=np.array([96,72,54,48,36,27,24,21,18,14,12,9,6,4.5,3])*F0                                    # top row to bottom row: D6 A5 E5 D5 A4 E4 D4 C4 A3 F3 D3 A2 D2 A1 D1
E4,A4,D4,D1=27*F0,36*F0,24*F0,3*F0
db=lambda x: 10**(np.asarray(x,float)/20)
sat=lambda x: np.clip(x,0,1)
S=lambda a,b,t: (lambda q: q*q*(3-2*q))(sat((np.asarray(t,float)-a)/(b-a)))
def knots(*k):                                                                                  # smooth curve through (time, dB) at control rate
    k=np.array(k,float); i=np.clip(np.searchsorted(k[:,0],tc,side='right')-1,0,len(k)-2); q=sat((tc-k[i,0])/(k[i+1,0]-k[i,0])); q=q*q*(3-2*q); return k[i,1]+(k[i+1,1]-k[i,1])*q
def gain(*k): g=knots(*k); return np.where(g<=-90,0,db(g))
rng=lambda n: np.random.default_rng([2026,12,25,n])
def slow(n,bw,seed):                                                                            # n lanes of complex noise with a gaussian spectrum bw Hz wide, unit power, seamless over the loop
    f=np.fft.fftfreq(NC,1/CR); w=np.exp(-.5*(f/bw)**2); r=rng(seed); z=(r.standard_normal((n,NC))+1j*r.standard_normal((n,NC)))*w; z=np.fft.ifft(z,axis=1); return (z/np.sqrt((np.abs(z)**2).mean(1,keepdims=True))).astype(np.complex64)
def slow1(bw,seed): return slow(1,bw,seed)[0]
# ---- the machine that adds a partial: a carrier times a slow complex envelope, one for each ear
@njit(fastmath=True,cache=True)
def partial(out,eL,eR,f,ph,i0,i1):
    n=eL.shape[0]; w=2*np.pi*f/48000; cw,sw=np.cos(w),np.sin(w); H=60
    for i in range(i0,i1):
        a=eL[i]; b=eR[i]; j=i+1 if i+1<n else 0; a1=eL[j]; b1=eR[j]
        if a==0 and a1==0 and b==0 and b1==0: continue
        p=(ph+f*(i*H/48000.)*2*np.pi)%(2*np.pi); c,s=np.cos(p),np.sin(p); ar,ai,br,bi=a.real,a.imag,b.real,b.imag; dar,dai,dbr,dbi=(a1.real-ar)/H,(a1.imag-ai)/H,(b1.real-br)/H,(b1.imag-bi)/H
        for k in range(i*H,i*H+H):
            out[0,k]+=ar*c-ai*s; out[1,k]+=br*c-bi*s; c,s=c*cw-s*sw,s*cw+c*sw; ar+=dar; ai+=dai; br+=dbr; bi+=dbi
@njit(fastmath=True,cache=True)
def glide(out,f,gL,gR,ph,i0,i1,h):                                                                # a sine whose frequency moves: phase is summed, never jumped. h = which harmonic of f
    H=60; n=len(f); p=ph
    for i in range(i0,i1):
        j=min(i+1,n-1); fa=f[i]*h; df=(f[j]*h-fa)/H; a=gL[i]; da=(gL[j]-a)/H; b=gR[i]; dbb=(gR[j]-b)/H
        for k in range(i*H,i*H+H): s=np.sin(p); out[0,k]+=a*s; out[1,k]+=b*s; p+=2*np.pi*fa/48000; fa+=df; a+=da; b+=dbb
        p%=2*np.pi
pan=lambda x: (np.cos((np.clip(x,-1,1)+1)*np.pi/4),np.sin((np.clip(x,-1,1)+1)*np.pi/4))             # equal power
def zeros(): return np.zeros((2,N),np.float32)
STEM={}; SEND={}
def voice(name,send):                                                                            # a voice returns dry stereo; send(t) says how much of it the room hears
    def deco(fn):
        if ONLY is None or name in ONLY: t=time.time(); STEM[name]=fn(); SEND[name]=send; log(name,'peak',round(float(20*np.log10(np.abs(STEM[name]).max()+1e-9)),1),'dBFS',round(time.time()-t,1),'s')
        return fn
    return deco
# ---- what the film does
FM=json.load(open(WK+'film.json')); R_=FM['rows']; PASS=np.array(FM['pass']); fl=lambda k,sub=None: np.interp(tc,[r['t'] for r in R_],[r[k] if sub is None else r[k][sub] for r in R_])
fa=lambda k: np.array([r[k] for r in R_])                                                            # raw 20 Hz arrays
width=np.interp(tc,fa('t'),(fa('edge')[:,1]-fa('edge')[:,0])/2); dive=fl('dive'); half=fl('win',2)
zq=np.log(FM['hh']/half); zq=np.where(tc<42,sat(zq/zq[(tc>14)&(tc<30)].max()),0)                        # 0 = the whole pane, 1 = as close as the camera gets to the three lamps
RM=np.load(ROOT+'/tools/sound_room.npz'); A=RM['A'].astype(float)/4; STAND=RM['S'].astype(float)/180    # the room: colour x seen at x lit at. The photograph at 20 instants of the hand

# ================================================================ the photograph
KEEP=float(np.median([np.sort(np.abs(np.linalg.eigvals(A[c])))[-2]/np.sort(np.abs(np.linalg.eigvals(A[c])))[-1] for c in range(3)]))   # the second eigenvalue, .707: what is left of the beginning after a pass. As long as the picture remembers its first pixel, so long the sound keeps its first tone
def passes(row=5,col=2.23,n=16):                                                                    # the picture after every pass, as power on 180 places x 3 colours, without the first tone. SHARE says how much of that is still there
    x=np.zeros((3,180)); W=np.array([1,.86,.72]); W=W/W.sum()
    for c in (int(col),int(col)+1): x[:,row*12+c]=1-abs(col-c)
    X=[x*W[:,None]]
    for k in range(n): y=np.stack([A[c]@X[-1][c] for c in range(3)]); X.append(y/y.sum(1,keepdims=True)*W[:,None])
    return np.array(X)                                                                             # pass x colour x place, power 1
SHARE=KEEP**np.arange(17)
XP=passes()
def drawn(t_on=77.):
    """theta: which column the scan is at (in widths of the picture), and m: how many scan lines there are at once"""
    d=.1*width*2**np.minimum(dive,6)*S(65,71,tc); th=np.cumsum(d)/CR; return th-np.interp(t_on,tc,th),d
THETA,SPACING=drawn()
LINES=knots((0,3),(66,3),(72,2.4),(76,1),(130,1))                                                       # many lines: the chord stands. One line: it is drawn
def see_window(r):                                                                                # only what is in the frame sounds. Rows and columns leave it when the camera or the lens goes closer
    ys=np.interp(tc,fa('t'),fa('rows')[:,r]); xs=np.stack([np.interp(tc,fa('t'),fa('cols')[:,c]) for c in range(12)]); z=2.0**dive; ax,ay=np.array(R_[-1]['at'])*np.array([2,-2])+np.array([-1,1]); on=tc>116.6
    ys=np.where(on,(ys-ay)*z,ys); xs=np.where(on,(xs-ax)*z,xs); w=lambda q: 1-S(1.0,1.45,np.abs(q)); return w(ys)[None]*w(xs),xs
def light_on(r,rate=100):                                                                          # sqrt of the light in row r, 12 places x 3 colours, through time (100 per second)
    t=np.arange(0,T,1/rate); a=np.zeros((36,len(t)),np.float32); hand=np.interp(t,fa('t'),np.unwrap(fa('hand'),period=10)); k=(hand%10)*2; i=k.astype(int)%20; f=k-np.floor(k); V=np.sqrt(STAND.reshape(20,15,12,3)[:,r].reshape(20,36)); v=(V[i]*(1-f)[:,None]+V[(i+1)%20]*f[:,None]).T
    v0=np.maximum(V[0],1e-6)[:,None]; rel=np.clip(v/v0,0,3)
    for n,Tk in enumerate(PASS,1):                                                                # a pass is one push. The light it makes needs a little time to reach the far rows, less every time
        x=np.sqrt((1-SHARE[n])*XP[n][:,r*12:r*12+12].T.reshape(36)); lag=.13*abs(r-5)*.45**(n-1); u=t-Tk-lag; m=u>0; at=.035+.05*(n-1); a[:,m]+=(PUSH[n-1]*(1-np.exp(-u[m]/at))*np.exp(-u[m]/RING[n-1]))[None]*x[:,None]*rel[:,m]
    u=t-PASS[-1]; m=u>0; a[:,m]+=(LEVEL*(1-np.exp(-u[m]/BETA)))[None]*v[:,m]
    return t,a/LEVEL
BETA=1.6; RING=BETA+.5*.6**np.arange(16); PUSH=1+1.35*.74**np.arange(16); LEVEL=float((PUSH*np.exp(-(PASS[-1]-PASS)/RING)).sum())                                               # how long a push rings, and what the pushes add up to when the last one has come
def breath(out,env,lvl,seed,lo=380,hi=2100):
    f=np.fft.rfftfreq(N,1/SR); r=rng(seed); shape=np.where(f>40,body(np.maximum(f,1))*(f/lo)**2/(1+(f/lo)**2)/(1+(f/hi)**2)**1.1,0)*(np.maximum(f,40)/500)**-.35; e=np.interp(np.arange(N)/SR,tc,env)*lvl
    for c in range(2): n=np.fft.irfft(np.fft.rfft(r.standard_normal(N))*shape,N); out[c]+=(n/n.std()*e).astype(np.float32)
body=lambda f: db(3.*np.exp(-(np.log2(f/118)/.28)**2)+2.5*np.exp(-(np.log2(f/235)/.25)**2)-2*np.exp(-(np.log2(f/330)/.2)**2)+2.5*np.exp(-(np.log2(f/470)/.3)**2)-3*np.exp(-(np.log2(f/780)/.3)**2)+1.5*np.exp(-(np.log2(f/1250)/.35)**2)-3*np.exp(-(np.log2(f/1750)/.25)**2)+3*np.exp(-(np.log2(f/2500)/.35)**2))    # the wood round a string
REG=db([4,5,5,3.5,.5,3,2.5,2.5,-1,3.5,0,-1.5,0,-2.5,-2])                                               # regulation, string by string, as one voices a piano: the overtones of the low strings all fall on A and D and would bury the third
tilt=lambda f: (f/220)**-.55*(REG[np.argmin(np.abs(STR-f))] if np.abs(STR-f).min()<.5 else 1)
COL=np.array([[1.45,1.,.62],[.55,1.,1.7]])                                                             # colour is timbre: red leans on the low partials, blue on the high ones
def strings(out,F,Zc,fc,rough,seed,p=1.05,hmax=26,fmax=5200,lvl=1.,yields=1.):
    """one string: Zc[colour, ear] slow complex envelopes, fc(t) how bright, rough(t) how much bow. Every partial shares the slow envelope, each has its own breath"""
    H=int(min(hmax,fmax/F)); nz=slow(H,1.,seed); act=np.where((np.abs(Zc).sum((0,1))>1e-7))[0]
    if len(act)==0: return
    i0,i1=max(0,act[0]-2),min(NC,act[-1]+2); r=rng(seed+500).uniform(0,TAU,H)
    for h in range(1,H+1):
        f=round(h*F*T)/T; lo,hi=COL; mixc=lo+(hi-lo)*sat((h-1)/6); lp=1/(1+(f/fc)**2)**.9 if h>1 else 1/(1+(f/np.maximum(fc,F*1.3))**2)**.5; b=lvl*h**-p*lp*body(f)
        if h>1: b=b*sat(fc/F/1.2)**1.5*(yields if np.abs(h*F/STR-1).min()<.004 else 1.)              # an overtone steps back where another string has that very note: so every string is as loud as its own light
        w=slow1(2.5+.8*h,seed+31*h)*.5+nz[h-1]*.6; br=1+rough*(.075+.018*h)*w; e=(mixc[:,None,None]*Zc).sum(0)*b*br; partial(out,e[0].astype(np.complex64),e[1].astype(np.complex64),f,r[h-1],i0,i1)
PHOTO=[(0,-90),(57.9,-90),(58,2),(62,4),(67,3.5),(71,-1),(73.5,0),(77,-1),(82,0),(86,-5),(90,-3),(94,0),(98,-4),(103,0),(106.6,-6),(111,-4),(113.4,-3),(116.4,-4),(118.4,-2),(120.8,0),(122.6,-90),(130,-90)]
def curve_photo():
    side=np.sqrt(np.abs(width).clip(0,1))*np.where((tc>94)&(tc<103.3),1.15,1.); return side
def photo_gain(): return db(-22)*curve_photo()*gain(*PHOTO)
@voice('photo',lambda: gain((0,-60),(57,-60),(58,-7),(66,-6),(71,-5),(82,-4),(94,-1),(100,-1),(106,-4),(110,-5),(116,-6),(121,-3),(130,-3)))
def photo():
    out=zeros(); n=np.interp(tc,np.r_[0,PASS,130],np.r_[0,np.arange(1,17),16]); grown=1-.62**np.maximum(n,0); behind=S(93.6,96,tc)*(1-S(102.4,104,tc))
    fc=(170+1080*grown**1.6)*(1-.62*behind)*np.where(tc>106,1-.35*S(107,111,tc)*(1-S(113.5,116.4,tc)),1); rough=sat(grown*1.05-.12); g=photo_gain(); loud2=0.
    for r in range(15):
        t,a=light_on(r); win,xs=see_window(r); u=np.arange(36); X=a**2; cen=(X[:,np.argmin(abs(t-74))]*u).sum()/max(X[:,np.argmin(abs(t-74))].sum(),1e-9); Z=np.zeros((3,2,NC),np.complex64)
        for c in range(12):
            gl,gr=pan(xs[c]*.82); w=win[c]*g
            for s in range(3):
                q=3*c+s
                if a[q].max()<2e-3: continue
                e=np.interp(tc,t,a[q])*w*np.exp(1j*(TAU*(q-cen)*THETA-np.pi*LINES*(q-17.5)**2/36)); Z[s,0]+=(e*gl).astype(np.complex64); Z[s,1]+=(e*gr).astype(np.complex64)
        loud2=loud2+(np.abs(Z)**2).sum((0,1))
        strings(out,STR[r],Z*tilt(STR[r]),fc,rough,100+r,p=1.05+.12*sat((130-STR[r])/60),yields=.22)
    breath(out,np.sqrt(loud2)*grown**2*(fc/1070)**.7,.030,900); return out
def first_tone():
    a=np.zeros(NC)
    for n,Tk in enumerate(PASS,1): u=tc-Tk; m=u>0; a[m]+=PUSH[n-1]*(1-np.exp(-u[m]/.05))*np.exp(-u[m]/RING[n-1])*np.sqrt(SHARE[n])
    return a/LEVEL*tilt(E4)*photo_gain()
# ================================================================ one pixel, three lamps
sys.path.insert(0,ROOT+'/tools')
def threads_module(): import sound_threads; return sound_threads
FIRST={}
lamp_space=lambda: np.where(tc<42,.1*(D1/.1)**zq,.1)                                             # Hz between two lamps: a tenth when the pixel is a point, 36.67 (D, the root of everything) when it fills the frame
frame_x=np.interp(tc,fa('t'),[(r['key'][0]-r['win'][0])/(r['win'][2]*.8) for r in R_])               # where the lit pixel is in the frame, -1..1
@voice('pixel',lambda: gain((0,-90),(40,-90),(47,-9),(54,-5),(58,-4),(61,-3),(66,-90),(130,-90)))
def pixel():
    out=zeros(); cov=threads_module().cover(globals()); f=lamp_space(); g=gain((0,-90),(1.98,-90),(2.0,-46),(2.7,-31),(6,-30),(9.5,-27),(13,-26.5),(17,-30.5),(22,-32),(28,-32.5),(32,-30),(38,-30),(44,-36),(52,-33),(55.5,-29),(57.9,-37),(58.2,-90),(130,-90))+first_tone()
    x=.82*frame_x
    for s in (-1,0,1):
        a=g*(1. if s==0 else .28+.55*S(.25,.9,zq)*1.)*cov[s+1]*(1. if s==0 else 1-S(57,58.05,tc)); FIRST['rgb'[s+1]]=a; FIRST['f']=f; FIRST['x']=x; l,r=pan(x+s*.78*S(.45,1,zq)); glide(out,E4+s*f,a*l,a*r,0. if s==0 else .4*s,0,NC,1.)
    return out
# ================================================================ the threads: strings of light, touched by a lamp that drifts past
@voice('threads',lambda: gain((0,-90),(14,-24),(30,-20),(40,-10),(130,-10)))
def threads(): return threads_module().render(globals())
# ================================================================ the pattern: strings of the glass, touched one after another as the frame opens over them
@njit(fastmath=True,cache=True)
def pluck(out,n0,f,a,tau,att,l,r,ph):
    n1=min(out.shape[1],n0+int(tau*48000*9)); w=2*np.pi*f/48000; cw,sw=np.cos(w),np.sin(w); c,s=np.cos(ph),np.sin(ph); d=np.exp(-1/(tau*48000)); e=a; up=0.; ku=1-np.exp(-1/(att*48000))
    for i in range(n0,n1): up+=(1-up)*ku; v=e*up*s; out[0,i]+=v*l; out[1,i]+=v*r; c,s=c*cw-s*sw,s*cw+c*sw; e*=d
def touch(out,t,F,a,x=0.,tau=3.,att=.012,p=1.6,hmax=9,fc=1200,stiff=1.2e-4):
    l,r=pan(x)
    for h in range(1,hmax+1):
        f=h*F*np.sqrt(1+stiff*h*h);
        if f>7000: break
        pluck(out,int(t*SR),f,a*h**-p/(1+(f/fc)**2)*body(f),tau/h**.75,att/h**.3,float(l),float(r),.3*h)
@voice('pattern',lambda: gain((0,-90),(39,-90),(42,-14),(46,-8),(130,-8)))
def pattern():
    out=zeros(); y0=FM['rows'][int(35/.05)]['win'][1]; t=tc[(tc>30.2)&(tc<42)]; h=half[(tc>30.2)&(tc<42)]
    for r in range(15):
        if r in (7,9): continue                                                                    # C and F are skin. There is no skin yet
        d=abs((1-(r+.5)/7.5)*FM['hh']-y0); k=np.where(h>=d)[0]; t0=t[k[0]] if len(k) else 40.2+.33*(d-FM['hh'])/16
        if r==5: continue
        touch(out,t0,STR[r],.034*tilt(STR[r])**.8/(1+(d/90)**2)*(.9 if r>12 else 1.15 if r>10 else 1),0,tau=2.6*min(1.35,(220/STR[r])**.35),att=.02,fc=900)
    return out
# ================================================================ depth: one more number is one more fifth. The hand's own tone is G; a photograph has no G in it
def bowed(out,F,g,fc,seed,x=0.,det=(0,.17,-.21,.33),rough=.8,wide=.35,p=1.05,lvl=1.):
    Z=np.zeros((3,2,NC),np.complex64)
    for i,d in enumerate(det):
        w=slow1(.35,seed+7*i)*.25+1; l,r=pan(np.clip(x+wide*(i/(len(det)-1)*2-1 if len(det)>1 else 0),-1,1)); e=g*w*np.exp(1j*(TAU*d*tc*(F/98)**.5+i*2.1))/np.sqrt(len(det))
        for s in range(3): Z[s,0]+=(e*l/3).astype(np.complex64); Z[s,1]+=(e*r/3).astype(np.complex64)
    strings(out,F,Z,fc,np.full(NC,rough),seed,p=p,lvl=lvl)
@voice('depth',lambda: gain((0,-90),(40,-30),(43,-9),(50,-4),(58,-3),(130,-3)))
def depth():
    out=zeros(); op=S(40,48,tc)
    for F,k,x,sd in [(18,((39.5,-90),(40.6,-50),(44,-39),(50,-38),(54,-46),(57,-90)),.18,1100),(12,((40.6,-90),(41.6,-50),(45,-37),(50.5,-36),(54,-46),(57,-90)),-.12,1200),(8,((41.4,-90),(42.4,-52),(47.5,-34),(51,-33),(54.4,-46),(57.4,-90)),0,1300),(4,((42.4,-90),(43.4,-54),(48.5,-35),(51.4,-35),(54.4,-48),(57.4,-90)),0,1400),(14,((45.4,-90),(46.4,-52),(50,-39),(51.6,-39),(54,-50),(56,-90)),.32,1500),(21,((46.4,-90),(47.4,-54),(50.8,-41),(51.8,-41),(54,-52),(56,-90)),-.34,1600)]:
        bowed(out,F*F0,gain((0,-90),*k,(130,-90)),420+260*op,sd,x*op,wide=.62*op,rough=.85);          # flat = one point between the ears. Depth = the copies of a string move apart
    return out
# ================================================================ the walk: what the photograph was lighting all along
@voice('body',lambda: gain((0,-90),(80,-6),(130,-4)))
def bodyv():
    out=zeros(); bx=np.interp(tc,fa('t'),fa('body')[:,0])*.8; fc=300+420*S(88,99,tc)*(1-S(101,105,tc))
    for F,k,sd in [(4,((85.6,-90),(86.8,-52),(91,-35),(94.4,-28.5),(99.4,-25),(102.4,-31),(105.4,-50),(107,-90)),2100),(8,((86.4,-90),(87.6,-50),(91.6,-33),(94.4,-27.5),(99.4,-24),(102.4,-31),(105.4,-50),(107,-90)),2200),(6,((89,-90),(90,-54),(94,-37),(99,-32),(102.4,-38),(105,-90)),2300),(16,((92.4,-90),(93.6,-54),(97,-37),(99.6,-33),(102,-40),(104.4,-90)),2400)]:
        bowed(out,F*F0,gain((0,-90),*k,(130,-90)),fc,sd,0.,wide=.42,rough=.95,p=.95)
    return out
# ================================================================ the pearl: the same sound, four times smaller, and mirrored
@voice('pearl',lambda: gain((0,-90),(106,-20),(130,-20)))
def pearl():
    out=zeros(); near=np.interp(tc,fa('t'),1/np.maximum(fa('pearl')[:,2],1)); near=sat((near/near[(tc>111.7)&(tc<113)].mean())); g=np.where((tc>105)&(tc<117.5),near**1.8,0)*S(106.6,108.5,tc)*(1-S(115.6,117,tc))*db(-25); th=-4*(tc-107)*.1
    for r in range(3,13):
        t,a=light_on(r); u=np.arange(36); F=STR[r]*4; cen=(a[:,7400]**2*u).sum()/(a[:,7400]**2).sum(); ZL=np.zeros(NC,complex); ZR=np.zeros(NC,complex)
        for q in range(36):
            if a[q].max()<2e-3: continue
            e=np.interp(tc,t,a[q])*np.exp(1j*(TAU*(q-cen)*th+2*np.pi*(q-17.5)**2/36)); l,R=pan(-(q-17.5)/18*.22); ZL+=e*l; ZR+=e*R
        for h,w in ((1,1.),(2,.09)):
            br=1+.05*slow1(5,3000+r*3+h); k=g*w*tilt(F)*(1/(1+(F*h/1500)**2)); partial(out,(ZL*k*br).astype(np.complex64),(ZR*k*br).astype(np.complex64),round(F*h*T)/T,rng(3100+r).uniform(0,TAU),int(105*CR),int(118*CR))
    return out
# ================================================================ the dive: the same tone, enlarged until it is samples
OCT=np.interp(np.arange(0,14),dive[(tc>116.6)&(tc<127.2)],tc[(tc>116.6)&(tc<127.2)])                    # the instants at which the picture has doubled once more
def sampled(x):
    x=x.astype(np.float64); y=x.copy(); cuts=list(OCT[1:6])+[OCT[5]+.35]; pads=.06
    for i in range(5):
        a,b=cuts[i],cuts[i+1]; R=D4*2**(5-i); h=np.zeros_like(x); i0,i1=int((a-pads)*SR),int((b+pads)*SR); n=np.arange(i0,i1); q=n/SR*R; k=np.floor(q); f=q-k; w=S(0,min(.9,max(.10,1.3*R/SR)),f)
        at=lambda P: x[:,np.floor(P).astype(int)]*(1-(P%1))+x[:,np.floor(P).astype(int)+1]*(P%1)
        z=at((k-1)/R*SR)*(1-w)+at(k/R*SR)*w; t=n/SR; m=S(a-pads,a+pads,t)*(1-S(b-pads,b+pads,t)) if i<4 else S(a-pads,a+pads,t); y[:,i0:i1]=y[:,i0:i1]*(1-m)+z*m
    return y.astype(np.float32)
@voice('dive',lambda: gain((0,-90),(117,-30),(119,-16),(122,-20),(125,-34),(130,-90)))
def divev():
    out=zeros(); lp=[]; n=np.arange(N); t=n/SR
    # e = 5: two samples a period are a square wave, just when the picture turns to squares. From there on the tone itself is drawn larger: an octave down for every doubling
    f=D4; edges=list(OCT)+[OCT[-1]+.82,OCT[-1]+1.7]; ph=0.
    for e in range(5,15):
        a,b=edges[e]-(.75 if e==5 else 0),edges[e+1] if e+1<len(edges) else edges[e]+.9; F=D4/2**(e-5); i0,i1=int(a*SR),int(b*SR); m=np.arange(i0,i1); q=ph+(m-i0)*F/SR; ph=ph+(i1-i0)*F/SR
        if e>=9: ph=0.; continue
        z=np.zeros(i1-i0); H=int(min(2600,9*F+700)/F);
        for h in range(1,H+1,2): z+=np.sin(TAU*h*q)/h/(1+(h*F/1100)**2)**.8
        w=np.minimum(1,np.minimum((m-i0)/((.75 if e==5 else .02)*SR),(i1-m)/(.02*SR))); z*=w*db(-33.5-.9*(e-5)); out[0,i0:i1]+=z.astype(np.float32); out[1,i0:i1]+=z.astype(np.float32)
    return out
TICKS=[]
@voice('ticks',lambda: gain((0,-60),(2,-60),(130,-34)))
def ticks():
    out=zeros();
    def tick(t,a,x=0.,step=0.):
        l,r=pan(x); i=int(round(t*SR)); out[0,i]+=a*l; out[1,i]+=a*r; TICKS.append((t,a,x))
        if step: n=np.arange(int(.06*SR)); q,z=.0028*SR,.011*SR; y=(np.exp(-n/q)-q/z*np.exp(-n/z))*(1-np.exp(-n/2.5))*step; out[0,i:i+len(n)]+=y*l; out[1,i:i+len(n)]+=y*r        # an edge of the square wave, now that they come one by one: up, down, up
    tick(2.0,.17)                                                                                   # one pixel. One sample
    edges=list(OCT)+[OCT[-1]+.82,OCT[-1]+1.7]; n=16; k=0
    for e in range(9,14):                                                                           # 16, 8, 4, 2, 1
        a,b=edges[e],edges[e+1]
        for i in range(n): tick(a+(b-a)*i/n,.05+.022*(e-9) if e<13 else .17,[-.8,0,.8][k%3] if e<13 else 0.,(-1)**k*.115*.80**(e-9) if e<13 else 0.); k+=1
        n//=2
    return out
# ================================================================ the room
def room():
    """the tail: noise that dies at its own speed in every octave, darker as it goes, the two ears one below 150 Hz. Before it, the first answers: the hand's own distances, 18 to 165 mm of air there and back, a millimetre a third of a millisecond"""
    L=int(7.5*SR); t=np.arange(L)/SR; r=rng(77); W=r.standard_normal((2,L)); f=np.fft.rfftfreq(L,1/SR); X=np.fft.rfft(W,axis=1); mono=1/(1+(f/170)**4); X=np.stack([X[0],X[0]*np.sqrt(mono)*1+X[1]*np.sqrt(1-mono)]) ; out=np.zeros((2,L)); cs=[31.5*2**(i*.5) for i in range(20)]; rt=np.interp(np.log2(cs),np.log2([30,60,125,250,500,1000,2000,4000,8000,20000]),[4.2,5.2,5.6,5.4,5.0,4.2,3.0,1.7,.9,.4]); lev=np.interp(np.log2(cs),np.log2([30,60,125,250,500,1000,2000,4000,8000,20000]),[-12,-5,-1,0,0,-1.5,-4,-8,-14,-24])
    for c,q,l in zip(cs,rt,lev): b=np.exp(-.5*(np.log2(np.maximum(f,1)/c)/.25)**2); y=np.fft.irfft(X*b,L,axis=1); out+=y*(10**(-3*t/q))*db(l)
    out*=(1-np.exp(-t/.045)); H2=np.abs(np.fft.rfft(out,axis=1))**2; out/=np.sqrt(H2[:,(f>100)&(f<1000)].mean()); rr=rng(78)
    for i in range(46): d=2*(18+147*rr.beta(1.4,2.2))/3000.; k=int((d+rr.uniform(0,.004))*SR); a=.10*np.exp(-d/.05)*rr.choice([-1,1]); x=rr.uniform(-1,1); l_,r_=pan(x); out[0,k]+=a*l_; out[1,k]+=a*r_
    return out
def kweight(x):
    from scipy.signal import lfilter
    y=lfilter([1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585],x); return lfilter([1,-2,1],[1,-1.99004745483398,.99007225036621],y)
def lufs(x,win=.4):                                                                               # every 100 ms
    p=np.stack([np.add.reduceat(kweight(c)**2,np.arange(0,N,SR//10)) for c in x]).sum(0)/(SR//10); k=int(win*10); return -.691+10*np.log10(np.convolve(np.r_[p[-k:],p,p[:k]],np.ones(k)/k,'same')[k:-k]+1e-12)
ARC=[(0,-90),(2,-42),(3,-35),(6,-33.5),(9.5,-31),(13,-28.5),(18,-29),(24,-27),(29.5,-25.5),(32.5,-28.5),(36,-28.5),(40.5,-30.5),(45,-27.5),(50.5,-23.5),(53,-26),(55,-31),(57.2,-35),(57.9,-41),(58.4,-29),(60.3,-29.5),(62.8,-27.3),(65.5,-25),(68,-22.5),(70.8,-19.5),(73.2,-18.8),(75.4,-20.5),(78.4,-18.2),(80.6,-22),(82.6,-28),(84.6,-26.5),(88.5,-22.5),(91.5,-24),(94,-25.5),(96.5,-21),(99.2,-17.8),(101.6,-21),(103.3,-26),(105.6,-23.5),(108.5,-26.5),(111,-28),(113.4,-28),(115.4,-25.5),(117,-23.5),(119.5,-27),(121.2,-29),(123,-31.5),(125,-40),(127.5,-52),(130,-90)]
CTR=31.5*2**(np.arange(26)/3)
def thirds(x):                                                                                    # voices x 100 ms x third octaves
    n=8192; w=np.hanning(n); f=np.fft.rfftfreq(n,1/SR); idx=np.clip(np.searchsorted(CTR*2**(1/6),f),0,25); o=np.zeros((T*10,26)); X=np.pad(x,((0,0),(n//2,n)))
    for a in range(0,T*10,100): k=np.arange(a,min(T*10,a+100)); P=(np.abs(np.fft.rfft(np.stack([X[:,q*(SR//10)+SR//20:q*(SR//10)+SR//20+n] for q in k])*w,axis=2))**2).sum(1); o[k]=np.stack([np.bincount(idx,p,26) for p in P])
    return o/(w.sum()/2)**2
def fader(mix):
    """the hand on the fader. It moves slowly (1 s) and only so far (9 dB): it writes the arc, the voices keep their own breathing"""
    from scipy.ndimage import gaussian_filter1d as gf
    t=np.arange(T*10)/10+.05; L=lufs(mix); a=np.array(ARC); want=np.interp(t,a[:,0],a[:,1]); d=np.clip(gf(np.where(L>-75,want-L,0),9,mode='wrap'),-12,9); d[(t<1.9)|(t>128.5)]=0; d=gf(d,5,mode='wrap'); np.savez(WK+'fader.npz',t=t,want=want,had=L,moved=d); return db(np.interp(np.arange(N)/SR,t,d))
def convolve(x,h): H=np.fft.rfft(np.pad(h,((0,0),(0,N-h.shape[1]))),axis=1); return np.fft.irfft(np.fft.rfft(x,axis=1)*H,N,axis=1)
def main():
    if 'photo' in STEM: STEM['photo']=sampled(STEM['photo'])
    dry=np.zeros((2,N)); wet=np.zeros((2,N)); na=np.arange(N)/SR
    for k,v in STEM.items(): dry+=v; s=np.interp(na,tc,SEND[k]()); wet+=v*s
    log('mix'); ir=room().astype(np.float32); w=convolve(wet.astype(np.float32),ir); STEM['room']=w.astype(np.float32); mix=dry+w; one=STEM['pixel']+convolve((STEM['pixel']*np.interp(na,tc,SEND['pixel']())).astype(np.float32),ir) if 'pixel' in STEM else np.zeros((2,N)); mix=mix-STEM['ticks'] if 'ticks' in STEM else mix
    f=np.fft.rfftfreq(N,1/SR); clean=lambda y: np.fft.irfft(np.fft.rfft(y,axis=1)*(1/np.sqrt(1+(27/np.maximum(f,1e-3))**4)*1/np.sqrt(1+(f/15500)**8)),N,axis=1); mix=clean(mix); one=clean(one)         # nothing below hearing, nothing the mp3 would trip over
    np.savez(WK+'loud.npz',**{k:lufs(v) for k,v in STEM.items()}); np.savez(WK+'thirds.npz',**{k:thirds(v) for k,v in STEM.items()}); move=fader(mix); return mix*move,one*move,move
def write(mix,path):
    d=(rng(9).random(mix.shape)-rng(10).random(mix.shape))/32768/256                                   # 24 bit, so hardly any dither is needed
    y=np.clip(np.round((mix+d)*8388607),-8388608,8388607).astype('<i4').T.reshape(-1); b=y.view(np.uint8).reshape(-1,4)[:,:3].tobytes()
    with wave.open(path,'wb') as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(b)
def loud(path):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',path,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; g=lambda k: float(r[r.rindex('Summary:'):].split(k)[1].split()[0]); return g('I:'),g('Peak:'),g('LRA:')
def export_first(move,g):
    """the first tone as curves, 50 a second, for src/modules/sound.js: level of the three lamps (dB, 8 bit), their spacing (Hz), how much of them the room hears"""
    t=np.arange(2.,74.,.02); at=lambda y: np.interp(t,tc,y); mv=np.interp(t,np.arange(N)/SR,move)*g; o=[np.clip(np.round((20*np.log10(np.maximum(at(FIRST[k])*mv,1e-6))+90)*3),0,255).astype(np.uint8) for k in 'rgb']
    np.savez(WK+'first.npz',level=np.stack(o),space=np.clip(np.round(np.log2(at(FIRST['f'])/.05)*6000),0,65535).astype(np.uint16),send=np.clip(np.round((20*np.log10(np.maximum(at(SEND['pixel']()),1e-6))+90)*2.5),0,255).astype(np.uint8),side=np.round(at(FIRST['x'])*-100/(.545*.82)).clip(0,100).astype(np.uint8))
if __name__=='__main__':
    mix,one,move=main(); tick=STEM.get('ticks',0); pk=np.abs(mix).max(); tmp=WK+'tmp.wav'; k=min(1,.8/pk); write(mix*k,tmp); I,_,_=loud(tmp); g=db(-20-I)*k; np.save(WK+'gain.npy',g); log('integrated',round(I,1),'gain dB',round(20*np.log10(g),1),'sample peak',round(20*np.log10(pk*g),1))
    write(mix*g+tick,ROOT+'/work/score.wav'); log('score.wav, everything',loud(ROOT+'/work/score.wav')); write((mix-one)*g+tick,tmp)
    if 'pixel' in STEM: export_first(move,g)
    if not DRAFT:
        for a,b in ((tmp,ROOT+'/data/score.mp3'),(ROOT+'/work/score.wav',ROOT+'/work/score_full.mp3')): subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',a,'-c:a','libmp3lame','-b:a','160k','-map_metadata','-1',b],check=True); log(b.split('eigen/')[-1],os.path.getsize(b),loud(b))
    os.remove(tmp)
