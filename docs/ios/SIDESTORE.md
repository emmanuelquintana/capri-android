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

## Actualizaciones

iOS no permite que una app se reinstale a sí misma. Capri usa dos piezas:

1. **Catálogo (fuente) de SideStore.** Un archivo JSON publicado en el repositorio, en la rama `ios-source`:
   `https://raw.githubusercontent.com/emmanuelquintana/capri-android/ios-source/ios-source.json`.
   Lo genera el flujo de release (`scripts/ios/make_source.py`) y lista las versiones con su enlace de descarga y su
   SHA-256. SideStore lo lee y muestra las actualizaciones; con un toque se instala la versión nueva.
2. **Aviso dentro de la app.** Capri consulta las releases de GitHub como mucho cada 3 horas al abrirse. Si hay una
   versión nueva, muestra una tarjeta «NUEVA VERSIÓN» con dos botones: **Actualizar en SideStore** (abre el catálogo
   en SideStore o, si no está, en AltStore) y **Ver novedades** (abre la página de la release). «Más tarde» oculta el
   aviso hasta el próximo arranque. El botón «Buscar actualización» de Novedades fuerza una consulta.

**La renovación de la firma.** Con la cuenta gratuita, cada app caduca a los 7 días. SideStore la renueva en segundo
plano mientras se cumplan sus requisitos (VPN local activo, Wi-Fi, SideStore abierta de vez en cuando; ver
«Requisitos de SideStore» más arriba). Esa renovación no cambia la versión: solo extiende la firma. Una versión nueva
sí hay que instalarla desde el catálogo o con el IPA.

**Añadir el catálogo a SideStore (una vez):**

1. Abre SideStore y ve a **Browse** (Explorar).
2. Entra en **Sources** (Fuentes) y pulsa **+**.
3. Pega la URL del catálogo de arriba y confirma.
4. Capri aparecerá en la lista de apps; las actualizaciones se verán en la pestaña de actualizaciones de SideStore.

Los nombres de las pantallas siguen la interfaz de SideStore en el momento de escribir esto; **no verificado en dispositivo**.

**Cuándo aparece una versión en el catálogo.** La release de GitHub se crea como borrador y el catálogo solo se publica
cuando el mantenedor la revisa y la publica. Hasta entonces, ni el IPA ni el catálogo están disponibles y el aviso
dentro de la app no muestra nada nuevo.

**Límites.** El aviso y el catálogo no cambian los límites de la cuenta gratuita (3 apps activas, incluida SideStore;
App IDs; 7 días). Cómo cuenta una actualización frente a esos límites **no verificado**.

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
