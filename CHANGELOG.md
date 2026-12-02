# Registro de cambios

Cada versión, lo nuevo primero. El apartado de cada versión es el texto que se ve en su página de
*Releases* y en el aviso de actualización de la app.

## 1.13.0

- **Chromebook:** Capri se adapta a las ventanas y al teclado de los Chromebook.
- **Menús reorganizados y buscador:** arriba de la app hay un buscador que encuentra cualquier cosa (ajustes, funciones, comandos, trajes…) y te lleva directo, con la tarjeta abierta. Las tarjetas de Funciones y de las pantallas largas de Ajustes aparecen plegadas, con su nombre y una línea, para ver todo de un vistazo. Comandos salió del menú de abajo (hay un botón destacado en Novedades), el reproductor queda justo antes de Ajustes y Ajustes siempre va al final. La tienda comunitaria va primero en Personalizar y también en Novedades, y el recorrido de lo nuevo ahora enseña el escáner de seguridad y la tienda.
- **Escáner de seguridad (Funciones):** revisa tus apps y cualquier archivo que elijas sin pedir ningún permiso peligroso (así los bancos siguen confiando en Capri). Lee las señales de alerta de cada app (no vino de una tienda, servicio de accesibilidad, administrador del dispositivo, lee SMS…) y, si pegas tu propia clave gratis de VirusTotal, pregunta si escáneres conocidos marcan la app o el archivo: solo se envía su huella (SHA-256), nunca el archivo. No borra ni bloquea nada; tú decides en Ajustes de Android. No es un antivirus completo.
- Arreglo: elegir un archivo para el chat y subir una skin usaban el mismo código interno y podían confundirse.
- **✨ Novedades**
- **Kick y TikTok en el modo directo, sin clave:** pega el enlace de tu canal de Kick o tu @usuario de TikTok y Capri lee el chat de tu directo, igual que con Twitch. Si TikTok no responde, vuelve a leer los comentarios en tu pantalla.
- **Entiende mucho mejor lo que dices:** lo que oyen sus oídos pasivos (modelo pequeño sin conexión) se vuelve a transcribir con el reconocedor de voz del teléfono, mucho más preciso, con el idioma fijado y tus órdenes como pista; el micrófono sube solo el volumen de las voces bajas. Si tu teléfono no lo permite, funciona como antes.
- **Oído más fino, con tu clave (opcional):** en Ajustes de voz puedes encender que lo que le pides después de decir su nombre lo escriba un modelo Whisper en la nube con tu propia clave de Groq (gratis) o de OpenAI. Solo sale el sonido de esa petición, nunca su escucha pasiva, y sirve en cualquier Android. Si falla, todo sigue como antes.
- **Órdenes mal oídas, tolerantes a errores:** si el reconocedor escribe «maja el volumen» o «alo whatsapp», Capri lo acerca al comando que más se parece (hora, fecha, música, volumen, linterna, clima, abrir apps) cuando el texto tal cual no se entiende, sin tocar lo que es para su IA.
- **Vestuario renovado:** cuatro conjuntos navideños nuevos (Suéter navideño, Reno, Santa y Cascanueces) y filtros por categoría (Diario, Anime, Fantasía, Gamer, Cyberpunk, Navidad). Lo nuevo lleva una marca «Nuevo», y la tarjeta de Personalizar cuenta y muestra sus conjuntos y accesorios por sí sola, así que todo lo que se añada al vestuario aparece ahí.
- **Accesorios de Navidad para cualquier conjunto:** astas de reno con luces, sombrero de cascanueces, corona de nieve, gorrito con pompón, luces navideñas, bastón de caramelo y regalo.
- **Efectos nuevos con movimiento:** nieve, luces navideñas, estrellas, corazones, pétalos, lluvia de código y glitch. Las auras ahora se ven completas en su miniatura (antes salían cortadas) y cada una tiene nombre.
- **Conjuntos que se veían mal:** la Cazadora de demonios (y otros) ya no quedan con la falda cortada en un rectángulo ni con un trozo suelto al lado; las miniaturas se ven nítidas.
- **Subir tu skin es un formulario en la web:** el botón de la tienda y de «Crea tu propia Capri» abre la página para mandar tu diseño con tus créditos; Emma solo lo aprueba.
- **Tu cuenta guarda más:** las skins de la comunidad que añadiste vuelven solas en un celular nuevo, junto con tu vestuario y efectos.
- Los ajustes nuevos viajan con tu cuenta: modo Navidad, pronombres y personalidad, noticias del día, app de música y reproductor, voz en la nube (proveedor, modelo y voz, nunca tus claves) y Barra ahora. Lo que depende de cada teléfono (apps elegidas, Home Assistant, claves, rendimiento) se queda en él.
- Su voz habla más rápido: la conexión con Fish Audio y ElevenLabs se abre mientras su IA escribe, y la frase siguiente se pide mientras suena la actual, sin pausas entre una y otra.
- Elige de qué apps te avisa Capri y activa No molestar cuando quieras silencio.
- Importa tu música descargada para pedir canciones por título y artista; si no está en tu biblioteca, Capri intenta el servicio elegido.
- Capri puede elegir un modelo local según la memoria y el espacio disponibles.
- Conecta un directo de YouTube con tu clave para leer su chat; Twitch se lee con solo pegar su enlace, sin clave; TikTok sigue usando la pantalla.
- Prueba la conversación continua en Android; la interrupción depende de la cancelación de eco del dispositivo.
- Desactiva las animaciones para que Capri permanezca quieta y siga mostrando sus diálogos y controles.
- **Tienda comunitaria de skins:** en su Vestuario, un botón nuevo abre skins hechas por la comunidad. Cada una dice quién la diseñó y si se hizo con IA o se dibujó a mano, y puedes darle tu corazón. Ordénalas por más votadas o más recientes. Solo se ve una vista previa ligera: la skin completa se descarga cuando la añades, y entonces queda en sus conjuntos para ponérsela cuando quieras.
- Mayor seguridad al actualizar y al descargar modelos de voz. Vuelve a emparejar tus hooks de Termux una vez. Las estadísticas requieren tu permiso y Ollama en otro equipo usa HTTPS.
- **Música, oídos y ajustes.** Añade audio local o conecta Spotify Connect. Busca canciones en TIDAL y Deezer. Capri espera mejor tus pausas y ahora puedes buscar opciones en Ajustes.
- **Spotify se conecta de verdad:** la dirección de retorno ahora es `capri://spotify-callback` (la de antes la rechazaba Spotify como «no segura») y vuelve sola a Capri. La guía de conexión se rediseñó y ya no la tapa la barra de pestañas.
- **Reproductor renovado:** la pestaña Música es solo el reproductor (con la cara de Capri), carga tus listas y tus «Me gusta» de Spotify, y los controles responden al instante. Todo lo de claves, conexión y guía está en Ajustes › Reproductor.
- **Música al estilo Spotify, con Capri:** tus listas son tarjetas grandes con su carátula, al abrir una lista ves sus canciones y al tocar una se abre el reproductor en grande, con ella a un lado. «Cambia la música a…» (y «quiero escuchar…») ahora funciona por voz y chat, y Spotify siempre suena en este dispositivo, no en otro de tu cuenta.
- **Twitch en el modo directo:** pega el enlace de tu canal de Twitch (sin clave) y Capri lee el chat del directo. También en YouTube Live, con tu clave.
- **Capri, tu asistente:** «apaga las luces», «prende el ventilador de la sala», «pon el aire a 22 grados», «abre las persianas». Conecta tu Home Assistant en Ajustes › Casa inteligente (Alexa, Google Home, Hue, IKEA, Tuya y más se conectan a Home Assistant; no hay otra vía abierta). Tu clave se guarda sellada en tu celular.
- **Llamadas por voz:** «llama a mamá», «hazle una llamada a Ana», «llama al 555…». Busca el nombre en tus contactos (si lo permites en Tú › Tus contactos), perdona errores del reconocedor y abre el teléfono con el número listo; tú le das a llamar.
- **Alarmas y temporizadores por voz:** «ponme una alarma a las 7», «despiértame a las 6 y media», «temporizador de 5 minutos». Los pone en el reloj de tu teléfono, en los 9 idiomas; también si lo escribes en el chat.
- **Noticias del día por su cuenta:** de vez en cuando, en lugar de un comentario cualquiera, Capri te cuenta con voz un titular del día (Google News en tu idioma, sin cuenta). Se apaga en Ajustes › Noticias del día.
- **Reconoce mucho mejor tus órdenes:** si el reconocedor escribe «produce dulce soledad» o «desde produce…», Capri lo entiende como «reproduce». Prueba todas las versiones que el reconocedor oyó y se queda con la que es una orden; las órdenes se resuelven en el teléfono, sin pasar por la IA. Al activar el modo Navidad por primera vez te dice «¡Feliz Navidad, choom!».
- **Más formas de pedir cada cosa:** pausar, siguiente, volumen, noticias y reproducir ahora también se entienden en alemán, italiano, japonés y vietnamita, y con «quiero escuchar…». «¿Cómo está el clima?» es el clima, y «prende la lámpara del celular» es la linterna. Capri le da al reconocedor las palabras de sus órdenes para que acierte más (solo palabras fijas, nada tuyo).
- **El clima, dicho:** «¿qué clima hace?», «¿va a llover mañana?» (Open-Meteo, sin cuenta); dile «mi ciudad es…».
- **Te entiende mejor:** ignora los «por favor», «¿puedes…?», «oye» y reconoce nombres mal escritos por el reconocedor (spoti fai, guasap, you tube…). Ruidos que no son voz ya no activan nada.
- **Twitch sin servicios externos:** Capri se conecta al chat de tu canal de forma anónima y solo de lectura.
- **Música:** la barra de lo que suena se puede hacer compacta y moverla arrastrándola (se guarda). Nueva opción de app de música: YouTube Music, que abre la canción directo reproduciéndola.
- **La música ahora es una pestaña** de la app, como Chat o Juegos, y con la estética de Capri: placas con la esquina cortada, botones amarillos, lo que suena en un marco cian y la canción actual resaltada en verde. Crear o borrar una lista ya no abre un cuadro del sistema.
- **Cómo te trata:** en Tú › Cómo te trata eliges tus pronombres (ella, él, elle, solo tu nombre o que no suponga) y su personalidad: cariñosa, sarcástica, tímida o enérgica. También sabe un poco de Cyberpunk: Edgerunners, pero solo lo saca si tú lo mencionas.
- **Claude (Anthropic)** ya es una IA que puedes conectar con tu clave.
- **Doble toque para acariciarla** y **Pausa** en su menú rápido: se va 5 min, 15 min, 30 min o 1 h y vuelve sola.
- **Ver mi pantalla** bajo el campo de texto del chat, y la espera antes de la captura llega hasta 10 s. Lo que dice sobre tu pantalla se queda en el chat para que puedas responderle.
- **Tus apps:** elige la app de música y la de vídeo en lugar de las predeterminadas. «Ponme una alarma a las 7» crea el aviso. Si pasas días sin hablarle, se pone un poco celosa al volver (se apaga en Tú › Cómo te trata).
- Configura cada cuánto mira la pantalla y revisa el stream; con la IA gratis se respeta un mínimo de 45 segundos.
- Di «escucha este video» y Capri oye lo que suena en tu teléfono (YouTube, TikTok…) y te cuenta qué dice. Necesita Android 10 o más, el permiso del micrófono, la captura de pantalla y una clave de Gemini; algunas apps bloquean que se grabe su sonido.
- Dile «Capri, canta» y te canta una cancioncita suya para animarte.
- **ElevenLabs:** en Ajustes › Su voz en la nube eliges entre Fish Audio y ElevenLabs; pegas tu clave y el ID de una voz de tu cuenta y habla con ella en tiempo real. La clave se queda en tu teléfono.
- **Proyectar a otra pantalla:** conecta una tele o monitor y su cara aparece en toda la pantalla, se mueve al hablar y muestra lo que dice (Ajustes › Proyectar a otra pantalla).
- **Leer notificaciones en voz alta:** en Ajustes puedes pedir que Capri te diga de quién es cada aviso, o que lea también el mensaje. Apagado hasta que lo actives, con tus filtros de apps y No molestar.
- **Conversación continua más sólida:** usa la entrada de «llamada» del teléfono con cancelación de eco y de ruido, y se apaga sola tras 3 minutos de silencio.
- «Ponte en vibración» y «sonido normal»: Capri cambia el timbre del teléfono por voz.
- **Tienda comunitaria:** ahora tiene un buscador por nombre o autor.
- **Modo Navidad (opcional):** copos de nieve, lucecitas y frases navideñas suyas. Al actualizar te pregunta si lo quieres; se cambia en Ajustes › Ella.
- **200 frases nuevas con su voz** (55 de Navidad, que solo suenan con el modo encendido), en español e inglés. Capri las baja sola al abrir la app.
- **3 minijuegos nuevos:** Atrapa regalos, Fusión y Carrera de dados.
- **4 trajes navideños** en su vestuario: suéter con gorro, reno, Santa y cascanueces.
- **Cortocircuito:** dile «Capri, cortocircuito» y la pantalla tiembla mientras ella salta por cuatro de tus apps (nunca bancos ni billeteras) y te deja en el inicio.
- **Instalar y entender archivos:** comparte (o elige con el 📎 del chat) un APK y Capri te cuenta qué app es, si es nueva o vieja y si algún permiso se ve raro; el instalador de Android sale para que tú confirmes, ella nunca instala sola. Con cualquier otro archivo (un zip, un instalador…) te dice qué parece y si es seguro.
- **Micrófono a tu elección:** en Ajustes › Voz › Oídos eliges si sus oídos usan el micrófono automático, el del teléfono o el de los audífonos (con cable, USB o Bluetooth).
- **Revisa mis apps:** dile «Capri, revisa mis apps» y te cuenta cuáles piden más permisos delicados (y cuáles no vienen de una tienda) para que les eches un segundo vistazo. No es un antivirus y no borra nada: tú decides en Ajustes de Android.
- **Foto en el chat:** un botón 📷 en la pestaña Chat toma una foto en el momento y se la manda a Capri: te dice qué es, traduce lo que dice o te ayuda con lo que enseñas.
- **Círculo para buscar (como Google Lens):** dile «Capri, círculo para buscar» o toca ◯ bajo el chat: se congela tu pantalla, encierras algo con el dedo y Capri te dice qué es (o traduce lo que dice) o lo manda a Google Lens.
- **Capri sentada en el chat:** se sienta sobre la barra donde escribes, en la pestaña Chat.
- **Hablar en vivo con un toque:** el botón 🎙 del Chat te deja hablar con Capri como en una llamada: te escucha sin decir su nombre, contesta en voz y con frases cortas, y puedes interrumpirla.
- **Su voz por donde quieras:** en Ajustes › Voz eliges si su voz sale en automático, por la bocina del teléfono o por los audífonos.
- **Ultra ligero solo:** en teléfonos muy modestos, «Automático» elige Ultra ligero por sí mismo la primera vez (se cambia en Ajustes › Rendimiento).
- **Comandos al día:** la lista de lo que le puedes pedir trae las órdenes nuevas (círculo para buscar, escucha este video, clima, noticias, alarmas, casa, cortocircuito…).
- **Recorrido de las novedades de la 1.13:** al actualizar te enseña dónde está lo nuevo.
- **Cada cuánto mira tu pantalla, a tu medida:** ahora puedes elegir entre 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 o 30 min y 1 h (con la IA gratis, mínimo 45 s).

