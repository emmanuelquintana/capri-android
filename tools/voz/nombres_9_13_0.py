"""
Nombres de Capri 9.13.0: 18 nombres que siguen dudosos tras 9.12.0, con candidatos NUEVOS para regrabarlos.

Solo cambia lo que se manda a Fish Audio. El clip conserva su id (name.<slug>.neutral) y su texto de siempre («Kike.»),
porque la app encuentra el clip por ese texto. Por eso cada lista tiene variantes ortográficas o de signos que Fish
pronuncia como el nombre, pero que no alteran el id ni el texto del manifest.

Criterio de aceptación (frases_9_13_0.py): Whisper transcribe el audio, se compara contra el NOMBRE ORIGINAL
(no contra el candidato) con similitud normalizada >= 0,6. Se prueba cada candidato en orden, 1 intento cada uno;
se queda el primero que pasa. Si ninguno pasa, se reintenta una vez el mejor y, si sigue bajo, se queda el mejor
y se anota en informe.txt.

Ningún candidato repite los de 9.12.0 (nombres_9_12_0.py); eso lo comprueba --check.
Regla general: nada de frases portadoras («Me llamo…»), porque el clip debe sonar solo como el nombre.
"""
VERSION = "9.13.0"

# es-MX: 7 nombres (los que quedaron en espera tras 9.12.0). Lo que Whisper oyó en 9.11.0 entre paréntesis.
CANDIDATOS = {
    # Xavi (oyó «Chabi»; en 9.12.0 se probó «Javi»): otra lectura de la x y el nombre hermano «Xabi» (diminutivo vasco).
    ("es-MX", "Xavi"): ["Xabi.", "Xavi!", "Xavi, Xavi.", "Ja-vi.", "Savi.", "Chavi.", "Xavy.", "Jabi.", "Xa-vi."],
    # Kike (oyó «¡Tique!»; en 9.12.0 se probó «Quique»): signos, guion suave y otras grafías de la k.
    ("es-MX", "Kike"): ["Kique.", "Quike.", "Kiké.", "Quiké.", "¡Quique!", "Kike!", "Ki-que.", "Kike, Quique.", "Quiqué."],
    # Xóchitl (oyó «¡Show cheek!»; en 9.12.0 se probó «Sóchitl»): sílabas separadas y la x sin acento.
    ("es-MX", "Xóchitl"): ["So-chitl.", "Sóchil.", "Shóchitl.", "Xóchil.", "¡Xóchitl!", "Xóchitl, Xóchitl.", "Chóchitl.",
                           "Xochitl.", "Sóchitl!"],
    # Itziar (oyó «¡It's the end!»; en 9.12.0 se probó «Itsiar»): la z del vasco con y sin acento, y el guion.
    ("es-MX", "Itziar"): ["Itzi-ar.", "Itzíar.", "Its-iar.", "Itsyar.", "Iciar.", "Itxíar.", "¡Itziar!", "Itsiár.", "Itzí-ar."],
    # Leire (oyó «¡Ladie!»; en 9.12.0 se probó «Leyre»): la i inicial con guion y la e final acentuada.
    ("es-MX", "Leire"): ["Leire!", "Léyre.", "Lei-re.", "Le-yre.", "Leyra.", "Lay-re.", "¡Leire!", "Leire, Leire.", "Leiré."],
    # Odette (oyó «¿Ode?»; en 9.12.0 se probó «Odet»): la e final y la t doble con otras grafías.
    ("es-MX", "Odette"): ["Odete.", "Odett.", "O-dett.", "¡Odet!", "Odette!", "Odet, Odet.", "Odé-te.", "Odetté."],
    # Ivonne (oyó «¡Ibon!»; en 9.12.0 se probó «Ivón»): la v y la y de otras grafías del nombre.
    ("es-MX", "Ivonne"): ["Ivone!", "Ivo-ne.", "Ibón.", "Yvonne.", "Yvon.", "Ivonn.", "Ivón!", "Ivonne, Ivonne.", "Yvón."],
    # en-US: 11 nombres (Whisper oyó lo indicado entre paréntesis en 9.11.0).
    # Paul (oyó «Paw»; en 9.12.0 se probó «Pawl»): la l final con otras grafías y la forma corta «Pal».
    ("en-US", "Paul"): ["Pol.", "Poll.", "Pahl.", "Paul!", "Pa-ul.", "Porl.", "Paull.", "Pal."],
    # Willie (oyó «Really?»; en 9.12.0 se probó «Willy» y «Wiley»): otras grafías cortas y la i final.
    ("en-US", "Willie"): ["Wili.", "Wilie.", "Wil-lie.", "Wylie.", "Willi.", "Willie!", "Will-ee.", "Wily."],
    # Juan (oyó «One.»; en 9.12.0 se probó «Wahn» y «Hwahn»): la w inicial y la j inglesa con otras grafías.
    ("en-US", "Juan"): ["Wan.", "Hwan.", "Huan.", "Jwan.", "Whan.", "Juan!", "Ju-an.", "Ju-an!"],
    # Ben (oyó «Then»; en 9.12.0 se probó «Bén» y «Benn»): la e cerrada con otras grafías y con repetición.
    ("en-US", "Ben"): ["Behn.", "Bem.", "Bain.", "Bean.", "Ben!", "B-en.", "Bin.", "Ben, Ben, Ben."],
    # Lalo (oyó «Hello.»; en 9.12.0 se probó «Lah-lo»): la l inicial con otras separaciones y alargamientos.
    ("en-US", "Lalo"): ["La-lo.", "Lah-loh.", "Lalo!", "Lalow.", "Lall-o.", "Lah lo.", "La lo.", "Lalloh."],
    # Dom (oyó «Dumb.»; en 9.12.0 se probó «Dahm» y «Dohm»): la o abierta con otras grafías.
    ("en-US", "Dom"): ["Dam.", "Doom.", "Dawm.", "Dum!", "Dom!", "D-om.", "Domm.", "Do-om."],
    # Kathryn (oyó «Catherine.»; en 9.12.0 se probó «Kath-rin» y «Cathryn»): la forma corta y otras grafías.
    ("en-US", "Kathryn"): ["Kathrin.", "Katryn.", "Katheryn.", "Kath-ryn.", "Kathryn!", "Kay-thrin.", "Kathryne.",
                           "Kat-rin."],
    # Abigail (oyó «I'll be there in a minute.»; en 9.12.0 se probó «A-bi-gail» y «Abigayle»): sílabas y grafías cercanas.
    ("en-US", "Abigail"): ["Abigale.", "Abigal.", "Ab-i-gail.", "Abi-gail.", "Abigail!", "Abigayl.", "Ab-ih-gail.",
                           "Abbie-gail."],
    # Dale (oyó «Damn»; en 9.12.0 se probó «Dayle»): el diptongo con otras grafías y la a larga.
    ("en-US", "Dale"): ["Dail.", "Daile.", "Dael.", "Dayl.", "Dale!", "Da-le.", "Daly.", "Dah-le."],
    # Hugh (oyó «you»; en 9.12.0 se probó «Hyoo» y «Hew»): la h aspirada con otras grafías.
    ("en-US", "Hugh"): ["Hue.", "Hyu.", "Hew!", "Hyew.", "Hu-gh.", "Hughh.", "Hewe.", "Hugh!"],
    # Hal (oyó «How?»; en 9.12.0 se probó «Hahl» y «Hall»): la a corta y la h inicial con otras grafías.
    ("en-US", "Hal"): ["Hal!", "Haal.", "Ha-al.", "Hel.", "Hall!", "Ha-l.", "Hal-l.", "Hahal."],
}

# Orden de grabación: (idioma, nombre original). El texto del clip es siempre «<nombre>.».
ORDEN = [("es-MX", n) for n in ("Xavi", "Kike", "Xóchitl", "Itziar", "Leire", "Odette", "Ivonne")] + \
        [("en-US", n) for n in ("Paul", "Willie", "Juan", "Ben", "Lalo", "Dom", "Kathryn", "Abigail", "Dale", "Hugh",
                                 "Hal")]
