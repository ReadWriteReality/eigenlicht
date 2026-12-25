"""Pack the numbers jewel.js carries: the pearl's light matrix (rank 12). Delta along vertices, byte planes, gzip, base64."""
import base64,re,gzip,numpy as np
B='/home/claude/jw/blob/'; g=np.fromfile(B+'goldn.i16',np.int16).reshape(-1,2); u=np.fromfile(B+'pu.i8',np.int8).reshape(-1,12); v=np.fromfile(B+'pv.i8',np.int8).reshape(12,12,180,3); s=np.loadtxt(B+'ps.txt')
parts=[]
e=(np.diff(u.astype(np.int32),axis=0,prepend=np.zeros((1,12),np.int32))&255).astype(np.uint8); parts.append(e.T.tobytes()); parts.append(v.transpose(1,0,3,2).tobytes())      # rank, key, colour, tent
raw=b''.join(parts); z=gzip.compress(raw,9); b=base64.b64encode(z).decode(); f='/home/claude/eigen/src/modules/jewel.js'; t=open(f).read()
t=re.sub(r"const DATA = '[^']*';","const DATA = '"+b+"';",t); t=re.sub(r"const SCALE = \[[^\]]*\];","const SCALE = ["+', '.join('%.5g'%x for x in s)+"];",t); open(f,'w').write(t); print('raw',len(raw),'gz',len(z),'base64',len(b),'file',len(t),[len(p) for p in parts])
