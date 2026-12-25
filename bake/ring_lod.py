"""Blender: lighter versions of the ring, for the page and for the light bake."""
import bpy, numpy as np, sys
from decode import *
def dec(name,ratio):
    m=mesh(name); bpy.ops.wm.read_factory_settings(use_empty=True)
    # weld by position so that the decimator sees one closed surface
    P=m['position']; key=np.round(P*1e4).astype(np.int64); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel(); Q=np.zeros((len(u),3)); np.add.at(Q,inv,P); Q/=np.bincount(inv)[:,None]
    F=inv[m['index']]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
    me=bpy.data.meshes.new('m'); me.from_pydata(Q.tolist(),[],F.tolist()); me.validate(); o=bpy.data.objects.new('m',me); bpy.context.scene.collection.objects.link(o)
    d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles()
    p=np.array([v.co[:] for v in e.vertices],np.float32); f=np.array([t.vertices[:] for t in e.loop_triangles],np.int32)
    # normals: taken from the dense surface at the nearest point
    from scipy.spatial import cKDTree
    n=m['normal'][cKDTree(P).query(p)[1]]; return p,n.astype(np.float32),f
out={}
for tag,g,q in (('hi',.17,.36),('lo',.022,.03)):
    for nm,r in (('gold',g),('pearl',q)):
        p,n,f=dec(nm,r); out[f'{nm}_{tag}_p']=p; out[f'{nm}_{tag}_n']=n; out[f'{nm}_{tag}_f']=f; print(nm,tag,len(p),'verts',len(f),'tris')
np.savez('../work/ring_lod.npz',**out)
