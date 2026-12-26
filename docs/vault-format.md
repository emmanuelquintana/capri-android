# Claves en la cuenta: formato del candado (cv1)

Android y PC usan exactamente este formato: un bloque hecho en uno abre en el otro. Es opcional y solo se crea cuando la persona lo pide.

```
bloque = "cv1.<iteraciones>.<sal>.<nonce>.<cifrado+etiqueta>"     (base64url, sin relleno)
llave  = PBKDF2-HMAC-SHA256(secreto, sal, iteraciones) -> 32 bytes   (600 000 iteraciones; sal de 16 bytes al azar)
cifra  = AES-256-GCM, nonce de 12 bytes al azar, AAD = "capri-vault/1/" + uid de la cuenta
```

- **Secreto:** un código de recuperación que da Capri (128 bits al azar en 26 letras base32) o una contraseña propia de al menos 10 caracteres. Se normaliza igual en las dos apps: Unicode NFKC y sin espacios a los lados; un código de recuperación (con o sin guiones, en cualquier caso) queda en mayúsculas y sin guiones. No sale del dispositivo ni se guarda en la nube.
- **Contenido:** `{"keys": {"ai:<servicio>": "...", "fish": "...", "eleven": "..."}, "at": <ms>}`. Solo claves de IA y de voz; nada de chat, memoria ni tokens de otros servicios.
- **Dónde vive:** un documento aparte, `users/{uid}/data/vault`, con los campos `blob` (el bloque), `at`, `device` y `manual`. Solo se escribe cuando la persona lo pide y solo se lee cuando abre esa tarjeta; el guardado automático de la cuenta nunca lo toca.
- **Versiones:** el prefijo `cv1` identifica el algoritmo. Una versión que no lo conoce (o un bloque que no es válido) lo trata como «desconocido» y no toca nada. Los límites de iteraciones al abrir son 100 000 a 5 000 000.
- **Qué pasa al abrir:** un secreto equivocado o un bloque cambiado fallan igual (no se distingue). Las claves que el dispositivo ya tiene se quedan; solo se añaden las que faltan.
- **Pruebas:** `vault-vectors.json` tiene bloques hechos con una biblioteca independiente (Python `cryptography`); las pruebas de Android (`VaultCryptoTest`) y de PC (`vault_crypto.rs`) los abren, rehacen el mismo bloque byte por byte y comprueban que cualquier cambio se rechaza.
- **Futuro:** el mismo candado podría cubrir el chat y la memoria con otro `uid`/contexto de AAD; no está hecho ni decidido.
