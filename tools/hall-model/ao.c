#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <pthread.h>
typedef struct{float x,y,z;}V;
static inline V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V mul(V a,float s){return (V){a.x*s,a.y*s,a.z*s};}
static inline V had(V a,V b){return (V){a.x*b.x,a.y*b.y,a.z*b.z};}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cr(V a,V b){return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline V nz(V a){return mul(a,1.f/sqrtf(dot(a,a)+1e-20f));}
typedef struct{V p,e1,e2,col;float mat,uv[6];}T;
typedef struct{V lo,hi;int l,r,s,n;}N;
T*tr;int nt,*id;N*nd;int nn;unsigned char*tex;int TW,TH;
static float comp(V a,int k){return k==0?a.x:k==1?a.y:a.z;}
static void bounds(int i,V*lo,V*hi){T*t=&tr[i];V q[3]={t->p,add(t->p,t->e1),add(t->p,t->e2)};for(int k=0;k<3;k++){lo->x=fminf(lo->x,q[k].x);lo->y=fminf(lo->y,q[k].y);lo->z=fminf(lo->z,q[k].z);hi->x=fmaxf(hi->x,q[k].x);hi->y=fmaxf(hi->y,q[k].y);hi->z=fmaxf(hi->z,q[k].z);}}
static int AX;static int cmp(const void*a,const void*b){T*x=&tr[*(int*)a],*y=&tr[*(int*)b];float u=comp(x->p,AX)*3+comp(x->e1,AX)+comp(x->e2,AX),v=comp(y->p,AX)*3+comp(y->e1,AX)+comp(y->e2,AX);return u<v?-1:u>v;}
static int build(int s,int n){int me=nn++;V lo={1e9,1e9,1e9},hi={-1e9,-1e9,-1e9};for(int i=s;i<s+n;i++)bounds(id[i],&lo,&hi);nd[me]=(N){lo,hi,0,0,s,n};if(n>4){V d=sub(hi,lo);AX=d.x>d.y&&d.x>d.z?0:d.y>d.z?1:2;qsort(id+s,n,sizeof(int),cmp);int l=build(s,n/2),r=build(s+n/2,n-n/2);nd[me].l=l;nd[me].r=r;nd[me].n=0;}return me;}
static int hit(V o,V d,float*tm,int*hi_,float*bu,float*bv,int any){V inv={1/d.x,1/d.y,1/d.z};int st[128],sp=0,found=0;st[sp++]=0;while(sp){N*b=&nd[st[--sp]];float t0=0,t1=*tm;
#define SL(c) {float a=(b->lo.c-o.c)*inv.c,e=(b->hi.c-o.c)*inv.c;t0=fmaxf(t0,fminf(a,e));t1=fminf(t1,fmaxf(a,e));}
SL(x)SL(y)SL(z) if(t0>t1)continue;if(!b->n){st[sp++]=b->l;st[sp++]=b->r;continue;}
for(int i=b->s;i<b->s+b->n;i++){T*t=&tr[id[i]];V p=cr(d,t->e2);float det=dot(t->e1,p);if(fabsf(det)<1e-9f)continue;float f=1/det;V s=sub(o,t->p);float u=dot(s,p)*f;if(u<0||u>1)continue;V q=cr(s,t->e1);float v=dot(d,q)*f;if(v<0||u+v>1)continue;float x=dot(t->e2,q)*f;if(x>1e-3f&&x<*tm){*tm=x;*hi_=id[i];*bu=u;*bv=v;found=1;if(any)return 1;}}}return found;}
static inline float rnd(unsigned*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s>>8)*(1.f/16777216.f);}
static float h2(float x,float y){float s=sinf(x*127.1f+y*311.7f)*43758.5453f;return s-floorf(s);}
static float vn(float x,float y){float i=floorf(x),j=floorf(y),f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);float a=h2(i,j),b=h2(i+1,j),c=h2(i,j+1),e=h2(i+1,j+1);return (a+(b-a)*f)*(1-g)+(c+(e-c)*f)*g;}
static float fbm(float x,float y){float s=0,a=.5f;for(int i=0;i<5;i++){s+=a*vn(x,y);x=x*2.03f+7.1f;y=y*2.03f+3.3f;a*=.5f;}return s;}

int main(int ac,char**av){ // ao tris.bin query.bin out.bin rays maxdist
 FILE*f=fopen(av[1],"rb");fseek(f,0,SEEK_END);nt=ftell(f)/36;rewind(f);tr=calloc(nt,sizeof(T));for(int i=0;i<nt;i++){float b[9];fread(b,4,9,f);tr[i].p=(V){b[0],b[1],b[2]};tr[i].e1=sub((V){b[3],b[4],b[5]},tr[i].p);tr[i].e2=sub((V){b[6],b[7],b[8]},tr[i].p);}fclose(f);
 id=malloc(4*nt);for(int i=0;i<nt;i++)id[i]=i;nd=malloc(sizeof(N)*nt*2);build(0,nt);
 f=fopen(av[2],"rb");fseek(f,0,SEEK_END);int q=ftell(f)/24;rewind(f);float*Q=malloc(24*(size_t)q);fread(Q,4,6*(size_t)q,f);fclose(f);float*O=malloc(4*(size_t)q);int R=atoi(av[4]);float md=atof(av[5]);
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<q;i++){unsigned s=2463534242u;V p={Q[6*i],Q[6*i+1],Q[6*i+2]},n={Q[6*i+3],Q[6*i+4],Q[6*i+5]};V a=fabsf(n.x)>.5f?(V){0,1,0}:(V){1,0,0};V b1=nz(cr(a,n)),b2=cr(n,b1);p=add(p,mul(n,.004f));int open=0;
  for(int k=0;k<R;k++){float r1=6.2831853f*rnd(&s),r2=rnd(&s),rs=sqrtf(r2);V d=nz(add(add(mul(b1,cosf(r1)*rs),mul(b2,sinf(r1)*rs)),mul(n,sqrtf(1-r2))));float t=md;int j;float u,v;if(!hit(p,d,&t,&j,&u,&v,1))open++;}
  O[i]=(float)open/R;}
 f=fopen(av[3],"wb");fwrite(O,4,q,f);fclose(f);return 0;}
