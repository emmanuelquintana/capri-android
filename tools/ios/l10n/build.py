#!/usr/bin/env python3
"""Arma ios/Capri/L10n/settings-strings.json (español → 9 idiomas) con lo de Android (extract.py) más las traducciones
extra de tools/ios/l10n/extra.json, y envuelve en T("…") los textos fijos de ios/Capri/Settings/*.swift.
Uso: build.py [--rewrite]  (sin --rewrite solo escribe el JSON y avisa de lo que falta)."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import extract as ex

LANGS = ex.LANGS
OUT = os.path.join(ex.ROOT, 'ios/Capri/L10n/settings-strings.json')
EXTRA = os.path.join(os.path.dirname(__file__), 'extra.json')

def unescape(s):
    # el texto tal como lo ve Swift en ejecución
    return s.replace('\\n', '\n').replace('\\"', '"').replace('\\\\', '\\')

def build():
    cand = ex.candidates()
    table, by_es = ex.android()
    extra = json.load(open(EXTRA, encoding='utf-8')) if os.path.exists(EXTRA) else {}
    out, missing = {}, []
    for es in sorted(set(cand) | set(extra)):
        k = by_es.get(ex.norm(es))
        if es in extra:
            row = dict(extra[es]); row['es'] = es
        elif k and all(k in table[l] for l in LANGS):
            row = {l: table[l][k] for l in LANGS}; row['es'] = es
        else:
            missing.append(es); continue
        out[unescape(es)] = {l: unescape(row[l]) for l in LANGS}
    return cand, out, missing

if __name__ == '__main__':
    cand, out, missing = build()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    print(len(out), 'textos en el JSON;', len(missing), 'sin traducción')
    for m in missing: print('  FALTA:', m[:80])
    if '--rewrite' in sys.argv and not missing:
        n = 0
        for f in ex.swift_files():
            lines = open(f, encoding='utf-8').read().split('\n')
            for i, line in enumerate(lines):
                if line.lstrip().startswith('//'): continue
                head, sep, tail = line.partition(' // ')
                if re.search(r'==|!=|case |binding\(|\bdefault:|forKey|UserDefaults|\.string\(|\.bool\(|\.double\(', head): continue
                def sub(m):
                    global n
                    l = m.group(1)
                    if ex.is_prose(l) and l in cand and not head[:m.start()].rstrip().endswith('T('):
                        n += 1
                        return 'T("' + l + '")'
                    return m.group(0)
                new = ex.LIT.sub(sub, head)
                lines[i] = new + sep + tail
            open(f, 'w', encoding='utf-8').write('\n'.join(lines))
        print(n, 'textos envueltos en T()')
