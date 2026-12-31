# Instalar Capri en tu iPhone (paso a paso)

Versión de prueba 0.1.0 (alpha). Es una compilación **sin firmar**: todavía no se ha instalado en un iPhone real, así que
tú serás la primera prueba. Si algo falla, mándame una captura del error.

Necesitas: tu iPhone, un cable USB, una computadora (Windows o Mac) y un Apple ID gratuito. Capri **nunca** te pide la
contraseña de Apple: solo la escribes dentro de Sideloadly (o SideStore), nunca en Capri.

## Paso 1: bajar el archivo de Capri
1. Entra a https://github.com/emmanuelquintana/capri-android/actions/runs/47945100659 con tu cuenta de GitHub.
2. Abajo, en **Artifacts**, descarga **Capri-iOS-Sideload** (es un .zip).
3. Descomprímelo: dentro están `Capri-iOS-Sideload.ipa` y `Capri-iOS-Sideload.ipa.sha256`.
   (Opcional: comprueba que el SHA-256 del .ipa coincide con el del archivo .sha256.)

## Paso 2: preparar el iPhone
1. El **Modo de desarrollador** no aparece al principio: iOS lo esconde hasta que le llega una app instalada desde el ordenador. Por eso se activa **después** del primer intento del Paso 3 (ver el Paso 3, punto 6).
2. Conecta el iPhone a la computadora con el cable y pulsa «Confiar en este equipo».
3. En Windows instala iTunes y iCloud **desde el sitio de Apple** (no de la Microsoft Store), si Sideloadly lo pide.

## Paso 3: instalar con Sideloadly (la forma más simple)
1. Descarga Sideloadly desde su página oficial: https://sideloadly.io/ e instálalo.
2. Ábrelo: tu iPhone aparece arriba. Si no, desconecta y vuelve a conectar el cable.
3. Arrastra `Capri-iOS-Sideload.ipa` a la ventana de Sideloadly.
4. Escribe tu **Apple ID** (te recomiendo uno solo para esto) y pulsa **Start**; te pedirá la contraseña y, si la tienes, el código de verificación. Todo eso se queda entre tú y Apple.
5. La primera vez Sideloadly puede decir que falta el Modo de desarrollador: es normal.
6. En el iPhone: Ajustes → Privacidad y seguridad → baja hasta el final → **Modo de desarrollador** (ya aparece) → actívalo y reinicia el iPhone; al volver a encender, confirma «Activar». Luego repite el Start en Sideloadly y espera a que diga «Done».

## Paso 4: confiar en la app
1. En el iPhone: Ajustes → General → **VPN y gestión de dispositivos**.
2. Toca tu Apple ID bajo «App de desarrollador» → **Confiar**.
3. Abre **Capri**. Aparece la pantalla de inicio con ella; toca a Capri para acariciarla y prueba las pestañas Chat, Trajes y Ajustes.

## Paso 5: que no caduque (cada 7 días)
Con Apple ID gratuito la app caduca a los 7 días. Dos opciones:
- **Sideloadly**: vuelve a conectar el iPhone y repite el paso 3 con el mismo IPA (Sideloadly también tiene renovación automática con la computadora encendida).
- **SideStore**: renueva solo desde el iPhone, sin computadora, pero su instalación inicial es más larga. Guía: https://docs.sidestore.io/ y `docs/ios/SIDELOAD_INSTALLATION.md`.

## Cosas que aún no funcionan en esta versión
- Las voces de Capri: falta el decodificador de audio (se descargan los paquetes, pero aún no suenan).
- Reconocimiento de voz avanzado («Oye Capri»), widgets y Dynamic Island: pendientes.
- Chat con IA: usa el servicio gratuito por defecto; puedes poner tu propia clave en Ajustes.

## Si algo falla
- «No se puede verificar la app» → repite el paso 4.
- Sideloadly dice que hay demasiadas apps → con Apple ID gratuito solo caben 3 apps firmadas; borra alguna.
- Cualquier otro error: captura de pantalla y me la mandas.
