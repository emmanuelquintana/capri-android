# Pantalla bloqueada (1.18, borrador)

Con el teléfono bloqueado y la pantalla encendida (en el escritorio, cargando, en un soporte), Capri muestra una pantalla propia **sobre el bloqueo** y contesta por voz. Se activa en Ajustes › Pantalla bloqueada (también en Funciones › Voz). Viene **apagado**: con el interruptor apagado nada cambia.

## Qué pasa

- Su dibujo flotante no se puede pintar sobre la pantalla de bloqueo (Android no lo permite), así que se abre `LockScreen.Screen` (`showWhenLocked`): su cara, lo que dijiste, su respuesta, «Hablar», «Desbloquear» y «Cerrar». Se cierra sola a los 90 s sin nada nuevo, al desbloquear o al apagarse la pantalla.
- Aparece al decir su nombre; con «Mostrarla cada vez que se encienda la pantalla bloqueada» aparece siempre que la pantalla se enciende bloqueada.
- Con el teléfono bloqueado y el modo encendido, lo que entrega algo tuyo responde «Desbloquea el teléfono…»: la misma lista del bloqueo de la app (`AppLock.gated`): historial, gastos, mensajes, agenda, correo, su IA, claves, lectura de enlaces/notas, reuniones, ticket. Música, volumen, temporizadores, hora, clima y sus movimientos funcionan igual. «Solo mi voz» sigue valiendo.
- Con la pantalla apagada no escucha (como siempre).

## Permisos y Google Play

- Sin permisos nuevos: usa «Mostrar sobre otras apps», que Capri ya pide. Android lo necesita para abrir una pantalla desde segundo plano.
- No usa notificación de pantalla completa (`USE_FULL_SCREEN_INTENT`, restringida en Play) ni muestra anuncios. Es la misma en la versión de Play y en la de GitHub.
- Si Android 15 o un fabricante bloquea el arranque desde segundo plano, su voz sigue contestando; solo falta la pantalla.

## Cómo probarlo a mano

1. Ajustes › Pantalla bloqueada: enciende el interruptor (concede «Mostrar sobre otras apps» si lo pide).
2. Bloquea el teléfono con la pantalla encendida y di «Oye Capri, pon música»: debe abrirse su pantalla y sonar.
3. Di «Oye Capri, léeme mis mensajes» o pregunta por tus gastos: debe decir «Desbloquea el teléfono…».
4. «Desbloquear» pide huella/PIN y la pantalla se cierra. Apagar la pantalla también la cierra.
5. Apaga el interruptor: todo vuelve a como era.

## iPhone

Apple no deja poner una app encima del bloqueo. Lo posible: widget en la pantalla bloqueada (acceso rápido y último aviso), Siri/Atajos y el botón de acción para hablarle sin desbloquear (los datos delicados piden Face ID). No se hizo todavía.