- **🎙️ GPT Live (voz en tiempo real, con tu clave)**: en Ajustes > Voz > «GPT Live» pones tu clave de OpenAI y hablas con Capri en voz alta, en tiempo real, interrumpiéndola cuando quieras (también con «Capri, habla en vivo»). Solo empieza cuando tú lo pides; la clave se guarda cifrada en tu teléfono. Además, ElevenLabs y Fish Audio ahora se ven con su nombre en «Voz en la nube».
- **🗣️ Tu voz en todos tus teléfonos (opcional):** en Ajustes > Oídos puedes activar «Recordar mi voz en mis otros teléfonos»: tu huella de voz (solo números, nunca grabaciones) viaja con tu cuenta y otro teléfono te reconoce al instante. Viene apagado. Y «Capri, ayúdame a jugar» ahora le pide consejos sobre lo que ve en tu pantalla (ella aconseja, no toca nada por ti).
- **🛠️ Errores corregidos**
- Ya se puede tocar «Aceptar» en el permiso de captura de pantalla: Capri se aparta mientras sale.
- El icono de una app desinstalada ya no se queda flotando en la pantalla.
- «Reportar un fallo» ya no dice «no es posible ahora» cuando el contador falla.
- La app se cierra menos sola: si Android rechaza su arranque, lo intenta de otra forma y deja el motivo en el registro.
- Capri intenta usar el micrófono de los audífonos conectados y actualiza la escucha al cambiar los dispositivos de entrada.
- La voz local descarta muestras inválidas y audio gravemente saturado antes de reproducirlo.
- Fish valida cada frase antes de reproducirla y descarta audio corrupto o muy saturado.

