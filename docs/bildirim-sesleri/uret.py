"""Altın Kasam bildirim sesi adayları: tamamı sentezdir, hazır örnek (sample) kullanılmaz.
Çalıştır: python3 docs/bildirim-sesleri/uret.py → aynı klasöre WAV'lar ve dinle.html"""
import base64, pathlib, subprocess, wave
import numpy as np

SR = 44100
OUT = pathlib.Path(__file__).parent
rng = np.random.default_rng(7)

def modal(f, dur, partials, attack=0.002):
    """partials: (oran, seviye, sönüm süresi sn)"""
    t = np.arange(int(dur * SR)) / SR
    y = sum(a * np.sin(2 * np.pi * f * r * t + i) * np.exp(-t / d)
            for i, (r, a, d) in enumerate(partials) if f * r < 18000)
    return y * np.minimum(1, t / attack)

def noise(dur, lo, hi, decay):
    n = int(dur * SR)
    s = np.fft.rfft(rng.standard_normal(n)); fr = np.fft.rfftfreq(n, 1 / SR)
    s[(fr < lo) | (fr > hi)] = 0
    y = np.fft.irfft(s, n); y /= np.abs(y).max()
    return y * np.exp(-np.arange(n) / SR / decay)

def mix(length, *parts):
    y = np.zeros(int(length * SR))
    for at, gain, p in parts:
        i = int(at * SR); n = min(len(p), len(y) - i)
        y[i:i + n] += gain * p[:n]
    return y

def room(y, amount=.18):
    out = y.copy()
    for ms, g in ((23, .6), (37, .5), (53, .38), (79, .28), (113, .2), (151, .13)):
        d = int(ms * SR / 1000); out[d:] += amount * g * y[:-d]
    return out

COIN = [(1, 1, .22), (1.48, .55, .17), (2.31, .6, .13), (3.17, .35, .09), (4.43, .25, .05)]
BELL = [(.5, .25, .9), (1, 1, .6), (2.0, .5, .4), (2.99, .28, .25), (4.2, .15, .12)]
MARIMBA = [(1, 1, .28), (3.93, .3, .07), (9.2, .1, .025)]
GLASS = [(1, 1, .5), (2.76, .4, .25), (5.4, .18, .1)]
coin = lambda f, d=.9: modal(f, d, COIN, .0008)
bell = lambda f, d=1.6: modal(f, d, BELL)
mar = lambda f, d=.9: modal(f, d, MARIMBA, .0015)
glass = lambda f, d=1.3: modal(f, d, GLASS, .003)
thud = lambda f=95: modal(f, .4, [(1, 1, .09), (1.7, .4, .05), (3.1, .2, .02)], .001)
tick = lambda: noise(.04, 1800, 7000, .006)

SOUNDS = [
 ('kasa_imza', 'Kasa İmzası', 'Kasa kilidi "tık-tık" döner, ardından iki notalı parlak altın çanı.',
  mix(1.7, (0, .45, tick()), (.09, .55, tick()), (.19, .6, thud(150)), (.22, .55, bell(1046.5)), (.36, .7, bell(1568)))),
 ('uc_altin', 'Üç Altın', 'Üst üste düşen üç altın; her biri bir öncekinden ince.',
  mix(1.4, (0, .7, coin(1760)), (.13, .75, coin(2217)), (.26, .95, coin(2637)))),
 ('altin_can', 'Altın Çan', 'Tek, sıcak ve uzun çınlayan çan. En sakin seçenek.',
  mix(2.0, (0, .9, bell(880, 2.0)), (.0, .3, bell(1318.5, 2.0)), (0, .1, tick()))),
 ('yukselis', 'Yükseliş', 'Yükselen dört nota: fiyat hedefe tırmanıyor hissi.',
  mix(1.6, (0, .7, mar(659.3)), (.1, .7, mar(784)), (.2, .75, mar(987.8)), (.32, .9, mar(1318.5)), (.32, .3, glass(2637)))),
 ('kapali_carsi', 'Kapalıçarşı', 'Doğu ezgisi tınısında (hicaz) dört kısa nota.',
  mix(1.7, (0, .7, bell(587.3)), (.12, .6, bell(622.3)), (.24, .65, bell(740)), (.4, .85, bell(784)))),
 ('hedef', 'Hedef', 'İki kısa vuruş, sonra net bir onay tonu. Gürültüde en kolay duyulan.',
  mix(1.5, (0, .8, glass(1174.7, .25)), (.13, .8, glass(1174.7, .25)), (.28, 1, glass(1760)), (.28, .4, coin(3520, .5)))),
]

