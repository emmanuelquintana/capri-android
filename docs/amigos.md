# Amigos: visitas y retos (1.18)

Dos ideas de Emma (23 «Visitas» y 24 «Juegos para dos») hechas **sin servidor**, así que no gastan Firestore ni Upstash ni nada de pago.
Todo viaja en un código corto `CAPRI-AMIGOS-XXXXX-…` que se manda por cualquier chat (WhatsApp, Discord, SMS) y se pega en Capri.

## Qué lleva un código (y qué nunca)
- **Visita:** un traje (id que el otro aparato conoce; si no lo tiene sale el normal), uno de 6 saludos fijos, 2/5/10 minutos, el número de quien
  lo manda y un número de un solo uso. **Nunca nombres ni texto libre.**
- **Reto:** uno de 4 juegos (Hackeo, Adivina el número, Apagón, Mini sudoku), nivel, una semilla y el resultado de quien reta.
- **Respuesta:** el resultado de quien contesta.
- Lleva un CRC-16 que detecta un código mal copiado; **no es una firma**: alguien podría inventar un código, pero solo puede decir cosas de las listas.
  Caduca a los 7 días (visita) o 30 (reto) y un mismo código no se usa dos veces.

## Menores y consentimiento
- Lo que no conoces **pide tu permiso cada vez** (dejarla pasar / guardarla / bloquear). El nombre del amigo lo pones **tú**; el del otro nunca se muestra.
- Máximo 30 amigos, lista de bloqueados, interruptor «Recibir visitas» (apagado = ningún código de visita se abre).
- Todo se queda en este aparato (`localStorage capri.friends`). No va a la cuenta ni a la IA; la pantalla pide el bloqueo de la app como Momentos.

## Cómo funciona
- `friends-core.js` (códigos, libro, quién gana; puro, con pruebas), `friends-words.js` / `friends-page-words.js` (9 idiomas), `friends-store.js`
  (libro y tres pasos de mano entre pantallas), `friends.js` (su overlay: el visitante y «abre mis amigos»/código en el chat), `friends.html` + `friends-page.js` (pantalla).
- **Visita:** la pantalla Amigos deja el pedido en una cola (`capri.friends.queue`); el overlay la mira cada 4 s y, si Capri no está ocupada (chat, llamada, gamer, bloqueo…),
  dibuja a la visita (el dibujo del traje, tamaño chico, al lado contrario de Capri) con dos globos y se va sola al terminar.
- **Reto:** quien reta juega primero con una semilla nueva; los juegos reparten con un dado con semilla **solo mientras se arma la partida** (así el código
  secreto, las luces o el tablero son los mismos). Gana: ganar > menos jugadas > menos segundos (±2 s es igual). El amigo juega el mismo reparto y devuelve su resultado.
- Solo funcionan juegos que reparten todo al empezar; Ajedrez, Tetris, etc. no (dependen del tiempo).

## Compartir
Android: `friendsShare` abre el menú de compartir con el mensaje (solo texto que contenga el código) y `friendsPaste` lee el portapapeles con la pantalla al frente.
PC: copiar/pegar con el portapapeles.

## Pendiente
- Sin compilar en este entorno: PageActivity.kt (dos métodos nuevos). Sin probar en teléfono: el visitante en pantalla.
- Frases grabadas para «llegó la Capri de…»: no existen (ver tools/voz/pendientes-amigos.md); por ahora solo globos.
- Si luego se quiere visita en vivo: el enlace por Wi-Fi (docs/enlace-celular-pc.md) ya conecta aparatos sin servidor.