## 1.12.4

- **🛠️ Errores corregidos**
- **Se instala en más teléfonos:** arreglado el aviso «No se instaló la app porque el paquete parece no ser válido». El archivo de Capri ahora pesa unos 55 MB en vez de 87, así que se descarga más rápido y es más difícil que llegue cortado.
- **Actualizar desde la app:** si el internet se corta a medio camino, la descarga sigue donde se quedó, y Capri revisa que el archivo esté completo antes de abrir el instalador. Ya no se descarga dos veces a la vez.

## 1.12.3

- **✨ Novedades**
- **Botón «Pegar»:** donde pones una clave (tu IA, Fish Audio) o el ID de una voz ahora hay un botón «Pegar» al lado que mete lo que copiaste de un toque.

## 1.12.2

- **🛠️ Errores corregidos**
- **Idioma:** al conectar tu IA o traer tu copia de la cuenta, la app y Capri ya no cambian solas a otro idioma.
- **Tus ajustes:** la copia de tu PC u otro teléfono ya no cambia el tamaño, la voz ni los modos de este, y lo que guardas mientras ella arranca ya no se pierde.
- **Modo DeX:** en el monitor, Capri, sus tarjetas y su chat ya se ven de un tamaño normal (antes salían enormes).

## 1.12.1

- **🛠️ Errores corregidos**
- **Bajar su voz:** ya se descargan sus frases y su perfil (antes salía «No se pudo: size»).
- **Frases cortadas:** sus frases grabadas ya no pierden el principio, y las que se oían mal se grabaron otra vez.
- **Tutorial de su voz:** la tarjeta ya no se sale de la pantalla ni tapa lo que te enseña, y el botón Atrás lo cierra.