def finish(y):
    y = room(y)
    f = int(.12 * SR); y[-f:] *= np.linspace(1, 0, f) ** 2
    y /= np.abs(y).max()
    y = np.tanh(1.6 * y); return y / np.abs(y).max() * .89

def preview(p):
    """Dinleme sayfası için küçük MP3 kopya (ffmpeg gerekir)."""
    mp3 = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(p), '-b:a', '160k', '-f', 'mp3', '-'],
                         check=True, capture_output=True).stdout
    return base64.b64encode(mp3).decode()

def main():
    cards = []
    old = (OUT / '../../assets/sounds/coin_chlinc.wav').resolve()
    rows = [(k, n, d, finish(y)) for k, n, d, y in SOUNDS]
    for no, (k, n, d, y) in enumerate(rows, 1):
        p = OUT / f'{k}.wav'
        with wave.open(str(p), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((y * 32767).astype('<i2').tobytes())
        cards.append((str(no), n, d, p, len(y) / SR))
    cards.append(('–', 'Şu anki ses', 'Karşılaştırma için: bugün kullanılan "çın" sesi.', old, 1.1))
    html = ''.join(
        f'<button class="c" type="button"><span class="n">{no}</span><span class="t"><b>{n}</b><span>{d}</span></span>'
        f'<span class="s">{dur:.1f} sn</span><span class="p" aria-hidden="true">▶</span>'
        f'<audio preload="auto" src="data:audio/mpeg;base64,{preview(p)}"></audio></button>'
        for no, n, d, p, dur in cards)
    (OUT / 'dinle.html').write_text('''<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Altın Kasam bildirim sesleri</title><style>
body{margin:0;background:#F3F0EA;color:#2A241A;font:16px/1.45 -apple-system,system-ui,sans-serif}
main{max-width:620px;margin:auto;padding:32px 16px}h1{font-size:24px;margin:0 0 4px}main>p{margin:0 0 20px;color:#6B6252}
.c{display:flex;align-items:center;gap:14px;width:100%;text-align:left;font:inherit;color:inherit;background:#fff;border:1px solid #E2DBCD;border-radius:14px;padding:14px 16px;margin:0 0 10px;cursor:pointer}
.c:hover,.c:focus-visible{border-color:#B8893B;outline:none}.c.on{border-color:#B8893B;background:#FBF5E8}
.n{font-weight:700;font-size:20px;color:#8A6222;width:20px;text-align:center}.t{flex:1}.t b,.t span{display:block}.t span{font-size:14px;color:#6B6252}
.s{font-size:13px;color:#6B6252;white-space:nowrap}.p{width:40px;height:40px;border-radius:50%;background:#B8893B;color:#fff;display:grid;place-items:center;flex:none}
</style><main><h1>Bildirim sesini seç</h1><p>Dinlemek için bir satıra dokun, beğendiğinin numarasını sohbete yaz.</p>''' + html + '''</main><script>
const all=[...document.querySelectorAll('.c')];all.forEach(c=>{const a=c.querySelector('audio');
c.onclick=()=>{all.forEach(o=>{const x=o.querySelector('audio');x.pause();x.currentTime=0;o.classList.remove('on')});c.classList.add('on');a.play()};
a.onended=()=>c.classList.remove('on')});</script></html>''')

if __name__ == '__main__':
    main()
