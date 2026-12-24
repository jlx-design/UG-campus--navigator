import numpy as np, cv2, random, math
random.seed(4)
# camera and facade solved from the reference picture: wall height 13.3 m, focal length 1400 px, horizon row 457
F,CX,HY,CH=1400.,792.,457.,4.6
def cam(u,h): return np.array([(u-CX)*13.3/h, F*13.3/h])      # (right, depth)
p0,p1=cam(0,542),cam(1584,242)
D=(p1-p0)/np.linalg.norm(p1-p0); N=np.array([D[1],-D[0]])      # N points out of the wall, toward the camera
def P(s,z,o=0.): q=p0+D*s+N*o; return (q[0],q[1],z)
T=[]
def lin(c): return tuple((v/255)**2.2 for v in c)
def tri(a,b,c,col,mat=0,uv=(0,0,0,0,0,0)): T.append([*a,*b,*c,*col,mat,*uv])
def quad(a,b,c,d,col,mat=0): tri(a,b,c,col,mat); tri(a,c,d,col,mat)
def box(s0,s1,z0,z1,o0,o1,col,mat=0):
    v=lambda s,z,o:P(s,z,o)
    quad(v(s0,z0,o1),v(s1,z0,o1),v(s1,z1,o1),v(s0,z1,o1),col,mat); quad(v(s0,z0,o0),v(s1,z0,o0),v(s1,z1,o0),v(s0,z1,o0),col,mat)
    for s in (s0,s1): quad(v(s,z0,o0),v(s,z0,o1),v(s,z1,o1),v(s,z1,o0),col,mat)
    for z in (z0,z1): quad(v(s0,z,o0),v(s1,z,o0),v(s1,z,o1),v(s0,z,o1),col,mat)
WALL=lin((200,191,169)); TRIM=lin((44,31,27)); DARK=lin((20,16,15)); ROOF=lin((172,94,80)); WHITE=lin((216,208,190)); GLASS=lin((22,24,30)); METAL=lin((74,38,30))
H=13.3
# wall with real openings
def wall(s0,s1,holes,o=0.,col=WALL):
    xs=sorted({s0,s1,*[h[0] for h in holes],*[h[1] for h in holes]}); zs=sorted({0,H,*[h[2] for h in holes],*[h[3] for h in holes]})
    for a,b in zip(xs,xs[1:]):
        for c,d in zip(zs,zs[1:]):
            m=((a+b)/2,(c+d)/2)
            if not any(h[0]<m[0]<h[1] and h[2]<m[1]<h[3] for h in holes): quad(P(a,c,o),P(b,c,o),P(b,d,o),P(a,d,o),col)
def recess(s0,s1,z0,z1,depth,back,mat=0,side=WALL,o=0.):
    quad(P(s0,z0,o-depth),P(s1,z0,o-depth),P(s1,z1,o-depth),P(s0,z1,o-depth),back,mat)
    for s in (s0,s1): quad(P(s,z0,o),P(s,z0,o-depth),P(s,z1,o-depth),P(s,z1,o),side)
    for z in (z0,z1): quad(P(s0,z,o),P(s1,z,o),P(s1,z,o-depth),P(s0,z,o-depth),side)
