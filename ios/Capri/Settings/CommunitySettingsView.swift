import SwiftUI

/// Ajustes › Comunidad (communityPage y communityCard de MainActivity.kt): los comandos de voz agrupados y plegables,
/// y los enlaces a Discord, TikTok y X. La lista de comandos es la de Android: muchos dependen de Android y en iPhone
/// todavía no funcionan; lo que sí hace la app de iPhone está en «Ver todos los comandos» (Novedades).
struct CommunitySettingsView: View {
    @State private var opened: Set<Int> = []

    private static let discord = "https://discord.gg/hmh783tfn"
    private static let tiktok = "https://www.tiktok.com/@emma180516_"
    private static let x = "https://x.com/kiritor23"

    var body: some View {
        SettingsScreen(title: "Comandos y comunidad", intro: "Lo que le puedes pedir, en voz alta o escrito en su chat.") {
            SettingsCard(frame: Hud.red) {
                SettingsTitle(text: "Únete a la comunidad", color: Hud.red)
                SettingsBody(text: "Novedades de Capri antes que nadie, ideas, bugs y gente que también la tiene en su teléfono. Ven al Discord y sígueme en TikTok.")
                Button("Entrar al Discord ↗") {
                    SettingsKit.openLink(Self.discord)
                }
                .buttonStyle(HudButtonStyle(.main))
                Button("Seguir en TikTok ↗") {
                    SettingsKit.openLink(Self.tiktok)
                }
                .buttonStyle(HudButtonStyle(.line))
                Button("Seguir en X (Twitter) ↗") {
                    SettingsKit.openLink(Self.x)
                }
                .buttonStyle(HudButtonStyle(.line))
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: "Ajustes de voz", color: Hud.cyan)
                SettingsBody(text: "Sus oídos («Capri, …»), su voz y cómo te responde en voz alta.")
                Button("Abrir ajustes de voz ›") {
                    SettingsKit.open("voice")
                }
                .buttonStyle(HudButtonStyle(.line))
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsUnavailable(text: "Esta lista es la de Android. Los comandos que abren apps, prenden la linterna, cambian el volumen o usan tu celular por ti todavía no funcionan en iPhone.")
            }

            ForEach(Self.groups.indices, id: \.self) { index in
                commandGroup(index)
            }
        }
    }

    private func commandGroup(_ index: Int) -> some View {
        let group = Self.groups[index]
        let isOpen = opened.contains(index)
        return SettingsCard(frame: Self.frames[index % Self.frames.count]) {
            Button {
                if isOpen { opened.remove(index) } else { opened.insert(index) }
            } label: {
                HStack {
                    SettingsTitle(text: group.title)
                    Spacer(minLength: 8)
                    Text(isOpen ? "▾" : "▸")
                        .font(HudFont.mono(16))
                        .foregroundStyle(Hud.yellow)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if isOpen {
                ForEach(group.items.indices, id: \.self) { itemIndex in
                    let item = group.items[itemIndex]
                    if item.hasPrefix("«") || item.hasPrefix("“") {
                        Text(item)
                            .font(HudFont.head(15))
                            .foregroundStyle(Hud.paper)
                            .fixedSize(horizontal: false, vertical: true)
                    } else {
                        SettingsBody(text: item, color: Hud.paper2, size: 14)
                    }
                }
            }
        }
    }

    private static let frames: [Color] = [Hud.mane, Hud.green, Hud.yellow]

    private struct Group {
        let title: String
        let items: [String]
    }

    private static let groups: [Group] = [
        Group(title: "Háblale", items: [
            "Actívalo en Ajustes → Háblale. Di «Capri» y lo que quieras; si solo dices «Capri», te escucha unos segundos. Todo esto también funciona escribiéndolo en su chat.",
        ]),
        Group(title: "Hora y fecha", items: [
            "«Capri, ¿qué hora es?»",
            "«Capri, ¿qué día es hoy?»",
        ]),
        Group(title: "Música", items: [
            "«Capri, pon Bad Bunny en Spotify»",
            "«Capri, pon Never Fade Away en YouTube»",
            "«Capri, pausa» · «siguiente» · «anterior»",
            "Mientras suena algo no te escucha (te lo pausaría): usa su barra de música o escríbeselo en su chat.",
            "«Capri, sube el volumen» · «baja el volumen»",
            "«Capri, volumen al 30» · «silencia»",
        ]),
        Group(title: "Apps", items: [
            "«Capri, abre WhatsApp»",
            "«Capri, abre youtube.com»",
        ]),
        Group(title: "Tu teléfono", items: [
            "«Capri, prende la linterna» · «apaga la linterna»",
            "«Capri, ¿cuánta batería tengo?»",
            "«Capri, ¿cuánto espacio libre hay?»",
            "«Capri, abre los ajustes de wifi» (o bluetooth, sonido, pantalla…)",
        ]),
        Group(title: "Tiempo", items: [
            "«Capri, pon un temporizador de 10 minutos»",
            "«Capri, recuérdame llamar a mamá en 1 hora»",
            "«Capri, recuérdame mañana a las 9 sacar la basura»",
        ]),
        Group(title: "Ella", items: [
            "«Capri, escóndete» · «Capri, ven»",
            "«Capri, modo gamer» (se quita en Ajustes o en su menú)",
            "«Capri, modo streaming» / «Capri, quita el modo streaming»",
            "«Capri, tradúceme esto al inglés» (lo que hay en tu pantalla)",
            "«Capri, dame un consejo» (para el juego en tu pantalla)",
            "«Capri, modo ícono» / «Capri, sal del ícono»",
            "«Capri, abre el chat»",
            "«Capri, llámame Emma»",
            "«Capri, recuerda que me gusta el café»",
            "«Capri, deja de escuchar»",
        ]),
        Group(title: "Tu pantalla", items: [
            "«Capri, mira mi pantalla» (Android te pide permiso; necesita una IA que vea imágenes, como Gemini)",
            "En vivo: Ajustes → Que vea tu pantalla → Ver en vivo",
        ]),
        Group(title: "Tu celular", items: [
            "«Capri, ve atrás», «ve al inicio», «baja»",
            "«Capri, toca Ajustes», «escribe aquí hola»",
            "Actívalo primero: Ajustes → Capri en tu pantalla → Usa tu celular por ti",
            "«Capri, divídete» (o abre dos dedos sobre ella) · «júntense»",
        ]),
        Group(title: "Lo demás", items: [
            "Cualquier otra cosa se la pregunta a su IA y te contesta en voz alta: «Capri, cuéntame un chiste», «Capri, ¿cómo se dice gato en japonés?»",
        ]),
        Group(title: "Más cosas que puedes pedirle", items: [
            "«Capri, círculo para buscar» (encierras algo en tu pantalla y te dice qué es)",
            "«Capri, escucha este video» (oye lo que suena y te cuenta)",
            "«Capri, ¿qué clima hace?» · «¿va a llover mañana?»",
            "«Capri, dime las noticias»",
            "«Capri, llama a mamá» · «Capri, ponme una alarma a las 7»",
            "«Capri, apaga las luces» (con tu Home Assistant)",
            "«Capri, cambia la música a…» (también tus canciones descargadas)",
            "«Capri, ponte en vibración» · «sonido normal»",
            "«Capri, revisa mis apps» · «Capri, canta» · «Capri, cortocircuito»",
            "Toca 🎙 en su chat para hablar en vivo con ella, como en una llamada.",
            "«Capri, ayúdame a jugar» (te aconseja sobre lo que ve en tu pantalla; no toca nada por ti)",
            "En Ajustes › Oídos puedes activar «Recordar mi voz en mis otros teléfonos» (viene apagado).",
        ]),
    ]
}
