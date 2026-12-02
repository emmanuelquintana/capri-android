# Changelog (Deutsch)

Dasselbe wie CHANGELOG.md (Spanisch, das Original), auf Deutsch: Die App zeigt es, wenn sie auf Deutsch ist.

## 1.13.0

- **Chromebook:** Capri passt sich den Fenstern und der Tastatur von Chromebooks an.
- **Kick und TikTok im Live-Modus, ohne Schlüssel:** Füge den Link deines Kick-Kanals oder deinen TikTok-@Namen ein, und Capri liest deinen Live-Chat, genau wie bei Twitch. Antwortet TikTok nicht, liest sie die Kommentare wieder auf deinem Bildschirm.
- **Neu geordnete Menüs und Suche:** Oben in der App gibt es eine Suche, die alles findet (Einstellungen, Funktionen, Befehle, Outfits …) und dich direkt dorthin bringt, mit geöffneter Karte. Die Karten unter Funktionen und in langen Einstellungsseiten sind jetzt eingeklappt und zeigen nur Namen und eine Zeile – so siehst du alles auf einen Blick. Die Befehle sind nicht mehr im unteren Menü (unter Neues gibt es einen auffälligen Knopf), der Player steht direkt vor den Einstellungen, und die Einstellungen sind immer ganz hinten. Der Community-Shop steht jetzt zuerst unter Anpassen und auch unter Neues, und die Tour durch das Neue zeigt jetzt den Sicherheits-Scanner und den Shop.
- **Sicherheitsscanner (Funktionen):** prüft deine Apps und jede gewählte Datei, ohne gefährliche Berechtigungen zu verlangen (Banken vertrauen Capri weiter). Er liest die Warnzeichen jeder App (nicht aus einem Store, Bedienungshilfen-Dienst, Geräteadministrator, liest SMS…) und fragt, wenn du deinen eigenen kostenlosen VirusTotal-Schlüssel einfügst, ob bekannte Scanner die App oder Datei melden: Nur der Fingerabdruck (SHA-256) wird gesendet, nie die Datei. Er löscht oder blockiert nichts; du entscheidest in den Android-Einstellungen. Er ist kein vollständiger Virenscanner.
- Fix: Das Wählen einer Datei für den Chat und das Hochladen eines Skins nutzten denselben internen Code und konnten verwechselt werden.
- **Versteht dich viel besser:** Was ihre passiven Ohren (kleines Offline-Modell) hören, wird noch einmal von der Spracherkennung des Handys transkribiert, die viel genauer ist, mit festgelegter Sprache und deinen Befehlen als Hinweis; das Mikrofon hebt leise Stimmen selbst an. Wenn dein Handy das nicht kann, funktioniert es wie zuvor.
- **Schärferes Gehör, mit deinem Schlüssel (optional):** In den Spracheinstellungen kannst du einschalten, dass deine Bitte nach ihrem Namen von einem Whisper-Modell in der Cloud mit deinem eigenen Groq-Schlüssel (kostenlos) oder OpenAI-Schlüssel geschrieben wird. Nur der Ton dieser Bitte verlässt das Handy, nie das passive Zuhören, und es geht auf jedem Android. Wenn es scheitert, läuft alles wie zuvor.
- **Falsch verstandene Befehle, verziehen:** Schreibt der Erkenner „maja el volumen“ oder „alo whatsapp“, bringt Capri es zum ähnlichsten Befehl (Uhrzeit, Datum, Musik, Lautstärke, Taschenlampe, Wetter, Apps öffnen), wenn der Text so nicht verstanden wird, ohne anzutasten, was für ihre KI gedacht ist.
- **Kleiderschrank erneuert:** vier neue Weihnachts-Outfits (Weihnachtspullover, Rentier, Weihnachtsmann und Nussknacker) und Filter nach Kategorie (Alltag, Anime, Fantasy, Gamer, Cyberpunk, Weihnachten). Neues trägt ein «Neu»-Label, und die Personalisieren-Karte zählt und zeigt Outfits und Accessoires von selbst, alles Neue im Kleiderschrank erscheint dort.
- **Weihnachts-Accessoires für jedes Outfit:** Rentiergeweih mit Lichtern, Nussknacker-Hut, Schneekrone, Bommelmütze, Lichterkette, Zuckerstange und Geschenk.
- **Neue bewegte Effekte:** Schnee, Lichterkette, Sterne, Herzen, Blütenblätter, Code-Regen und Glitch. Auren sind jetzt komplett in der Vorschau zu sehen (vorher abgeschnitten) und haben je einen Namen.
- **Outfits, die falsch aussahen:** Bei der Dämonenjägerin (und anderen) ist der Rock nicht mehr rechteckig abgeschnitten und es hängt kein loses Stück daneben; die Vorschaubilder sind scharf.
- **Deinen Skin einsenden geht per Web-Formular:** Der Button im Store und bei «Erschaffe deine eigene Capri» öffnet die Seite, um deinen Entwurf mit deinen Credits zu schicken; Emma muss ihn nur freigeben.
- **Dein Konto speichert mehr:** Die Community-Skins, die du hinzugefügt hast, kommen auf einem neuen Handy von selbst zurück, samt Kleiderschrank und Effekten.
- **✨ Neu**
- Die neuen Einstellungen wandern jetzt mit deinem Konto: Weihnachtsmodus, Pronomen und Persönlichkeit, Nachrichten des Tages, Musik-App und Player, Cloud-Stimme (Dienst, Modell und Stimme, nie deine Schlüssel) und die Now Bar. Was vom jeweiligen Handy abhängt (gewählte Apps, Home Assistant, Schlüssel, Leistung), bleibt auf ihm.
- Ihre Stimme spricht schneller: Die Verbindung zu Fish Audio und ElevenLabs wird geöffnet, während ihre KI schreibt, und der nächste Satz wird angefordert, während der aktuelle läuft – ohne Pausen dazwischen.
- Wähle Apps für Capris Hinweise und schalte Nicht stören ein, wenn du Ruhe möchtest.
- Importiere heruntergeladene Musik und frage nach Titel und Interpret. Fehlt ein Lied in der Bibliothek, versucht Capri den gewählten Dienst.
- Capri kann ein lokales Modell nach RAM und freiem Speicher auswählen.
- Verbinde YouTube Live mit deinem Schlüssel für den Chat; Twitch liest du, indem du nur den Link einfügst, ohne Schlüssel; TikTok nutzt weiterhin den Bildschirm.
- Teste fortlaufende Gespräche auf Android; Unterbrechung hängt von der Echo-Unterdrückung des Geräts ab.
- Schalte Animationen aus, damit Capri still bleibt und Dialoge und Bedienelemente verfügbar sind.
- **Community-Shop für Skins:** in ihrem Kleiderschrank öffnet ein neuer Knopf Skins aus der Community. Bei jedem steht, wer ihn entworfen hat und ob mit KI oder von Hand gezeichnet, und du kannst ihm dein Herz geben. Sortiere nach beliebtesten oder neuesten. Gezeigt wird nur eine leichte Vorschau: Der ganze Skin wird erst geladen, wenn du ihn hinzufügst, und bleibt dann bei ihren Outfits.
- Updates und Sprachmodelle werden strenger geprüft. Kopple deine Termux-Hooks einmal neu. Statistiken sind optional und Ollama auf anderen Geräten nutzt HTTPS.
- **Musik, Spracherkennung und Einstellungen.** Füge lokale Dateien hinzu oder verbinde Spotify Connect. Suche in TIDAL und Deezer. Capri wartet bei Sprechpausen länger. Einstellungen sind durchsuchbar.
- **Spotify verbindet sich jetzt wirklich:** Die Weiterleitungsadresse ist nun `capri://spotify-callback` (die alte lehnte Spotify als „nicht sicher“ ab) und führt von selbst zurück zu Capri. Die Verbindungsanleitung wurde neu gestaltet und wird nicht mehr von der Tab-Leiste verdeckt.
- **Neuer Player:** Der Musik-Tab ist jetzt nur noch der Player (mit Capris Gesicht), lädt deine Spotify-Playlists und Likes, und die Steuerung reagiert sofort. Schlüssel, Verbindung und Anleitung findest du unter Einstellungen › Player.
- **Musik im Spotify-Stil, mit Capri:** Deine Playlists sind große Cover-Karten, eine Liste zeigt ihre Titel und ein Titel öffnet den großen Player mit ihr daneben. „Ändere die Musik zu …“ funktioniert jetzt per Sprache und Chat, und Spotify spielt immer auf diesem Gerät, nicht auf einem anderen deines Kontos.
- **Twitch im Live-Modus:** Füge den Link deines Twitch-Kanals ein (ohne Schlüssel) und Capri liest den Chat. YouTube Live geht auch, mit deinem Schlüssel.
- **Capri, deine Assistentin:** „Mach das Licht aus“, „schalte den Ventilator im Wohnzimmer ein“, „stell die Klimaanlage auf 22 Grad“, „öffne die Jalousien“. Verbinde Home Assistant unter Einstellungen › Smart Home (Alexa, Google Home, Hue, IKEA, Tuya und mehr hängen an Home Assistant; einen anderen offenen Weg gibt es nicht). Dein Token bleibt versiegelt auf deinem Handy.
- **Anrufe per Sprache:** „Ruf Mama an“, „ruf Ana an“, „ruf 555… an“. Sie sucht den Namen in deinen Kontakten (wenn du es unter Du › Deine Kontakte erlaubst), verzeiht Erkennungsfehler und öffnet das Telefon mit fertiger Nummer; du tippst nur auf Anrufen.
- **Wecker und Timer per Sprache:** „Stell einen Wecker auf 7 Uhr“, „weck mich um 6:30“, „Timer 5 Minuten“. Sie werden in der Uhr-App deines Handys gestellt, in 9 Sprachen; im Chat tippen geht auch.
- **Nachrichten des Tages von selbst:** Ab und zu erzählt Capri statt einer beliebigen Bemerkung laut eine Schlagzeile des Tages (Google News in deiner Sprache, ohne Konto). Ausschalten unter Einstellungen › Nachrichten des Tages.
- **Versteht deine Befehle viel besser:** Wenn die Erkennung das Verb verstümmelt oder ein überflüssiges Wort voranstellt, versteht Capri trotzdem, was du meinst. Sie probiert alle gehörten Varianten und nimmt die, die ein Befehl ist; Befehle laufen auf dem Handy, ohne KI. Beim ersten Einschalten des Weihnachtsmodus sagt sie „Frohe Weihnachten, choom!“.
- **Mehr Wege, alles zu sagen:** Pause, nächstes Lied, Lautstärke, Nachrichten und Abspielen werden jetzt auch auf Deutsch, Italienisch, Japanisch und Vietnamesisch verstanden, und mit „ich möchte hören…“. Capri gibt der Erkennung die Wörter ihrer Befehle vor, damit sie öfter richtig liegt (nur feste Wörter, nichts von dir).
- **Das Wetter, gesprochen:** „Wie ist das Wetter?“, „Regnet es morgen?“ (Open-Meteo, ohne Konto); sag ihr „meine Stadt ist …“.
- **Versteht dich besser:** Sie ignoriert „bitte“, „kannst du …?“, „hey“ und korrigiert Namen, die die Erkennung falsch schreibt (spoti fai, wasap, you tube …). Geräusche, die keine Stimme sind, lösen nichts mehr aus.
- **Twitch ohne externen Dienst:** Capri verbindet sich anonym und nur lesend mit dem Chat deines Kanals.
- **Musik:** Die Wiedergabeleiste lässt sich kompakt machen und verschieben (wird gemerkt). Neue Option: YouTube Music, öffnet den Song direkt abspielend.
- **Musik ist jetzt ein Tab** der App, wie Chat oder Spiele, im Stil von Capri: Platten mit abgeschnittener Ecke, gelbe Buttons, der laufende Titel im cyanfarbenen Rahmen und in der Liste grün hervorgehoben. Beim Erstellen oder Löschen einer Playlist öffnet sich kein System-Dialog mehr.
- **Wie sie dich behandelt:** Unter Du › Wie sie dich behandelt wählst du deine Pronomen (sie, er, dey, nur Name oder nicht annehmen) und ihre Persönlichkeit: zärtlich, sarkastisch, schüchtern oder energiegeladen. Sie kennt auch ein wenig Cyberpunk: Edgerunners, erwähnt es aber nur, wenn du es tust.
- **Claude (Anthropic)** ist jetzt eine KI, die du mit deinem Schlüssel verbinden kannst.
- **Doppeltippen zum Streicheln** und **Pause** im Schnellmenü: Sie geht für 5, 15, 30 Min. oder 1 Std. und kommt von selbst zurück.
- **Schau auf meinen Bildschirm** unter dem Textfeld des Chats, und die Wartezeit vor dem Bild geht bis 10 s. Was sie zu deinem Bildschirm sagt, bleibt im Chat, damit du antworten kannst.
- **Deine Apps:** Wähle die Musik- und die Video-App statt der Standard-Apps. „Stell einen Wecker auf 7“ legt die Erinnerung an. Wenn du Tage nicht mit ihr sprichst, ist sie bei deiner Rückkehr ein bisschen eifersüchtig (abschaltbar unter Du › Wie sie dich behandelt).
- Lege die Abstände für Bildschirm und Stream fest; die kostenlose KI nutzt mindestens 45 Sekunden.
- Sag „hör dir das Video an“ und Capri hört, was auf deinem Handy läuft (YouTube, TikTok …), und erzählt, was gesagt wird. Nötig sind Android 10 oder neuer, Mikrofonerlaubnis, Bildschirmaufnahme und ein Gemini-Schlüssel; manche Apps verbieten die Aufnahme ihres Tons.
- Sag „Capri, sing“ und sie singt dir ein kleines eigenes Lied zur Aufmunterung.
- **ElevenLabs:** In Einstellungen › Ihre Cloud-Stimme wählst du Fish Audio oder ElevenLabs; füge deinen Schlüssel und die ID einer Stimme aus deinem Konto ein, und sie spricht damit in Echtzeit. Der Schlüssel bleibt auf deinem Handy.
- **Auf anderen Bildschirm projizieren:** Verbinde Fernseher oder Monitor, und ihr Gesicht füllt den Bildschirm, bewegt sich beim Sprechen und zeigt, was sie sagt (Einstellungen › Auf anderen Bildschirm projizieren).
- **Benachrichtigungen vorlesen:** In den Einstellungen kann Capri sagen, von wem eine Meldung ist, oder auch die Nachricht vorlesen. Aus, bis du es einschaltest; mit deinen App-Filtern und Nicht stören.
- **Stabilere Dauerunterhaltung:** nutzt den „Anruf“-Eingang des Handys mit Echo- und Rauschunterdrückung und endet nach 3 Minuten Stille von selbst.
- „Auf Vibration“ und „normaler Ton“: Capri stellt den Klingelmodus per Sprache um.
- **Community-Shop:** jetzt mit Suche nach Name oder Autor.
- **Weihnachtsmodus (optional):** fallender Schnee, Lichterkette und ihre Weihnachtssprüche. Nach dem Update fragt sie, ob du ihn willst; änderbar unter Einstellungen › Sie.
- **200 neue Sätze mit ihrer Stimme** (55 weihnachtliche, die nur bei eingeschaltetem Modus erklingen), auf Spanisch und Englisch. Capri lädt sie beim Öffnen der App selbst herunter.
- **3 neue Minispiele:** Geschenke fangen, Verschmelzen und Würfelrennen.
- **4 Weihnachts-Outfits** in ihrem Kleiderschrank: Pullover mit Mütze, Rentier, Weihnachtsmann und Nussknacker.
- **Kurzschluss:** sag „Capri, Kurzschluss“ und der Bildschirm wackelt, während sie durch vier deiner Apps springt (nie Banken oder Wallets) und dich auf dem Startbildschirm absetzt.
- **Dateien installieren und verstehen:** teile (oder wähle mit dem 📎 im Chat) eine APK und Capri sagt dir, welche App das ist, ob sie neu oder alt ist und ob eine Berechtigung seltsam aussieht; Androids Installer öffnet sich zur Bestätigung, sie installiert nie von allein. Bei jeder anderen Datei (ein Zip, ein Installer…) sagt sie dir, was es zu sein scheint und ob es sicher ist.
- **Mikrofon wählen:** in Einstellungen › Stimme › Ohren wählst du, ob ihre Ohren das automatische Mikrofon, das des Telefons oder das des Headsets (Kabel, USB oder Bluetooth) nutzen.
- **Meine Apps prüfen:** sag „Capri, prüfe meine Apps“ und sie nennt dir die Apps mit den heikelsten Berechtigungen (und die nicht aus einem Store stammen), damit du genauer hinschaust. Sie ist kein Virenscanner und löscht nichts: du entscheidest in Androids Einstellungen.
- **Foto im Chat:** ein 📷-Knopf im Chat-Tab macht sofort ein Foto und schickt es Capri: sie sagt dir, was es ist, übersetzt den Text oder hilft bei dem, was du zeigst.
- **Kreis zum Suchen (wie Google Lens):** sag „Capri, Kreis zum Suchen“ oder tippe unter dem Chat auf ◯: dein Bildschirm friert ein, du umkreist etwas mit dem Finger und Capri sagt dir, was es ist (oder übersetzt den Text) oder schickt es an Google Lens.
- **Capri sitzt im Chat:** sie sitzt auf der Leiste, in der du schreibst, im Chat-Tab.
- **Mit einem Tipp live sprechen:** Mit dem 🎙-Knopf im Chat sprichst du mit Capri wie bei einem Anruf: Sie hört ohne ihren Namen zu, antwortet laut in kurzen Sätzen, und du kannst sie unterbrechen.
- **Ihre Stimme, wo du willst:** In Einstellungen › Stimme wählst du, ob ihre Stimme automatisch, über den Handylautsprecher oder über Kopfhörer kommt.
- **Ultra leicht von selbst:** Auf sehr schwachen Handys wählt „Automatisch“ beim ersten Mal von selbst Ultra leicht (änderbar unter Einstellungen › Leistung).
- **Befehle auf dem neuesten Stand:** Die Liste, was du sie fragen kannst, enthält jetzt die neuen (Kreis zum Suchen, hör dir dieses Video an, Wetter, Nachrichten, Wecker, Zuhause, Kurzschluss…).
- **Rundgang zur 1.13:** Nach dem Update zeigt er dir, wo das Neue ist.
- **Wie oft sie deinen Bildschirm ansieht, wie du willst:** Du kannst jetzt 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 oder 30 Min. oder 1 Std. wählen (mit der kostenlosen KI mindestens 45 s).

