# Capri para iPhone y iPad: instalar con SideStore o AltStore

Capri para iPhone y iPad se distribuye sin App Store: el IPA se firma en tu propio iPhone con tu Apple ID gratuito, usando **SideStore** o **AltStore**. Es gratis y no comercial (PolyForm Noncommercial 1.0.0, ver `LICENSE`).

Antes de empezar, ten en cuenta lo que esto implica:

- Cada app firmada con un Apple ID gratuito caduca a los **7 días** y hay que volver a firmarla (SideStore y AltStore lo hacen automáticamente si el teléfono y el ordenador o la VPN de refresco están disponibles).
- Un Apple ID gratuito admite **3 apps** a la vez y **10 App IDs** por semana.
- Las versiones `alpha` y `beta` son pruebas: un IPA compilado aún no se ha probado en dispositivo hasta que se firma e instala.

## 1. Instalar SideStore o AltStore

Sigue la guía oficial de la que elijas: [sidestore.io](https://sidestore.io) o [altstore.io](https://altstore.io). Necesitas un iPhone o iPad con iOS 17 o posterior.

## 2. Añadir la fuente de Capri

La fuente es el archivo `source.json` que publica cada release de Capri.

**Con enlace directo (SideStore):** abre este enlace en el iPhone con SideStore instalado:

```
sidestore://source?url=URL_DE_SOURCE_JSON
```

**A mano (SideStore o AltStore):**

1. Abre la app y ve a la pestaña **Fuentes** (*Sources*).
2. Pulsa **+** y pega la URL de `source.json`.
3. Confirma. Aparece **Capri**: pulsa **Obtener** (*Get*).

> URL de `source.json`: se completa cuando el mantenedor publica la primera release. Es la que aparece como `sourceURL` dentro de `distribution/ios/source.json`, y es la misma URL que copia la página de la release en GitHub (adjunto `source.json`).

## 3. Actualizar

Cuando salga una versión nueva, la fuente la muestra como actualización: pulsa **Actualizar** en la fuente, o en la app. Tus datos y ajustes se conservan porque el identificador de la app no cambia.

## Para el mantenedor

- `distribution/ios/source.json` lo genera `scripts/ios/make_source.py` a partir del IPA real: tamaño, SHA-256, versión mínima y la URL real del asset publicado. No se escriben URLs que no existan.
- El flujo es: **Actions → iOS release (borrador) → Run workflow**, con `version` (p. ej. `1.0.0`) y `prerelease` (`alpha.1`, `beta.2`… o vacío). Crea un **borrador** de release con la etiqueta `ios-v<version>[-<prerelease>]`, con el IPA, su `.sha256` y `source.json`.
- Revisa el borrador y pulsa **Publish release** en GitHub. Hasta entonces, el IPA y el catálogo no son descargables: la URL del asset devuelve 404 para quien no tenga acceso de escritura.
- Para CI sin release: **iOS CI** compila en cada cambio de `ios/**`, `scripts/ios/**` o los recursos compartidos, y deja el IPA y su `.sha256` como artefacto.
- Validar un IPA a mano: `python3 scripts/ios/validate_ipa.py Capri-iOS-Sideload.ipa` (JSON; código 0 si pasa).
- Pruebas de los scripts: `python3 -m unittest discover -s scripts/ios/tests`.
