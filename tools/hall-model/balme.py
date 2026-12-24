# The Balme Library, shaped from the owner's front photo. Sizes judged from people and cars in it; sides, back and depth are a guess.
from kit import *
Face.brown=True
B0,B1,BO,BB=-9.6,9.6,0,-17          # main block
# --- entrance block in front, with the arch
p0,p1,po=-7.4,9.4,5.2; c=1.1; R=2.1; sp=2.35; H=6.0
F=Face((p0,po),(p1,po)); q=c-p0; n=28
def arch(r): return [(r*math.cos(math.pi*i/n),sp+r*math.sin(math.pi*i/n)) for i in range(n+1)]
wins=[(2.9,3.9,.9,3.3,'shut'),(4.1,5.5,.7,2.4,'grille'),(12.1,13.4,.9,2.7,'win'),(13.8,14.8,.9,3.3,'shut')]
F.wall(0,H,[h for h in wins if h[1]<q-R],q1=q-R); F.wall(0,H,[h for h in wins if h[0]>q+R],q0=q+R)
a=arch(R)
for (x0,z0),(x1,z1) in zip(a,a[1:]):
    quad(F.p(q+x0,z0),F.p(q+x1,z1),F.p(q+x1,H),F.p(q+x0,H),WALL); quad(F.p(q+x0,z0),F.p(q+x1,z1),F.p(q+x1,z1,-1.1),F.p(q+x0,z0,-1.1),WALL)
for s in (-R,R): quad(F.p(q+s,0),F.p(q+s,sp),F.p(q+s,sp,-1.1),F.p(q+s,0,-1.1),WALL)
o=arch(R+.62); tk=.07                                                                  # lettered band round the arch, standing proud
for i in range(n):
    (x0,z0),(x1,z1),(X0,Z0),(X1,Z1)=a[i],a[i+1],o[i],o[i+1]; u0,u1=1-i/n,1-(i+1)/n
    A,B,C,D=F.p(q+x0,z0,tk),F.p(q+x1,z1,tk),F.p(q+X1,Z1,tk),F.p(q+X0,Z0,tk); v0,v1=0/16,2/16
    tri(A,B,C,(1,1,1),2,(u0,v1,u1,v1,u1,v0)); tri(A,C,D,(1,1,1),2,(u0,v1,u1,v0,u0,v0)); quad(F.p(q+X0,Z0),F.p(q+X1,Z1),C,D,WALL)
for s in (-1,1): F.bar(q+min(s*R,s*(R+.62)),q+max(s*R,s*(R+.62)),0,sp,0,tk,lin('efece4'))
# inside the arch: timber fanlight and doors
F.q(q-R,q+R,0,sp+R,-1.1,lin('3b231a'))
for i in range(-3,4): x=i*R/3.5; F.bar(q+x-.04,q+x+.04,0,sp+math.sqrt(max(0,R*R-x*x)),-1.1,-1.02,WOOD)
for z in (2.35,2.9,3.4): w=math.sqrt(max(0,R*R-max(0,z-sp)**2)); F.bar(q-w,q+w,z-.05,z+.05,-1.1,-1.0,WOOD)
F.q(q-1.0,q+1.0,0,2.3,-1.05,GLASS,1); F.q(q-.05,q+.05,0,2.3,-1.0,WOOD)
F.q(q-1.95,q-1.2,.05,2.3,-1.0,WOOD); F.q(q+1.2,q+1.95,.05,2.3,-1.0,WOOD)
for f in (Face((p1,po),(p1,0)),Face((p0,0),(p0,po))): f.wall(0,H,[(1.6,2.6,1,2.8,'shut')])
for s in (p0,p1): tri(P(s,H,po),P(s,H,0),P(s,8.6,0),WALL)
lean(p0,p1,po+.9,0,H-.25,8.4)
for i in range(3): box(c-3.4-i*.35,c+3.4+i*.35,0,.42-.14*i,po,po+.8+.38*i,STONE)
# --- main block
top=15.0
hs=[(3.9+i*1.62,5.05+i*1.62,13.1,14.4,'win') for i in range(7)]; low=[(6.3,7.7,8.75,9.35,'lattice'),(7.95,11.1,8.75,9.35,'lattice'),(11.35,12.7,8.75,9.35,'lattice')]
fs=faces(B0,B1,BB,BO); fs[0].wall(8,top,hs+low)
for f in fs[1:]: L=f.L; f.wall(0 if f is not fs[0] else 8,top,[(L/2-5.7+i*1.62,L/2-4.55+i*1.62,13.1,14.4,'win') for i in range(7)]+[(L*k-.6,L*k+.6,9.2,11,'shut') for k in (.25,.5,.75)])
quad(P(B0,0,0),P(p0,0,0),P(p0,8,0),P(B0,8,0),WALL); quad(P(p1,0,0),P(B1,0,0),P(B1,8,0),P(p1,8,0),WALL); quad(P(p0,6,0),P(p1,6,0),P(p1,8,0),P(p0,8,0),WALL)
fs[0].bar(0,19.2,12.75,12.95,0,.1,WALL)
lean(-4.3,4.3,1.0,0,9.75,10.35,.2,.1)
hip(B0,B1,BB,BO,top,3.9,(5.4,4.8),1.55,.35,.45)
# lantern storey
def drum(h0,h1,s,ob,of,holes=(),col=WALL):
    for f in faces(-s,s,ob,of): f.wall(h0,h1,[(f.L/2+x0,f.L/2+x1,z0,z1,k) for x0,x1,z0,z1,k in holes],col)
