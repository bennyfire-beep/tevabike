"""One even voice across three recordings, plus ducked music. Used by build.py."""
import subprocess, numpy as np, noisereduce as nr
from scipy.signal import butter, sosfiltfilt, firwin2, fftconvolve
from scipy.ndimage import gaussian_filter1d
from scipy.io import wavfile
import music
SR = 48000; db = lambda x: 20*np.log10(max(x, 1e-9)); rms = lambda x: np.sqrt(np.mean(x**2)+1e-12)
def load(p):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-map", "0:a:0", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return sosfiltfilt(butter(2, 95, "high", fs=SR, output="sos"), np.frombuffer(b, np.float32).astype(float))
def ltas(x):
    n = 4096; fr = np.lib.stride_tricks.sliding_window_view(x, n)[::n//2]*np.hanning(n); p = np.abs(np.fft.rfft(fr))**2
    e = p.sum(1); return p[e > np.percentile(e, 45)].mean(0)
def mix(voice, ambience, total, out, src):
    """voice: (clip, [(source in, source out, time in edit)]); ambience: (clip, in, dur, start)"""
    N = int(total*SR); V = np.zeros(N); A = np.zeros(N); mask = np.zeros(N); f = np.fft.rfftfreq(4096, 1/SR)
    clean, joined = {}, {}
    for c, ph in voice:
        x = load(src(c)); sp = np.zeros(len(x), bool)
        for a, b, _ in ph: sp[int(max(0, a-.1)*SR):int((b+.1)*SR)] = True
        nz = x[~sp]; q = np.array([rms(nz[i:i+4800]) for i in range(0, len(nz)-4800, 2400)]); lo = np.argsort(q)[:max(3, len(q)//3)]
        noise = np.concatenate([nz[i*2400:i*2400+4800] for i in lo])
        clean[c] = nr.reduce_noise(y=x, sr=SR, y_noise=noise, stationary=True, prop_decrease=.88, n_fft=2048, time_mask_smooth_ms=80, freq_mask_smooth_hz=300)
        joined[c] = np.concatenate([clean[c][int(a*SR):int(b*SR)] for a, b, _ in ph])
    ref = ltas(joined["2616"]); lf = np.log2(np.maximum(f, 30))
    grid = np.linspace(np.log2(100), np.log2(12000), 60)
    band = lambda p: np.array([10*np.log10(np.average(p, weights=np.exp(-.5*((lf-g)/.2)**2))+1e-20) for g in grid])
    R = band(ref)
    for c, ph in voice:
        d = R-band(ltas(joined[c])); d = np.clip(d-np.average(d, weights=np.exp(-.5*((grid-10)/1.2)**2)), -7, 6)
        print(c, "tone match dB @200/500/1k/2k/4k/8k:", [round(float(np.interp(np.log2(h), grid, d)), 1) for h in (200, 500, 1000, 2000, 4000, 8000)])
        F = np.linspace(0, SR/2, 400); G = np.interp(np.log2(np.maximum(F, 30)), grid, d)
        y = fftconvolve(clean[c], firwin2(2049, F, 10**(G/20), fs=SR), "same")
        for a, b, t in ph:                             # every phrase to the same level
            i0, i1 = int(max(0, a-.05)*SR), int(min(len(y)/SR, b+.09)*SR); s = y[i0:i1].copy()
            for _ in range(2):
                env = np.sqrt(gaussian_filter1d(s**2, .035*SR)); th = .5*np.percentile(env, 90)
                s *= (np.maximum(env, th)/th)**-.45     # soften peaks inside the phrase
            e = np.sqrt(gaussian_filter1d(s**2, .03*SR)); s *= .1/rms(s[e > .35*np.percentile(e, 90)])
            n = int(.03*SR); s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n)
            j = int((t-(a-i0/SR))*SR); s = s[max(0, -j):]; j = max(0, j); s = s[:N-j]; V[j:j+len(s)] += s; mask[max(0, j-int(.08*SR)):j+len(s)+int(.12*SR)] = 1
    for c, a, d, t in ambience:
        s = load(src(c))[int(a*SR):int((a+d)*SR)]; s *= .018/rms(s); n = int(.12*SR); s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n)
        j = int(t*SR); s = s[:N-j]; A[j:j+len(s)] += s
    M = music.make(total); M *= .033/rms(M); duck = gaussian_filter1d(mask, .09*SR); M *= (1+.9*(1-duck))[:, None]
    n = int(.9*SR); M[-n:] *= np.linspace(1, 0, n)[:, None]**1.5
    X = (V+A*(1-.5*duck))[:, None]+M
    wavfile.write(out+".voice.wav", SR, V.astype(np.float32)); wavfile.write(out, SR, X.astype(np.float32))