def wing(s0,s1,px0,px1,py0,py1,balc,vents,grills):
    S=lambda x:s0+(x-px0)/(px1-px0)*(s1-s0); Z=lambda y:H*(1-(y-py0)/(py1-py0))
    holes=[]; acts=[]
    for x0,x1,ys in balc:
        for yt,yb in ys:
            a,b,top,sill=S(x0),min(S(x1),s1-.05),Z(yt),Z(yb); floor=sill-1.0
            holes.append((a,b,floor,top)); acts.append(('b',a,b,floor,sill,top))
    for x,y,w,h in vents:
        a,b=S(x),S(x+w)
        if b<s1: holes.append((a,b,Z(y+h),Z(y))); acts.append(('v',a,b,Z(y+h),Z(y)))
    for x0,x1,yt,yb in grills:
        a,b=S(x0),min(S(x1),s1-.05); holes.append((a,b,Z(yb),Z(yt))); acts.append(('g',a,b,Z(yb),Z(yt)))
    wall(s0,s1,holes)
    for k in acts:
        if k[0]=='b':
            _,a,b,floor,sill,top=k
            recess(a,b,floor,top,1.35,WALL)
            w=b-a
            box(a+.02,b-(.55 if s0>5 else .05)*(w*.5 if s0>5 else 1),floor,sill+(top-sill)*.52,-1.36,-1.28,DARK)
            box(a,b,floor-.01,sill,-.15,.012,WALL)                    # parapet standing proud
            box(a-.12,b+.12,sill-.02,sill+.08,-.14,.13,TRIM)                  # coping
            box(a-.02,b+.02,sill+.26,sill+.29,.05,.08,TRIM)              # hand rail
            for i in range(int(w/.9)+2): s=a+i*w/(int(w/.9)+1); box(s-.012,s+.012,sill,sill+.27,.05,.075,TRIM)
            for i in range(2): box(a+w*.06+i*w*.5,a+w*.06+i*w*.5+w*.36,floor+.36,floor+.43,0,.03,TRIM)
        elif k[0]=='v':
            _,a,b,z0,z1=k; recess(a,b,z0,z1,.22,DARK)
            for i in range(1,4): z=z0+(z1-z0)*i/4; box(a,b,z-.012,z+.012,-.14,-.08,TRIM)
        else:
            _,a,b,z0,z1=k; recess(a,b,z0,z1,.3,DARK)
            n=max(6,int((b-a)/.24))
            for i in range(n+1): s=a+(b-a)*i/n; box(s-.016,s+.016,z0,z1,-.1,-.05,METAL)
            for i in range(9): z=z0+(z1-z0)*i/8; box(a,b,z-.014,z+.014,-.11,-.06,METAL)
            box(a-.1,b+.1,z0-.12,z0,0,.14,TRIM)
L=np.linalg.norm(p1-p0)
def s_at(u,h): return float((cam(u,h)-p0)@D)
PJ=2.2
def s_front(u):
    k=(u-CX)/F; q=p0+N*PJ; return float((k*q[1]-q[0])/(D[0]-k*D[1]))
TA,TB=s_front(792),s_front(988)
# left wing (picture pixels of the flattened front)
rows=[(30,95),(150,215),(270,340)]
wing(0,TA,1,1117,2,530,[(12,147,rows),(402,541,rows),(557,695,rows),(947,1058,rows)],
     [(x,y,28,17) for y in (45,163,285,406) for x in (178,219,302,343,727,769,848,889)],
     [(7,147,397,491),(402,541,397,491),(557,695,397,491),(950,1088,397,491),(1106,1117,397,491)])
rr=[(562,620),(670,730),(790,850)]
xs=[(143,219),(227,304),(444,523),(531,609),(754,837),(843,924),(1071,1150),(1160,1197)]
wing(TB,L,2,1197,535,1022,[(a,b,rr) for a,b in xs],
     [(x,y,17,15) for y in (572,685,800,913) for x in (22,45,89,111,320,343,389,411,627,650,697,719,940,965,1013,1037) ],
     [(a,b,904,996) for a,b in ((149,214),(228,300),(445,518),(532,606),(754,830),(844,918),(1071,1145),(1163,1197))])
# eaves, fascia and tiled roof
def roof(a,b):
    box(a,b,H-.02,H+.22,-.5,.85,TRIM)
    quad(P(a,H+.22,.9),P(b,H+.22,.9),P(b,H+3.0,-6),P(a,H+3.0,-6),ROOF,6)
roof(-3,TA-.2); roof(TB+.2,L+1)
# entrance tower
PJ=2.2; c=(TA+TB)/2; wd=TB-TA
def tq(x,y): return (TA+(x-1121)/(1463-1121)*wd, 6.4+(301-y)/301*7.56)
a0,a1=tq(1197,0)[0],tq(1399,0)[0]; zb=tq(0,276)[1]; zs=tq(0,82)[1]; zt=tq(0,12)[1]; R=(a1-a0)/2; am=(a0+a1)/2
# front wall of the tower around the arched window, in narrow strips
n=80
arc_=lambda v:zs+(zt-zs)*math.sqrt(max(0,1-((v-am)/R)**2))
def top_of(s):
    g=H+3.35-(abs(s-c)/(wd/2))*3.0
    return g