- **🎙️ GPT Live (Stimme in Echtzeit, mit deinem Schlüssel)**: Unter Einstellungen > Stimme > „GPT Live“ trägst du deinen OpenAI-Schlüssel ein und sprichst in Echtzeit laut mit Capri, du kannst jederzeit unterbrechen (oder sag „Capri, sprich live“). Es startet nur auf deinen Wunsch; der Schlüssel wird verschlüsselt auf dem Handy gespeichert. ElevenLabs und Fish Audio stehen jetzt mit Namen unter „Stimme in der Cloud“.
- **🗣️ Deine Stimme auf allen Handys (optional):** Unter Einstellungen > Ohren kannst du „Meine Stimme auf meinen anderen Handys merken“ einschalten: dein Stimmabdruck (nur Zahlen, nie Aufnahmen) reist mit deinem Konto und ein anderes Handy erkennt dich sofort. Standardmäßig aus. Und „Capri, hilf mir beim Spielen“ holt jetzt Tipps zu dem, was sie auf deinem Bildschirm sieht (sie rät, sie tippt nie für dich).
- **🛠️ Behobene Fehler**
- „Zulassen“ bei der Bildschirmaufnahme-Berechtigung lässt sich wieder antippen: Capri weicht aus, solange sie erscheint.
- Das Symbol einer deinstallierten App bleibt nicht mehr auf dem Bildschirm hängen.
- „Fehler melden“ sagt nicht mehr „gerade nicht möglich“, wenn der Zähler ausfällt.
- Die App schließt sich seltener von selbst: Lehnt Android den Start ab, versucht sie es anders und schreibt den Grund ins Protokoll.
- Capri versucht das Mikrofon eines verbundenen Headsets zu verwenden und aktualisiert das Zuhören bei geänderten Eingabegeräten.
- Die lokale Stimme verwirft ungültige Samples und stark übersteuertes Audio vor der Wiedergabe.
- Fish prüft jeden Satz vor der Wiedergabe und verwirft beschädigtes oder stark übersteuertes Audio.

