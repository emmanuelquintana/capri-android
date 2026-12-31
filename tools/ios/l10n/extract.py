#!/usr/bin/env python3
"""Saca los textos fijos en español de las pantallas nativas de Ajustes de iPhone (ios/Capri/Settings/*.swift)
y busca su traducción en los strings de Android (values-es ↔ values-xx). Uso: extract.py <carpeta de salida>"""
import glob, json, os, re, sys, xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it']
RES = os.path.join(ROOT, 'app/src/main/res')
LIT = re.compile(r'(?<![\\\w])"((?:[^"\\\n]|\\.)*)"')

def norm(s):
    return re.sub(r'\s+', ' ', re.sub(r'[«»“”"\'`´’‘…\.\!\?¿¡:;,]', '', s)).strip().lower()

ENDONYMS = {'Español', 'English', 'Français', 'Português', 'Русский', 'Tiếng Việt', '日本語', 'Deutsch', 'Italiano'}

def is_prose(l):
    if '\\(' in l or l.startswith('http') or len(l) < 2 or l in ENDONYMS:
        return False
    if not re.search(r'[A-Za-zÁÉÍÓÚáéíóúñÑ]{3,}', l):
        return False
    if ' ' in l or re.search('[áéíóúñ¿¡]', l):
        return True
    # una sola palabra con mayúscula inicial («Voz», «Ajustes»): texto de pantalla; en minúscula son claves
    return re.fullmatch(r'[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+', l) is not None

def swift_files():
    return sorted(glob.glob(os.path.join(ROOT, 'ios/Capri/Settings/*.swift')))

def candidates():
    out = {}
    for f in swift_files():
        for line_no, line in enumerate(open(f, encoding='utf-8').read().split('\n'), 1):
            if line.lstrip().startswith('//'):
                continue
            code = line.split(' // ')[0]
            if re.search(r'==|!=|case |binding\(|\bdefault:|forKey|UserDefaults|\.string\(|\.bool\(|\.double\(', code):
                continue
            for l in LIT.findall(code):
                if is_prose(l):
                    out.setdefault(l, []).append(os.path.relpath(f, ROOT) + ':' + str(line_no))
    return out

def android():
    table = {}
    for lang in LANGS:
        d = 'values' if lang == 'en' else 'values-' + lang
        vals = {}
        for p in glob.glob(os.path.join(RES, d, '*.xml')):
            try:
                for e in ET.parse(p).getroot().findall('string'):
                    t = ''.join(e.itertext())
                    t = t.replace("\\'", "'").replace('\\n', '\n').replace('\\"', '"')
                    vals[e.get('name')] = t
            except ET.ParseError:
                pass
        table[lang] = vals
    by_es = {}
    for k, v in table['es'].items():
        by_es.setdefault(norm(v), k)
    return table, by_es

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    cand = candidates()
    table, by_es = android()
    matched, missing = {}, {}
    for es in cand:
        k = by_es.get(norm(es))
        if k and all(k in table[l] for l in LANGS):
            matched[es] = {l: table[l][k] for l in LANGS}
            matched[es]['es'] = es
        else:
            missing[es] = cand[es]
    json.dump(matched, open(os.path.join(out, 'matched.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(missing, open(os.path.join(out, 'missing.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(cand), 'textos;', len(matched), 'con traducción de Android;', len(missing), 'por traducir')