for i in range(n):
    s=TA+wd*i/n; t=TA+wd*(i+1)/n; m=(s+t)/2
    if a0<m<a1:
        arc=zs+(zt-zs)*math.sqrt(max(0,1-((m-am)/R)**2))
        quad(P(s,6.76,PJ),P(t,6.76,PJ),P(t,zb,PJ),P(s,zb,PJ),WHITE)
        quad(P(s,arc_(s),PJ),P(t,arc_(t),PJ),P(t,top_of(t),PJ),P(s,top_of(s),PJ),WHITE)
        quad(P(s,zb,PJ-.45),P(t,zb,PJ-.45),P(t,arc_(t),PJ-.45),P(s,arc_(s),PJ-.45),GLASS,1)
        quad(P(s,arc_(s),PJ),P(t,arc_(t),PJ),P(t,arc_(t),PJ-.45),P(s,arc_(s),PJ-.45),WHITE)
    else: quad(P(s,6.76,PJ),P(t,6.76,PJ),P(t,top_of(t),PJ),P(s,top_of(s),PJ),WHITE)
quad(P(a0,zb,PJ),P(a1,zb,PJ),P(a1,zb,PJ-.45),P(a0,zb,PJ-.45),WHITE)
for s in (a0,a1): quad(P(s,zb,PJ),P(s,zs,PJ),P(s,zs,PJ-.45),P(s,zb,PJ-.45),WHITE)
for i in range(1,7):
    s=a0+(a1-a0)*i/7; arc=zs+(zt-zs)*math.sqrt(max(0,1-((s-am)/R)**2)); box(s-.035,s+.035,zb,arc,PJ-.44,PJ-.36,DARK)
for k in range(1,8):
    z=zb+(zt-zb)*k/8; hw=R if z<zs else R*math.sqrt(max(0,1-((z-zs)/(zt-zs))**2)); box(am-hw,am+hw,z-.03,z+.03,PJ-.44,PJ-.37,DARK)
z1,z2=tq(0,160)[1],tq(0,183)[1]; box(a0,a1,z2,z1,PJ-.43,PJ-.35,lin((196,160,120)))
for y in (95,180):
    for x in (1240,1322):
        s=tq(x,0)[0]; w=1.05; zt2=tq(0,y)[1]; zb2=tq(0,y+40)[1]
        quad(P(s,zt2,PJ-.36),P(s+w,zt2,PJ-.36),P(s+w,zb2,PJ+.12),P(s,zb2,PJ+.12),lin((52,62,80)))
for s in (TA,TB): quad(P(s,6.4,0),P(s,6.4,PJ),P(s,H+.2,PJ),P(s,H+.2,0),WHITE)
quad(P(TA,6.4,0),P(TB,6.4,0),P(TB,6.4,PJ),P(TA,6.4,PJ),WHITE)
box(TA-.05,TB+.05,6.38,6.75,PJ-.02,PJ+.08,WHITE)
for k in (-1,1):
    e=c+k*(wd/2+.65)
    quad(P(e,H+.15,PJ+.75),P(c,H+3.85,PJ+.75),P(c,H+3.85,-4),P(e,H+.15,-4),ROOF,6)
    quad(P(e,H-.2,PJ+.77),P(c,H+3.4,PJ+.77),P(c,H+3.85,PJ+.77),P(e,H+.15,PJ+.77),TRIM)
# doorway wall (the picture's own door, sign, plaque) and columns
u0,u1,v0,v1=1501/2048,1843/2048,1/1024,255/1024
a,b,cc,d=P(TA,0,.05),P(TB,0,.05),P(TB,6.4,.05),P(TA,6.4,.05)
tri(a,b,cc,(1,1,1),2,(u0,v1,u1,v1,u1,v0)); tri(a,cc,d,(1,1,1),2,(u0,v1,u1,v0,u0,v0))
def cyl(s,o,z0,z1,r,col,n=20):
    for i in range(n):
        p=2*math.pi*i/n; q=2*math.pi*(i+1)/n
        A=(s+r*math.cos(p),o+r*math.sin(p)); B=(s+r*math.cos(q),o+r*math.sin(q))
        quad(P(A[0],z0,A[1]),P(B[0],z0,B[1]),P(B[0],z1,B[1]),P(A[0],z1,A[1]),col)
for s in (TA+.45,TA+1.55,TB-1.55,TB-.45):
    cyl(s,PJ-.3,.15,6.25,.21,WHITE); box(s-.3,s+.3,0,.18,PJ-.6,PJ,WHITE); box(s-.29,s+.29,6.22,6.4,PJ-.59,PJ-.01,WHITE)
# plants: thousands of small real leaves
def leaves(s,o,z,rx,rz,n,size,col):
    for i in range(n):
        while True:
            x,y,w=[random.uniform(-1,1) for _ in range(3)]
            r=x*x+y*y+w*w
            if .2<r<1: break
        q=np.array(P(s+x*rx,z+w*rz,o+y*rx))
        e=[q+np.random.uniform(-size,size,3) for _ in range(3)]
        k=random.uniform(.7,1.35)
        tri(*[tuple(v) for v in e],tuple(v*k for v in col),7)
