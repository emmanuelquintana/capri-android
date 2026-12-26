import SwiftUI

/// Ajustes › Comunidad (communityPage y communityCard de MainActivity.kt): los comandos de voz agrupados y plegables,
/// y los enlaces a Discord, TikTok y X. La lista de comandos es la de Android: muchos dependen de Android y en iPhone
/// todavía no funcionan; lo que sí hace la app de iPhone está en «Ver todos los comandos» (Novedades).
struct CommunitySettingsView: View {
    @State private var opened: Set<Int> = []

    private static let discord = "https://discord.gg/AeS7ccArY"
    private static let tiktok = "https://www.tiktok.com/@emma180516_"
    private static let x = "https://x.com/kiritor23"

    var body: some View {
        SettingsScreen(title: T("Comandos y comunidad"), intro: T("Lo que le puedes pedir, en voz alta o escrito en su chat.")) {
            SettingsCard(frame: Hud.red) {
                SettingsTitle(text: T("Únete a la comunidad"), color: Hud.red)
                SettingsBody(text: T("Novedades de Capri antes que nadie, ideas, bugs y gente que también la tiene en su teléfono. Ven al Discord y sígueme en TikTok."))
                Button(T("Entrar al Discord ↗")) {
                    SettingsKit.openLink(Self.discord)
                }
                .buttonStyle(HudButtonStyle(.main))
                Button(T("Seguir en TikTok ↗")) {
                    SettingsKit.openLink(Self.tiktok)
                }
                .buttonStyle(HudButtonStyle(.line))
                Button(T("Seguir en X (Twitter) ↗")) {
                    SettingsKit.openLink(Self.x)
                }
                .buttonStyle(HudButtonStyle(.line))
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Ajustes de voz"), color: Hud.cyan)
                SettingsBody(text: T("Sus oídos («Capri, …»), su voz y cómo te responde en voz alta."))
                Button(T("Abrir ajustes de voz ›")) {
                    SettingsKit.open("voice")
                }
                .buttonStyle(HudButtonStyle(.line))
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsUnavailable(text: T("Esta lista es la de Android. Los comandos que abren apps, prenden la linterna, cambian el volumen o usan tu celular por ti todavía no funcionan en iPhone."))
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
        Group(title: T("Háblale"), items: [
            T("Actívalo en Ajustes → Háblale. Di «Capri» y lo que quieras; si solo dices «Capri», te escucha unos segundos. Todo esto también funciona escribiéndolo en su chat."),
        ]),
        Group(title: T("Hora y fecha"), items: [
            T("«Capri, ¿qué hora es?»"),
            T("«Capri, ¿qué día es hoy?»"),
        ]),
        Group(title: T("Música"), items: [
            T("«Capri, pon Bad Bunny en Spotify»"),
            T("«Capri, pon Never Fade Away en YouTube»"),
            T("«Capri, pausa» · «siguiente» · «anterior»"),
            T("Mientras suena algo no te escucha (te lo pausaría): usa su barra de música o escríbeselo en su chat."),
            T("«Capri, sube el volumen» · «baja el volumen»"),
            T("«Capri, volumen al 30» · «silencia»"),
        ]),
        Group(title: T("Apps"), items: [
            T("«Capri, abre WhatsApp»"),
            T("«Capri, abre youtube.com»"),
        ]),
        Group(title: T("Tu teléfono"), items: [
            T("«Capri, prende la linterna» · «apaga la linterna»"),
            T("«Capri, ¿cuánta batería tengo?»"),
            T("«Capri, ¿cuánto espacio libre hay?»"),
            T("«Capri, abre los ajustes de wifi» (o bluetooth, sonido, pantalla…)"),
        ]),
        Group(title: T("Tiempo"), items: [
            T("«Capri, pon un temporizador de 10 minutos»"),
            T("«Capri, recuérdame llamar a mamá en 1 hora»"),
            T("«Capri, recuérdame mañana a las 9 sacar la basura»"),
        ]),
        Group(title: T("Ella"), items: [
            T("«Capri, escóndete» · «Capri, ven»"),
            T("«Capri, modo gamer» (se quita en Ajustes o en su menú)"),
            T("«Capri, modo streaming» / «Capri, quita el modo streaming»"),
            T("«Capri, tradúceme esto al inglés» (lo que hay en tu pantalla)"),
            T("«Capri, dame un consejo» (para el juego en tu pantalla)"),
            T("«Capri, modo ícono» / «Capri, sal del ícono»"),
            T("«Capri, abre el chat»"),
            T("«Capri, llámame Emma»"),
            T("«Capri, recuerda que me gusta el café»"),
            T("«Capri, deja de escuchar»"),
        ]),
        Group(title: T("Tu pantalla"), items: [
            T("«Capri, mira mi pantalla» (Android te pide permiso; necesita una IA que vea imágenes, como Gemini)"),
            T("En vivo: Ajustes → Que vea tu pantalla → Ver en vivo"),
        ]),
        Group(title: T("Tu celular"), items: [
            T("«Capri, ve atrás», «ve al inicio», «baja»"),
            T("«Capri, toca Ajustes», «escribe aquí hola»"),
            T("Actívalo primero: Ajustes → Capri en tu pantalla → Usa tu celular por ti"),
            T("«Capri, divídete» (o abre dos dedos sobre ella) · «júntense»"),
        ]),
        Group(title: T("Lo demás"), items: [
            T("Cualquier otra cosa se la pregunta a su IA y te contesta en voz alta: «Capri, cuéntame un chiste», «Capri, ¿cómo se dice gato en japonés?»"),
        ]),
        Group(title: T("Más cosas que puedes pedirle"), items: [
            T("«Capri, círculo para buscar» (encierras algo en tu pantalla y te dice qué es)"),
            T("«Capri, escucha este video» (oye lo que suena y te cuenta)"),
            T("«Capri, ¿qué clima hace?» · «¿va a llover mañana?»"),
            T("«Capri, dime las noticias»"),
            T("«Capri, llama a mamá» · «Capri, ponme una alarma a las 7»"),
            T("«Capri, apaga las luces» (con tu Home Assistant)"),
            T("«Capri, cambia la música a…» (también tus canciones descargadas)"),
            T("«Capri, ponte en vibración» · «sonido normal»"),
            T("«Capri, revisa mis apps» · «Capri, canta» · «Capri, cortocircuito»"),
            T("Toca 🎙 en su chat para hablar en vivo con ella, como en una llamada."),
            T("«Capri, ayúdame a jugar» (te aconseja sobre lo que ve en tu pantalla; no toca nada por ti)"),
            T("En Ajustes › Oídos puedes activar «Recordar mi voz en mis otros teléfonos» (viene apagado)."),
        ]),
    ]
}
