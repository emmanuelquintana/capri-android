# Ruta experimental: xtool en Linux y WSL

Estado: **experimental y no probada.** Esta ruta no es la de referencia del proyecto. La referencia es macOS
con Xcode (ver [BUILD.md](BUILD.md)). Nada de lo que sigue se ha ejecutado en el repositorio.

## Qué es xtool

[xtool](https://xtool.sh) es una herramienta de línea de comandos de [xtool-org](https://github.com/xtool-org/xtool)
que se presenta como «cross-platform Xcode replacement» para compilar, firmar e instalar apps de iOS desde Linux, WSL
o macOS. Su README dice que puede «Sign and install iOS apps» y «Interact with Apple Developer Services programmatically».

Datos consultados el 7 de diciembre de 2026:

| Dato | Valor | Fuente |
|---|---|---|
| Licencia | MIT | [README del repositorio](https://github.com/xtool-org/xtool) |
| Plataformas anunciadas | Linux, WSL y macOS (en Windows, a través de WSL) | README del repositorio |
| Estado de versiones | El README anuncia «xtool 2.0 … now in beta». | [README del repositorio](https://raw.githubusercontent.com/xtool-org/xtool/HEAD/README.md) |
| Última release marcada como «Latest» | v1.24.0 (octubre; el año no aparece en la página consultada) | [Releases](https://github.com/xtool-org/xtool/releases) |
| Subcomandos relevantes | `sdk` («Manage the Darwin Swift SDK»), `auth` (autenticación con Apple Developer Services), `devices`, `install`, `uninstall`, `launch` | README del repositorio |

## Lo que no se ha podido verificar

Las páginas de instalación de xtool (`xtool.sh/documentation/...`) requieren JavaScript y la consulta no devolvió su
contenido. El README tampoco describe:

- la versión de Swift necesaria;
- si una cuenta gratuita de Apple basta para firmar e instalar, y con qué límites;
- de dónde sale el SDK de Darwin que gestiona `xtool sdk` y si requiere Xcode u otro material de Apple;
- qué requisitos tiene el emparejamiento con el dispositivo (usbmuxd, red local, etc.).

Hasta confirmar esos puntos, **no** se debe presentar esta ruta como funcional ni recomendar a nadie que la use.

## Política del proyecto

- El repositorio **no incluye ni distribuye ningún SDK de Apple**, ni Xcode, ni archivos del SDK de Darwin. Si
  xtool necesita ese SDK, lo obtiene el usuario según la documentación de xtool.
- No se guarda ninguna credencial de Apple en el repositorio, ni en scripts, ni en CI (ver [SECURITY.md](SECURITY.md)).
- Los resultados se registran en [TESTING.md](TESTING.md) como «compilación generada» solo si se produce un IPA; un IPA
  producido por xtool no está probado en dispositivo mientras no se instale y se abra en un iPhone o iPad.

## Cómo probarla (cuando se decida hacerlo)

1. Seguir la guía de instalación de xtool para Linux o WSL, anotando la versión exacta instalada.
2. Compilar `ios/CapriCore` con `swift test` (no depende de xtool).
3. Intentar generar un IPA de la app solo cuando exista `ios/Capri/`. Anotar en TESTING.md el comando, la versión de
   xtool y el resultado literal, sin resumirlo.
4. Si se llega a un IPA, validarlo con `scripts/ios/validate_ipa.py` (cuando exista).
5. Solo se marca «instalación comprobada» tras instalarlo con SideStore en un dispositivo real.

## Límites conocidos

- Sin probar. Cualquier límite de firma o de App IDs es el de Apple para la cuenta usada; los datos de SideStore están
  en [SIDESTORE.md](SIDESTORE.md) y no se extrapolan a xtool.
- Es una herramienta en desarrollo. Su README anuncia la beta 2.0 con recarga en caliente, compilación de proyectos
  Xcode y de apps macOS; la última release marcada como «Latest» sigue siendo la 1.x consultada.