## 1.12.0

- **✨ Novedades**
- **Su voz en la nube (Fish Audio):** con tu clave de Fish Audio (el modelo gratis basta) habla con su voz real en español, inglés, portugués y japonés.
- **Ves qué voz habla:** debajo de cada respuesta, un color te lo dice: azul es la nube, verde su voz del teléfono, amarillo sus frases grabadas y gris la voz de tu teléfono.
- **Habla más rápido:** empieza a hablar mientras todavía escribe la respuesta.
- **«Oye Capri» sin pitidos:** escucha su nombre dentro del teléfono, sin mandar nada a internet, y puede aprender a hacerte caso solo a ti.
- **Tu cuenta:** entra con Google o con tu correo, y tu chat, su memoria y tus ajustes se guardan solos y pasan a tu otro teléfono.
- **Tu perfil:** tu foto o ícono y tu nombre, también junto a tus mensajes.
- **Más útil:** mándale PDF, Word o audios, pregúntale qué canción suena, pídele que conteste tus mensajes, las noticias del día o que busque en tu chat.
- **Elige tu IA y su modelo:** guarda varias claves y elige el modelo de cada una. Si una IA está llena, pasa a otra sola.
- **Pestaña Funciones:** modo sueño, tus clases y lo que te cuida, en un solo lugar. Los ajustes ahora están más ordenados.
- **Crea tu propia Capri:** baja su diseño, dibújale un traje y mándalo desde Personalizar.
- **4 idiomas nuevos:** vietnamita, japonés, alemán e italiano.
- **Y más:** dos widgets, tres minijuegos, agítala y se marea, cara nueva cuando ve el teléfono, y Emma en TikTok y X.
- **🛠️ Errores corregidos**
- **Micrófono:** «Oye Capri» ahora sí oye tu pregunta después de su nombre, y deja libre el micrófono en llamadas y notas de voz.
- **Su voz:** ya no se calla a media respuesta, sus frases grabadas vuelven a sonar y se escucha en tus grabaciones de pantalla.
- **Si su voz en la nube falla,** te avisa por qué y sigue con otra voz.
- **Más ligera:** gasta menos batería y se calienta menos en teléfonos sencillos o viejos.
- **Teléfonos de 32 bits:** se puede instalar otra vez.
- **Ropa y pantallas:** sin brazos dobles ni ropa revuelta, y pantallas completas bien acomodadas.

