# Publicar versiones de Capri para iOS/iPadOS

Estado: **diseño; archivos sin commit y sin ejecutar.** Existen en el árbol de trabajo `.github/workflows/ios-release.yml`,
`scripts/ios/` y `distribution/ios/`, pero ninguno se ha ejecutado. Este documento describe el proceso previsto según ARCHITECTURE.md.

## Principios

1. **Una versión iOS no es una versión Android.** Capri Android tiene su propia numeración (`MAYOR.MENOR.PARCHE`, ver el
   README del repositorio). Capri iOS usa etiquetas propias con el prefijo `ios-`.
2. **Las versiones son borradores.** La release se crea como borrador de GitHub; una persona la revisa y la publica.
3. **Nada se inventa.** Tamaño, SHA-256, URL del asset y fecha se leen del IPA real. No se escriben a mano.
4. **Compilación generada no es instalación comprobada.** Un IPA sin firmar sale de CI, pero no se considera probado
   hasta que se instala y se abre en un dispositivo (ver [TESTING.md](TESTING.md)).

## Etiquetas

Formato: `ios-vX.Y.Z-alpha.N`

- `X.Y.Z`: versión de la app (`CFBundleShortVersionString`).
- `N`: número de alpha dentro de esa versión, que empieza en 1.
- Mientras la app sea alpha, todas las etiquetas llevan `-alpha.N`. La etiqueta sin sufijo se reserva para una
  versión estable, que no existe todavía.

Ejemplos (no publicados): `ios-v0.1.0-alpha.1`, `ios-v0.1.0-alpha.2`.

## Número de compilación (`CFBundleVersion`)

- Es un entero que **solo sube**. Cada build que se sube a una release usa un número mayor que el anterior.
- No se reinicia al cambiar `CFBundleShortVersionString`.
- Un IPA con un `CFBundleVersion` igual o menor que el instalado puede ser rechazado o tratado como una versión anterior
  (comportamiento a verificar en dispositivo). Por eso el número debe venir de un contador automático, no escribirse a mano.
- **Estado:** pendiente. Hay que decidir el origen del número (contador de ejecución de Actions o campo en `project.yml`)
  antes de la primera alpha.

## Proceso de release

1. Actualizar `CFBundleShortVersionString` y el número de build en `ios/project.yml`.
2. Ejecutar `ios-release.yml` (solo `workflow_dispatch`).
3. El workflow:
   - recompila el IPA sin firma (`CODE_SIGNING_ALLOWED=NO`);
   - genera `Capri-iOS-Sideload.ipa` y su `.sha256`;
   - valida el IPA con `scripts/ios/validate_ipa.py`;
   - crea un **borrador** de GitHub Release con la etiqueta `ios-vX.Y.Z-alpha.N`;
   - genera `distribution/ios/source.json` con los datos reales del IPA.
4. Una persona revisa el borrador: texto de las notas, adjuntos y `source.json`.
5. Se publica la release. Solo entonces la URL del asset es estable para la fuente de SideStore.
6. Se instala la alpha en un dispositivo y se anota el resultado en [TESTING.md](TESTING.md).

## `source.json` (fuente de SideStore)

Lo genera `scripts/ios/make_source.py` desde el IPA real. Campos previstos:

- versión y número de build;
- tamaño del IPA en bytes;
- SHA-256 del IPA;
- URL del asset de la release (no se inventa: se toma de la API de GitHub al crear el borrador);
- fecha de la compilación;
- versión mínima de iOS/iPadOS (17 según ARCHITECTURE.md).

Regla: si falta cualquiera de estos datos, el script falla. No hay valores por defecto.

El SHA-256 y el tamaño del archivo publicado en la fuente deben coincidir con el IPA adjunto a la release. Quien instala
lo comprueba ([SIDELOAD_INSTALLATION.md](SIDELOAD_INSTALLATION.md)).

## Notas de versión

- Las notas se escriben en español, en el mismo tono que el [CHANGELOG.md](../../CHANGELOG.md) del proyecto Android.
- Cada alpha lista lo que cambia y lo que **no** está probado en dispositivo.
- No se anuncian funciones de la matriz que estén en estado «pendiente».

## Límites que afectan a la distribución

- Las apps instaladas con SideStore caducan a los 7 días y la cuenta gratuita tiene límites de apps y App IDs
  ([SIDESTORE.md](SIDESTORE.md)). Las notas deben avisarlo.
- Una actualización publicada en la fuente llega a quien renueve o vuelva a instalar desde SideStore; no hay
  notificación de Apple.

## Rollback

- Si una alpha falla, se publica otra con `N + 1`. No se reescribe una etiqueta publicada.
- Si la fuente apunta a un IPA defectuoso, se retira la versión de `source.json` en un nuevo commit y se publica la
  corrección como nueva alpha.
- Las etiquetas publicadas no se borran; si hace falta, se marcan en las notas como retiradas.

## Lo que este documento no cubre

- Publicación en la App Store o TestFlight (no forma parte del alcance de la variante `Sideload`).
- Firma de distribución con certificados de Apple. Esa firma no se hace en la CI de este repositorio (ver [SECURITY.md](SECURITY.md)).
