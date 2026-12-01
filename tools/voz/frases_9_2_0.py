#!/usr/bin/env python3
"""
Frases de Capri 9.2.0: parte de las 9.1.0 ya publicadas (se copian tal cual) y suma otras 100 por idioma
(75 de siempre + 25 de Navidad). Reusa el generador de 9.1.0 con otros datos y otra versión.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_114_datos as d

f.VERSION = "9.2.0"
f.GENERAL, f.NAVIDAD = d.GENERAL, d.NAVIDAD

if __name__ == "__main__":
    f.main()