## 1.11.7

- Su motor de voz ya no tira la respuesta.
- **Ahora sí habla:** lo que te responde en su chat (su burbuja y la pestaña Chat) también lo dice en voz alta, no solo cuando le hablas con «Capri, …».
- Sus frases también en vibración.

## 1.11.6

- Bajar la voz más fiel ya no falla con «busy».

## 1.11.5

- Su voz para respuestas, ahora desde Android 10.

## 1.11.4

- El menú de píldora ya no tapa donde le escribes.

## 1.11.3

- Ves cuánto lleva cada descarga.
- Tutorial «¿Cómo le pongo su voz?».
- «Probar su voz» siempre responde.
- Se quita el comparador A/B.

## 1.11.2

- «Bajar su voz» ya funciona.

## 1.11.1

- Su voz fiel ya se puede bajar en teléfonos de 6 y 8 GB.
- **Recordatorio:** su motor de voz (experimental) necesita Android 12 o más nuevo.

## 1.11.0

- El chat es el centro de la app.
- Juegos con pestaña propia.
- **3 juegos nuevos:** Conecta 4, Memorama (con sus caras) y Secuencia neural.
- Capri flotante se aparta mientras juegas.
- Vuelven sus animaciones de antes.
- **8 trajes nuevos:** Sirvienta, Sirvienta neón, Astronauta, Idol, Sudadera gamer, Rockera punk, Charra e Invierno, en su Vestuario.
- **Modo sueño:** Capri duerme contigo.
- **Modo reacción:** dile «Capri, veamos videos juntas» y, mientras ves un video, ella lo mira contigo, opina de vez en cuando y lo anota en su chat para recordarlo.
- **Neurodanzas:** dale mucho cariño (acaríciala, platica con ella) y de vez en cuando te graba una neurodanza: un recuerdo suyo, escena por escena, para verlo en la app (Ajustes › Ajustes personales › Neurodanzas).
- **Habla en singular:** ya no dice «nosotras» ni «nos encanta».
- Botón DONAR.
- Su píldora en la barra (Android 16+).
- Mejor en Huawei y Honor.
- Nuevo enlace del Discord.
- **Menús nuevos:** el menú de píldora ahora tiene Chat, Novedades, Comunidad, Juegos, Personalizar, Comandos y Ajustes.
- Vista guiada de lo nuevo.
- **Capri Voice (su voz):** Capri ya habla con su propia voz, en español latino e inglés.
- **Bájala al actualizar:** la primera vez que abres la app después de actualizar, Capri te pregunta si quieres bajar su voz (unos 8 MB: sus frases y su perfil).
- Todas sus respuestas con su voz (opcional, experimental).
- Modos de su voz (Automático, Ligero, Equilibrado, Máxima fidelidad, Personalizado), comparador A/B y opciones avanzadas (importar, verificar, quitar) en Ajustes › Ajustes de voz.

## 1.10.1

- La segunda Capri ya no da vueltas.
- Micrófono en Huawei (y otros).
- Spotify reproduce la canción.
- Se instala en Huawei y Honor.
- Apoya a Capri (opcional).
- **Animaciones más limpias:** en varias (bailar, guitarra, reírse, estirarse, escuchar, varias de los juegos…) Capri se deslizaba de lado entre un cuadro y otro.

## 1.10.0