m=-8.5
drum(18.6,20.6,3.9,m-3.9,m+3.9,[(-1.95+i*1.35,-.85+i*1.35,19.35,20.3,'lattice') for i in range(3)])
hip(-3.9,3.9,m-3.9,m+3.9,20.6,1.55,(1.55,1.55),1.05,.35,.3)
# balcony with balustrade
box(-2.6,2.6,22.3,22.6,m-2.6,m+2.6,WALL)
for f in faces(-2.6,2.6,m-2.6,m+2.6):
    f.bar(0,5.2,23.7,23.88,-.2,.03,WALL)
    for k in range(7): x=k*5.2/6; f.bar(max(0,x-.12),min(5.2,x+.12),22.6,23.7,-.2,0,WALL)
    for k in range(6):
        for z in (22.95,23.3): x=k*5.2/6; f.bar(x+.12,x+.75,z,z+.07,-.13,-.07,TRIM)
# clock stage
K=lin('d9d4c8'); drum(22.6,28.3,1.85,m-1.85,m+1.85,[(-.5,.5,22.7,24.3,'shut')],K)
for f in faces(-1.85,1.85,m-1.85,m+1.85):
    for q0 in (0,3.35): f.bar(q0,q0+.35,22.6,28.3,0,.12,K)
    for z in (24.55,27.95): f.bar(0,3.7,z,z+.2,0,.18,K)
    pic(f.p(.4,24.8,.07),f.p(3.3,24.8,.07),f.p(3.3,27.8,.07),f.p(.4,27.8,.07),0,4/16,8/16,12/16)
