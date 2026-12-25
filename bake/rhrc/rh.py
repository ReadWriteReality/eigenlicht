import ctypes, numpy as np, os
_l=ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'librhrc.so'))
def solve(scene):
    s=np.ascontiguousarray(scene,np.float32); N=s.shape[0]; o=np.empty((N,N,3),np.float32)
    _l.solve(s.ctypes.data_as(ctypes.c_void_p),N,o.ctypes.data_as(ctypes.c_void_p)); return o