- **Su cara nueva:** todas sus animaciones, poses y caras están redibujadas con su máscara de verdad (la placa verde con sus ojos grandes), y estrenan dos: acostada en tu teclado y con su celular cuando juegas.
- Ya no le falta un brazo.
- El chat ya no se mueve mientras escribes.
- **Bancos:** muchas apps de bancos no funcionan con otra app encima.
- Tus canciones en Spotify (opcional).
- Ya no se queda en blanco.
- **Habla en singular:** ya casi no dice «nosotros».
- **Micrófono:** en teléfonos que escuchan de a pocos segundos, se prende y apaga menos en silencio.
- Mirar tu pantalla con Groq.
- Adiós a la pantalla blanca al bailar.
- **Juega con ella:** ajedrez, buscaminas, 21, tres en raya, ping pong y piedra, papel o tijera, sin internet.
- Su memoria ya no se borra.
- Aparece de la nada.
- **Juegos cyberpunk:** la pantalla de juegos ahora es neón de Night City, con Capri mirándote desde la esquina, su máscara como ficha en tres en raya, en sus cartas y en su pala de ping pong, y un sello al final de cada partida.
- Capri juega como una rival de verdad.
- **Dos Capris:** abre dos dedos sobre ella (o dile «Capri, divídete») y salen dos.
- Usa tu celular por ti (opcional).
- **Historial de chat:** en «Tú», todo lo que le dijiste y lo que te respondió, por día y con buscador.
- Ya no se cancela tu pregunta.
- **Mensajes por WhatsApp:** «Capri, mándale a Ana por WhatsApp que ya voy».
- **Su rayo:** cuando desinstalas una app, Capri le dispara y la desintegra.
- Se viste sola (opcional).
- Ahorro de batería (opcional).
- Modo icono con más caras.
- **Te recuerda mejor:** guarda más cosas de ti, aprende tus frases y las usa de vez en cuando, y cada tanto te pregunta cómo estás.
- **Mientras escribes:** se acuesta encima del teclado; jugando, se pone con su celular.
- Su voz se puede apagar.
- **Micrófono:** arreglado el «error 12» de algunos Samsung con Android 16.
- **Mirar tu pantalla:** si tu IA no puede ver imágenes, usa otra de las tuyas que sí pueda (Gemini, Groq…).
- **Groq:** ya no elige por error un modelo de voz que pedía aceptar términos.
- Notificaciones y barra de música.

## 1.9.1

- Menos cierres y pantallas blancas.
- **OpenRouter:** mirar fotos y videos ya no falla con «algo falló».
- Modo gamer con juegos en la nube.
- Se asoma en tus notificaciones.
- **Micrófono:** ya no repite «Falló el reconocedor de voz (error 5)», recuerda cómo escucha tu teléfono y ya no suena un pitido cada vez que se prende y apaga (silencia el sonido multimedia solo un instante; nunca tus llamadas, alarmas ni notificaciones).
- **Con mouse:** si usas el teléfono con mouse, ya puedes hacerle clic a Capri.

## 1.9.0

- **Reportar un fallo:** en Ajustes, cuéntanos qué pasó y le llega directo a Emma por Discord, con la versión y el registro interno de errores de Capri (sin tu nombre, tus mensajes ni tus claves).
- Su menú en horizontal.
- **Vestuario:** el aura Sandevistan ya no se ve cortada (ahora son tres estelas limpias), las opciones de Transparencia te muestran cómo se verá, y en algunos teléfonos su vista previa ya no sale como un cuadro blanco.
- Tus clases y tu calendario.
- Su icono en las notificaciones.
- **Compártele cosas:** en cualquier app, *Compartir → Enseñárselo a Capri* con una imagen, un video o un texto.
- Te traduce la pantalla.
- Consejos para tus juegos.
- **Modo streaming:** cuando estás en vivo (TikTok, Twitch, YouTube, Kick…), lee en tu pantalla los comentarios de tus seguidores y les contesta en voz alta, como tu co-host.
- **Su acento:** en Ajustes › Háblale elige cómo suena en tu idioma: México, España, Argentina, Colombia…; estadounidense o británico; Brasil o Portugal; Francia o Quebec.
- Reacciona sola a lo que haces.
- Te escucha y se nota.
- Discord a la mano.
- Ya no se queda pillada al iniciar.
- **Menos «servidores saturados»:** con la IA gratis espera su turno en lugar de rendirse, y si la tuya está llena contesta otra de las que le diste clave, para que siempre te responda.
- **Tu cumpleaños:** de vez en cuando te pregunta cuándo es (o díselo tú: «mi cumpleaños es el 3 de mayo») y ese día te festeja: confeti, te felicita en voz alta y hace su fiesta.
- **Efecto Ciberpsicosis:** en su Vestuario › Efectos, copias rojas de ella que tiemblan a su alrededor, como el cromo tomando el control.
- Su voz ya no se activa sola al mover el teléfono.
- Si su página se congela.
- **Responde más rápido:** guarda abierta la conexión con su IA entre mensaje y mensaje y la prepara cuando abres su chat, así tu mensaje sale sin esperar a conectarse; y si un servidor se atora, prueba con otro modelo antes.
- Cambiar de pestaña ya no se traba.
- Modo ligero para teléfonos más viejos.
- **Menos cuadros grises:** su ventana gasta mucha menos memoria gráfica, que era lo que dejaba partes de ella en gris y hacía que se cerrara y abriera sola.
- El micro ya no se prende y apaga sin parar.
- Filtro «Muy estricto» más fino.
- Ajustes ordenados en tres pestañas.
- Tu cumpleaños en la app.
- **Animaciones nuevas:** te escucha con la mano en la oreja, saluda en modo streaming, sopla las velas de su pastel y hace su fiesta en tu cumpleaños.
- **Estadísticas anónimas:** una vez al día la app avisa «alguien usa Capri» con un número al azar (no el de tu teléfono), la versión, el idioma y la versión de Android, para saber cuánta gente la usa.
- Modo fantasma solo para ella.
- Se asoma en tus notificaciones (opcional).
- **Widget de Capri:** ponlo en tu pantalla de inicio con sus colores y su cara (cambia si está apagada o guardada): iniciarla, hablarle, que mire tu pantalla, vestirla y guardarla o sacarla, de un toque.
- Te escucha al pausar un video.