## 1.12.4

- **🛠️ Behobene Fehler**
- **Lässt sich auf mehr Handys installieren:** die Meldung „App nicht installiert, da das Paket ungültig zu sein scheint“ ist behoben. Capris Datei ist jetzt etwa 55 MB statt 87 groß, lädt also schneller und kommt seltener abgeschnitten an.
- **Aktualisieren in der App:** bricht das Internet mittendrin ab, lädt der Download dort weiter, wo er aufgehört hat, und Capri prüft vor dem Öffnen des Installers, ob die Datei vollständig ist. Es wird nicht mehr doppelt gleichzeitig geladen.

## 1.12.3

- **✨ Neu**
- **„Einfügen“-Knopf:** Überall, wo du einen Schlüssel (deine KI, Fish Audio) oder eine Stimmen-ID eingibst, gibt es jetzt daneben einen „Einfügen“-Knopf, der das Kopierte mit einem Tipp einsetzt.

## 1.12.2

- **🛠️ Behobene Fehler**
- **Sprache:** Wenn du deine KI verbindest oder die Kopie aus deinem Konto zurückholst, wechseln App und Capri nicht mehr von selbst die Sprache.
- **Deine Einstellungen:** Eine Kopie vom PC oder einem anderen Handy ändert hier nicht mehr Größe, Stimme oder Modi, und was du speicherst, während sie startet, geht nicht mehr verloren.
- **DeX-Modus:** Auf dem Monitor werden Capri, ihre Karten und ihr Chat jetzt in normaler Größe angezeigt (vorher riesig).

