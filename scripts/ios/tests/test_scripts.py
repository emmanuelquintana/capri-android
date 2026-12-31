"""Pruebas de scripts/ios: validate_ipa.py, make_source.py y build_ipa.sh con un IPA sintético.

Ejecutar desde la raíz del repo:
  python3 -m unittest discover -s scripts/ios/tests
"""
import json
import os
import plistlib
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.abspath(os.path.join(HERE, ".."))
VALIDATE = os.path.join(SCRIPTS, "validate_ipa.py")
MAKE_SOURCE = os.path.join(SCRIPTS, "make_source.py")
BUILD_IPA = os.path.join(SCRIPTS, "build_ipa.sh")

ARM64_HEADER = b"\xcf\xfa\xed\xfe" + b"\x0c\x00\x00\x01"  # MH_MAGIC_64 + cputype arm64: 8 bytes
X86_HEADER = b"\xcf\xfa\xed\xfe" + b"\x07\x00\x00\x01"    # MH_MAGIC_64 + cputype x86_64
URL = "https://github.com/example/capri/releases/download/ios-v1.0.0-alpha.1/Capri-iOS-Sideload.ipa"


def make_ipa(path, exe_bytes=ARM64_HEADER, entries=None, extra=None, plist_overrides=None):
    """Crea un IPA mínimo: Payload/Capri.app con Info.plist, ejecutable y los recursos requeridos."""
    info = {
        "CFBundleIdentifier": "io.github.emmanuelquintana.capri",
        "CFBundleShortVersionString": "1.0.0",
        "CFBundleVersion": "42",
        "MinimumOSVersion": "17.0",
        "CFBundleExecutable": "Capri",
    }
    info.update(plist_overrides or {})
    files = {
        "Payload/Capri.app/Info.plist": plistlib.dumps(info),
        "Payload/Capri.app/Capri": exe_bytes,
        "Payload/Capri.app/assets/capri/assets/capri/anims/anims.json": b'{"idle": {"n": 4, "w": 64, "h": 64}}',
        "Payload/Capri.app/assets/capri/src/renderer/index.html": b"<!DOCTYPE html>",
        "Payload/Capri.app/assets/android/host.js": b"// host",
    }
    if entries is not None:
        files.update(entries)
    if extra:
        files.update(extra)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in files.items():
            zf.writestr(name, data)
    return path


def run(args, cwd=None):
    return subprocess.run([sys.executable] + args, capture_output=True, text=True, cwd=cwd)


class ValidateIpaTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_ipa_sintetico_pasa(self):
        ipa = make_ipa(os.path.join(self.tmp, "ok.ipa"))
        proc = run([VALIDATE, ipa])
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        report = json.loads(proc.stdout)
        self.assertTrue(report["ok"])
        self.assertEqual(report["info"]["CFBundleIdentifier"], "io.github.emmanuelquintana.capri")
        self.assertEqual(report["info"]["MinimumOSVersion"], "17.0")
        self.assertEqual(report["info"]["CFBundleVersion"], "42")

    def test_falla_con_arquitectura_x86(self):
        ipa = make_ipa(os.path.join(self.tmp, "x86.ipa"), exe_bytes=X86_HEADER)
        proc = run([VALIDATE, ipa])
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("no arm64", json.loads(proc.stdout)["problems"][0])

    def test_acepta_fat_con_slice_arm64(self):
        fat = b"\xca\xfe\xba\xbe" + struct.pack(">I", 2)
        fat += struct.pack(">IIIII", 0x07000001, 3, 0x4000, 16, 14)   # x86_64 slice
        fat += struct.pack(">IIIII", 0x0100000C, 0, 0x8000, 16, 14)  # arm64 slice
        ipa = make_ipa(os.path.join(self.tmp, "fat.ipa"), exe_bytes=fat + b"\0" * 64)
        self.assertEqual(run([VALIDATE, ipa]).returncode, 0)

    def test_falla_sin_recurso_capri_anims(self):
        ipa = os.path.join(self.tmp, "sin_anims.ipa")
        with zipfile.ZipFile(ipa, "w") as zf:
            zf.writestr("Payload/Capri.app/Info.plist", plistlib.dumps({
                "CFBundleIdentifier": "x.y", "CFBundleShortVersionString": "1.0.0",
                "CFBundleVersion": "1", "MinimumOSVersion": "17.0", "CFBundleExecutable": "Capri"}))
            zf.writestr("Payload/Capri.app/Capri", ARM64_HEADER)
        proc = run([VALIDATE, ipa])
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("assets/capri/assets/capri/anims/anims.json", proc.stdout)

    def test_falla_sin_pagina_del_renderer(self):
        ipa = make_ipa(os.path.join(self.tmp, "sin_renderer.ipa"))
        with zipfile.ZipFile(ipa) as src:
            kept = {n: src.read(n) for n in src.namelist() if not n.endswith("renderer/index.html")}
        with zipfile.ZipFile(ipa, "w", zipfile.ZIP_DEFLATED) as zf:
            for name, data in kept.items():
                zf.writestr(name, data)
        proc = run([VALIDATE, ipa])
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("assets/capri/src/renderer/index.html", proc.stdout)

    def test_falla_con_ruta_con_punto_punto(self):
        ipa = make_ipa(os.path.join(self.tmp, "trav.ipa"),
                       extra={"Payload/Capri.app/../../evil.txt": b"x"})
        proc = run([VALIDATE, ipa])
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("rutas peligrosas", proc.stdout)

    def test_falla_con_secreto_obvio(self):
        ipa = make_ipa(os.path.join(self.tmp, "secret.ipa"), extra={
            "Payload/Capri.app/config.json": b'{"key": "sk-' + b"a" * 30 + b'"}',
        })
        proc = run([VALIDATE, ipa])
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("config.json", proc.stdout)
        self.assertNotIn("sk-" + "a" * 30, proc.stdout, "no debe imprimir el secreto")

    def test_falla_con_clave_privada_pem(self):
        ipa = make_ipa(os.path.join(self.tmp, "pem.ipa"), extra={
            "Payload/Capri.app/key.pem": b"-----BEGIN PRIVATE KEY-----\nMII...\n"})
        self.assertNotEqual(run([VALIDATE, ipa]).returncode, 0)

    def test_falla_si_no_es_zip(self):
        bad = os.path.join(self.tmp, "no.ipa")
        with open(bad, "wb") as fh:
            fh.write(b"esto no es un zip")
        proc = run([VALIDATE, bad])
        self.assertNotEqual(proc.returncode, 0)

    def test_markdown_informe(self):
        ipa = make_ipa(os.path.join(self.tmp, "md.ipa"))
        proc = run([VALIDATE, ipa, "--markdown"])
        self.assertEqual(proc.returncode, 0)
        self.assertIn("Resultado global", proc.stdout)


class MakeSourceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.ipa = make_ipa(os.path.join(self.tmp, "Capri-iOS-Sideload.ipa"))
        self.out = os.path.join(self.tmp, "source.json")

    def base_args(self, **extra):
        args = [MAKE_SOURCE, "--ipa", self.ipa, "--version", "1.0.0-alpha.1",
                "--out", self.out, "--date", "2026-12-07T10:00:00Z"]
        if "url" not in extra:
            args += ["--url", URL]
        for k, v in extra.items():
            if k == "url":
                args += ["--url", v]
            else:
                args += ["--" + k.replace("_", "-"), v]
        return args

    def test_falla_sin_url_y_no_escribe_nada(self):
        proc = run([MAKE_SOURCE, "--ipa", self.ipa, "--version", "1.0.0-alpha.1", "--out", self.out])
        self.assertNotEqual(proc.returncode, 0)
        self.assertFalse(os.path.exists(self.out))

    def test_rechaza_url_no_https(self):
        proc = run(self.base_args(url="http://ejemplo.invalid/capri.ipa"))
        self.assertNotEqual(proc.returncode, 0)
        self.assertFalse(os.path.exists(self.out))

    def test_genera_esquema_versions(self):
        proc = run(self.base_args(notes="Primera prueba."))
        self.assertEqual(proc.returncode, 0, proc.stderr)
        with open(self.out, encoding="utf-8") as fh:
            src = json.load(fh)
        self.assertEqual(src["name"], "Capri")
        self.assertIn("news", src)
        app = src["apps"][0]
        self.assertEqual(app["bundleIdentifier"], "io.github.emmanuelquintana.capri")
        version = app["versions"][0]
        self.assertEqual(version["version"], "1.0.0-alpha.1")
        self.assertEqual(version["buildVersion"], "42")
        self.assertEqual(version["downloadURL"], URL)
        self.assertEqual(version["minOSVersion"], "17.0")
        self.assertEqual(version["localizedDescription"], "Primera prueba.")
        self.assertEqual(version["size"], os.path.getsize(self.ipa))
        with open(self.ipa, "rb") as fh:
            import hashlib
            self.assertEqual(version["sha256"], hashlib.sha256(fh.read()).hexdigest())

    def test_conserva_historial_y_pone_la_nueva_primero(self):
        first = run(self.base_args())
        self.assertEqual(first.returncode, 0, first.stderr)
        second_ipa = make_ipa(os.path.join(self.tmp, "beta.ipa"), plist_overrides={"CFBundleVersion": "43"})
        out2 = os.path.join(self.tmp, "source2.json")
        proc = run([MAKE_SOURCE, "--ipa", second_ipa, "--version", "1.0.0-beta.1",
                    "--url", URL.replace("alpha.1", "beta.1"), "--existing", self.out,
                    "--out", out2, "--date", "2026-12-08T10:00:00Z"])
        self.assertEqual(proc.returncode, 0, proc.stderr)
        with open(out2, encoding="utf-8") as fh:
            versions = json.load(fh)["apps"][0]["versions"]
        self.assertEqual([v["version"] for v in versions], ["1.0.0-beta.1", "1.0.0-alpha.1"])

    def test_no_escribe_si_el_ipa_no_es_valido(self):
        broken = make_ipa(os.path.join(self.tmp, "roto.ipa"), exe_bytes=X86_HEADER)
        proc = run([MAKE_SOURCE, "--ipa", broken, "--version", "1.0.0", "--url", URL, "--out", self.out])
        self.assertNotEqual(proc.returncode, 0)
        self.assertFalse(os.path.exists(self.out))

    def test_rechaza_version_mal_formada(self):
        proc = run([MAKE_SOURCE, "--ipa", self.ipa, "--version", "v1.0", "--url", URL, "--out", self.out])
        self.assertNotEqual(proc.returncode, 0)
        self.assertFalse(os.path.exists(self.out))


@unittest.skipUnless(shutil.which("zip") and shutil.which("shasum"), "necesita zip y shasum")
class BuildIpaTests(unittest.TestCase):
    def test_empaqueta_payload_y_sha256(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp, True)
        app = os.path.join(tmp, "Capri.xcarchive", "Products", "Applications", "Capri.app")
        for sub in (("assets", "capri", "assets", "capri", "anims"),
                    ("assets", "capri", "src", "renderer"), ("assets", "android")):
            os.makedirs(os.path.join(app, *sub))
        with open(os.path.join(app, "assets", "capri", "src", "renderer", "index.html"), "w") as fh:
            fh.write("<!DOCTYPE html>")
        with open(os.path.join(app, "assets", "android", "host.js"), "w") as fh:
            fh.write("// host")
        with open(os.path.join(app, "Capri"), "wb") as fh:
            fh.write(ARM64_HEADER)
        with open(os.path.join(app, "Info.plist"), "wb") as fh:
            fh.write(plistlib.dumps({"CFBundleIdentifier": "x.y", "CFBundleShortVersionString": "1.0.0",
                                     "CFBundleVersion": "1", "MinimumOSVersion": "17.0",
                                     "CFBundleExecutable": "Capri"}))
        with open(os.path.join(app, "assets", "capri", "assets", "capri", "anims", "anims.json"), "w") as fh:
            fh.write("{}")
        out = os.path.join(tmp, "out")
        proc = subprocess.run(["bash", BUILD_IPA, os.path.join(tmp, "Capri.xcarchive"), out],
                              capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        ipa = os.path.join(out, "Capri-iOS-Sideload.ipa")
        with zipfile.ZipFile(ipa) as zf:
            self.assertIn("Payload/Capri.app/Info.plist", zf.namelist())
        self.assertEqual(run([VALIDATE, ipa]).returncode, 0)
        self.assertTrue(os.path.exists(ipa + ".sha256"))


if __name__ == "__main__":
    unittest.main()
