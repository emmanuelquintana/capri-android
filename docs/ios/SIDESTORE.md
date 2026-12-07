# SideStore, AltStore y los límites de la cuenta gratuita

Fuentes consultadas el 7 de diciembre de 2026. Cada límite cita su página. Lo que no se ha podido confirmar en una fuente
oficial se marca como **no verificado**.

## Qué es cada herramienta

| Herramienta | Qué se sabe (fuente) | Qué no se ha verificado |
|---|---|---|
| **SideStore** | «Community driven fork of AltStore» y «implementa las funciones beta de AltStore» ([FAQ de SideStore](https://docs.sidestore.io/docs/faq)). Permite instalar apps que no están en la App Store ([introducción](https://docs.sidestore.io/docs/intro)). | — |
| **AltStore Classic** | Aparece como sección propia en el índice de AltStore ([faq.altstore.io](https://faq.altstore.io)). | Diferencias técnicas con PAL y con SideStore. |
| **AltStore PAL** | Sección propia en el índice de AltStore ([faq.altstore.io](https://faq.altstore.io)). | Requisitos, límites, alcance geográfico (algunas notas de prensa lo vinculan a la UE, sin confirmar en fuente oficial) y si aplica en España. Confirmar en altstore.io antes de elegirla. |

**Recomendación para Capri:** usar SideStore como ruta documentada en [SIDELOAD_INSTALLATION.md](SIDELOAD_INSTALLATION.md),
porque es la que tiene documentación de requisitos y límites consultada en esta tarea. AltStore Classic queda como alternativa
documentada solo cuando se verifiquen sus límites.

## Requisitos de SideStore

Fuente: [prerrequisitos de SideStore](https://docs.sidestore.io/docs/installation/prerequisites).

- **Ordenador:** necesario solo para la instalación inicial. Se citan Windows 8 o superior, macOS High Sierra o superior,
  distribuciones de Linux o un Chromebook sin inscribir.
- **iOS/iPadOS:** «iOS/iPadOS 15.0 or higher», con código de acceso. (La página de introducción dice «iOS/iPadOS 14+»;
  la página de prerrequisitos es la más específica y se toma como referencia.)
- **LocalDevVPN:** la página indica que debe estar activo «any time you wish to install, update, or refresh apps in
  SideStore». Es un VPN local que se ejecuta en el propio dispositivo.
- **Wi-Fi:** obligatorio; la página dice que la red móvil «is not suitable».
- **Cuenta Apple:** «also called an Apple ID».

## Límites de la cuenta gratuita

| Límite | Dato | Fuente |
|---|---|---|
| Duración | Las apps caducan a los **7 días** y hay que renovarlas. SideStore las renueva periódicamente si se cumplen sus requisitos. | [FAQ de SideStore](https://docs.sidestore.io/docs/faq): «refresh your apps … to keep their normal 7-day development period from expiring» |
| Apps activas | **3 apps como máximo**, contando SideStore. | [FAQ de SideStore](https://docs.sidestore.io/docs/faq): «SideStore can only install 3 apps (including itself) at a time» |
| App IDs | **10 App IDs** distintos por semana, según la FAQ de SideStore («only 10 different apps may be installed in a week (Referred to as App IDs)»). | [FAQ de SideStore](https://docs.sidestore.io/docs/faq) |
| App IDs (AltStore) | La FAQ de AltStore dice «You can only register up to 10 App IDs at a time» y «each App ID expires after one week». Dice **a la vez**, no **por semana**. | [App IDs en faq.altstore.io](https://faq.altstore.io/altstore-world/app-ids) |
| Origen del límite | Un hilo de la comunidad de Apple habla de «Apple 10 every 7 days» y lo atribuye a las cuentas gratuitas; no es un documento oficial de Apple y no tiene fecha ni autor identificado. | [Hilo 705834 de developer.apple.com](https://developer.apple.com/forums/thread/705834) |

**Conclusión práctica:** las dos fuentes no coinciden exactamente sobre la ventana de App IDs (por semana o a la vez).
Capri debe planificarse para el caso más restrictivo: **un máximo de 10 App IDs cada 7 días**. El hilo de la comunidad
indica además que crear o modificar App IDs cuenta contra esa cuota, así que conviene no cambiar el Bundle ID entre builds
sin necesidad (esto último no está confirmado en fuente oficial).

Con cuenta de pago de desarrollador (99 USD al año, según la FAQ de SideStore), las apps duran 365 días. La
variante `Sideload` de Capri está pensada para la cuenta gratuita y no depende de ese pago.

## Consecuencias para Capri

- La variante `Sideload` usa **un único App ID** para la app y ninguna extensión, para no gastar App IDs.
- Las extensiones (widgets, Live Activities, controles, compartir) cada una usa su propio App ID. Por eso están fuera
  de la variante `Sideload` y dentro de la variante `Store` (futura). Ver [ARCHITECTURE.md](ARCHITECTURE.md).
- SideStore cuenta como una de las 3 apps. Con SideStore instalada quedan dos huecos para Capri y para otras apps.
- Cada 7 días la app caduca si no se renueva. Hay que avisarlo en la pantalla de ayuda de la app, sin prometer
  renovación automática fuera de SideStore.

## Qué no hace SideStore (según sus prerrequisitos)

- No se puede instalar ni renovar sin el VPN local activo y con Wi-Fi.
- No se necesita el ordenador después de la instalación inicial; sí para la primera vez.

## Pendiente de verificar

- Diferencias técnicas entre SideStore, AltStore Classic y AltStore PAL (límites y requisitos de cada una).
- Si el límite de App IDs es «por semana» o «a la vez» en la práctica (la FAQ de SideStore y la de AltStore difieren).
  Se confirmará con una instalación real anotada en [TESTING.md](TESTING.md).
- Si los requisitos cambian con versiones posteriores de iOS/iPadOS.

## Fuentes

- [Documentación de SideStore](https://docs.sidestore.io/) (portada).
- [Introducción de SideStore](https://docs.sidestore.io/docs/intro).
- [Prerrequisitos de SideStore](https://docs.sidestore.io/docs/installation/prerequisites).
- [FAQ de SideStore](https://docs.sidestore.io/docs/faq).
- [FAQ de AltStore](https://faq.altstore.io) y [App IDs](https://faq.altstore.io/altstore-world/app-ids).
- [Hilo de Apple Developer 705834](https://developer.apple.com/forums/thread/705834) (comunidad, no oficial).