## 1.8.2

- Sus animaciones también con ropa puesta.
- **Más ligera:** ya no carga todas sus animaciones y toda la ropa al encenderse, sino cada cosa cuando la usa.

## 1.8.1

- El vestuario, también como pantalla de la app.
- **Arreglado:** en *Ajustes → Háblale*, los botones del filtro de ruido, de cómo hablas y de su voz no hacían nada mientras Capri estaba en tu pantalla.

## 1.8.0

- **Su vestuario:** nuevo botón *Vestirla* en el menú rápido (también en *Ajustes → Vestuario* o diciéndole «Capri, vístete»).
- **Cyberpunk: Edgerunners:** Capri es de la segunda temporada, así que el vestuario tiene su sección de la serie, con conjuntos inspirados en las dos temporadas (David, Lucy, Rebecca, Maine, Dorio, Kiwi, Pilar, Falco, Faraday, Adam Smasher, Gloria, Sasha, D., Talia Yang, Kingsley, Roman Carax, Avida y Kyoko), accesorios de la serie (la cruz de David, la máscara de Kiwi, el monohilo de Lucy, la mochila de Roman) y el efecto **Sandevistan**: estelas verdes, cian y violetas detrás de ella.
- Modo gamer más cómodo.
- **Más viva:** caras nuevas (enojada, triste, enamorada, pensativa, concentrada, aburrida, incómoda, guiño) según lo que dice, destellos nuevos cuando algo le llega, y poses nuevas: cuando se aburre se tira boca arriba, se sienta abrazando las rodillas o se recarga en la orilla de la pantalla; se duerme hecha bolita y te saluda cuando la llamas.
- Animada cuadro por cuadro, como anime.
- Te cuida a ti y a tu teléfono.
- Ya no habla de sí misma cuando mira tu pantalla.
- Qué IA puede ver tu pantalla.
- «La IA está saturada», mucho menos.
- Comandos de voz que sí hacen algo.
- Su voz y sus oídos, a tu gusto.
- Agarrarla ya no falla.
- «Repetir la bienvenida» ya no rompe nada.
- **Arreglado:** el error «messages… content must be a string» al mirar tu pantalla con un modelo de Groq que no ve imágenes.
- Y un secreto.

## 1.7.1

- **Menú rápido:** al mantenerla presionada ahora sale un menú corto con lo que más usas: hablar, que mire tu pantalla, teletransporte, satélite, guardarla, algunos movimientos (brincar, girar, estirarse…) y sus modos como interruptores (en vivo, fantasma, ícono, sin gravedad, gamer).
- **Ajustes más claros:** el menú completo está ordenado por secciones (su IA, ella, tu teléfono, más) y el fondo se oscurece (y se difumina en Android 12 o más nuevo), así se lee encima de cualquier app.
- Modelo de IA en dos pasos.
- Su panel ya no sale sin fondo en teléfonos más viejos.
- Con clave de Gemini contesta mucho más rápido.

## 1.7.0

- **Modo ícono:** en la pantalla solo queda su máscara verde, con los ojos abiertos, y desde ahí sigue comentando (lo que ve en tu pantalla, porras en el modo gamer, su chat, alguna frase de vez en cuando).
- **Sin gravedad:** se queda justo donde la pongas, aunque sea en el aire.
- **Te recuerda:** después de una charla, Capri apunta lo importante de ti (lo que te gusta, la gente de la que le hablas, lo que te está pasando, cómo te fue) y la próxima vez se acuerda, así que sigue donde se quedaron en vez de empezar de cero.
- **IA de NVIDIA:** ahora puedes ponerle una clave gratis de NVIDIA (build.nvidia.com), con muchos modelos para escoger.
- **Más idiomas:** en *Ajustes → Idioma · Language* eliges Automático, Español, English, Français, Português o Русский, para la app y para lo que dice ella.
- Nueva pestaña Comunidad.
- Comenta lo que ves.
- Ahora sí ve tu pantalla con más IAs.
- Ya no desaparece al llegar una notificación.
- El teclado ya no se cierra solo.
- Se conecta en teléfonos más viejos.
- **Errores entendibles:** en vez de mensajes técnicos como «messages content must be a string» o «signal perdido», te dice con palabras normales qué pasó.
- **Chat de voz:** si la IA tarda en contestar, te dice en voz alta que lo está pensando, en vez de quedarse callada.

## 1.6.2

- Únete a la comunidad.

