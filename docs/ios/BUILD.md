# Compilar Capri para iOS/iPadOS

Estado: **pendiente de verificar.** En el árbol de trabajo, sin commit, existen `ios/CapriCore/` (fuentes y pruebas),
`.github/workflows/ios-ci.yml`, `.github/workflows/ios-release.yml`, `scripts/ios/` y `distribution/ios/`. No existen todavía
`ios/project.yml` ni `ios/Capri/`. Nada de eso se ha ejecutado para esta documentación. Los pasos de abajo describen el
diseño de [ARCHITECTURE.md](ARCHITECTURE.md); cada uno se marca como comprobado solo cuando se ejecute y se anote en
[TESTING.md](TESTING.md).

Lo que `Package.swift` declara hoy:
- `swift-tools-version:5.9`; plataformas iOS 17 y macOS 13.
- Dependencias: `ZIPFoundation` (desde 0.9.19) y `swift-crypto` (desde 3.0.0; se enlaza solo en Linux).
- Un único producto `CapriCore` y un target de pruebas `CapriCoreTests`; las fuentes y pruebas están en el árbol de trabajo, sin commit.

## Requisitos generales

| Herramienta | Uso | Estado |
|---|---|---|
| Swift 5.9 o superior | Compilar y probar `CapriCore` | Versión mínima por `swift-tools-version`; no probado en este repositorio |
| Xcode (macOS) | Compilar la app para simulador y dispositivo | Pendiente; versión exacta a fijar cuando exista `project.yml` |
| XcodeGen | Generar `Capri.xcodeproj` desde `ios/project.yml` | Pendiente de instalar y comprobar |
| Cuenta Apple (gratuita o de pago) | Solo para firmar e instalar en dispositivo | No se necesita para compilar el paquete ni para el simulador |

## macOS (referencia)

macOS es la plataforma de referencia para la app completa (SpriteKit, UIKit, simulador).

1. Instalar Xcode desde la App Store o desde developer.apple.com y abrirlo una vez para aceptar la licencia.
2. Instalar Swift y XcodeGen (por ejemplo con Homebrew; comprobar el comando exacto al primer uso).
3. En `ios/`:
   ```sh
   swift test --package-path CapriCore
   xcodegen generate            # cuando exista ios/project.yml
   xcodebuild -scheme Capri -destination 'generic/platform=iOS Simulator' build   # pendiente
   ```
4. Para el IPA sin firma (lo que hace CI): `xcodebuild archive ... CODE_SIGNING_ALLOWED=NO`, seguido del empaquetado
   `Payload/Capri.app` → `Capri-iOS-Sideload.ipa`. Ver [RELEASE.md](RELEASE.md).

Un IPA sin firma es una **compilación generada**. No está firmado y no se ha instalado en ningún dispositivo.

## Windows con WSL

WSL (Ubuntu u otra distribución) sirve para `swift test` de `CapriCore` si se instala el toolchain de Swift para Linux.
No sirve para compilar la app de iOS: hacen falta el SDK de iOS y Xcode, que solo existen en macOS.

1. Instalar WSL2 y una distribución Ubuntu.
2. Instalar el toolchain de Swift para Linux (desde swift.org; la versión debe ser 5.9 o superior).
3. En la carpeta del repositorio dentro de WSL:
   ```sh
   swift test --package-path ios/CapriCore
   ```

Para generar un IPA desde WSL existe la ruta experimental con xtool, descrita en [XTOOL.md](XTOOL.md). No es la
ruta de referencia y no se incluye ningún SDK de Apple en el repositorio.

## Linux

`swift test` de `CapriCore` debe funcionar en Linux porque el paquete no depende de UIKit. Esa afirmación está en
ARCHITECTURE.md como diseño; **no se ha comprobado todavía**.

```sh
swift test --package-path ios/CapriCore
```

Requisitos: toolchain de Swift para Linux 5.9 o superior, acceso a GitHub para descargar `ZIPFoundation` y
`swift-crypto`, y `swift-crypto` enlazado automáticamente en Linux por la condición de `Package.swift`.

## GitHub Actions (archivo sin commit, sin ejecutar)

ARCHITECTURE.md describe `ios-ci.yml` en macOS. El archivo `.github/workflows/ios-ci.yml` existe en el árbol de trabajo,
pero **sin commit y sin ninguna ejecución registrada**.

Pasos previstos, en orden:
1. `swift test` de `CapriCore`.
2. `xcodegen generate`.
3. `xcodebuild` para simulador, con pruebas.
4. `xcodebuild archive` sin firma (`CODE_SIGNING_ALLOWED=NO`).
5. Empaquetado en `Capri-iOS-Sideload.ipa` y su `.sha256`.
6. `scripts/ios/validate_ipa.py` sobre el IPA.
7. Subida de artefactos.

Ejecutarlo solo cuando cambien `ios/**`, `scripts/ios/**`, los recursos compartidos de
`app/src/main/assets/capri/assets/**` o el propio workflow. Ningún secreto se pasa al IPA (ver [SECURITY.md](SECURITY.md)).

Cuando el workflow exista y se haya ejecutado, anotar el enlace a la ejecución en [TESTING.md](TESTING.md). Hasta
entonces, ningún paso de esta lista está comprobado.

## Recursos compartidos

La app referencia `app/src/main/assets/capri/assets/capri/**` como carpeta de recursos. No se copian PNG dentro de
`ios/`. Si un cambio en esos recursos rompe la app iOS, la CI debe fallar.
