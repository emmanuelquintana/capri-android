# Listas por voz (1.17)

«Capri, agrega leche al súper», «¿qué me falta?», «ya compré la leche». Las listas viven en el celular, se ven en la página
**Listas** (Mi Capri, junto a Rutinas) y se mandan a la PC por el enlace que ya existe.

## Qué entiende
Todo se entiende en el dispositivo, con patrones por idioma (`assets/android/lists-core.js`), en los 9 idiomas
(es en fr pt ru vi ja de it). Nada de esto se manda a la IA. Frases:

- agregar: «agrega», «añade», «apunta», «anota», «pon … en mi lista» (con la palabra lista o la del súper), «me falta»,
  «se acabó», «add», «put … on my list», «out of», «ajoute», «mets», «adiciona», «acabou», «добавь», «купи», «thêm», «aggiungi», «füge … hinzu»…
- ver: «¿qué me falta?» (sola, o con la palabra lista), «qué hay en la lista del súper», «lee mi lista de X», «what's on my list»
- tachar: «ya compré», «tacha», «marca», «got», «j'ai acheté», «купил», «đã mua», «ho comprato», «gekauft», «買った»
- quitar: «quita X de la lista», «borra X del súper»
- limpiar lo marcado: «limpia lo comprado», «vacía lo marcado»
- borrar una lista: «borra la lista del súper» pide un «sí» (un minuto para contestarlo)
- crear: «crea una lista de regalos», «nueva lista llamada viaje»
- listar: «qué listas tengo»

Lo que no es lista se queda fuera a propósito: recordatorios, gastos, música, llamadas, notas, rutinas, la hora, la memoria.

## Qué guarda
`localStorage` «capri.lists» (el libro), con este formato:

    { v: 1, lists: { [key]: { key, name, at, x?, items: { [ikey]: { t, d, at, x? } } } } }

- `key` = el nombre sin acentos ni mayúsculas. La lista de compras es `shopping` (súper, compras, mercado, despensa, grocery…).
- `d` = tachado (1), `x` = borrado (la papelera dura 30 días, para que otra copia no lo traiga de vuelta).
- Límites: 20 listas, 200 cosas por lista, 80 letras por cosa, 40 por nombre de lista.

## Cómo se sincroniza
- La copia de la cuenta: `memory.json`, clave `lists`, con `saveMemory`. Al empezar se mezcla con la copia del celular.
  No hay ninguna escritura nueva a la nube: va en la copia de la cuenta que ya existía.
- La PC: después de un cambio (1,5 s) y si el enlace está encendido, se manda el libro con `link:send` (texto
  `capri-lists/1\n` + JSON, ≤150 KB). Lo que llega con `k: 'lists'` se mezcla en silencio: sin burbuja ni notificación.
  `link.js` ignora esos mensajes para avisar.
- La mezcla es por lista y por cosa: gana el último cambio; si empatan, gana lo borrado o lo tachado. Es idempotente y
  conmutativa, así que dos copias con cambios distintos terminan iguales sin bucles.

## Privacidad
- Las listas no entran en el contexto de la IA ni en el historial del chat de la cuenta; la respuesta de Capri se queda en el
  historial de este celular (`private: true`).
- Viajan a la PC solo cifrados por el enlace emparejado; nada pasa por un servidor.
- Lo que llega se valida (formas, tamaños, caracteres) y se muestra como texto, nunca como HTML.

## API para otros hilos
`window.dev.lists`: `ask(text)`, `openItems()` (sincrónico: `[{ list, text }]` de lo no tachado), `book()`, `change(fn)`, `openPage()`.

## Pruebas
`node --test tools/tests/*.test.mjs`: `lists-core.test.mjs` (las 9 lenguas, la mezcla, límites, el enlace),
`lists.test.mjs` (de punta a punta con un localStorage falso), y las frases de `one-feature.test.mjs`.
