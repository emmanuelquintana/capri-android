"""
Nombres de Capri 9.12.0: candidatos para REGRABAR los 35 nombres de 9.11.0 que Whisper no reconoció.

Solo cambia lo que se manda a Fish Audio. El clip conserva su id (name.<slug>.neutral) y su texto de siempre («Jorge.»),
porque la app encuentra el clip por ese texto. Por eso cada lista tiene variantes ortográficas o de signos que Fish
pronuncia como el nombre, pero que no alteran el id ni el texto del manifest.

Criterio de aceptación (frases_9_12_0.py): Whisper transcribe el audio, se compara contra el NOMBRE ORIGINAL
(no contra el candidato) con similitud normalizada >= 0,6. Se prueba cada candidato en orden, 1 intento cada uno;
se queda el primero que pasa. Si ninguno pasa se reintenta una vez el mejor y, si sigue bajo, se queda el mejor
y se anota en informe.txt.

Regla general: nada de frases portadoras («Me llamo…»), porque el clip debe sonar solo como el nombre.
"""
import re
import unicodedata

VERSION = "9.12.0"

# es-MX: 14 nombres. Lo que Whisper oyó en 9.11.0 entre paréntesis.
CANDIDATOS = {
    # Jorge (oyó «¿Por qué?»): con una sola sílaba fuerte Fish se va a «¿por qué?». Se prueban signos y la jota
    # escrita como suena en México (Jórje / Jorje), sin cambiar de nombre.
    ("es-MX", "Jorge"): ["Jorge.", "¡Jorge!", "Jorge, Jorge.", "Jórje.", "Jorje."],
    # Xavi (oyó «Chabi»): en español se dice «Javi» (jota), que es como lo dice el público mexicano. Whisper
    # debería oír «Javi»: similitud 0,8 contra «xavi». «Xavi» escrito igual va de último.
    ("es-MX", "Xavi"): ["Javi.", "¡Javi!", "Javi, Javi.", "Xavi.", "Shavi."],
    # Kike (oyó «¡Tique!»): Fish leyó la k como t. «Kike» va primero; «Quique» es la otra grafía usual del mismo nombre.
    ("es-MX", "Kike"): ["Kike.", "¡Kike!", "Kike, Kike.", "Quique.", "Ki-ke."],
    # Teo (oyó «¡Pel!»): el acento marca la sílaba tónica («Téo») y evita que la o se pierda al final.
    ("es-MX", "Teo"): ["Téo.", "¡Teo!", "Teo, Teo.", "Te-o."],
    # Gil (oyó «¡Fing!»): la g ante i se pronuncia como jota en español; se prueba «Jil» (la jota) y «Guil».
    ("es-MX", "Gil"): ["Gil.", "¡Gil!", "Gil, Gil.", "Jil.", "Guil."],
    # Lu (oyó «¡Lo!»): nombre de dos letras, se pierde la u. Se alarga con signos y con acento.
    ("es-MX", "Lu"): ["Lu.", "¡Lu!", "Lu, Lu.", "Lú.", "Luu."],
    # Miriam (oyó «¡Medium!», por la palabra inglesa): forzamos la pronunciación española con la acentuación de México.
    ("es-MX", "Miriam"): ["Miriam.", "¡Miriam!", "Miriam, Miriam.", "Mirian.", "Mi-riam."],
    # Xóchitl (oyó «¡Show cheek!», lectura inglesa): en náhuatl/mexicano se dice «Sóchitl». Se escribe así para Fish.
    ("es-MX", "Xóchitl"): ["Sóchitl.", "¡Sóchitl!", "Sóchitl, Sóchitl.", "Sochítl.", "Xóchitl."],
    # Itziar (oyó «¡It's the end!», lectura inglesa): es vasco, se dice «Itsiar» (la z suena ts).
    ("es-MX", "Itziar"): ["Itsiar.", "¡Itsiar!", "Itsiar, Itsiar.", "Itxiar."],
    # Leire (oyó «¡Ladie!»): en español se lee «Leyre» con y suave. Whisper oirá «Leyre»: similitud 0,8 contra «leire».
    ("es-MX", "Leire"): ["Leyre.", "¡Leyre!", "Leyre, Leyre.", "Léire.", "Leire."],
    # Odette (oyó «¿Ode?»): el final «-ette» se pierde. «Odet» es la versión corta y se oye completa.
    ("es-MX", "Odette"): ["Odet.", "¡Odette!", "Odette, Odette.", "Odét.", "Odette."],
    # Lulú (oyó «¡Lolo!»): la u tónica final se lee como o. Se acentúa para forzar «lu-LÚ».
    ("es-MX", "Lulú"): ["Lulú.", "¡Lulú!", "Lulú, Lulú.", "Lulu.", "Lu-lú."],
    # Ivonne (oyó «¡Ibon!»): la doble n y la e final se confunden. «Ivón» (como se dice en México) se oye como el nombre.
    ("es-MX", "Ivonne"): ["Ivón.", "¡Ivón!", "Ivón, Ivón.", "Ivone.", "Ivonne."],
    # Yazmín (oyó «Jasmine?», en inglés): la y se lee como j inglesa. Se prueba «Yasmín», que es como lo dice el público.
    ("es-MX", "Yazmín"): ["Yasmín.", "Jazmín.", "¡Yasmín!", "Yazmín.", "Yasmín, Yasmín."],
    # en-US: 21 nombres (Whisper oyó lo indicado entre paréntesis en 9.11.0).
    # Paul (oyó «Paw»): la l final se pierde. «Pawl» se pronuncia igual y Whisper lo transcribe con la l.
    ("en-US", "Paul"): ["Paul.", "Pawl.", "¡Paul!", "Paul, Paul.", "Pall."],
    # Willie (oyó «Really?»): la lectura de «Willie» se confunde con palabras cortas. «Willy» y «Wiley» son grafías cercanas.
    ("en-US", "Willie"): ["Willie.", "Willy.", "¡Willie!", "Wiley.", "Willie, Willie."],
    # Juan (oyó «One.»): la voz en-US lee «Juan» como un número. «Wahn» es la pronunciación hispana; el candidato
    # sigue siendo el nombre si Whisper lo transcribe como «Juan» (la prueba compara contra «juan»).
    ("en-US", "Juan"): ["Juan.", "Wahn.", "¡Juan!", "Juan, Juan.", "Hwahn."],
    # Ben (oyó «Then»): la e se abre hacia «th». Con signos (¡Ben!) y con la e acentuada se oye «Ben».
    ("en-US", "Ben"): ["Ben.", "¡Ben!", "Ben, Ben.", "Bén.", "Benn."],
    # Ed (oyó «and»): palabra demasiado corta; «Edd» y la exclamación dan una sílaba más firme.
    ("en-US", "Ed"): ["Ed.", "¡Ed!", "Ed, Ed.", "Edd."],
    # Chuy (oyó «Chai»): la u se lee como ai. «Chooey» es la lectura hispana en inglés.
    ("en-US", "Chuy"): ["Chuy.", "¡Chuy!", "Chuy, Chuy.", "Chooey."],
    # Enrique (oyó «then we gay»): se fragmenta en varias palabras. Se separa con guiones y se prueba la grafía «Enrike».
    ("en-US", "Enrique"): ["Enrique.", "¡Enrique!", "Enrique, Enrique.", "En-ree-kay.", "Enrike."],
    # Lalo (oyó «Hello.»): la l inicial se pierde. Se separa en dos sílabas para que Fish la lea «La-lo».
    ("en-US", "Lalo"): ["Lalo.", "¡Lalo!", "Lalo, Lalo.", "Lah-lo."],
    # Chino (oyó «She know.»): la ch se oye como sh. «Chee-no» fuerza la lectura hispana.
    ("en-US", "Chino"): ["Chino.", "¡Chino!", "Chino, Chino.", "Chee-no."],
    # Dom (oyó «Dumb.»): la o se lee como u. «Dahm» y «Dohm» fuerzan la vocal abierta.
    ("en-US", "Dom"): ["Dom.", "Dahm.", "¡Dom!", "Dom, Dom.", "Dohm."],
    # Kathryn (oyó «Catherine.»): Whisper la asocia con la forma larga. «Kath-rin» se oye más corta y «Cathryn» es
    # una grafía cercana (1 letra de diferencia con «Kathryn»).
    ("en-US", "Kathryn"): ["Kathryn.", "Kath-rin.", "¡Kathryn!", "Kathryn, Kathryn.", "Cathryn."],
    # Abigail (oyó «I'll be there in a minute.»): Fish se fue por otra frase. Con la palabra suelta y separada en
    # sílabas se queda en el nombre.
    ("en-US", "Abigail"): ["Abigail.", "¡Abigail!", "A-bi-gail.", "Abbigail.", "Abigayle."],
    # Ginny (oyó «Again II»): la G inglesa suave se lee como «Jinny», que es la forma usual del nombre.
    ("en-US", "Ginny"): ["Ginny.", "Jinny.", "¡Ginny!", "Ginny, Ginny."],
    # Dale (oyó «Damn»): la a se abre hacia «am». «Dayle» fuerza el diptongo del nombre.
    ("en-US", "Dale"): ["Dale.", "Dayle.", "¡Dale!", "Dale, Dale."],
    # Hugh (oyó «you»): el nombre es /hjuː/, casi una sola vocal. Se escribe «Hyoo» (la pronunciación) y «Hew».
    ("en-US", "Hugh"): ["Hugh.", "Hyoo.", "¡Hugh!", "Hugh, Hugh.", "Hew."],
    # Otis (oyó «Oh, this»): la t y la i se oyen como frase. Con guion («Oh-tis») Fish lo lee como una palabra.
    ("en-US", "Otis"): ["Otis.", "Oh-tis.", "¡Otis!", "Otis, Otis."],
    # Hal (oyó «How?»): la a corta y la h inicial se pierden. «Hahl» alarga la vocal; «Hall» es la grafía más cercana.
    ("en-US", "Hal"): ["Hal.", "Hahl.", "¡Hal!", "Hal, Hal.", "Hall."],
    # Wyatt (oyó «Why it?»): la t final se une a la i. «Why-at» separa las dos sílabas.
    ("en-US", "Wyatt"): ["Wyatt.", "Why-at.", "¡Wyatt!", "Wyatt, Wyatt."],
    # Annette (oyó «And that...»): la doble n se pierde y la e final se queda muda. «Anet» es la forma corta del nombre.
    ("en-US", "Annette"): ["Annette.", "Anet.", "¡Annette!", "Annette, Annette.", "A-net."],
    # Erin (oyó «Aaron?»): la e inicial se lee como a. «Eh-rin» fuerza la e abierta del nombre.
    ("en-US", "Erin"): ["Erin.", "Eh-rin.", "¡Erin!", "Erin, Erin.", "Aerin."],
    # Hospital (oyó «Hashtag»): palabra de contacto; Fish la sustituyó por una palabra conocida. Se prueba la
    # separación en sílabas y la interrogación.
    ("en-US", "Hospital"): ["Hospital.", "¡Hospital!", "Hospital, hospital.", "Hos-pi-tal.", "Hospital?"],
}

ORDEN = [("es-MX", n) for n in ("Jorge", "Xavi", "Kike", "Teo", "Gil", "Lu", "Miriam", "Xóchitl", "Itziar",
                                 "Leire", "Odette", "Lulú", "Ivonne", "Yazmín")] + \
        [("en-US", n) for n in ("Paul", "Willie", "Juan", "Ben", "Ed", "Chuy", "Enrique", "Lalo", "Chino", "Dom",
                                 "Kathryn", "Abigail", "Ginny", "Dale", "Hugh", "Otis", "Hal", "Wyatt", "Annette",
                                 "Erin", "Hospital")]


def plain(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[\W_]+", " ", s).strip()


def slug(s: str) -> str:
    return plain(s).replace(" ", "_")
