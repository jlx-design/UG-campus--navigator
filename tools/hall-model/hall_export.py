import numpy as np, subprocess, struct, re, zlib
s=open('scene.py').read().replace('/tmp/archtest/atlas4.jpg','/home/claude/bake/atlas4.jpg')
s=s[:s.index('# plants')].replace('n=max(6,int((b-a)/.24))','n=max(5,int((b-a)/.3))')
s=s.replace("for i in range(n+1): s=a+(b-a)*i/n; box(s-.016,s+.016,z0,z1,-.1,-.05,METAL)","for i in range(n+1): s=a+(b-a)*i/n; quad(P(s-.018,z0,-.06),P(s+.018,z0,-.06),P(s+.018,z1,-.06),P(s-.018,z1,-.06),METAL)")
s=s.replace("box(a,b,z-.014,z+.014,-.11,-.06,METAL)","quad(P(a,z-.016,-.055),P(b,z-.016,-.055),P(b,z+.016,-.055),P(a,z+.016,-.055),METAL)")
s=s.replace("n=80\n","n=96\n")
i=s.index("def wing"); j=s.index("# left wing")
exec(s[:j].split("# wall with real openings")[0]); L=float(np.linalg.norm(p1-p0))
# switch to building coordinates (along the front, outwards, up) once the tower has been solved from the picture
exec("PJ=2.2\n"+s[s.index("def s_front"):s.index("# front wall of the tower")].split("a0,a1=")[0].split("\n# left wing")[0] if False else "PJ=2.2\n"+s[s.index("def s_front"):s.index("TA,TB=s_front(792),s_front(988)")]+"TA,TB=s_front(792),s_front(988)")
P=lambda s_,z,o=0.:(s_,o,z)
T.clear()
body=s[s.index("# wall with real openings"):]
body=re.sub(r"L=np\.linalg\.norm\(p1-p0\)\n.*\n","",body); body=body[:body.index("def s_front")]+body[body.index("TA,TB=s_front(792),s_front(988)")+len("TA,TB=s_front(792),s_front(988)"):] if "def s_front" in body else body
exec(body)
front=len(T)
# back of the building: the same bays, mirrored (nobody has given us a picture of the back)
D0=13.2; keep=list(T); T.clear()
wing(0,L,1,1117*L/TA if False else 1,2,530,[],[],[]) if False else None
S=TA; k=0
rows=[(30,95),(150,215),(270,340)]
nb=3
for q in range(nb):
    a,b=L*q/nb,L*(q+1)/nb
    wing(a,b,1,1117,2,530,[(12,147,rows),(402,541,rows),(557,695,rows),(947,1058,rows)],[(x,y,28,17) for y in (45,163,285,406) for x in (178,219,302,343,727,769,848,889)],[(7,147,397,491),(402,541,397,491),(557,695,397,491),(950,1058,397,491)])
back=[]
for t in T:
    v=np.array(t[:9]).reshape(3,3); v[:,0]=L-v[:,0]; v[:,1]=-D0-v[:,1]; back.append([*v.ravel(),*t[9:]])
T.clear(); T.extend(keep+back)
for e in (0,L):
    for a,b in ((0,H),): quad(P(e,a,0),P(e,a,-D0),P(e,b,-D0),P(e,b,0),WALL)
    tri(P(e,H,.0),P(e,H,-D0),P(e,H+3.0,-D0/2),WALL)
