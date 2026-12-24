# Shared kit for landmark models: s along the front (0 = centre of the entrance block), o outwards, z up, metres.
import numpy as np, math, subprocess, struct, zlib
T=[]
def lin(h): h=h.lstrip('#'); return tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))
WALL=lin('e4e0d6'); DARK=lin('17120f'); TRIM=lin('2b1f1a'); TILE=lin('b4552b'); WOOD=lin('5a3222'); GLASS=lin('1b2028'); STONE=lin('b9a487'); NAVY=lin('26304a'); CREAM=lin('d8cdb4')
def P(s,z,o): return (s,o,z)
def tri(a,b,c,col,mat=0,uv=(0,)*6): T.append([*a,*b,*c,*col,mat,*uv])
def quad(a,b,c,d,col,mat=0): tri(a,b,c,col,mat); tri(a,c,d,col,mat)
def pic(a,b,c,d,u0,v0,u1,v1): tri(a,b,c,(1,1,1),2,(u0,v1,u1,v1,u1,v0)); tri(a,c,d,(1,1,1),2,(u0,v1,u1,v0,u0,v0))
def box(s0,s1,z0,z1,o0,o1,col,mat=0):
    for o in (o0,o1): quad(P(s0,z0,o),P(s1,z0,o),P(s1,z1,o),P(s0,z1,o),col,mat)
    for s in (s0,s1): quad(P(s,z0,o0),P(s,z0,o1),P(s,z1,o1),P(s,z1,o0),col,mat)
    for z in (z0,z1): quad(P(s0,z,o0),P(s1,z,o0),P(s1,z,o1),P(s0,z,o1),col,mat)
class Face:
    """A wall plane from ground point a to b (s,o); q runs along it, d outwards (to the right of a->b seen from above is outside)."""
    def __init__(f,a,b): f.a=a; f.L=math.hypot(b[0]-a[0],b[1]-a[1]); f.u=((b[0]-a[0])/f.L,(b[1]-a[1])/f.L); f.n=(-f.u[1],f.u[0])
    def p(f,q,z,d=0.): return (f.a[0]+f.u[0]*q+f.n[0]*d,f.a[1]+f.u[1]*q+f.n[1]*d,z)
    def q(f,q0,q1,z0,z1,d,col,mat=0): quad(f.p(q0,z0,d),f.p(q1,z0,d),f.p(q1,z1,d),f.p(q0,z1,d),col,mat)
    def bar(f,q0,q1,z0,z1,d0,d1,col):
        f.q(q0,q1,z0,z1,d1,col); quad(f.p(q0,z1,d0),f.p(q1,z1,d0),f.p(q1,z1,d1),f.p(q0,z1,d1),col); quad(f.p(q0,z0,d0),f.p(q1,z0,d0),f.p(q1,z0,d1),f.p(q0,z0,d1),col)
        for q in (q0,q1): quad(f.p(q,z0,d0),f.p(q,z0,d1),f.p(q,z1,d1),f.p(q,z1,d0),col)
    def wall(f,z0,z1,holes=(),col=WALL,q0=0.,q1=None):
        """holes: (q0,q1,z0,z1,kind)"""
        q1=f.L if q1 is None else q1; xs=sorted({q0,q1,*[h[0] for h in holes],*[h[1] for h in holes]}); zs=sorted({z0,z1,*[h[2] for h in holes],*[h[3] for h in holes]})
        for a,b in zip(xs,xs[1:]):
            run=None
            for c,d in zip(zs,zs[1:]):
                if any(h[0]<(a+b)/2<h[1] and h[2]<(c+d)/2<h[3] for h in holes):
                    if run: f.q(a,b,run[0],run[1],0,col); run=None
                else: run=[run[0],d] if run else [c,d]
            if run: f.q(a,b,run[0],run[1],0,col)
        for h in holes: f.fill(*h,col=col)
    def fill(f,a,b,c,d,kind,col=WALL):
        D={'open':1.6,'shut':.1}.get(kind,.24)
        for q in (a,b): quad(f.p(q,c,0),f.p(q,c,-D),f.p(q,d,-D),f.p(q,d,0),col)
        for z in (c,d): quad(f.p(a,z,0),f.p(b,z,0),f.p(b,z,-D),f.p(a,z,-D),col)
        if kind=='none': return
        if kind=='shut' or kind=='shutters':          # louvred timber shutters
            f.q(a,b,c,d,-D,WOOD if f.brown else DARK); W_=WOOD if f.brown else lin('2a2522'); m=(a+b)/2
            if kind=='shutters': w=(b-a)*.5; sides=[(a-w,a),(b,b+w)]; f.q(a,b,c,d,-D+.01,GLASS,1); dd=.06
            else: sides=[(a,m),(m,b)]; dd=.0
            for x0,x1 in sides:
                f.bar(x0+.02,x1-.02,c,d,dd-.05,dd,W_)
                n=max(4,int((d-c)/.13))
                for i in range(1,n): z=c+(d-c)*i/n; quad(f.p(x0+.09,z-.045,dd+.035),f.p(x1-.09,z-.045,dd+.035),f.p(x1-.09,z+.03,dd+.004),f.p(x0+.09,z+.03,dd+.004),tuple(v*1.5 for v in W_))
            return
        if kind=='lattice':                           # pierced screen
            f.q(a,b,c,d,-D,DARK); n=max(2,round((b-a)/.32)); m=max(2,round((d-c)/.32))
            for i in range(n+1): q=a+(b-a)*i/n; f.bar(q-.03,q+.03,c,d,-.12,-.05,TRIM)
            for i in range(m+1): z=c+(d-c)*i/m; f.bar(a,b,z-.03,z+.03,-.12,-.05,TRIM)
            return
        if kind=='grille':
            f.q(a,b,c,d,-D,DARK)
            for i in range(int((b-a)/.2)+1): q=a+.05+i*.2; f.q(q-.025,q+.025,c,d,-.06,TRIM)
            for z in (c+.06,(c+d)/2,d-.06): f.bar(a,b,z-.04,z+.04,-.1,-.03,TRIM)
            return
        if kind=='door':
            f.q(a,b,c,d,-D,GLASS,1); fr=TRIM; m=(a+b)/2
            for q in (a+.05,m,b-.05): f.bar(q-.05,q+.05,c,d,-D,-D+.08,fr)
            for z in (c+.05,c+(d-c)*.36,c+(d-c)*.76,d-.05): f.bar(a,b,z-.05,z+.05,-D,-D+.08,fr)
            for k in range(1,6):
                for s0,s1 in ((a,m),(m,b)): q=s0+(s1-s0)*k/6; f.q(q-.015,q+.015,c,c+(d-c)*.76,-D+.05,fr)
            return
        if kind=='open': f.q(a,b,c,d,-D,col); return
        f.q(a,b,c,d,-D,GLASS,1); f.bar(a,b,c,c+.06,-D,-D+.06,TRIM); f.bar(a,b,d-.06,d,-D,-D+.06,TRIM)
        for q in ((a+b)/2,a+.03,b-.03): f.bar(q-.03,q+.03,c,d,-D,-D+.06,TRIM)
    brown=False
