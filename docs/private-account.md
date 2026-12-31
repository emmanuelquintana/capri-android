# Cuenta privada, cifrado en reposo y bloqueo (1.17)

## Cuenta privada (copia de la nube cifrada)

Android y PC usan el mismo formato (`docs/private-vectors.json`, hechos con Python `cryptography`; los dos lados los abren y rehacen byte por byte).

```
bytes = "CP1" | iteraciones (4 bytes, big endian) | sal (16) | nonce (12) | AES-256-GCM (cifrado + etiqueta de 16)
llave = PBKDF2-HMAC-SHA256(secreto, sal, iteraciones)  (mismo secreto y misma normalización que el candado de claves cv1)
AAD   = "capri-private/1/" + uid
```

- **Un solo secreto** para claves, chat y memoria: el código de recuperación de 26 letras o una contraseña propia de 10+ caracteres. Se recuerda sellado en el teléfono (`vsec`) para guardar solo.
- **Dónde:** `users/{uid}/data/private` (campos `data` = bytes, `at`, `device`, `alg`, `manual`). El documento de siempre (`data/backup`) queda con un **resguardo**: una copia válida con `{"v":1,"pv":1,"at":1}` y ningún dato. Contenido del cifrado: el mismo JSON comprimido (gzip) de siempre, mismo tope de 750 KB.
- **Activar (nada se pierde):** 1) se une la copia normal con la del teléfono como en cualquier guardado; 2) se escribe la privada; 3) se **vuelve a leer del servidor y se abre** con el secreto, comparando byte por byte; 4) solo entonces el documento normal pasa a ser el resguardo. Si algo falla antes del paso 4, la copia normal queda intacta. Los datos del teléfono nunca se tocan.
- **Desactivar:** primero se escribe la copia normal (con lo de la privada unido), después se borra la privada. «Perdí mi secreto»: la copia normal se rehace con los datos de ESE teléfono y se borra la privada (lo que solo estaba en la nube se pierde; se avisa).
- **Versiones viejas:** ven el resguardo como una copia vacía, nunca leen `data/private`. Si guardan, escriben su copia normal encima del resguardo (no tocan la privada); la versión nueva lo nota (lee el documento normal una vez al día), **une las dos copias** (chat y conversaciones por unión, el resto por llaves faltantes) y vuelve a cifrar y a poner el resguardo. Ninguna copia se pierde, pero mientras esa versión vieja guarde, su copia normal estará en claro: hay que actualizar esos dispositivos.
- **Un teléfono nuevo / sin sesión:** al iniciar sesión se ve el resguardo, se pide el secreto («Abrir mi copia privada») y no se guarda nada encima hasta abrirla. Un secreto equivocado y una copia cambiada dan el mismo aviso; una copia de una versión más nueva dice que hay que actualizar.
- **Cupo gratis de Firestore:** una cuenta privada lee solo su documento privado (1 lectura por guardado, igual que antes) y mira el documento normal una vez al día; escribe 1 documento por guardado. Activar y desactivar gastan unas pocas lecturas/escrituras una sola vez. Mismo tope de tamaño que antes (750 KB comprimido).
- **Cambiar el secreto** (`Vault.changeAll`): la copia privada se vuelve a cifrar, se lee de vuelta y se abre; después se rehacen las claves guardadas. Si algún paso falla se avisa y el secreto anterior sigue siendo el que abre lo que ya está en la nube.
- **Reglas de Firestore:** el documento `data/private` necesita estar permitido igual que `data/backup` y `data/vault` (no están en ningún repositorio). Si no lo está, activar falla en el paso 2 y no cambia nada.

## Cifrado en reposo en el dispositivo: no se hace en esta versión

Se evaluó y **no se fuerza**, por estas razones:

1. Android ya cifra el almacenamiento interno de la app (cifrado por archivo con el bloqueo del teléfono); otras apps y la mayoría de las copias de seguridad no lo leen. Lo que un cifrado propio agregaría es poco.
2. Capri ya tiene un sello doble para las claves (Keystore + una llave suave en un archivo propio): la llave suave está junto a lo sellado, así que protege de un volcado ingenuo pero **no** de quien tiene los archivos de la app. Repetirlo con el chat daría una falsa sensación de seguridad.
3. El chat vive también en la página de Capri (WebView, `localStorage`) y en archivos que la página reescribe a la vez: cifrar un lado deja el otro en claro, y hacerlo bien exige rehacer cómo la página guarda todo.
4. El riesgo de perder datos es alto: si la llave del Keystore se pierde (restablecer el teléfono, cambiar el bloqueo, un Keystore que falla), el historial y la memoria quedarían ilegibles; la «llave suave» de respaldo anula el beneficio. En Linux (PC) el llavero ya se colgó (ver 1.16), y un cifrado obligatorio dejaría la app trabada.
5. Lo que sí protege contra «alguien tomó mi teléfono» es el bloqueo con huella/PIN de abajo, y contra la nube, la cuenta privada.

Si más adelante se hace: llave aleatoria sellada por Keystore/llavero, copia sin cifrar hasta que lo cifrado se relea con éxito, y una salida clara cuando la llave falte.

## Bloqueo con huella o PIN

- **Android:** `AppLock.kt` + `UnlockActivity.kt`. Usa el aviso del sistema (huella, cara o el PIN/patrón del propio teléfono; en Android 8 la pantalla de confirmar credencial del sistema). Capri no ve ni guarda ninguna huella ni PIN. Se puede pedir «al salir», tras 1, 5 o 15 minutos; solo en memoria (si el proceso muere vuelve a bloquearse). Si el teléfono pierde su propio bloqueo, el de Capri se apaga solo.
- **Qué cubre:** todas las pantallas de la app (chat, ajustes y claves, gastos), la historia del chat y el recap. Con el bloqueo puesto, la app no admite capturas y la lista de recientes no muestra imagen.
- **Voz y burbuja bloqueadas:** siguen la música, el volumen, los temporizadores/alarmas, el clima, las noticias, la hora, la linterna, la casa y sus movimientos. **Esperan al desbloqueo:** su chat (escrito y hablado), gastos, historial, memoria y lo que sabe de ti, «¿qué me perdí?», rutinas, mensajes y llamadas, contestar notificaciones, el portapapeles, ver tu pantalla y su IA. Responde «Estoy bloqueada…». No se oye nada de tu memoria con el teléfono bloqueado.
- **No cubre:** el texto de las notificaciones que el propio Android muestra en la pantalla de bloqueo (se controla con los ajustes del teléfono) ni widgets; frases proactivas (resumen, recordatorios que tú programaste) siguen sonando.
- **PC:** ver `docs/` de Capri-Desktop (código de bloqueo propio de la app, porque no hay un aviso de sistema común a Windows, Mac y Linux).