# main roof as one clean gable
R=[t for t in T if int(t[12])==6 and min(t[1],t[4],t[7])<-5.9 and max(t[2],t[5],t[8])<H+3.05]; T[:]=[t for t in T if t not in R]
quad(P(-.7,H+.22,.9),P(L+.7,H+.22,.9),P(L+.7,H+3.1,-D0/2),P(-.7,H+3.1,-D0/2),ROOF,6)
quad(P(-.7,H+.22,-D0-.9),P(L+.7,H+.22,-D0-.9),P(L+.7,H+3.1,-D0/2),P(-.7,H+3.1,-D0/2),ROOF,6)
box(-.7,L+.7,H-.02,H+.22,-D0-.85,-D0+.5,TRIM)
A=np.array(T,float); V=A[:,:9].reshape(-1,3,3); col=A[:,9:12]; mat=A[:,12].astype(int); uv=A[:,13:19].reshape(-1,3,2)
g=np.cross(V[:,1]-V[:,0],V[:,2]-V[:,0]); ar=np.linalg.norm(g,axis=1); ok=ar>1e-7; V,col,mat,uv,g,ar=V[ok],col[ok],mat[ok],uv[ok],g[ok],ar[ok]; n=g/ar[:,None]
# baked shading: openness at every corner, on the side of the face that can be seen
gz=np.array([[[-200,-200,0],[300,-200,0],[300,200,0]],[[-200,-200,0],[300,200,0],[-200,200,0]]],float)
np.concatenate([V,gz]).astype(np.float32).tofile('t.bin')
c=V.mean(1,keepdims=True); q=V+(c-V)*np.minimum(.12,.05/np.maximum(np.linalg.norm(c-V,axis=2,keepdims=True),1e-6)+.02)
O=[]; C=[]
for sgn in (1,-1):
    np.concatenate([q.reshape(-1,3),np.repeat(n*sgn,3,0)],1).astype(np.float32).tofile('q.bin'); subprocess.check_call(['./ao','t.bin','q.bin','o.bin','256','5']); O.append(np.fromfile('o.bin',np.float32).reshape(-1,3))
    np.concatenate([c[:,0],n*sgn],1).astype(np.float32).tofile('q.bin'); subprocess.check_call(['./ao','t.bin','q.bin','o.bin','256','5']); C.append(np.fromfile('o.bin',np.float32))
f=O[1].mean(1)+C[1]>O[0].mean(1)+C[0]; n[f]*=-1; ao=np.where(f[:,None],O[1],O[0])
mid=np.where(f,C[1],C[0]); hidden=np.maximum(ao.max(1),mid)<.02; ao=np.maximum(ao,.75*mid[:,None]); print('hidden',hidden.sum())
V,col,mat,uv,n,ao=[x[~hidden] for x in (V,col,mat,uv,n,ao)]
ao=np.clip(.18+.95*ao,0,1)
flat_=(np.abs(n[:,1])>.99)&(np.isclose(V[...,1],0).all(1)|np.isclose(V[...,1],2.2).all(1)|np.isclose(V[...,1],-D0).all(1)); ao[flat_]=np.maximum(ao[flat_],.93)  # open wall faces: the live corner shadows do the rest; ao[mat==1]=1
mm={0:21,1:1,2:15,3:21,6:3}; M=np.array([mm[m] for m in mat])
# door wall uses its own small picture
u=uv.copy(); u[...,0]=(uv[...,0]*2048-1501)/342; u[...,1]=(uv[...,1]*1024-1)/254; u[mat!=2]=0
Q=np.zeros(len(V)*3,dtype=[('p','<i2',3),('n','i1',2),('c','u1',3),('m','u1'),('t','u1',2),('nz','i1'),('x','u1')])
Q['p']=np.round(V.reshape(-1,3)*250); N=np.repeat(n,3,0); Q['n']=np.round(N[:,:2]*127); Q['nz']=np.round(N[:,2]*127)
Q['c']=np.round(np.clip((np.repeat(col,3,0)*ao.reshape(-1,1))**(1/2.2),0,1)*255); Q['m']=np.repeat(M,3); Q['t']=np.round(np.clip(u.reshape(-1,2),0,1)*255)
b=struct.pack('<Iffff',len(Q),L,D0,TA,TB)+Q.tobytes(); open('jna.bin','wb').write(b); print(len(V),'tris',len(b),'gz',len(zlib.compress(b)),L,TA,TB)
