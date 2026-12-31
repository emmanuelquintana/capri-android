#!/usr/bin/env python3
"""Prueba la rotación de las dos claves de Fish (tools/voz/frases_9_0_1.py) con una red simulada. Sin red real.

Ejecutar: python3 -I tools/tests/fish_claves_rotacion.py
"""
import contextlib, io, os, sys, unittest, urllib.error, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "voz"))
import frases_9_0_1 as base  # noqa: E402


class Resp:
    def __init__(self, data):
        self._data = data
        self.status = 200

    def read(self, n=-1):
        return self._data

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class FakeFish:
    """Respuestas por clave (la cabecera Authorization identifica la clave)."""

    def __init__(self, por_clave):
        self.por_clave = por_clave  # {"k1": [respuestas...], "k2": [...]}; cada respuesta: bytes o (code, cuerpo)
        self.usadas = []

    def __call__(self, req, timeout=None):
        clave = req.get_header("Authorization").split()[-1]
        self.usadas.append(clave)
        cola = self.por_clave[clave]
        r = cola.pop(0) if len(cola) > 1 else cola[0]
        if isinstance(r, tuple):
            code, cuerpo = r
            raise urllib.error.HTTPError(req.full_url, code, "error", {}, io.BytesIO(cuerpo.encode()))
        return Resp(r)


class RotacionClaves(unittest.TestCase):
    def setUp(self):
        self.k_orig = (base.KEYS, base.ETIQUETAS, base._MUERTAS, base._TURNO, base.PETICIONES, base.CARACTERES)
        base.KEYS = ["clave-secreta-1", "clave-secreta-2"]
        base.ETIQUETAS = ["clave 1", "clave 2"]
        base._MUERTAS = set()
        base._TURNO = [0]
        base.PETICIONES = {"clave 1": 0, "clave 2": 0}
        base.CARACTERES = {"clave 1": 0, "clave 2": 0}
        self.sleep = base.time.sleep
        base.time.sleep = lambda s: None  # sin esperas

    def tearDown(self):
        base.time.sleep = self.sleep
        (base.KEYS, base.ETIQUETAS, base._MUERTAS, base._TURNO, base.PETICIONES, base.CARACTERES) = self.k_orig

    def correr(self, fake, fn):
        orig = urllib.request.urlopen
        urllib.request.urlopen = fake
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                resultado = fn()
        finally:
            urllib.request.urlopen = orig
        return resultado, out.getvalue()

    def test_turnos_alternan_las_claves(self):
        audio = b"x" * 3000
        fake = FakeFish({"clave-secreta-1": [audio], "clave-secreta-2": [audio]})
        for _ in range(4):
            self.correr(fake, lambda: base.tts("Hola.", "voz", "es-MX"))
        self.assertEqual(fake.usadas, ["clave-secreta-1", "clave-secreta-2"] * 2)
        self.assertEqual(base.PETICIONES, {"clave 1": 2, "clave 2": 2})

    def test_402_mata_la_clave_1_y_sigue_con_la_2(self):
        audio = b"x" * 3000
        fake = FakeFish({"clave-secreta-1": [(402, "insufficient credit")], "clave-secreta-2": [audio]})
        data, out = self.correr(fake, lambda: base.tts("Hola.", "voz", "es-MX"))
        self.assertEqual(data, audio)
        self.assertIn("clave 1 sin saldo o inválida, sigo con la 2", out)
        self.assertNotIn("clave-secreta", out)
        self.assertEqual(base._MUERTAS, {0})
        self.assertEqual(fake.usadas[-1], "clave-secreta-2")

    def test_si_mueren_las_dos_sale_con_error_claro(self):
        fake = FakeFish({"clave-secreta-1": [(401, "bad key")], "clave-secreta-2": [(403, "forbidden")]})
        with self.assertRaises(SystemExit) as ctx:
            self.correr(fake, lambda: base.tts("Hola.", "voz", "es-MX"))
        self.assertIn("ninguna clave sirve", str(ctx.exception))
        self.assertNotIn("clave-secreta", str(ctx.exception))

    def test_429_sin_saldo_no_mata_la_clave(self):
        audio = b"x" * 3000
        fake = FakeFish({"clave-secreta-1": [(429, "too many requests"), audio],
                         "clave-secreta-2": [audio]})
        _, out = self.correr(fake, lambda: base.tts("Hola.", "voz", "es-MX"))
        self.assertEqual(base._MUERTAS, set())
        self.assertIn("HTTP 429, otra vez", out)

    def test_429_con_saldo_si_mata_la_clave(self):
        self.assertTrue(base._sin_saldo(429, "Insufficient balance"))
        self.assertFalse(base._sin_saldo(429, "too many requests"))
        self.assertTrue(base._sin_saldo(402, ""))


if __name__ == "__main__":
    unittest.main(verbosity=1)
