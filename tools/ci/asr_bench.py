# (1.14.0, Emma: "hazlo ultra preciso, mide antes de cambiar") Measures what each speech engine writes for her requests,
# and whether her local commands (tools/tests/route.mjs, the same router the app's bank test uses) still understand it.
#   python tools/ci/asr_bench.py --engines whisper-tiny,whisper-base [--vosk es=DIR,en=DIR] [--out bench.json]
# Audio: espeak-ng at two speeds, clean / with a noisy room / with music underneath (sox). Engines: Vosk small (free,
# and with her command words as a grammar) and faster-whisper (tiny, base, small, int8, CPU). Prints per engine and
# condition: word error rate, her name found, request understood as the right command, seconds per clip.
import argparse, json, re, subprocess, sys, time, unicodedata, wave, os, tempfile

PHRASES = [  # (lang, said, expected route; '' = not a command, she must not run anything)
    ('es', 'Capri, reproduce dulce soledad', 'play'), ('es', 'Capri, pon música de Soda Stereo', 'play'), ('es', 'Capri, toca bohemian rhapsody', 'play'),
    ('es', 'Capri, abre spotify', 'open'), ('es', 'Capri, abre whatsapp', 'open'), ('es', 'Capri, abre youtube', 'open'), ('es', 'Capri, abre la calculadora', 'open'),
    ('es', 'Capri, qué hora es', 'time'), ('es', 'Capri, qué día es hoy', 'date'), ('es', 'Capri, enciende la linterna', 'torch'), ('es', 'Capri, apaga la linterna', 'torch'),
    ('es', 'Capri, cómo está el clima', 'weather'), ('es', 'Capri, pausa la música', 'media:pause'), ('es', 'Capri, siguiente canción', 'media:next'),
    ('es', 'Capri, sube el volumen', 'media:volup'), ('es', 'Capri, baja el volumen', 'media:voldown'), ('es', 'Capri, pon el volumen al cincuenta', 'volume'),
    ('es', 'Capri, ponme una alarma a las siete', 'clock'), ('es', 'Capri, temporizador de cinco minutos', 'clock'), ('es', 'Capri, llama a mamá', 'call'),
    ('es', 'Capri, apaga las luces de la sala', 'home'), ('es', 'Capri, cuéntame un chiste', 'ai'), ('es', 'Capri, por qué el cielo es azul', 'ai'),
    ('en', 'Hey Capri, play bohemian rhapsody', 'play'), ('en', 'Capri, open spotify', 'open'), ('en', 'Capri, what time is it', 'time'), ('en', 'Capri, turn on the flashlight', 'torch'),
    ('en', 'Capri, what is the weather', 'weather'), ('en', 'Capri, pause the music', 'media:pause'), ('en', 'Capri, next song', 'media:next'),
    ('en', 'Capri, set an alarm for seven', 'clock'), ('en', 'Capri, call mom', 'call'), ('en', 'Capri, tell me a joke', 'ai'),
]
VOICES = {'es': 'es-419', 'en': 'en-us'}
NAME = re.compile(r"(?<![a-z])(?:[ck]a ?[pb]r[iy]s?|[ck]a[pb]i)(?![a-z])")
plain = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
words = lambda s: re.findall(r"[a-z0-9]+", plain(s))

def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
    return d[len(h)] / max(1, len(r))