def ring(s0,s1,o0,o1): return [(s0,o1),(s1,o1),(s1,o0),(s0,o0)]     # front-left, front-right, back-right, back-left
def faces(s0,s1,o0,o1):
    r=[(s1,o1),(s0,o1),(s0,o0),(s1,o0)]
    # each wall is given left-to-right as seen from outside
    F=[Face((s0,o1),(s1,o1)),Face((s1,o1),(s1,o0)),Face((s1,o0),(s0,o0)),Face((s0,o0),(s0,o1))]; return F
def tiles(a,b,c,d,col=TILE):
    """Roof slope a-b (eave) to c-d (ridge): rounded clay-tile ribs as geometry."""
    a,b,c,d=[np.array(v,float) for v in (a,b,c,d)]
    quad(tuple(a),tuple(b),tuple(c),tuple(d),col,6)
def hip(s0,s1,o0,o1,z,rise,inset,ov=1.2,flare=.35,eave=.32,sides='FRBL',col=TILE):
    """Hipped roof band with overhang, dark eaves and a slightly flared foot. inset = how far in the top edge sits (s,o)."""
    A=[(s0-ov,o1+ov),(s1+ov,o1+ov),(s1+ov,o0-ov),(s0-ov,o0-ov)]
    B=[(s0+inset[0],o1-inset[1]),(s1-inset[0],o1-inset[1]),(s1-inset[0],o0+inset[1]),(s0+inset[0],o0+inset[1])]
    W=[(s0,o1),(s1,o1),(s1,o0),(s0,o0)]
    zz=z-ov*.28
    for k,nm in enumerate('FRBL'):
        if nm not in sides: continue
        a,b=A[k],A[(k+1)%4]; c,d=B[(k+1)%4],B[k]; t=.32
        m0=tuple(a[i]+(d[i]-a[i])*t for i in (0,1)); m1=tuple(b[i]+(c[i]-b[i])*t for i in (0,1)); zm=zz+eave+(rise+ov*.28)*(t-.07*flare/.35)
        quad((*a,zz+eave),(*b,zz+eave),(*m1,zm),(*m0,zm),col,6); quad((*m0,zm),(*m1,zm),(*c,z+eave+rise),(*d,z+eave+rise),col,6)
        quad((*a,zz),(*b,zz),(*b,zz+eave),(*a,zz+eave),TRIM); w0,w1=W[k],W[(k+1)%4]
        quad((*a,zz),(*b,zz),(*w1,z),(*w0,z),tuple(v*.9 for v in TRIM))
    for k in range(4):                                # hip ridges
        if 'FRBL'[k] in sides and 'FRBL'[k-1] in sides: t=.32; M=tuple(A[k][i]+(B[k][i]-A[k][i])*t for i in (0,1)); zm=zz+eave+(rise+ov*.28)*(t-.07*flare/.35); ridge((*A[k],zz+eave),(*M,zm)); ridge((*M,zm),(*B[k],z+eave+rise))
    return B,z+eave+rise
