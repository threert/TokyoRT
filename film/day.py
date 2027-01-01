# The music of the film "A day in Shibuya": G major, 4/4 at 96, two bars to each five-second shot, home with the logo at 20 s.
# python3 -I film/day.py day.mid && fluidsynth -ni -r 48000 -g 0.5 -F day.wav MuseScore_General.sf3 day.mid   (the sounds: MIT)
import random, struct, sys
random.seed(5); T = 480
# name: channel, General MIDI program, pan
P = dict(pno=(0,0,58),vln=(1,48,46),vln2=(2,48,78),vla=(3,48,62),vc=(4,42,82),bass=(5,43,86),pizz=(6,45,70),flute=(7,73,56),clar=(8,71,72),horn=(10,60,44),harp=(11,46,34),cel=(12,8,40),oboe=(13,68,74),timp=(14,47,64),trem=(15,44,60),perc=(9,48,64))
ev = {}
def put(i,t,o,b): ev.setdefault(P[i][0],[]).append((max(0,round(t*T)),o,b))
def note(i,t,d,p,v,gate=0.95):
    a=max(0,t+random.gauss(0,0.008)); c=P[i][0]; v=max(1,min(127,round(v+random.gauss(0,2.5)))); put(i,a,1,bytes([0x90|c,p,v])); put(i,max(a+0.08,t+d*gate),0,bytes([0x80|c,p,0]))
def swell(i,a,b,x,y):
    n=max(2,int((b-a)*6))
    for k in range(n+1): put(i,a+(b-a)*k/n,0,bytes([0xB0|P[i][0],11,round(x+(y-x)*k/n)]))
def line(i,t,ns,v,up=0,gate=0.97):
    for p,d in ns:
        if p: note(i,t,d,p+up,v+(5 if t%2==0 else 0),gate)
        t+=d
    return t
for i in P: put(i,0,0,bytes([0xB0|P[i][0],11,112]))
# Two chords to a bar: bass, and the voices over it.
CH=[(43,[59,62,67]),(42,[57,62,66]),(40,[59,62,67]),(36,[59,64,67]),   # morning   G  D/F#  Em7  Cmaj7
    (40,[59,64,67]),(47,[59,62,66]),(45,[60,64,67]),(38,[60,62,67]),   # shower    Em Bm    Am7  D7sus
    (43,[59,62,67]),(39,[59,63,69]),(40,[59,64,67]),(36,[60,64,67]),   # gold      G  B7/D# Em   C
    (45,[60,64,67]),(42,[60,62,69]),(47,[59,62,67]),(38,[60,66,69])]   # lamps     Am7 D7/F# G/B D7
A1=[(71,.5),(74,.5),(79,1.5),(78,.5),(74,1), (76,1.5),(74,.5),(71,1),(74,.5),(76,.5)]
B1=[(79,1),(78,.5),(76,.5),(74,1),(71,1), (72,1.5),(76,.5),(79,1),(74,1)]
C1=[(83,1.5),(86,.5),(81,1),(78,.5),(81,.5), (79,1.5),(83,.5),(88,1),(86,.5),(84,.5)]
D1=[(84,1.5),(83,.5),(81,1),(74,.5),(78,.5), (79,.5),(81,.5),(83,.5),(86,.5),(84,.5),(81,.5),(78,1)]
def ost(h,v,ins='pizz',low=True):   # eighths that walk through the chord
    b,m=CH[h]; t=h*2
    for k,p in enumerate((m[0],m[2],m[1],m[2])): note(ins,t+k/2,.5,p+(12 if ins=='pizz' else 0),v+(8 if k==0 else 0),.6)
    if low: note('pizz',t,.5,b,v+14); note('bass',t,1.9,b,v+2,.9)
# 0-5 s, morning: piano and plucked strings, a flute with the tune
for h in range(4): ost(h,64); ost(h,54,'pno',False); note('pno',h*2,2,CH[h][0],62)
line('flute',0,A1,88); line('pno',0,A1,66); line('vln',4,A1[5:],56); swell('vln',4,8,50,100)
# 5-10 s, the shower: the piano falls in sixteenths, clarinet; the strings shiver
for h in range(4,8):
    b,m=CH[h]; r=[m[2]+12,m[1]+12,m[0]+12,m[2],m[1]+12,m[0]+12,m[2],m[1]]
    for k,p in enumerate(r): note('pno',h*2+k/4,.5,p+12,60+(7 if k%4==0 else 0)+(h-4)*3,.9)
    for k in (0,3,5): note('cel',h*2+k/4,1,r[k]+12,44+(h-4)*4)
    note('vc',h*2,2,b+(12 if b<43 else 0),70); note('bass',h*2,2,b,64)
    for p in m[:2]: note('trem',h*2,2,p,46+(h-4)*8)
