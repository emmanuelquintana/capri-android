#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mide el reconocimiento de voz de Capri con voces REALES (tuyas y de tus amigos).

Uso:
  python3 tools/ci/real_voice_bench.py LISTA.csv CARPETA_AUDIOS [--engines whisper-tiny,whisper-base,whisper-small] [--out resultado.json]
  python3 tools/ci/real_voice_bench.py --selftest

LISTA.csv: columnas n,lang,said,expected_route (opcionales: speaker, noise).
  n              numero del audio (01 = archivo 01.wav / 01.m4a / ...)
  lang           es o en
  said           lo que dijiste (la frase exacta grabada)
  expected_route ruta esperada: play, open, time, date, torch, weather, media:pause, media:next,
                 media:volup, media:voldown, media:mute, volume, clock, call, home, ai (no debe ejecutar nada),
                 pc y unrouted = no se comprueba la ruta (ver tools/ci/README de voz)
  speaker        (opcional) quien habla; los resultados se agrupan por persona
  noise          (opcional) etiqueta del ambiente: silencio, tele, musica, ...

CARPETA_AUDIOS: un archivo por frase, nombrado con el mismo n (01.wav, 02.m4a, ...).
Se convierte a 16 kHz mono con ffmpeg antes de medir.

La transcripcion usa faster-whisper (CPU, int8). Los motores son los mismos que asr_bench.py.
Las reglas de WER, de nombre «Capri» y de ruta son las de tools/ci/asr_bench.py y tools/tests/route-cli.mjs.
"""
import argparse, csv, json, os, re, shutil, subprocess, sys, tempfile, time, unicodedata

AUDIO_EXT = ('.wav', '.m4a', '.mp3', '.ogg', '.opus')
REQUIRED = ('n', 'lang', 'said', 'expected_route')
NOT_CHECKED = ('pc', 'unrouted')          # rutas que route.mjs no conoce (o que solo existen en el PC)
LANGS = ('es', 'en')
HERE = os.path.dirname(os.path.abspath(__file__))
MISSING_FFMPEG = ('No encuentro ffmpeg, y lo necesito para preparar los audios.\n'
                  '  Windows: winget install ffmpeg   (o descárgalo de https://ffmpeg.org)\n'
                  '  Mac:     brew install ffmpeg\n'
                  '  Linux:   sudo apt install ffmpeg')

# Copiado de tools/ci/asr_bench.py (mismas reglas de texto y de nombre)
NAME = re.compile(r"(?<![a-z])(?:[ck]a ?[pb]r[iy]s?|[ck]a[pb]i)(?![a-z])")
STRIP = re.compile(r'^.*?(?<![a-z])(?:[ck]a ?[pb]r[iy]s?)[\s,.]*')


def plain(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')


def words(s):
    return re.findall(r"[a-z0-9]+", plain(s))


def wer(ref, hyp):
    r, h = words(ref), words(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
    return d[len(h)] / max(1, len(r))


# ---------- lista y audios ----------

def read_list(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rd = csv.DictReader(f)
        head = [(h or '').strip() for h in (rd.fieldnames or [])]
        missing = [c for c in REQUIRED if c not in head]
        if missing:
            raise ValueError('Faltan columnas en la lista: ' + ', '.join(missing) +
                             '. Deben estar: n,lang,said,expected_route')
        rows, seen = [], set()
        for i, raw in enumerate(rd, start=2):
            r = {(k or '').strip(): str(v or '').strip() for k, v in raw.items()}
            if not any(r.get(c) for c in REQUIRED):
                continue
            for c in REQUIRED:
                if not r.get(c):
                    raise ValueError(f'Línea {i}: falta el campo "{c}"')
            if r['lang'] not in LANGS:
                raise ValueError(f'Línea {i}: lang debe ser es o en (tiene "{r["lang"]}")')
            if r['n'] in seen:
                raise ValueError(f'Línea {i}: el número {r["n"]} está repetido')
            seen.add(r['n'])
            rows.append({'n': r['n'], 'lang': r['lang'], 'said': r['said'], 'expected': r['expected_route'],
                         'speaker': r.get('speaker') or '(sin nombre)', 'noise': r.get('noise') or '(sin etiqueta)'})
    if not rows:
        raise ValueError('La lista no tiene frases.')
    return rows


def key(s):
    s = str(s).strip()
    return str(int(s)) if s.isdigit() else s.lower()


def index_audio(folder):
    idx = {}
    for name in sorted(os.listdir(folder)):
        stem, ext = os.path.splitext(name)
        if ext.lower() in AUDIO_EXT:
            idx.setdefault(key(stem), os.path.join(folder, name))
    return idx


def to_wav16k(ffmpeg, src, dst):
    p = subprocess.run([ffmpeg, '-y', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '16000',
                        '-c:a', 'pcm_s16le', dst], capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode('utf-8', 'replace')[-300:])


# ---------- motores ----------

def load_engine(name):
    if not name.startswith('whisper-'):
        sys.exit(f'Motor desconocido: {name}. Usa whisper-tiny, whisper-base o whisper-small.')
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit('Falta faster-whisper. Instálalo una vez con:\n  python3 -m pip install faster-whisper')
    print(f'Cargando {name} (la primera vez descarga el modelo)...', flush=True)
    model = WhisperModel(name.split('-', 1)[1], device='cpu', compute_type='int8')

    def run(path, lang):
        segs, _ = model.transcribe(path, language=lang, beam_size=1, vad_filter=False,
                                   condition_on_previous_text=False)
        return ' '.join(s.text.strip() for s in segs).strip()
    return run


# ---------- ruta (tools/tests/route-cli.mjs usa route.mjs) ----------

def find_route_cli(explicit=''):
    for c in (explicit, os.path.join(HERE, '..', 'tests', 'route-cli.mjs'), os.path.join('tools', 'tests', 'route-cli.mjs')):
        if c and os.path.isfile(c):
            return os.path.abspath(c)
    return None


def route_all(items, route_cli):
    """items: [(lang, texto reconocido)]. Devuelve una ruta por item, o None si no se puede comprobar."""
    if not items:
        return []
    if not route_cli or not shutil.which('node'):
        return [None] * len(items)
    inp = '\n'.join(json.dumps({'lang': lang, 'text': STRIP.sub('', plain(text))}, ensure_ascii=False)
                    for lang, text in items)
    p = subprocess.run(['node', route_cli], input=inp, capture_output=True, text=True, encoding='utf-8')
    if p.returncode:
        sys.exit('El comprobador de órdenes (node) falló:\n' + p.stderr[-800:])
    out = [json.loads(line)['route'] for line in p.stdout.strip().split('\n')]
    if len(out) != len(items):
        sys.exit('El comprobador de órdenes devolvió un número de líneas distinto al esperado.')
    return out


# ---------- evaluación ----------

def evaluate(rows, engines, audio, route_cli, log=print):
    """rows: frases de la lista; audio: {n: ruta wav}; engines: {nombre: fn(path, lang) -> texto}."""
    results = []
    for eng_name, fn in engines.items():
        batch = []
        for r in rows:
            if r['n'] not in audio:
                continue
            t0 = time.perf_counter()
            heard = fn(audio[r['n']], r['lang'])
            dt = time.perf_counter() - t0
            batch.append(dict(r, engine=eng_name, heard=heard, secs=dt))
        routes = route_all([(b['lang'], b['heard']) for b in batch], route_cli)
        for b, got in zip(batch, routes):
            b['wer'] = wer(b['said'], b['heard'])
            b['name'] = bool(NAME.search(plain(b['heard'])))
            b['route'] = got
            checked = b['expected'] not in NOT_CHECKED and got is not None
            b['route_ok'] = (got == b['expected']) if checked else None
            log(line_for(b))
            results.append(b)
    return results


def line_for(b):
    if b['expected'] in NOT_CHECKED:
        ruta = f'ruta: no se comprueba ({b["expected"]})'
    elif b['route'] is None:
        ruta = 'ruta: sin comprobar (falta node o route-cli)'
    elif b['route_ok']:
        ruta = f'ruta: {b["route"]} OK'
    else:
        ruta = f'ruta: {b["route"]} FALLA (esperaba {b["expected"]})'
    nombre = 'sí' if b['name'] else 'no'
    return (f'[{b["engine"]}] {b["n"]} ({b["speaker"]}, {b["noise"]}) "{b["said"]}"\n'
            f'      oyó: "{b["heard"]}"\n'
            f'      WER {b["wer"]:.2f} | nombre Capri: {nombre} | {ruta}')


def stats(rs):
    checked = [b for b in rs if b['route_ok'] is not None]
    ok = sum(1 for b in checked if b['route_ok'])
    return dict(frases=len(rs), wer=sum(b['wer'] for b in rs) / len(rs),
                nombre=sum(b['name'] for b in rs) / len(rs),
                ruta=(ok / len(checked)) if checked else None, ruta_n=len(checked),
                seg=sum(b['secs'] for b in rs) / len(rs))


def engines_of(results):
    return list(dict.fromkeys(b['engine'] for b in results))


def pct(x):
    return '  --  ' if x is None else f'{x:5.0%}'


def summary_table(results):
    lines = [f'{"MOTOR":<16}{"FRASES":>7}{"WER":>7}{"NOMBRE":>8}{"RUTA OK":>9}{"SEG/FRASE":>11}']
    for e in engines_of(results):
        s = stats([b for b in results if b['engine'] == e])
        lines.append(f'{e:<16}{s["frases"]:>7}{s["wer"]:>7.2f}{pct(s["nombre"]):>8}{pct(s["ruta"]):>9}{s["seg"]:>11.2f}')
    lines.append('WER: 0 = todo bien, 1 = todas las palabras mal (más bajo es mejor). RUTA OK solo cuenta las frases que se pueden comprobar.')
    return '\n'.join(lines)


def group_table(results, field, title):
    groups = list(dict.fromkeys(b[field] for b in results))
    if len(groups) < 2 and groups[0].startswith('('):
        return ''  # sin etiquetas, no aporta nada
    engs = engines_of(results)
    lines = [title]
    lines.append(f'  {"":<18}' + ''.join(f'{e:>22}' for e in engs))
    for g in groups:
        cells = []
        for e in engs:
            rs = [b for b in results if b['engine'] == e and b[field] == g]
            if not rs:
                cells.append(f'{"-":>22}')
                continue
            s = stats(rs)
            cells.append(f'{"WER " + format(s["wer"], ".2f") + " | ruta " + ("--" if s["ruta"] is None else format(s["ruta"], ".0%")):>22}')
        lines.append(f'  {g[:18]:<18}' + ''.join(cells))
    return '\n'.join(lines)


def worst(results, k=10):
    rs = sorted(results, key=lambda b: (-b['wer'], 0 if b['route_ok'] is False else 1))[:k]
    lines = [f'LAS {k} PEORES FRASES']
    for b in rs:
        fallo = '' if b['route_ok'] is not False else f' | ruta fallida ({b["route"]} en vez de {b["expected"]})'
        lines.append(f'  WER {b["wer"]:.2f} [{b["engine"]}] {b["n"]} {b["speaker"]}: "{b["said"]}" -> "{b["heard"]}"{fallo}')
    return '\n'.join(lines)


def verdict(results):
    best = None
    for e in engines_of(results):
        s = stats([b for b in results if b['engine'] == e])
        score = (0.6 * s['ruta'] + 0.4 * max(0.0, 1 - s['wer'])) if s['ruta'] is not None else max(0.0, 1 - s['wer'])
        if best is None or score > best[1]:
            best = (e, score, s)
    if best is None:
        return 'Veredicto: no hay resultados que comparar.'
    e, _, s = best
    if s['ruta'] is None:
        txt = (f'Veredicto: la mejor opción para tu voz es {e} (no pude comprobar las órdenes; '
               f'se equivoca en el {s["wer"]:.0%} de las palabras y tarda {s["seg"]:.1f} s por frase).')
    else:
        txt = (f'Veredicto: la mejor opción para tu voz es {e} (entiende la orden correcta en el {s["ruta"]:.0%} '
               f'de las frases que se pueden comprobar, se equivoca en el {s["wer"]:.0%} de las palabras '
               f'y tarda {s["seg"]:.1f} s por frase).')
    if s['frases'] < 30:
        txt += f'\n  Ojo: solo {s["frases"]} frases; graba más antes de decidir.'
    return txt


def report(results):
    return '\n\n'.join([summary_table(results),
                        group_table(results, 'speaker', 'POR PERSONA (WER | ruta OK)'),
                        group_table(results, 'noise', 'POR AMBIENTE (WER | ruta OK)'),
                        worst(results),
                        verdict(results)])


# ---------- programa principal ----------

def main(argv=None):
    ap = argparse.ArgumentParser(description='Mide la voz real de Capri: qué oye cada motor y si acierta la orden.')
    ap.add_argument('lista', nargs='?', help='LISTA.csv (n,lang,said,expected_route)')
    ap.add_argument('carpeta', nargs='?', help='carpeta con los audios 01.wav, 02.m4a, ...')
    ap.add_argument('--engines', default='whisper-tiny,whisper-base,whisper-small')
    ap.add_argument('--out', default='resultado.json')
    ap.add_argument('--route', default='', help='ruta a tools/tests/route-cli.mjs, si el script no la encuentra solo')
    ap.add_argument('--selftest', action='store_true', help='prueba el script con una lista de ejemplo, sin audios')
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    if not a.lista or not a.carpeta:
        ap.error('uso: python3 tools/ci/real_voice_bench.py LISTA.csv CARPETA_AUDIOS')

    rows = read_list(a.lista)
    if not os.path.isdir(a.carpeta):
        sys.exit(f'No encuentro la carpeta de audios: {a.carpeta}')
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        sys.exit(MISSING_FFMPEG)
    idx = index_audio(a.carpeta)
    faltan = [r['n'] for r in rows if key(r['n']) not in idx]
    if faltan:
        print('Aviso: no encuentro audio para estos números: ' + ', '.join(faltan), flush=True)
    if len(faltan) == len(rows):
        sys.exit('No hay ningún audio que coincida con los números de la lista (01.wav, 02.m4a, ...).')

    route_cli = find_route_cli(a.route)
    if not route_cli:
        print('Aviso: no encuentro tools/tests/route-cli.mjs; no se comprobarán las órdenes (solo WER y nombre).')
    elif not shutil.which('node'):
        print('Aviso: falta node; no se comprobarán las órdenes (solo WER y nombre).')

    names = [e.strip() for e in a.engines.split(',') if e.strip()]
    engines = {n: load_engine(n) for n in names}

    with tempfile.TemporaryDirectory() as tmp:
        audio = {}
        for i, r in enumerate(rows):
            if key(r['n']) not in idx:
                continue
            dst = os.path.join(tmp, f'clip{i:03d}.wav')
            try:
                to_wav16k(ffmpeg, idx[key(r['n'])], dst)
                audio[r['n']] = dst
            except RuntimeError as e:
                print(f'Aviso: no pude convertir el audio {r["n"]}: {e}')
        results = evaluate(rows, engines, audio, route_cli)

    if not results:
        sys.exit('No hubo resultados.')
    text = report(results)
    print('\n' + text)
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump({'resultados': results,
                   'resumen': {e: stats([b for b in results if b['engine'] == e]) for e in engines_of(results)},
                   'veredicto': verdict(results)}, f, ensure_ascii=False, indent=1)
    print(f'\nResultado completo guardado en: {a.out}')


# ---------- autoprueba (sin audios ni modelos) ----------

def selftest():
    assert abs(wer('a b c', 'a b') - 1 / 3) < 1e-9
    assert wer('hola capri', 'hola capri') == 0
    assert NAME.search(plain('Capri, qué hora es'))
    assert NAME.search(plain('oye kapri pon música'))
    assert not NAME.search(plain('qué hora es'))
    assert STRIP.sub('', plain('Capri, abre spotify')) == 'abre spotify'
    with tempfile.TemporaryDirectory() as tmp:
        good = os.path.join(tmp, 'lista.csv')
        with open(good, 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f)
            w.writerow(['n', 'lang', 'said', 'expected_route', 'speaker', 'noise'])
            w.writerow(['01', 'es', 'Capri, qué hora es', 'time', 'Ana', 'silencio'])
            w.writerow(['02', 'es', 'Capri, abre spotify', 'open', 'Ana', 'tele'])
            w.writerow(['03', 'es', 'Capri, copia eso', 'pc', '', ''])
            w.writerow(['04', 'es', 'Capri, cuéntame un chiste', 'ai', 'Luis', 'silencio'])
        rows = read_list(good)
        assert len(rows) == 4 and rows[2]['speaker'] == '(sin nombre)' and rows[0]['noise'] == 'silencio'

        bad_cols = os.path.join(tmp, 'mala.csv')
        with open(bad_cols, 'w', encoding='utf-8', newline='') as f:
            f.write('n,lang,said\n01,es,Capri, hola\n')
        try:
            read_list(bad_cols)
            raise AssertionError('debía fallar sin expected_route')
        except ValueError:
            pass

        dup = os.path.join(tmp, 'dup.csv')
        with open(dup, 'w', encoding='utf-8', newline='') as f:
            f.write('n,lang,said,expected_route\n01,es,a,time\n01,es,b,time\n')
        try:
            read_list(dup)
            raise AssertionError('debía fallar con número repetido')
        except ValueError:
            pass

        os.makedirs(os.path.join(tmp, 'audios'))
        for name in ('1.wav', '02.m4a', 'nota.txt'):
            open(os.path.join(tmp, 'audios', name), 'w').close()
        idx = index_audio(os.path.join(tmp, 'audios'))
        assert key('01') in idx and key('2') in idx and key('nota') not in idx

    # Motores falsos: el «audio» es el propio texto, así no hace falta ningún archivo de sonido.
    audio = {r['n']: r['said'] for r in rows}
    perfecto = lambda path, lang: path
    sin_nombre = lambda path, lang: path.lower().replace('capri, ', '')
    route_cli = find_route_cli()
    res = evaluate(rows, {'falso-perfecto': perfecto, 'falso-sin-nombre': sin_nombre}, audio, route_cli,
                   log=lambda s: None)
    assert len(res) == 8
    assert all(b['wer'] == 0 for b in res if b['engine'] == 'falso-perfecto')
    assert all(not b['name'] for b in res if b['engine'] == 'falso-sin-nombre')
    if route_cli and shutil.which('node'):
        ok = [b['route_ok'] for b in res if b['engine'] == 'falso-perfecto']
        assert ok == [True, True, None, True], ok   # la fila pc no se comprueba
    else:
        print('(sin node: se omite la comprobación de rutas)')
    s = stats([b for b in res if b['engine'] == 'falso-perfecto'])
    assert s['frases'] == 4 and s['wer'] == 0
    text = report(res)
    assert 'la mejor opción para tu voz es' in text and 'falso-perfecto' in text
    assert 'Ana' in text and 'Luis' in text
    print(report(res))
    print('\nAUTOPRUEBA OK')
    return 0


if __name__ == '__main__':
    sys.exit(main())