def sh(*a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def make(tmp, i, text, lang, speed, cond):
    base = f'{tmp}/{i}-{speed}'
    sh('espeak-ng', '-v', VOICES[lang], '-s', str(speed), '-w', base + '.w.wav', text)
    sh('sox', base + '.w.wav', '-r', '16000', '-c', '1', '-b', '16', base + '.clean.wav', 'norm', '-3')
    if cond == 'clean': return base + '.clean.wav'
    n = float(subprocess.check_output(['soxi', '-D', base + '.clean.wav']))
    out = f'{base}.{cond}.wav'
    if cond == 'noise':   # a noisy room: brown noise about 10 dB under the voice
        sh('sox', '-n', '-r', '16000', '-c', '1', '-b', '16', base + '.n.wav', 'synth', str(n + 1), 'brownnoise', 'vol', '0.35')
    else:                 # music from the same phone: a chord and a beat, about 6 dB under the voice
        sh('sox', '-n', '-r', '16000', '-c', '1', '-b', '16', base + '.n.wav', 'synth', str(n + 1), 'sin', '220', 'sin', '277', 'sin', '330', 'tremolo', '3', '60', 'vol', '0.3')
    sh('sox', '-m', base + '.clean.wav', base + '.n.wav', '-b', '16', out, 'trim', '0', str(n + 0.5))
    return out

def read_pcm(path):
    with wave.open(path, 'rb') as w:
        return w.readframes(w.getnframes())

def audio_seconds(path):
    with wave.open(path, 'rb') as w:
        return w.getnframes() / w.getframerate()

HINTS = {'es': 'Capri, reproduce, pon, abre, llama a, apaga, enciende, busca, alarma, temporizador, pausa, siguiente canción, sube el volumen, baja el volumen, Spotify, WhatsApp, YouTube, linterna, qué hora es, clima.',
         'en': 'Capri, play, open, call, turn on, turn off, set an alarm, set a timer, pause, next song, volume up, volume down, Spotify, WhatsApp, YouTube, flashlight, what time is it, weather.'}

# (a list of words makes Whisper write the list back on short sounds; sentences in the way people really ask do not)
SENT = {'es': 'Capri, abre Spotify. Capri, reproduce una canción. Capri, qué hora es. Capri, pon una alarma. Capri, llama a mamá. Capri, apaga la linterna.',
        'en': 'Capri, open Spotify. Capri, play a song. Capri, what time is it? Capri, set an alarm. Capri, call mom. Capri, turn off the flashlight.'}

def engines(names, vosk):
    out = {}
    for n in names:
        if n.startswith('whisper-'):
            from faster_whisper import WhisperModel
            m = WhisperModel(n.split('-', 1)[1], device='cpu', compute_type='int8', cpu_threads=4)
            def run(path, lang, m=m, prompt=False, style=HINTS):
                import numpy as np
                audio = np.frombuffer(read_pcm(path), dtype=np.int16).astype(np.float32) / 32768.0
                segs, _ = m.transcribe(audio, language=lang, beam_size=1, vad_filter=False, condition_on_previous_text=False,
                                       initial_prompt=style[lang] if prompt else None)
                return ' '.join(s.text.strip() for s in segs)
            out[n] = lambda p, l, run=run: run(p, l)
            out[n + '+hints'] = lambda p, l, run=run: run(p, l, prompt=True)
            out[n + '+sent'] = lambda p, l, run=run: run(p, l, prompt=True, style=SENT)
    if vosk:
        from vosk import Model, KaldiRecognizer
        models = {l: Model(d) for l, d in vosk.items()}
        gram = {'es': ['capri', 'oye capri', 'reproduce', 'pon', 'abre', 'llama', 'apaga', 'enciende', 'busca', 'pausa', 'siguiente canción', 'sube el volumen', 'baja el volumen', 'spotify', 'whatsapp', 'youtube', 'linterna', 'qué hora es', '[unk]']}
        def v(path, lang, grammar=False):
            if lang not in models: return None
            r = KaldiRecognizer(models[lang], 16000, json.dumps(gram[lang])) if grammar and lang in gram else KaldiRecognizer(models[lang], 16000)
            pcm = read_pcm(path); t = []
            for i in range(0, len(pcm), 3200):
                if r.AcceptWaveform(pcm[i:i + 3200]): t.append(json.loads(r.Result()).get('text', ''))
            t.append(json.loads(r.FinalResult()).get('text', ''))
            return ' '.join(x for x in t if x)
        out['vosk-small'] = lambda p, l: v(p, l)
        out['vosk-small+grammar'] = lambda p, l: v(p, l, grammar=True) if l in gram else None
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--engines', default='whisper-tiny,whisper-base')
    ap.add_argument('--vosk', default='')
    ap.add_argument('--conds', default='clean,noise,music')
    ap.add_argument('--langs', default='es,en')
    ap.add_argument('--out', default='')
    ap.add_argument('--summary', default='', help='Write shared metrics JSON; this corpus is synthetic, not device results')
    a = ap.parse_args()
    vosk = dict(x.split('=') for x in a.vosk.split(',') if x)
    eng = engines([e for e in a.engines.split(',') if e], vosk)
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for cond in a.conds.split(','):
            for i, (lang, said, want) in enumerate(PHRASES):
                if lang not in a.langs.split(','): continue
                for speed in (140, 175):
                    path = make(tmp, i, said, lang, speed, cond)
                    for name, fn in eng.items():
                        t0 = time.perf_counter(); got = fn(path, lang); dt = time.perf_counter() - t0
                        if got is None: continue
                        rows.append(dict(engine=name, cond=cond, lang=lang, said=said, got=got, want=want, secs=dt,
                                         audio_seconds=audio_seconds(path), dataset='synthetic-espeak'))
    p = subprocess.run(['node', os.path.join(os.path.dirname(__file__), '../tests/route-cli.mjs')], input='\n'.join(json.dumps(dict(lang=r['lang'], text=re.sub(r'^.*?(?<![a-z])(?:[ck]a ?[pb]r[iy]s?)[\s,.]*', '', plain(r['got'])))) for r in rows),
                       capture_output=True, text=True, check=True)
    for r, line in zip(rows, p.stdout.strip().split('\n')): r['route'] = json.loads(line)['route']
    print(f"{'engine':22} {'cond':6} {'n':>3} {'WER':>6} {'name':>6} {'intent':>7} {'s/clip':>7}")
    for eng_name in dict.fromkeys(r['engine'] for r in rows):
        for cond in a.conds.split(','):
            rs = [r for r in rows if r['engine'] == eng_name and r['cond'] == cond]
            if not rs: continue
            cmd = [r for r in rs if r['want'] != 'ai']
            print(f"{eng_name:22} {cond:6} {len(rs):3} {sum(wer(r['said'], r['got']) for r in rs) / len(rs):6.2f} "
                  f"{sum(bool(NAME.search(plain(r['got']))) for r in rs) / len(rs):6.0%} {sum(r['route'] == r['want'] for r in rs) / len(rs):7.0%} {sum(r['secs'] for r in rs) / len(rs):7.2f}")
    if a.out:
        with open(a.out, 'w', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, indent=1)
    if a.summary:
        from ears_metrics import report
        with open(a.summary, 'w', encoding='utf-8') as f: json.dump(report(rows), f, ensure_ascii=False, indent=2, allow_nan=False)

if __name__ == '__main__':
    main()
