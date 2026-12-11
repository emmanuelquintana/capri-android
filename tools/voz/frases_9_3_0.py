#!/usr/bin/env python3
"""
Frases de Capri 9.3.0 (1.15.7): parte de las 9.2.0 ya publicadas (mismos bytes) y suma 3 frases por idioma para avisar de
«Noticias y avances» nuevas (news.new.*), con la misma voz de Fish Audio. Reusa el generador de 9.1.0.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f

f.VERSION = "9.3.0"
f.GENERAL = [
    ("news.new.n157-01", "happy", "notice", "Emmanuel lanzó novedades, revísalas en la app.", "Emmanuel just posted news, check them out in the app."),
    ("news.new.n157-02", "happy", "notice", "Hay noticias nuevas de Emmanuel. Échales un ojo en la app.", "There's fresh news from Emmanuel. Take a look in the app."),
    ("news.new.n157-03", "playful", "notice", "Ey, Emmanuel sacó novedades. Corre a verlas en la app.", "Hey, Emmanuel has new stuff out. Go see it in the app."),
]
f.NAVIDAD = []

if __name__ == "__main__":
    f.main()
