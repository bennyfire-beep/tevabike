"""Composite, blade-cut transitions, bloom, grade, end card. usage: post.py START END [preview scale]"""
import numpy as np, os, sys, subprocess
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from bhshade import BH
W = os.environ['WORK']; w, h = 1080, 1920; SRC = os.environ.get('SRC', 'shot')
CUT = [24, 66, 108]; START = [0]+CUT; OV = 4; N = 150
import cv2
def read(shot, i, alpha=False):
    a = cv2.imread(f'{W}/{SRC}{shot}/{i:04d}.png', cv2.IMREAD_UNCHANGED).astype(np.float32)/65535
    if a.shape[0] != h: a = cv2.resize(a, (w, h), interpolation=cv2.INTER_LANCZOS4)
    a = a[..., [2, 1, 0]+([3] if a.shape[2] == 4 else [])]; return a
lin = lambda x: np.maximum(x, 0)**2.2
ss = lambda t: np.clip(t, 0, 1)**2*(3-2*np.clip(t, 0, 1))
bh = None
def base(shot, i):
    """linear-light picture for a shot"""
    global bh
    if shot < 4: return lin(read(shot, i)[..., :3])
    if bh is None: bh = BH()
    t = i/41; z = 1.34-.34*(1-(1-np.clip(t, 0, 1))**2.4); c = bh.frame(i/30+.2); H, V = c.shape[:2]
    # dolly: crop the over-scanned hole
    M = np.array([[H/h/z*1., 0, V/2-(w/2)*H/h/z], [0, H/h/z, H*.44-(h*.415)*H/h/z]], np.float32)
    c = cv2.warpAffine(c, M, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    c = 1-np.exp(-c*1.25); r = read(4, i); a = r[..., 3:]; c = c*(1-a)+lin(r[..., :3])*a
    e = 1-(1-min(1, max(0, i/41)))**2.2; hg = 2.75+(8.6-2.75)*e; ly = h*(.5+1.0/hg-.02+.035*e); th = 1.6+5/hg      # the blade the rider rolls on
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = np.abs(y-ly); fall = np.where(x < w*.42, .55+.45*(x/(w*.42)), np.exp(-(x-w*.42)/(w*.33)))*np.clip(np.minimum(x, w-x)/160, 0, 1)**.5
    return c+fall[..., None]*(np.exp(-(d/th)**2)[..., None]*np.array([2.6, .9, 1.7])+np.exp(-d/(th*4))[..., None]*np.array([.55, .02, .24]))
def slash(f):
    """blade cut: the old picture splits along a diagonal, halves slide apart over the new one"""
    k = max(j for j in range(4) if f >= START[j]); i = f-START[k]
    img = base(k+1, i)
    if k == 0 or i >= OV: return img, 0
    old = base(k, START[k]-START[k-1]+i); p = (i+.5)/OV; an = np.radians([62, -58, 66][k-1]); n = np.array([np.sin(an), np.cos(an)]); d_ = np.array([np.cos(an), -np.sin(an)])
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); s = (x-w/2)*n[0]+(y-h*.5)*n[1]; gap = 1150*p**2.4+3
    out = img.copy()
    for sg in (1, -1):
        off = n*gap*sg+d_*sg*gap*.35; M = np.float32([[1, 0, off[0]], [0, 1, off[1]]]); q = cv2.warpAffine(old, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        m = np.clip((s*sg-gap)+.5, 0, 1)[..., None]; out = out*(1-m)+q*m
    e = np.exp(-((np.abs(s)-gap)/(7+10*(1-p)))**2)[..., None]*(1-p*.55)
    return out+e*np.array([3.2, .55, 1.7])+np.exp(-((np.abs(s)-gap)/2.5)**2)[..., None]*4*(1-p*.6), 1-p
def card():
    L = Image.open('/home/user/tevabike/public/logo.png').convert('RGBA'); L = L.crop(L.getbbox()); bb = np.asarray(L)[..., 3]; ys, xs = np.nonzero(bb > 8); L = L.crop((xs.min(), ys.min(), xs.max()+1, ys.max()+1))
    lw = 620; L = L.resize((lw, round(L.height*lw/L.width)), Image.LANCZOS); a = Image.new('RGBA', (w, h)); a.alpha_composite(L, ((w-lw)//2, 1525))
    b = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(b); F = ImageFont.truetype(f'{W}/hebrew-900.ttf', 124); s = 'עד קצה היקום'; d.text((w/2, 1395), s, font=F, fill='white', anchor='mm')
    return [np.asarray(z).astype(np.float32)/255 for z in (b, a)]
CARD = card()
def finish(f):
    c, flash = slash(f)
    for g, k in ((6, .10), (28, .085), (110, .075)):                          # bloom
        sm = cv2.resize(np.maximum(c-.62, 0).astype(np.float32), (w//4, h//4), interpolation=cv2.INTER_AREA); c = c+k*2.1*cv2.resize(cv2.GaussianBlur(sm, (0, 0), g/4), (w, h))*np.array([1.05, .9, 1.08])
    y, x = np.mgrid[-1:1:h*1j, -1:1:w*1j].astype(np.float32); r2 = x*x*.55+y*y*.75; c = c*(1-.30*r2)[..., None]
    if f >= 108: c = c*(1-.62*ss((y-.30)/.45)*ss((f-114)/10))[..., None]        # floor for the end card
    c = np.clip(c, 0, None); c = np.where(c > .8, .8+.2*(1-np.exp(-(c-.8)/.2)), c)**(1/2.2); c = np.clip(c, 0, 1)
    for im, t0, up in zip(CARD, (121, 126), (1, -1)):                         # text wiped on by the blade
        t = (f-t0)/9
        if t > 0:
            e = 1-(1-min(t, 1))**4; m = im; col = np.where(np.abs(y-y) < 1, 1, 1)
            xr = (x+1)/2; rev = np.clip(((e*1.35-.15)-(1-xr if up > 0 else xr))/.03+.5, 0, 1); a = im[..., 3]*rev
            sh = cv2.GaussianBlur(a, (0, 0), 9)[..., None]; c = c*(1-.55*sh); c = c*(1-a[..., None])+im[..., :3]*a[..., None]
            ed = np.exp(-(((e*1.35-.15)-(1-xr if up > 0 else xr))/.006)**2)*(1-e)*(np.abs(y-(im[..., 3].any(1).nonzero()[0].mean()/h*2-1)) < .10); c = c+ed[..., None]*np.array([2, .5, 1.3])*1.5
    ca = 1.4+5*flash; k = int(round(ca))                                      # lens fringing, spikes on cuts
    c = np.dstack([np.roll(c[..., 0], k//2, 1), c[..., 1], np.roll(c[..., 2], -(k//2), 1)]) if k > 1 else c
    g = np.random.default_rng(f).normal(0, .011, (h, w)).astype(np.float32); c = c+(g*(1-.5*c.mean(-1)))[..., None]
    return (np.clip(c, 0, 1)*255+.5).astype(np.uint8)
if __name__ == '__main__':
    os.makedirs(f'{W}/out', exist_ok=True)
    for f in map(int, sys.argv[1:]) if ':' not in sys.argv[1] else range(*map(int, sys.argv[1].split(':'))):
        cv2.imwrite(f'{W}/out/{f:04d}.png', finish(f)[..., ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 2])