def ridge(a,b,r=.12):
    a,b=np.array(a,float),np.array(b,float); u=(b-a)/np.linalg.norm(b-a); w=np.cross(u,(0,0,1)); w/=np.linalg.norm(w); v=np.cross(w,u)
    q=[w*r,w*r*.7+v*r,-w*r*.7+v*r,-w*r]
    for i in range(3): quad(tuple(a+q[i]),tuple(b+q[i]),tuple(b+q[i+1]),tuple(a+q[i+1]),tuple(c*.8 for c in TILE))
def lean(s0,s1,oe,ow,ze,zw,eave=.25,ov=.35):
    """Lean-to tiled roof: eave line at oe (height ze) up to the wall line ow (height zw)."""
    quad(P(s0-ov,ze+eave,oe),P(s1+ov,ze+eave,oe),P(s1+ov,zw+eave,ow),P(s0-ov,zw+eave,ow),TILE,6)
    quad(P(s0-ov,ze,oe),P(s1+ov,ze,oe),P(s1+ov,ze+eave,oe),P(s0-ov,ze+eave,oe),TRIM); quad(P(s0-ov,ze,oe),P(s1+ov,ze,oe),P(s1+ov,zw,ow),P(s0-ov,zw,ow),TRIM)
    for s in (s0-ov,s1+ov): quad(P(s,ze,oe),P(s,zw,ow),P(s,zw+eave,ow),P(s,ze+eave,oe),TRIM)
def cyl(s,o,z0,z1,r,col,n=20,r1=None):
    r1=r if r1 is None else r1
    for i in range(n):
        p,q=2*math.pi*i/n,2*math.pi*(i+1)/n; quad(P(s+r*math.cos(p),z0,o+r*math.sin(p)),P(s+r*math.cos(q),z0,o+r*math.sin(q)),P(s+r1*math.cos(q),z1,o+r1*math.sin(q)),P(s+r1*math.cos(p),z1,o+r1*math.sin(p)),col)
def bake(name):
    A=np.array(T,float); V=A[:,:9].reshape(-1,3,3); col=A[:,9:12]; mat=A[:,12].astype(int); uv=A[:,13:19].reshape(-1,3,2)
    g=np.cross(V[:,1]-V[:,0],V[:,2]-V[:,0]); ar=np.linalg.norm(g,axis=1); ok=ar>1e-7; V,col,mat,uv,g,ar=V[ok],col[ok],mat[ok],uv[ok],g[ok],ar[ok]; n=g/ar[:,None]
    gz=np.array([[[-300,-300,0],[300,-300,0],[300,300,0]],[[-300,-300,0],[300,300,0],[-300,300,0]]],float); np.concatenate([V,gz]).astype(np.float32).tofile('t.bin')
    c=V.mean(1,keepdims=True); q=V+(c-V)*np.minimum(.12,.05/np.maximum(np.linalg.norm(c-V,axis=2,keepdims=True),1e-6)+.02)
    def ao(pts,nn): np.concatenate([pts,nn],1).astype(np.float32).tofile('q.bin'); subprocess.check_call(['./ao','t.bin','q.bin','o.bin','256','5']); return np.fromfile('o.bin',np.float32)
    O=[ao(q.reshape(-1,3),np.repeat(n*k,3,0)).reshape(-1,3) for k in (1,-1)]; C=[ao(c[:,0],n*k) for k in (1,-1)]
    f=O[1].mean(1)+C[1]>O[0].mean(1)+C[0]; n[f]*=-1; a=np.where(f[:,None],O[1],O[0]); mid=np.where(f,C[1],C[0]); hid=np.maximum(a.max(1),mid)<.02; a=np.maximum(a,.75*mid[:,None])
    a=np.clip(.2+.95*a,0,1); big=(ar/2>1.2)&(np.abs(n[:,2])<.1); a[big]=np.maximum(a[big],np.maximum(.55,mid[big,None]*.98)); a[mat==1]=1; a[mat==2]=1
    V,col,mat,uv,n,a=[x[~hid] for x in (V,col,mat,uv,n,a)]; mm={0:21,1:1,2:15,6:3}
    Q=np.zeros(len(V)*3,dtype=[('p','<i2',3),('n','i1',2),('c','u1',3),('m','u1'),('t','u1',2),('nz','i1'),('x','u1')]); assert np.abs(V).max()*250<32767,np.abs(V).max()
    Q['p']=np.round(V.reshape(-1,3)*250); N=np.repeat(n,3,0); Q['n']=np.round(N[:,:2]*127); Q['nz']=np.round(N[:,2]*127); Q['c']=np.round(np.clip((np.repeat(col,3,0)*a.reshape(-1,1))**(1/2.2),0,1)*255); Q['m']=[mm[m] for m in np.repeat(mat,3)]; Q['t']=np.round(np.clip(uv.reshape(-1,2),0,1)*255)
    b=struct.pack('<Iffff',len(Q),1,0,0,0)+Q.tobytes(); open(name+'.bin','wb').write(b); print(name,len(V),'tris',len(b),'gz',len(zlib.compress(b)),'size',V.reshape(-1,3).min(0).round(1),V.reshape(-1,3).max(0).round(1))
