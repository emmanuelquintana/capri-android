# Estudiar y preparar trabajos (1.18)

Un solo módulo (`school-core.js` puro, `school.js` sesiones, `school.html` + `school-page.js` pantalla «Escuela» en Tú).

| Frase | Qué hace |
|---|---|
| «hazme tarjetas de mis apuntes / del documento / sobre X» | La IA del usuario arma 3 a 12 tarjetas (solo ve ese texto, porque lo pidió). Cajas de Leitner: 1, 2, 4, 8 y 16 días; las falladas vuelven mañana. |
| «repasa mis tarjetas» | Lee cada pregunta, escucha (practice:listen), juzga con palabras en común y, si duda, con la IA. «no sé», «repite», «terminar». |
| «sé mi tutora» / «ayúdame con mi tarea paso a paso» | 45 min: cada mensaje y foto lleva la nota de tutora (nunca la respuesta primero; «dame la respuesta» la da). `dev.school.tutor(text)` en appchat.js y share.js. |
| «ensayemos mi exposición (de 5 minutos)» | Calla y escucha; al decir «terminé» (o 90 s de silencio) da duración, ritmo y posibles muletillas. El texto vive solo en RAM. |
| «hazme una entrevista de práctica para …» | Reclutadora (5 preguntas, una a la vez) y opinión final con nota. Solo se guarda fecha, puesto, turnos y nota. |
| «divide mi proyecto de … para el 20 de enero» | La IA propone 4 a 8 pasos con fecha; solo con tu «sí» (90 s) se guardan y van a Mi agenda como eventos de día completo. «¿cómo voy?», «terminé el paso 2». |

Privacidad: libro local `capri.school`; nada va al chat, memoria, cuenta ni enlace. Sin dibujos nuevos.
Límites: Kotlin sin compilar; sin probar en teléfono; en iPhone falta el puente nativo `practice:listen` (el JS ya es el mismo); la tutora no actúa en el chat por voz de llamada.
