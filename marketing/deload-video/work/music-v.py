import numpy as np, wave
import sys
SR=44100; T=float(sys.argv[1]); OUT=float(sys.argv[2]); N=int(SR*T); BPM=120; B=60/BPM
L=np.zeros(N); R=np.zeros(N)
def add(sig,t0,pan=0.0,g=1.0):
    i=int(t0*SR); n=min(len(sig),N-i)
    if n<=0: return
    L[i:i+n]+=sig[:n]*g*(1-pan)/1; R[i:i+n]+=sig[:n]*g*(1+pan)/1
def t(d): return np.arange(int(d*SR))/SR
def kick(): x=t(.35); f=50+110*np.exp(-x*28); ph=2*np.pi*np.cumsum(f)/SR; return np.sin(ph)*np.exp(-x*9)
def hat(): x=t(.06); n=np.random.RandomState(1).randn(len(x)); n=np.diff(n,prepend=0); return n*np.exp(-x*70)*.5
def click(): x=t(.05); return np.sin(2*np.pi*1800*x)*np.exp(-x*90)*.5
def pluck(f): x=t(.5); return (np.sin(2*np.pi*f*x)+.4*np.sin(4*np.pi*f*x)+.2*np.sin(6*np.pi*f*x))*np.exp(-x*7)
def pad(freqs,d):
    x=t(d); s=sum(np.sin(2*np.pi*f*x)+.5*np.sin(2*np.pi*f*1.004*x) for f in freqs); e=np.minimum(x/.4,1)*np.minimum((d-x)/.5,1); return s*e*.07
def bass(f,d=B*1.9):
    x=t(d); return np.sin(2*np.pi*f*x)*np.minimum(x/.01,1)*np.exp(-x*2.2)
def riser(d):
    x=t(d); n=np.random.RandomState(2).randn(len(x)); n=np.convolve(n,np.ones(8)/8,'same'); return n*(x/d)**2*.35
hz=lambda m:440*2**((m-69)/12)
prog=[(57,[57,60,64]),(53,[53,57,60]),(48,[48,55,64]),(55,[55,59,62])]  # Am F C G
arp_notes=[0,7,12,7,16,12,7,12]
for bar in range(int(T/(4*B))+1):
    t0=bar*4*B; root,ch=prog[bar%4]
    add(pad([hz(m) for m in ch],4*B),t0,0,1.0)
    if t0>=4.0: # from 4s? bass from bar 2
        for b in range(4): add(bass(hz(root-12)),t0+b*B,0,.5)
# kick 4/4 from 5.0s (beat 10) to 17.0; light pulse earlier
for beat in range(int(T/B)+1):
    tt=beat*B
    if 3.0<=tt<OUT or tt>=OUT and beat%4==0 and tt<OUT+6: add(kick(),tt,0,.75 if tt>=6.5 else .4)
    if 6.5<=tt<OUT: add(hat(),tt+B/2,.2,.5)
    if 6.5<=tt<OUT:
        for e in range(2):
            idx=int((beat*2+e)%8); ch=prog[int(tt//(4*B))%4]; m=ch[1][0]+arp_notes[idx]+12
            add(pluck(hz(m)),tt+e*B/2,-.25+.5*(idx%2),.22)
add(riser(2.5),3.0,0,.6)           # riser into 5.0? starts 2.5 ends 5.0
add(kick()*1.2,6.5,0,1.0)

# outro hit
add(kick()*1.1,OUT,0,1.0); add(pad([hz(m) for m in (57,64,69,72)],T-OUT),OUT,0,1.6)
# fade out
fade=np.minimum(1,(T-np.arange(N)/SR)/1.0); L*=fade; R*=fade
m=max(abs(L).max(),abs(R).max()); L*=.7/m; R*=.7/m
st=np.stack([L,R],1); pcm=(st*32767).astype('<i2')
w=wave.open(sys.argv[3],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
