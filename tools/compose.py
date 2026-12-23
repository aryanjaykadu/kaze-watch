"""Composes and renders Kaze's built-in songs. Every sound here is synthesised.

  python compose.py <output folder> [title ...]
"""
import subprocess, sys, tempfile, zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
NAMES = dict(c=0, d=2, e=4, f=5, g=7, a=9, b=11)


def hz(note):
    if not isinstance(note, str): return 440*2**((note-69)/12)
    return 440*2**((NAMES[note[0]]+note.count('#')-note.count('_')+12*(int(note[-1])+1)-69)/12)


rng = np.random.default_rng(7)
secs = lambda t: np.arange(int(t*SR))/SR
def lp(x, f, o=2): return sosfilt(butter(o, min(f, 20000), fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def env(t, a=.01, d=.1, s=.7, r=.1, length=None):
    length = t[-1]+1/SR if length is None else length
    e = np.where(t < a, t/a, s+(1-s)*np.exp(-(t-a)/d))
    return e*np.clip((length-t)/r, 0, 1)


def saw(f, t, bright=1., phase=0.):
    n = np.arange(1, max(2, int(min(40, 15000/f))))
    return sum(np.sin(2*np.pi*f*k*t+phase*k)/k**(2-bright) for k in n)*.55
def square(f, t, duty=.5): return np.where((f*t) % 1 < duty, 1., -1.)*.5
def tri(f, t): return 2*np.abs(2*((f*t) % 1)-1)-1
def pluck(f, length, damp=.996, dull=.5):
    n = max(2, int(SR/f)); total = int(length*SR); buf = rng.uniform(-1, 1, n); buf = lp(np.tile(buf, 3), 9000*(1-dull)+900)[n:2*n]
    out = np.empty(total)
    for i in range(0, total, n):
        k = min(n, total-i); out[i:i+k] = buf[:k]; buf = damp*.5*(buf+np.roll(buf, 1))
    return out
def fm(f, t, ratio=2., depth=2., fall=.4): return np.sin(2*np.pi*f*t+depth*np.exp(-t/fall)*np.sin(2*np.pi*f*ratio*t))
def piano(f, length, soft=.5):
    t = secs(length); parts = sum(np.sin(2*np.pi*f*k*np.sqrt(1+.0004*k*k)*t)*np.exp(-t*(1.1+.55*k))/k**(1.1+soft) for k in range(1, 11) if f*k < 15000)
    return (parts+.05*lp(rng.standard_normal(len(t)), 1800)*np.exp(-t*60))*env(t, .003, 9, 1, .12)
def voice(f, length, vowel=(600, 1000, 2600)):
    t = secs(length); wob = f*(1+.006*np.sin(2*np.pi*5.1*t+rng.uniform(0, 6)))
    src = sum(np.sin(2*np.pi*np.cumsum(wob)/SR*k)/k for k in range(1, 22)); src = src+.12*rng.standard_normal(len(t))
    return sum(bp(src, v*.85, v*1.18)*g for v, g in zip(vowel, (1, .7, .35)))*env(t, .5, 9, 1, .7)


def kick(length=.45, top=150, low=46, hard=1.):
    t = secs(length); return np.tanh(hard*1.6*np.sin(2*np.pi*(low*t+(top-low)*.035*(1-np.exp(-t/.035))))*np.exp(-t*7.5))+.25*np.exp(-t*500)
def snare(length=.25, tone=185, noise=.8):
    t = secs(length); return .5*np.sin(2*np.pi*tone*t)*np.exp(-t*24)+noise*hp(rng.standard_normal(len(t)), 1300)*np.exp(-t*17)
def hat(length=.06, open_=False):
    t = secs(.28 if open_ else length); return .45*hp(rng.standard_normal(len(t)), 7500)*np.exp(-t*(11 if open_ else 75))
def taiko(length=1.4, f=62):
    t = secs(length); return np.sin(2*np.pi*(f*t+2.6*(1-np.exp(-t*16))))*np.exp(-t*4.2)+.35*lp(rng.standard_normal(len(t)), 700)*np.exp(-t*22)
def crash(length=2.4):
    t = secs(length); return .4*hp(rng.standard_normal(len(t)), 3600)*np.exp(-t*2.1)


class Song:
    def __init__(self, length): self.l, self.r = np.zeros(int(length*SR)), np.zeros(int(length*SR))
    def add(self, x, at, gain=1., pan=0.):
        i = int(at*SR); n = min(len(x), len(self.l)-i)
        if n <= 0 or i < 0: return
        self.l[i:i+n] += x[:n]*gain*np.cos((pan+1)*np.pi/4)*1.2; self.r[i:i+n] += x[:n]*gain*np.sin((pan+1)*np.pi/4)*1.2
    def each(self, f): self.l, self.r = f(self.l), f(self.r); return self
    def mix(self, other, gain=1.): self.l += other.l*gain; self.r += other.r*gain; return self
    def room(self, size=1.5, wet=.3, dark=5000):
        t = secs(size*2)
        for side in 'lr':
            x = getattr(self, side); tail = lp(rng.standard_normal(len(t))*np.exp(-t*3.4/size), dark); tail[:int(.012*SR)] = 0
            y = fftconvolve(x, tail/np.sqrt((tail**2).sum()))[:len(x)]; setattr(self, side, x+wet*y)
        return self
    def delay(self, time, back=.4, wet=.3):
        n = int(time*SR); a, b = self.l.copy(), self.r.copy()
        for k in range(1, 7):
            if n*k >= len(a): break
            g = wet*back**(k-1); s, o = (a, b) if k % 2 else (b, a)
            self.l[n*k:] += g*o[:-n*k]*.9; self.r[n*k:] += g*s[:-n*k]*.9
        return self
    def duck(self, times, depth=.6, time=.22):
        g = np.ones(len(self.l)); d = 1-depth*np.exp(-secs(time*4)/time)
        for t in times:
            i = int(t*SR); n = min(len(d), len(g)-i)
            if n > 0: g[i:i+n] = np.minimum(g[i:i+n], d[:n])
        self.l *= g; self.r *= g; return self


def brick():
    b, s, d = 60/66, Song(47), Song(47)
    for i, (root, ch) in enumerate([('d2', ('d3', 'a3', 'd4', 'f4')), ('_b1', ('_b2', 'f3', '_b3', 'd4')), ('g1', ('g2', 'd3', 'g3', '_b3')), ('a1', ('a2', 'e3', 'a3', 'c#4'))]*3):
        root = root[1]+'_'+root[2] if root[0] == '_' else root; at = i*4*b
        for det in (-.12, .12): s.add(lp(saw(hz(root)*(1+det/60), secs(4*b)), 420)*env(secs(4*b), .04, 2, .7, .4), at, .5, det*3)
        for j, n in enumerate(ch):
            n = n[1]+'_'+n[2] if n[0] == '_' else n; t = secs(3.6*b); x = saw(hz(n), t, .95, j)*env(t, .16, 2, .8, .6)
            s.add(lp(x, 500+260*min(i, 8)), at+(0 if i % 2 else .02*j), .17, (j-1.5)*.35)
        for q, g in ((0, 1.), (1.5, .55), (2, .9), (3.25, .5), (3.5, .6)): d.add(taiko(1.6, 52), at+q*b, g*1.1, .1*(q-1.5))
        if i > 3: d.add(snare(.5, 130, .9), at+2*b, .5); d.add(taiko(.8, 92), at+3.75*b, .5, .4)
        if i % 4 == 0: d.add(crash(3), at, .4)
    return s.room(2.6, .55, 3600).mix(d.room(2.2, .4, 3000))


def overclock():
    b, s, d = 60/174, Song(45), Song(45); kicks = []
    for bar in range(32):
        at = bar*4*b; full = bar >= 4
        if full:
            for q in (0, 2.5): d.add(kick(.3, 210, 52, 1.6), at+q*b, .95); kicks.append(at+q*b)
            for q in (1, 3): d.add(snare(.2, 205, 1), at+q*b, .75)
            if bar % 2: d.add(snare(.1, 230, .6), at+3.75*b, .35)
        for q in range(8): d.add(hat(.05, q % 8 == 7), at+q*b/2, .5 if q % 2 else .3, .25*(-1)**q)
        root = ('a1', 'f1', 'c2', 'g1')[bar//2 % 4]; t = secs(4*b)
        if full:
            wob = .5+.5*np.sin(2*np.pi*(1/b)*(1 if bar % 4 < 3 else 2)*t); x = saw(hz(root)*1.004, t)+saw(hz(root)*.996, t, 1, 2)
            s.add((lp(x, 260)*(1-wob)+lp(x, 2100)*wob)*env(t, .005, 2, .9, .03), at, .42)
        scale = ('a4', 'c5', 'e5', 'g5', 'a5', 'e5', 'c5', 'b4') if bar//2 % 2 == 0 else ('f4', 'a4', 'c5', 'e5', 'f5', 'c5', 'a4', 'g4')
        for k in range(16):
            t = secs(.16); s.add(lp(saw(hz(scale[(k*3+bar) % 8])*(2 if k % 5 == 4 else 1), t, 1.1), 2200+170*bar)*np.exp(-t*22), at+k*b/4, .22, .6*np.sin(k))
    return s.delay(b*.75, .45, .3).duck(kicks, .55, .09).mix(d).room(.7, .12, 8000)


def nave():
    s = Song(48)
    for i, ch in enumerate([('d3', 'a3', 'f4', 'a4'), ('c3', 'g3', 'e4', 'g4'), ('a2', 'e3', 'c4', 'e4'), ('g2', 'd3', 'b3', 'd4')]*2):
        for j, n in enumerate(ch):
            for side in (-1, 1): s.add(voice(hz(n)*(1+.003*side), 7.2, ((420, 900, 2500), (640, 1050, 2700), (320, 800, 2300))[(i+j) % 3]), i*5.6+.25*j, .3-.035*j, side*(.3+.18*j))
        if i % 2: s.add(voice(hz(('d5', 'c5', 'e5', 'b4')[i//2 % 4]), 5, (720, 1200, 2800)), i*5.6+1.5, .12, .2)
        t = secs(6); s.add(np.sin(2*np.pi*hz(ch[0])/2*t)*env(t, 1.5, 9, 1, 2), i*5.6, .12)
    return s.each(lambda x: hp(x, 70)).room(5.5, 1.5, 4200)


def coin():
    b, s = 60/148, Song(42)
    tune = 'e5 . e5 g5 . a5 g5 e5 d5 . e5 g5 e5 . c5 d5 e5 . e5 g5 . c6 b5 a5 g5 a5 g5 e5 d5 . . .'.split(); second = 'a5 . g5 e5 . g5 a5 c6 b5 . a5 g5 a5 . e5 . f5 . a5 c6 . b5 a5 g5 a5 b5 c6 d6 c6 . . .'.split()
    for bar in range(24):
        at = bar*4*b; root = ('c3', 'a2', 'f2', 'g2')[bar % 4]; ch = dict(c3=(0, 4, 7, 12), a2=(0, 3, 7, 12), f2=(0, 4, 7, 12), g2=(0, 4, 7, 12))[root]; f = hz(root)
        for q in range(8): t = secs(b*.46); s.add(np.round(tri(f*(2 if q % 2 else 1), t)*7)/7, at+q*b/2, .42)
        for q in range(32): t = secs(b/8); s.add(square(f*2*2**(ch[q % 4]/12), t, .25), at+q*b/8, .11, .35)
        line = (tune if bar//4 % 3 < 2 else second)[(bar % 2 if bar//4 % 3 < 2 else bar % 2)*8+(8 if bar % 4 > 1 else 0)*2//1 % 32:][:16]
        for q in range(8):
            note = (tune if bar//4 % 3 < 2 else second)[(bar % 4)*8+q]
            if note != '.': t = secs(b*.47); s.add(square(hz(note)*(1+.004*np.sin(2*np.pi*6*t)), t, .5)*env(t, .002, .14, .5, .02), at+q*b/2, .3, -.2)
        for q in range(4):
            t = secs(.09); n = np.repeat(rng.uniform(-1, 1, len(t)//(5 if q % 2 else 14)+1), 5 if q % 2 else 14)[:len(t)]; s.add(n*np.exp(-t*(30 if q % 2 else 45)), at+q*b, .36)
            s.add(rng.uniform(-1, 1, 900)*np.linspace(1, 0, 900), at+(q+.5)*b, .12)
    return s


def benthic():
    s = Song(48)
    for i, (r, ch) in enumerate([('c2', ('c3', 'g3', 'd_4', 'g4')), ('a_1', ('a_2', 'e_3', 'c4', 'g4')), ('f1', ('f2', 'c3', 'a_3', 'e_4')), ('g1', ('g2', 'd3', 'b_3', 'f4'))]*2):
        t = secs(8); s.add(np.sin(2*np.pi*hz(r)*t+.8*np.sin(2*np.pi*.23*t))*env(t, 2, 9, 1, 3), i*5.6, .5)
        for j, n in enumerate(ch): x = saw(hz(n), t, .8, j)*(1+.3*np.sin(2*np.pi*(.11+.05*j)*t)); s.add(lp(x, 330+60*j)*env(t, 2.4, 9, 1, 3), i*5.6+.3*j, .17, .7*np.sin(j*2+i))
        for k in range(2): t2 = secs(3.5); s.add(np.sin(2*np.pi*(1180-20*k)*t2)*np.exp(-t2*1.7), i*5.6+1.2+2.7*k, .05, (-1)**k*.6)
    for k in range(46):
        t = secs(.16); f0 = rng.uniform(280, 750); s.add(np.sin(2*np.pi*(f0*t+f0*2.2*t*t))*np.sin(np.pi*t/.16), rng.uniform(1, 46), .05, rng.uniform(-.8, .8))
    n = lp(rng.standard_normal(48*SR), 260)*(1+.5*np.sin(2*np.pi*.08*secs(48))); s.add(n, 0, .5)
    return s.each(lambda x: lp(x, 1500)).room(4.5, 1.1, 1300)


def perigee():
    b, s = 60/104, Song(48); total = 20
    for bar in range(total):
        at = bar*4*b; ch = [(45, 52, 57, 60, 64, 67), (41, 48, 53, 57, 60, 64), (48, 55, 60, 64, 67, 71), (43, 50, 55, 59, 62, 66)][bar//2 % 4]
        for k in range(16):
            t = secs(.5); n = ch[(k*5+bar) % 6]+12*(1+(k % 4 == 3)); sweep = 900+2600*(.5+.5*np.sin(bar*.7+k*.12)); x = saw(hz(n), t)*np.exp(-t*7)
            s.add(lp(x, sweep, 4), at+k*b/4, .26, .9*np.sin(k*.8+bar))
        t = secs(4*b+.6)
        for j, n in enumerate(ch[1:4]): x = saw(hz(n+.06), t)+saw(hz(n-.06), t, 1, 3); s.add(lp(x, 700+500*np.sin(bar*.4)**2)*env(t, .5, 9, 1, .7), at, .09, (j-1)*.8)
        s.add(np.sin(2*np.pi*hz(ch[0]-12)*t)*env(t, .02, 9, 1, .3), at, .34)
        if bar > 3:
            for q in range(4): s.add(kick(.3, 110, 48), at+q*b, .5); s.add(hat(.04), at+(q+.5)*b, .4, .3)
        if bar % 4 == 2: t = secs(5); bend = hz('a5')*(1+.35*np.exp(-t*.9)*np.sin(2*np.pi*.35*t)); s.add(np.sin(2*np.pi*np.cumsum(bend*(1+.012*np.sin(2*np.pi*5.5*t)))/SR)*env(t, .6, 9, 1, 1.6), at, .13, -.3)
    return s.delay(b*.75, .55, .45).room(2.4, .4, 6000)


def dust():
    b, s, d = 60/76, Song(47), Song(47); sw = .11
    for bar in range(14):
        at = bar*4*b; ch = [(50, 53, 57, 60, 64), (43, 53, 57, 59, 64), (48, 52, 55, 59, 62), (45, 52, 55, 60, 64)][bar % 4]
        for q, g in ((0, 1), (1.5, .55), (2.75, .5)):
            for j, n in enumerate(ch[1:]): t = secs(1.9); s.add((fm(hz(n), t, 1, 1.1, .5)+.25*fm(hz(n), t, 7, .5, .08))*np.exp(-t*1.7)*(1+.18*np.sin(2*np.pi*4.6*t)), at+q*b+.013*j, .13*g, (j-1.5)*.3)
        for q in (0, 1.5, 2.5): t = secs(b*.95); s.add((np.sin(2*np.pi*hz(ch[0]-12)*t)+.25*tri(hz(ch[0]-12), t))*env(t, .01, .5, .5, .08), at+q*b, .42)
        for q in (0, 2.5): d.add(lp(kick(.35, 100, 50), 900), at+q*b, .95)
        for q in (1, 3): d.add(lp(snare(.22, 170, .7), 4200), at+q*b+.02, .62)
        for q in range(8): d.add(lp(hat(.05), 9500), at+q*b/2+(sw*b if q % 2 else 0), .45 if q % 2 else .6, .2)
        if bar > 1:
            for k, n in enumerate([(76, 74, 72, 69), (71, 69, 67, 64), (67, 71, 72, 74), (72, 69, 67, 69)][bar % 4]):
                if (bar+k) % 3: s.add(piano(hz(n), 1.6, .6), at+(k*.75+.5)*b, .3, .25)
    t = secs(47); wow = lp(s.l, 3400), lp(s.r, 3400); idx = np.clip(np.arange(len(t))+90*np.sin(2*np.pi*.55*t)+14*np.sin(2*np.pi*6*t), 0, len(t)-1)
    s.l, s.r = (np.interp(idx, np.arange(len(t)), x) for x in wow); s.mix(d)
    pops = (rng.random(len(t)) < .00018)*rng.uniform(-1, 1, len(t)); hiss = lp(rng.standard_normal(len(t)), 5000)*.006; s.add(lp(pops, 5200)*.9+hiss, 0, 1)
    return s.room(.6, .13, 3000)


def kerosene():
    b, g, d = 60/152, Song(44), Song(44)
    riff = [(0, 40, .5), (.5, 40, .5), (1, 43, .5), (1.5, 40, .5), (2, 45, .5), (2.5, 40, .5), (3, 46, .5), (3.5, 45, .5)]; big = (40, 43, 45, 38)
    for bar in range(27):
        at = bar*4*b; chorus = bar//4 % 3 == 2
        for side in (-1, 1):
            if chorus:
                for q, n in ((0, big[bar % 4]), (2, big[(bar+1) % 4])):
                    for iv in (0, 7, 12): g.add(pluck(hz(n+iv)*(1+.002*side), 2*b, .9985, .15), at+q*b, .5, side*.95)
            else:
                for q, n, l in riff:
                    for iv in (0, 7): g.add(pluck(hz(n+iv)*(1+.002*side), l*b, .994, .2), at+q*b, .55, side*.95)
        for q in ((0, .5, 2, 2.75) if chorus else (0, 1.5, 2, 3.5)): d.add(kick(.3, 170, 54, 2), at+q*b, .95)
        for q in (1, 3): d.add(snare(.24, 200, 1.1), at+q*b, .95)
        for q in range(8): d.add(hat(.07, chorus), at+q*b/2, .55, .35)
        if bar % 4 == 0: d.add(crash(), at, .75, -.3)
        t = secs(4*b); d.add(np.tanh(2*lp(saw(hz((big[bar % 4] if chorus else 40)-12), t), 700))*env(t, .01, 9, 1, .05), at, .34)
        if chorus:
            for k, n in enumerate((76, 79, 81, 83, 81, 79, 76, 74)): g.add(pluck(hz(n), b*.9, .9992, .1), at+k*b/2, .5, .1)
    g.each(lambda x: lp(hp(np.tanh(9*hp(x, 90)), 120), 4300, 3)*.5)
    return g.mix(d).room(.7, .16, 6000)


def podium():
    b, s, d = 60/92, Song(48), Song(48)
    prog = [(50, 57, 62, 66, 69), (47, 54, 59, 62, 66), (43, 50, 59, 62, 67), (45, 52, 57, 61, 64)]
    lead = [(74, 0, 1.5), (76, 1.5, .5), (78, 2, 2), (81, 4, 1.5), (79, 5.5, .5), (78, 6, 2), (76, 8, 1.5), (78, 9.5, .5), (79, 10, 2), (76, 12, 2), (73, 14, 1), (76, 15, 1)]
    for bar in range(17):
        at = bar*4*b; ch = prog[bar % 4] if bar < 16 else prog[0]; loud = min(1, .45+bar*.06)
        for j, n in enumerate(ch):
            t = secs(4*b+.5)
            for det in (-.07, .07): s.add(lp(saw(hz(n+det), t, .9, j+det)*(1+.05*np.sin(2*np.pi*5.4*t+j)), 1500+2200*loud)*env(t, .22, 9, 1, .6), at, .085, np.clip((j-2)*.35+det*4, -1, 1))
        if bar < 16:
            for k in range(16): s.add(lp(saw(hz(ch[1+k % 4]+12), secs(.2), .9), 3200)*np.exp(-secs(.2)*16), at+k*b/4, .16*loud, .55)
        for q, g in ((0, 1), (1, .4), (1.5, .5), (2, .8), (3, .55), (3.5, .7)): d.add(taiko(1.3, 60), at+q*b, g*loud, .2*(q-1.5)/2)
        if bar % 4 == 0 and bar: d.add(crash(3), at, .5)
        if bar % 4 == 0 and 4 <= bar < 16:
            for n, q, l in lead:
                t = secs(l*b+.25); x = saw(hz(n-12), t, 1.05)*(1+.05*np.sin(2*np.pi*5*t)); s.add(lp(x, 2600)*env(t, .06, 9, 1, .2), at+q*b, .3); s.add(lp(saw(hz(n), t, .8), 3800)*env(t, .1, 9, 1, .2), at+q*b, .1, -.3)
    return s.room(2.8, .6, 5500).mix(d.room(2.4, .45, 4000))


def windowsill():
    b, s = 60/68, Song(47); s2 = Song(47)
    prog = [(48, 55, 64, 67), (45, 52, 60, 64), (41, 53, 57, 60), (43, 50, 59, 62)]; tune = [(76, 74, 72, 67), (72, 71, 72, 64), (69, 72, 77, 76), (74, 72, 71, 74)]
    for bar in range(13):
        at = bar*4*b*.98; ch = prog[bar % 4] if bar < 12 else prog[0]
        for k, j in enumerate((0, 1, 2, 3, 2, 1, 2, 1) if bar < 12 else (0, 1, 2, 3)): s.add(piano(hz(ch[j]), 3.4, .9), at+k*b/2+rng.uniform(0, .018), .3*rng.uniform(.8, 1), (j-1.5)*.25)
        if 1 <= bar < 12:
            for k, n in enumerate(tune[bar % 4]):
                if (bar+k) % 5 != 3: s.add(piano(hz(n), 3, .7), at+(k+.02)*b+rng.uniform(0, .02), .44, .15)
        if bar > 3:
            for j in (1, 2): s2.add(pluck(hz(ch[j]+12), 2.4, .997, .75), at+(j*1.5)*b, .22, -.5)
    return s.mix(s2).each(lambda x: lp(x, 5200)).room(1.7, .3, 3500)


SONGS = {'Brick by Brick': brick, 'Overclock': overclock, 'Nave': nave, 'Coin Door': coin, 'Benthic': benthic, 'Perigee': perigee, 'Dust Jacket': dust, 'Kerosene': kerosene, 'Podium': podium, 'Windowsill': windowsill}


def render(title, out):
    global rng
    rng = np.random.default_rng(zlib.crc32(title.encode())); s = SONGS[title](); x = np.stack([s.l, s.r], 1); x = np.stack([hp(x[:, 0], 28), hp(x[:, 1], 28)], 1)
    x = np.tanh(x/np.sqrt((x**2).mean())*.17)/.98; last = np.flatnonzero(np.abs(x).max(1) > .002)[-1]; x = x[:last+1]
    fade = int(1.6*SR); x[-fade:] *= np.linspace(1, 0, fade)[:, None]**1.5; x[:300] *= np.linspace(0, 1, 300)[:, None]
    with tempfile.TemporaryDirectory() as tmp:
        wavfile.write(tmp+'/x.wav', SR, (np.clip(x, -1, 1)*32000).astype(np.int16))
        name = title.lower().replace(' ', '-')+'.mp3'
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', tmp+'/x.wav', '-codec:a', 'libmp3lame', '-b:a', '112k', '-metadata', 'title='+title, '-metadata', 'artist=Kaze', '-metadata', 'album=World Studies · Vol. 2', str(Path(out)/name)], check=True)
    return f'{name:22s} {len(x)/SR:.0f}s'


if __name__ == '__main__':
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); pick = sys.argv[2:] or list(SONGS)
    with ProcessPoolExecutor(6) as pool: print(*pool.map(render, pick, [str(out)]*len(pick)), sep='\n')