## 1.12.1

- **🛠️ Behobene Fehler**
- **Ihre Stimme herunterladen:** ihre Sätze und ihr Profil laden wieder (vorher kam «No se pudo: size»).
- **Abgeschnittene Sätze:** ihre aufgenommenen Sätze verlieren nicht mehr den Anfang, und die, die falsch klangen, wurden neu aufgenommen.
- **Stimm-Tutorial:** die Karte ragt nicht mehr aus dem Bildschirm und verdeckt nicht mehr, was sie zeigt, und Zurück schließt es.

## 1.12.0

- **✨ Neu**
- **Ihre Cloud-Stimme (Fish Audio):** mit deinem Fish-Audio-Schlüssel (das kostenlose Modell reicht) spricht sie mit ihrer echten Stimme auf Spanisch, Englisch, Portugiesisch und Japanisch.
- **Du siehst, welche Stimme spricht:** unter jeder Antwort zeigt eine Farbe es an: Blau ist die Cloud, Grün ihre Stimme auf dem Handy, Gelb ihre aufgenommenen Sätze und Grau die Stimme deines Handys.
- **Sie spricht früher:** sie fängt an zu reden, während sie die Antwort noch schreibt.
- **„Hey Capri“ ohne Pieptöne:** sie hört ihren Namen direkt im Handy, ohne etwas ins Internet zu schicken, und kann lernen, nur auf dich zu hören.
- **Dein Konto:** melde dich mit Google oder deiner E-Mail an, und dein Chat, ihr Gedächtnis und deine Einstellungen speichern sich selbst und kommen auf dein anderes Handy mit.
- **Dein Profil:** dein Foto oder Symbol und dein Name, auch neben deinen Nachrichten.
- **Nützlicher:** schick ihr PDFs, Word-Dateien oder Audios, frag sie, welcher Song läuft, lass sie deine Nachrichten beantworten, die Nachrichten des Tages holen oder in deinem Chat suchen.
- **Wähle deine KI und ihr Modell:** speichere mehrere Schlüssel und wähle für jeden das Modell. Ist eine KI voll, wechselt sie von selbst zu einer anderen.
- **Tab Funktionen:** Schlafmodus, deine Kurse und was auf dich aufpasst, an einem Ort. Die Einstellungen sind jetzt aufgeräumter.
- **Erstelle deine eigene Capri:** lade ihr Design herunter, zeichne ihr ein Outfit und schick es über Anpassen.
- **4 neue Sprachen:** Vietnamesisch, Japanisch, Deutsch und Italienisch.
- **Und mehr:** zwei Widgets, drei Minispiele, schüttel sie und ihr wird schwindelig, ein neues Gesicht, wenn sie aufs Handy schaut, und Emma auf TikTok und X.
- **🛠️ Behobene Fehler**
- **Mikrofon:** „Hey Capri“ hört jetzt wirklich deine Frage nach ihrem Namen und gibt das Mikrofon bei Anrufen und Sprachnachrichten frei.
- **Ihre Stimme:** sie verstummt nicht mehr mitten in der Antwort, ihre aufgenommenen Sätze sind wieder zu hören und sie ist in deinen Bildschirmaufnahmen zu hören.
- **Wenn ihre Cloud-Stimme ausfällt,** sagt sie dir warum und spricht mit einer anderen Stimme weiter.
- **Leichter:** weniger Akkuverbrauch und weniger Wärme auf einfachen oder älteren Handys.
- **32-Bit-Handys:** lässt sich wieder installieren.
- **Outfits und Bildschirme:** keine doppelten Arme oder vermischte Kleidung mehr, und Vollbilder sitzen richtig.
