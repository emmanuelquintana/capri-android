# Instalar Capri en iPhone o iPad (sideload con SideStore)

Esta guía es para instalar Capri con una **cuenta gratuita de Apple** y SideStore. No necesitas pagar nada ni usar la App Store.

Estado de esta guía: **escrita antes de tener un IPA instalable.** Los pasos de SideStore están tomados de su
documentación oficial y se marcarán como comprobados solo cuando se hayan seguido en un dispositivo real y se anote el
resultado en [TESTING.md](TESTING.md). Hasta entonces, la instalación de Capri está **pendiente de comprobar**.

## Antes de empezar

Lo que necesitas:

- Un iPhone o iPad con **iOS o iPadOS 15.0 o superior** y código de acceso (según la [página de prerrequisitos de SideStore](https://docs.sidestore.io/docs/installation/prerequisites)).
- Un **ordenador** para la instalación inicial de SideStore: Windows 8 o superior, macOS High Sierra o superior, una distribución de Linux o un Chromebook sin inscribir. Solo hace falta la primera vez.
- Una **Wi-Fi** estable. La red móvil no sirve para instalar ni renovar apps con SideStore, según sus prerrequisitos.
- Una **cuenta de Apple** (Apple ID) propia. Es gratuita. Solo se usa para firmar las apps en tu dispositivo.
- Espacio para la app (el tamaño del IPA se publicará en el catálogo cuando exista; no se cita aquí un valor sin medir).

## Lo que Capri nunca te pedirá

- **Capri nunca te pide tu contraseña de Apple**, ni tu código de verificación, ni el de ningún otro servicio.
- El inicio de sesión con Apple ocurre **solo dentro de SideStore**, en su pantalla oficial. Si una pantalla que no es
  de SideStore te pide tu Apple ID, ciérrala. No la introduzcas en ninguna otra app, web, chat o formulario.
- No compartas tu Apple ID con nadie. Quien lo tenga puede firmar apps en tu nombre.

## Paso 1: instalar SideStore

Sigue la guía oficial de SideStore (no una copia de terceros): [docs.sidestore.io](https://docs.sidestore.io/).

Resumen de lo que pide, según sus prerrequisitos:

1. Instalar **LocalDevVPN** (es el VPN local que SideStore necesita). Debe estar activo cada vez que instales, actualices o renueves apps.
2. Generar el archivo de emparejamiento (*pairing file*) con el ordenador, siguiendo la guía de SideStore.
3. Instalar SideStore con el método que indique su guía y iniciar sesión con tu Apple ID en su pantalla.

> Los detalles exactos (nombres de menús, pasos de confianza en el perfil del desarrollador) cambian con las versiones.
> Sigue la guía vigente de SideStore, no este resumen.

## Paso 2: añadir la fuente de Capri

Capri se distribuirá como una **fuente** de SideStore: un archivo JSON (`source.json`) que describe la versión, el
tamaño, el SHA-256 y la URL del IPA.

- URL de la fuente: **pendiente de publicar**. Se anunciará en las notas de la versión cuando exista el borrador de release
  (ver [RELEASE.md](RELEASE.md)). No uses ninguna URL que no venga de ese canal.
- Dentro de SideStore, añade la fuente desde su sección de fuentes, pegando la URL.
- Comprueba que el SHA-256 del IPA coincide con el publicado (ver más abajo).

## Paso 3: instalar Capri

1. Abre la fuente de Capri en SideStore.
2. Pulsa **Instalar** sobre Capri. SideStore firma el IPA con tu cuenta gratuita y lo instala.
3. Si iOS/iPadOS pide confiar en el perfil del desarrollador, sigue la indicación de SideStore (en Ajustes, la ruta
   suele ser «General → VPN y gestión de dispositivos»; confirmarla en la guía vigente).
4. Abre Capri. El diseño previsto pide los permisos en el momento de usarlos, no al arrancar (ver fila 20 de [FEATURE_PARITY.md](FEATURE_PARITY.md)); esto se comprobará en la prueba de instalación.

Comprobación del IPA (opcional, en el ordenador):

```sh
sha256sum Capri-iOS-Sideload.ipa      # Linux
shasum -a 256 Capri-iOS-Sideload.ipa  # macOS
```

El resultado debe ser igual al del archivo `.sha256` publicado en la release. Si no coincide, no instales el archivo.

## Paso 4: renovar cada 7 días

Con una cuenta gratuita, las apps caducan **a los 7 días**. Para que Capri siga funcionando:

- Mantén **LocalDevVPN activo** y estés en **Wi-Fi** cuando SideStore renueve las apps.
- Abre SideStore de vez en cuando para que renueve Capri y las demás apps.
- Si Capri deja de abrir tras una semana, abre SideStore, comprueba el VPN y renueva.

Límites de la cuenta gratuita (3 apps activas incluida SideStore, 10 App IDs por semana y la caducidad de 7 días)
están en [SIDESTORE.md](SIDESTORE.md) con su fuente.

## Problemas frecuentes

| Problema | Qué hacer |
|---|---|
| SideStore no encuentra el dispositivo | Revisar el archivo de emparejamiento y que LocalDevVPN esté activo. Ver la guía de SideStore. |
| La instalación falla por límite de apps | Quita una app de SideStore (son 3 como máximo, SideStore incluida). |
| La instalación falla por App IDs | Espera a que pase la ventana de una semana (ver [SIDESTORE.md](SIDESTORE.md)). No intentes esquivar el límite con otras cuentas ni con credenciales ajenas. |
| Capri no abre tras 7 días | Renovar en SideStore con VPN y Wi-Fi. |
| El SHA-256 no coincide | No instales. Descarga de nuevo desde la release oficial. |

## Qué no es esta guía

- No es una guía para publicar apps en la App Store.
- No es una guía para cuentas de pago de desarrollador (que duran 365 días); esa opción no se documenta aquí.
- No garantiza que Capri funcione en todos los dispositivos: eso se verá en las pruebas de [TESTING.md](TESTING.md).
