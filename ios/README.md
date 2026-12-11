# Capri para iPhone y iPad

Capri en iOS/iPadOS es una app propia, escrita en Swift, con SwiftUI y SpriteKit. Comparte los recursos gráficos,
de voz y de vestuario con la app Android de este repositorio, sin copiarlos dentro de `ios/`.

## Estado actual

| Parte | Estado |
|---|---|
| Documentación de arquitectura y de matriz de paridad (`docs/ios/`) | Escrita; en revisión |
| `ios/CapriCore/` (paquete Swift con la lógica pura) | Fuentes y pruebas en el árbol de trabajo, sin commit y sin ejecutar |
| `ios/project.yml` (XcodeGen) | No existe |
| `ios/Capri/` (app SwiftUI + SpriteKit) | No existe |
| Workflows de CI de iOS | `ios-ci.yml` e `ios-release.yml` en el árbol de trabajo, sin commit y sin ejecutar |
| IPA compilado | Ninguno |
| Instalación comprobada en iPhone o iPad | Ninguna |

Mientras no haya una instalación anotada en [docs/ios/TESTING.md](../docs/ios/TESTING.md), nada de esta app debe
describirse como «funciona en iPhone».

## Estructura prevista

```
ios/
  README.md                 este archivo
  CapriCore/                paquete Swift (lógica pura; se prueba con swift test, también en Linux)
    Package.swift
    Sources/ Tests/         código y pruebas (sin ejecutar todavía)
  project.yml               XcodeGen (pendiente)
  Capri/                    app SwiftUI + SpriteKit (pendiente)
docs/ios/                   documentación (arquitectura, matriz de paridad, compilación, pruebas, distribución)
```

## Por dónde empezar

- [ARCHITECTURE.md](../docs/ios/ARCHITECTURE.md): decisiones y contrato de los módulos.
- [FEATURE_PARITY.md](../docs/ios/FEATURE_PARITY.md): qué hace la versión Android y cómo se traslada a iOS.
- [ROADMAP.md](../docs/ios/ROADMAP.md): fases 0 a 5 con sus criterios de salida.
- [BUILD.md](../docs/ios/BUILD.md): cómo compilar en macOS, Windows con WSL y Linux.
- [TESTING.md](../docs/ios/TESTING.md): qué se puede probar en cada entorno y qué está pendiente.
- [SIDELOAD_INSTALLATION.md](../docs/ios/SIDELOAD_INSTALLATION.md): instalar en iPhone o iPad con SideStore y una cuenta gratuita.

## Limitaciones de iOS

iOS no permite lo que hace la versión Android en algunos puntos, como el overlay sobre otras apps, la escucha en segundo
plano o el control de otras apps. Lo que no se puede hacer se marca como tal; no se sustituye por una imitación. Ver
[APPLE_LIMITATIONS.md](../docs/ios/APPLE_LIMITATIONS.md).

## Seguridad

- Las claves de API van al Keychain; ningún secreto se incluye en el repositorio, en el IPA ni en la CI.
- Capri nunca pide la contraseña ni el código de tu cuenta de Apple.

Ver [SECURITY.md](../docs/ios/SECURITY.md).