## 1.6.1

- El modo gamer automático ahora sí nota cuando sales del juego.
- En *Ajustes → Registro* queda anotado qué app ve enfrente y cuándo entra o sale del modo gamer, por si algún juego no se detecta bien.

## 1.6.0

- **Modo gamer (idea de la misma Capri):** para cuando juegas.
- Modo gamer automático (opcional).

## 1.5.1

- Ya no se pausan tus videos ni tu música.
- Botón «Pegar» para tu clave de IA.
- La clave puesta desde la app ya no se queda pidiendo otra.
- Barra de música a tu gusto.
- **Avisos más arriba:** las tarjetas de tus notificaciones ya no salen a media pantalla, sino arriba, justo donde Capri todavía se puede subir.
- Capri ya no se pierde.
- Su notificación, más limpia.

## 1.5.0

- Capri ya no sale disparada.
- **Elige su tamaño:** en *Ajustes → Capri en tu pantalla*, de mini a enorme.
- **Modo fantasma:** Capri sigue en tu pantalla pero no se puede tocar y no estorba: tus toques pasan a la app de abajo, como un shimeji fantasma.
- **Más movimiento:** ya no se queda parada.
- Capri ve tu pantalla.
- El chat ya no se congela.
- Elige mejor modelo solita.
- Tu clave de IA ya no se borra.
- Habla más como Capri.

## 1.4.1

- Ya no hay zonas muertas junto a Capri.
- Actualizar desde la app en más teléfonos.

## 1.4.0

- **Tarjetas con animación:** los avisos de tus notificaciones entran deslizándose con un glitch y se van igual, ya no aparecen y desaparecen de golpe.
- La barra de música ya no está siempre.
- **Nueva pestaña «Comandos»:** todo lo que le puedes pedir a Capri, en voz alta o escrito en su chat, con ejemplos.
- Actualiza desde la app otra vez.
- Aviso del sistema cuando hay versión nueva.
- **Novedades plegadas:** cada versión se muestra cerrada, con cuántos cambios trae; tócala para leerla.
- **Háblale más fluido:** cuando solo dices «Capri», te contesta en su panel sin hablar, para no taparte lo que dices después, y espera un poco más a que termines la frase.

## 1.3.1

- **Arreglo de «Háblale»:** Capri no reaccionaba al decirle «Capri…».
- Te contesta en voz alta aunque el teléfono esté en silencio.
- Ves qué está oyendo.
- Ya no se puede quedar trabada después de un comando que tarda en responder.

## 1.3.0

- **Háblale:** di «Capri» y lo que quieras, como a un asistente.
- Permiso de micrófono opcional.
- Hecha para el teléfono.
- Nueva cara para la app.
- Ya no choca con la barra de notificaciones.
- **Ajustes más limpios:** el registro técnico ya no aparece; es solo para desarrollo.

## 1.2.0

- **Más ligera:** Capri ocupa unos 50 MB menos de RAM.
- Menos batería en reposo.
- Cuando a Android le falta memoria.
- Todo se ve y funciona igual que antes.

## 1.1.1

- **Más segura:** Capri ya no pide el permiso de *instalar apps*.
- **Código legible:** el APK ya no ofusca los nombres de su código, así cualquiera (y cualquier antivirus) puede ver qué hace.
- **Apps de banco:** algunas (como Nu) bloquean el acceso si una app puede ver tus notificaciones.

## 1.1.0

- Tarjeta de música a tu gusto.

## 1.0.0

- **Numeración propia:** Capri Android estrena sus propias versiones, empezando por la 1.0.0.
- Trae todo lo de la versión anterior: bienvenida animada, barra de píldora y el arreglo del teclado.

## 0.5.1-android.9

- **Bienvenida animada:** la primera vez que abres la app, Capri arranca con su intro, te pregunta cómo quieres que te llame, te ayuda a conectar su IA y te explica para qué sirve cada permiso.
- Barra de píldora abajo.
- Cambia cómo te llama.
- **Arreglo del teclado:** Capri se ponía encima del teclado y se quedaba con tus toques, así que no podías escribir.

## 0.5.1-android.8

- Cambios claros en cada versión.
- Capri te avisa de las actualizaciones.
- **Todo en español:** el repositorio, las versiones y este registro.

## 0.5.1-android.7

- **Gira contigo:** al girar la pantalla, Capri da una vuelta y se recoloca; si estaba sentada o asomada, se teletransporta al mismo sitio de la pantalla girada.

## 0.5.1-android.6

- **Arreglo:** la tarjeta de música se salía por abajo en algunos teléfonos y sus botones no se podían usar.
- Guiños en el panel de notificaciones.

## 0.5.1-android.5

- Actualizaciones desde la app.

## 0.5.1-android.4

- Tu música y tus notificaciones.

## 0.5.1-android.3

- Su IA sin terminal.

## 0.5.1-android.2

- **Arreglo:** Capri no aparecía al iniciarla.
- La pantalla de la app, con los colores y las fuentes de Capri, y un *Registro* para ver qué falla.

## 0.5.1-android.1

- Primera versión de Capri para Android.