np.random.seed(2)
GREEN=lin((52,72,27)); GREEN2=lin((96,126,50))
def topiary(s,o):
    cyl(s,o,0,8.5,.1,TRIM,8)
    for z,r in ((1.5,1.75),(3.1,1.5),(4.4,1.2),(5.5,1.0),(6.5,.72),(7.4,.62),(8.2,.48),(8.9,.38)):
        leaves(s,o,z,r,r*.62,int(5200*r**1.7),.085,GREEN)
topiary(TB+4.2,2.6)
def bush(s,o,r,lights):
    cyl(s,o,0,r,.09,TRIM,8); leaves(s,o,r*1.12,r,r*.82,int(6500*r),.085,GREEN)
    for i in range(lights):
        t=random.uniform(0,2*math.pi); f=random.uniform(-.75,.3); k=math.sqrt(1-f*f)
        q=np.array(P(s+math.cos(t)*k*r,r*1.12+f*r*.82,o+math.sin(t)*k*r)); e=.05; col=random.choice((lin((250,240,220)),lin((220,70,60)),lin((80,160,220))))
        tri(tuple(q+[-e,0,-e]),tuple(q+[e,0,-e]),tuple(q+[0,0,e]),col)
bush(TA-1.7,4.0,1.95,60); bush(TB+2.3,3.4,1.5,50)
# ground
def flat(s0,s1,o0,o1,z,col,mat): quad(P(s0,z,o0),P(s1,z,o0),P(s1,z,o1),P(s0,z,o1),col,mat)
flat(-60,L+60,-1,60,0,lin((112,114,118)),5)
flat(c-7,c+17,3.3,17,.012,lin((176,148,122)),4)

GRASS=lin((104,128,52))
flat(-60,L+60,-1,2.4,.02,GRASS,5)
flat(TA-1,TB+1,0,2.6,.14,lin((186,120,84)),0); box(TA-1,TB+1,0,.139,0,2.6,lin((170,150,124)))
box(TA-1.5,TB+1.5,0,.07,0,3.3,lin((190,172,146)))
def bed(s0,s1,o0,o1,h,rim,t=.18):
    for a,b,d_,e in ((s0,s1,o0,o0+t),(s0,s1,o1-t,o1),(s0,s0+t,o0,o1),(s1-t,s1,o0,o1)): box(a,b,0,h,d_,e,rim,3)
    flat(s0+t,s1-t,o0+t,o1-t,h-.05,lin((44,38,35)),3)
bed(TA-11,TA-.9,2.4,5.6,.38,lin((150,146,138))); bed(TB+.9,TB+13,2.2,5.0,.34,lin((130,126,118)))
bed(TA-4.2,TA+.4,8.0,9.6,.3,lin((226,222,212))); box(TB+1.2,TB+4.4,0,.2,6.2,6.6,lin((226,222,212)))
for i in range(2600):
    x,o=random.uniform(TA-5,TA-1),random.uniform(4.7,5.4); q=np.array(P(x,.33,o)); d=np.random.uniform(-.12,.12,3)
    tri(tuple(q),tuple(q+[.03,0,0]),tuple(q+[d[0],d[1],random.uniform(.2,.5)]),lin((70,92,36)),7)
# write
tex=cv2.cvtColor(cv2.imread('/tmp/archtest/atlas4.jpg'),cv2.COLOR_BGR2RGB)
def w(v): return (v[0],v[1],v[2])
# camera at the origin, looking along +y; sun high and from the left front
sun=np.array([-D[0]*.55+N[0]*.6, -D[1]*.55+N[1]*.6, .72])
def dump(name,pos,fwd,f,cx,hy):
    fwd=np.array(fwd)/np.linalg.norm(fwd); hd=np.array([len(T),tex.shape[1],tex.shape[0],*pos,fwd[0],fwd[1],0,fwd[1],-fwd[0],0,*sun,f,cx,hy],np.float32)
    with open(name,'wb') as g: hd.tofile(g); np.array(T,np.float32).tofile(g); tex.tofile(g)
dump('scene.bin',(0,0,CH),(0,1),F,CX,HY)
e=P(c-10,1.7,19); t=P(c+3,0,0); dump('scene2.bin',e,(t[0]-e[0],t[1]-e[1]),1050.,792.,505.)