line('clar',8,B1,86); line('oboe',12,B1[5:],70)
for k in range(8): note('timp',14+k/4,.25,38,34+k*7)
for k in range(16): note('harp',15+k/16,1,[50,55,57,60,62,67,69,72,74,79,81,84,86,91,93,96][k],58+k*2,1)
swell('trem',8,16,70,120)
# 10-15 s, the sun under the clouds: all the strings have the tune, horns against it
note('perc',16,3,49,58); note('timp',16,1.5,43,84)
for h in range(8,12):
    ost(h,70); b,m=CH[h]; note('vc',h*2,2,b+12,82)
    for k in range(4):
        for p in m[:2]: note('vla',h*2+k/2,.5,p,62+(8 if k==0 else 0),.7)
line('vln',16,C1,106); line('vln2',16,C1,92,-12); line('flute',16,C1,80); line('horn',16,[(62,2),(63,2),(64,2),(67,2)],84); line('horn',16,[(59,2),(57,2),(59,2),(60,2)],76)
# 15-20 s, the lamps come on: bells over it, and it climbs home
for h in range(12,16):
    ost(h,68+(h-12)*4); b,m=CH[h]; note('vc',h*2,2,b+(12 if b<45 else 0),80+(h-12)*4)
    for k in range(8): note('cel',h*2+k/4,.5,(m*3)[[0,1,2,4,5,7,5,4][k]]+12*([0,0,0,1,1,2,1,1][k])+12,50+(h-12)*4)
    for k in range(4):
        for p in m[:2]: note('vla',h*2+k/2,.5,p,64+(h-12)*5,.7)
line('vln',24,D1,100); line('vln2',24,D1,88,-12); line('oboe',24,D1,74); line('horn',24,[(64,2),(66,2),(67,2),(66,2)],80); line('horn',28,[(62,2),(60,2)],76)
for k in range(16): note('timp',30+k/8,.13,38,40+k*4)
for p in (60,62,66): note('trem',30,2,p,70)
swell('trem',30,32,60,124)
# 20 s: home with the logo; the horns answer, and two quiet notes close it
note('perc',32,4,49,66); note('timp',32,2,43,100)
for i,ps in dict(vln=[83,91],vln2=[74,79],vla=[59,62,67],vc=[43,50],bass=[31,43],flute=[91],oboe=[83],clar=[79],horn=[55,62],pno=[43,55,67,71,74]).items():
    for p in ps: note(i,32,2.9,p,100 if i in('vln','vln2') else 92 if i in ('bass','vc') else 78)
for k,p in enumerate([55,62,67,71,74,79,83,86,91]): note('harp',32+k*.11,3,p,76,1)
line('horn',33,[(67,.5),(69,.5),(71,1)],82)
for p,i,v in ((43,'bass',84),(31,'bass',80),(55,'pizz',88),(67,'pizz',84),(71,'pno',62),(79,'pno',66),(43,'pno',62),(91,'cel',60),(43,'timp',56)): note(i,35,1.6,p,v,1)
def var(n):
    o=[n&127]; n>>=7
    while n: o.insert(0,n&127|128); n>>=7
    return bytes(o)
def chunk(es,head=b''):
    out=head; at=0
    for t,_,m in sorted(es,key=lambda e:(e[0],e[1])): out+=var(t-at)+m; at=t
    out+=b'\0\xff\x2f\0'; return b'MTrk'+struct.pack('>I',len(out))+out
VOL=dict(vln=110,vln2=100,horn=92,timp=92,harp=96,flute=96,oboe=80,clar=96,pizz=108,pno=104,cel=92,perc=74,trem=84)
trk=[chunk([],b'\0\xff\x51\x03'+(625000).to_bytes(3,'big')+b'\0\xff\x58\x04\x04\x02\x18\x08')]
for i,(c,p,pan) in P.items(): trk.append(chunk(ev.get(c,[]),b'\0'+bytes([0xC0|c,p])+b'\0'+bytes([0xB0|c,10,pan])+b'\0'+bytes([0xB0|c,91,58])+b'\0'+bytes([0xB0|c,7,VOL.get(i,96)])))
open(sys.argv[1],'wb').write(b'MThd'+struct.pack('>IHHH',6,1,len(trk),T)+b''.join(trk))