hip(-1.85,1.85,m-1.85,m+1.85,28.3,.75,(.75,.75),.45,.35,.22)
drum(29.2,31.9,1.1,m-1.1,m+1.1,[(-.65,.65,29.6,31.3,'shut')],K); hip(-1.1,1.1,m-1.1,m+1.1,31.9,.9,(.6,.6),.32,.35,.18)
cyl(0,m,32.9,33.6,.55,TILE,12,.42); cyl(0,m,33.6,33.8,.6,TILE,12,.6); cyl(0,m,33.8,35,.4,TILE,12,.06); cyl(0,m,35,37.4,.035,TRIM,5)
# --- wings: two-storey links and gabled pavilions
for k in (-1,1):
    M=lambda x: k*x
    s0,s1=sorted((M(9.6),M(20.4))); f=Face((s0,-2),(s1,-2)); f.wall(0,4.0,[(1.0+i*2.4,2.6+i*2.4,2.3,3.2,'win') for i in range(4)]); lean(s0,s1,-1.1,-5,3.85,5.8,.25,.05)
    f=Face((s0,-5),(s1,-5)); f.wall(5.6,8.4,[(1.6,4.4,6.9,7.9,'win'),(6.2,9,6.9,7.9,'win')]); quad(P(s0,8.2,-4),P(s1,8.2,-4),P(s1,10.7,-9),P(s0,10.7,-9),TILE,6); quad(P(s0,7.95,-4),P(s1,7.95,-4),P(s1,8.2,-4),P(s0,8.2,-4),TRIM)
    quad(P(s0,8.2,-14),P(s1,8.2,-14),P(s1,10.7,-9),P(s0,10.7,-9),TILE,6); Face((s1,-13),(s0,-13)).wall(0,8.2,[(1.2+i*2.6,2.5+i*2.6,z,z+1.6,'shut') for i in range(4) for z in (1.1,5.2)])
    # turret
    t=M(20.8)
    for f in faces(t-1.1,t+1.1,-9,-6.8): f.wall(8.4,12.0,[(.4,1.8,10.9,11.7,'lattice')])
    hip(t-1.1,t+1.1,-9,-6.8,12.0,1.1,(1.05,1.05),.55,.35,.2)
    # gabled pavilion, gable to the front
    a,b=sorted((M(21),M(37))); mid=(a+b)/2; e=10.6; g=13.9; back=-30; w=b-a
    f=Face((a,0),(b,0)); f.wall(0,e,[(w/2-3.2-.9,w/2-3.2+.9,7.0,9.9,'shut'),(w/2-.65,w/2+.65,7.0,9.9,'shutters'),(w/2+3.2-.9,w/2+3.2+.9,7.0,9.9,'shut')])
    f.bar(w/2-.45,w/2+.45,7.0,7.65,0,.5,lin('d9d9d4'))
    tri(P(a+.0,e,0),P(b,e,0),P(mid,g,0),WOOD)
    for i in range(1,11): z=e+(g-e)*i/11; h=(w/2)*(1-i/11); f.bar(w/2-h,w/2+h,z-.03,z+.03,0,.06,lin('3d2117'))
    for fa in (Face((b,0),(b,back)),Face((a,back),(a,0))): fa.wall(0,e,[(1.4+i*3.2,2.9+i*3.2,z,z+2.1,'shut') for i in range(9) for z in (1.3,6.9)])
    fb=Face((b,back),(a,back)); fb.wall(0,e,[(1.5+i*3.4,3.0+i*3.4,z,z+2.1,'shut') for i in range(4) for z in (1.3,6.9)]); tri(P(a,e,back),P(b,e,back),P(mid,g,back),WALL)
    for x,sg in ((a,-1),(b,1)):
        ex=x+sg*1.3; ze=e-.55
        quad(P(ex,ze+.3,1.3),P(mid,g+.3,1.3),P(mid,g+.3,back-1),P(ex,ze+.3,back-1),TILE,6); quad(P(ex,ze,1.3),P(mid,g,1.3),P(mid,g+.3,1.3),P(ex,ze+.3,1.3),TRIM)
        quad(P(ex,ze,1.3),P(ex,ze,back-1),P(ex,ze+.3,back-1),P(ex,ze+.3,1.3),TRIM); quad(P(ex,ze,1.3),P(mid,g,1.3),P(mid,g,back-1),P(ex,ze,back-1),TRIM)
    ridge(P(mid,g+.3,1.35),P(mid,g+.3,back-1))
    # low arcade with notice boards in front
    a2,b2=sorted((M(24.6),M(37.6))); lo=4.6; f=Face((a2,lo),(b2,lo)); L=f.L
    f.wall(0,3.1,[(1.3,1.9,.9,2.3,'lattice')]+[(2.4+i*2.55,4.75+i*2.55,1.05,2.2,'win') for i in range(4)])
    for fa in (Face((b2,lo),(b2,0)),Face((a2,0),(a2,lo))): fa.wall(0,3.1)
    lean(a2,b2,lo+.8,1.6,2.95,4.3,.25,.4); quad(P(a2,0,1.6),P(b2,0,1.6),P(b2,4.4,1.6),P(a2,4.4,1.6),WALL)
    lean(*sorted((M(29.5),M(35))),1.2,0,4.9,5.6,.2,.1)
bake('balme')
