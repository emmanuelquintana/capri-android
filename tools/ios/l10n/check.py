#!/usr/bin/env python3
"""Falla si en las pantallas nativas de Ajustes de iPhone queda un texto fijo en español sin pasar por T(),
o si un texto de T() no está en ios/Capri/L10n/settings-strings.json con los 9 idiomas."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import extract

table = json.load(open(os.path.join(extract.ROOT, 'ios/Capri/L10n/settings-strings.json'), encoding='utf-8'))
bad = []
for f in extract.swift_files():
    for n, line in enumerate(open(f, encoding='utf-8').read().split('\n'), 1):
        if line.lstrip().startswith('//'):
            continue
        code = line.split(' // ')[0]
        if re.search(r'==|!=|case |binding\(|\bdefault:|forKey|UserDefaults|\.string\(|\.bool\(|\.double\(', code):
            continue
        for m in extract.LIT.finditer(code):
            lit = m.group(1)
            wrapped = code[:m.start()].endswith('T(')
            if wrapped:
                key = lit.replace('\\n', '\n').replace('\\"', '"')
                row = table.get(key)
                if not row or any(not row.get(l) for l in extract.LANGS):
                    bad.append(f'{os.path.relpath(f, extract.ROOT)}:{n}: falta traducción en los 9 idiomas: {lit[:60]}')
            elif extract.is_prose(lit):
                bad.append(f'{os.path.relpath(f, extract.ROOT)}:{n}: texto fijo sin T(): {lit[:60]}')
if bad:
    print('\n'.join(bad))
    print(f'{len(bad)} problemas')
    sys.exit(1)
print('ok: todos los textos de Ajustes pasan por T() y tienen 9 idiomas')
