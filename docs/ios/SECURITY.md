# Seguridad de Capri para iOS/iPadOS

Estado: **diseño, con código sin ejecutar.** Ninguna de estas medidas está probada en dispositivo. En el árbol de
trabajo (sin commit) hay fuentes y pruebas de `ios/CapriCore/` que las implementan en parte; no se han ejecutado para este documento. Cada medida se marca como comprobada solo cuando haya prueba automática o una verificación
anotada en [TESTING.md](TESTING.md).

## Modelo de amenazas (resumen)

Capri guarda claves de proveedores de IA, datos de chat y memoria, y puede recibir paquetes de voz y de skins desde un canal
de descarga. Las amenazas que se tienen en cuenta:

1. Robo de claves de API desde el dispositivo, el IPA o el repositorio.
2. Paquetes de voz o skins manipulados (rutas con `..`, enlaces simbólicos, archivos fuera del manifest).
3. Descarga alterada del IPA desde la release o la fuente de SideStore.
4. Secretos de firma o de CI filtrados en el IPA o en los logs.
5. Uso del micrófono sin consentimiento.

## Almacenamiento de secretos: Keychain

- Las claves de proveedores de IA (`ProviderConfig.keyName`) se guardan en el **Keychain** mediante la implementación
  `KeychainSecretStore` de `SecretStore` (ver ARCHITECTURE.md). En pruebas se usa `InMemorySecretStore`.
- Ninguna clave se escribe en `UserDefaults`, en archivos del proyecto ni en el IPA.
- El token de Home Assistant y cualquier otro token de servicio siguen la misma regla.
- **Estado:** pendiente. Comprobación prevista: prueba unitaria con `InMemorySecretStore` y revisión del IPA con `strings` o equivalente
  para confirmar que no aparece ningún valor de clave.

## Validación de paquetes (voz y skins)

`VoicePackManager.install(archive:expectedSha256:)` debe **rechazar**, antes de escribir nada en disco:

- archivos cuyo SHA-256 del zip no coincida con `expectedSha256`;
- entradas con `..` o con rutas absolutas;
- enlaces simbólicos;
- archivos que no estén declarados en `manifest.json`;
- clips que no cumplan las reglas de `VoiceClipLibrary.verify()` (`schemaVersion == 1`, id con formato `capri-clips-<lang>-<scope>`,
  ids y SHA-256 únicos, `bytes` dentro de límites).

La extracción se hace en una carpeta temporal; solo si todo valida se mueve a su sitio de forma atómica.

- **Estado:** pendiente. Las pruebas previstas incluyen un zip con `../` y un zip con enlace simbólico, que deben fallar.

## Verificación de integridad: SHA-256

- Cada paquete de voz y el IPA tienen SHA-256 publicado. `Sha256Hex.ofFile(_:)` se usa antes de instalar.
- El SHA-256 del IPA aparece en el `.sha256` de la release y en `source.json`. Quien instala debe comprobarlo
  (ver [SIDELOAD_INSTALLATION.md](SIDELOAD_INSTALLATION.md)).
- Los valores de los paquetes de voz de la versión 9.2.0 se toman de `CapriVoice.kt` y no se inventan.
- **Estado:** pendiente de implementación en CapriCore; sin pruebas todavía.

## Secretos en el IPA y en la CI

- El IPA **no contiene** secretos de firma, certificados de Apple, contraseñas, claves de API ni tokens.
- La CI no recibe el Apple ID ni la contraseña de la cuenta. La firma de distribución no se hace en la CI de este repositorio.
  El workflow usa `CODE_SIGNING_ALLOWED=NO` (ver [BUILD.md](BUILD.md)).
- Los secretos de GitHub Actions (si los hubiera) no se imprimen en los logs ni se incluyen como variables de compilación.
- **Estado:** pendiente. Comprobación prevista: búsqueda de patrones de secretos en el IPA y en los artefactos de CI
  antes de subirlos, y que el job de release falle si la búsqueda encuentra algo.

## Consentimiento de micrófono y de datos

- El micrófono solo se usa tras un consentimiento explícito, que se puede retirar en Ajustes (`micConsent` en `CapriSettings`).
- No se envía audio ni texto a un proveedor externo sin que el usuario haya elegido ese proveedor.
- Estadísticas de uso (`Stats.kt`) e informes de error (`Report.kt`): antes de implementarlos en iOS hay que leer su código
  Android y confirmar qué envían y con qué valor por defecto. El diseño previsto es no enviar nada sin activación voluntaria.

## Política de auditoría

- **Revisión de cambios:** en cada cambio de `ios/**` se revisan los diffs de las rutas de red, de almacenamiento y de
  validación de paquetes.
- **Auditoría profunda:** solo en las versiones MAJOR (`ios-vX.0.0-…`), no en cada alpha. Una auditoría profunda incluye
  revisar el modelo de amenazas de esta página y el manejo de las rutas de paquetes.
- Las dependencias (`ZIPFoundation`, `swift-crypto`) se fijan por versión mínima en `Package.swift` y se revisan al actualizarse.

## Lo que este documento no cubre

- La seguridad de los servicios de terceros (proveedores de IA, Spotify, Home Assistant) se rige por sus propios términos.
- La seguridad de SideStore y de su VPN local se rige por la documentación de SideStore ([SIDESTORE.md](SIDESTORE.md)).
- Las funciones que iOS no permite (overlay, escucha en segundo plano) no tienen una versión insegura: no se implementan.
