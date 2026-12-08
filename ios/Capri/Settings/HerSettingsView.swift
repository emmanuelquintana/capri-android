import SwiftUI

/// Capri en tu pantalla (Android: herPage() de MainActivity.kt): tamaño, movimiento, modo fantasma, sin gravedad,
/// canciones, barra de música y modo Navidad. Las claves son las de config.json (Store.kt). El modo Navidad es el mismo
/// @AppStorage("capri.xmas") que la pantalla principal.
/// No se porta (solo Android): el icono de la app, las tarjetas de notificaciones y los permisos de Accesibilidad
/// («asomarse» y «usar tu teléfono»), porque iOS no deja a otra app leer ni tocar la pantalla.
struct HerSettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared
    @AppStorage("capri.xmas") private var xmas = false

    private static let sizes: [(String, Double)] = [
        ("Mini", 0.35), ("Chica", 0.45), ("Normal", 0.6), ("Grande", 0.8), ("Enorme", 1.0),
    ]
    private static let movement: [(String, String)] = [
        ("Tranquila", "calm"), ("Normal", "normal"), ("Inquieta", "restless"),
    ]
    private static let musicApps: [(String, String)] = [
        ("YouTube", "youtube"), ("YouTube Music", "ytmusic"), ("Spotify", "spotify"),
    ]
    private static let musicBar: [(String, String)] = [
        ("Siempre", "always"), ("Un rato", "while"), ("Nunca", "off"),
    ]

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("Capri en tu pantalla")
                        .padding(.top, 12)

                    Text("Su tamaño, cómo se mueve, el modo fantasma, cuando se asoma en tus notificaciones y cuando usa tu celular por ti.")
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    // Primera tarjeta, como en Android: el modo Navidad (la misma clave capri.xmas que la pantalla principal).
                    HudSettingsSection("MODO NAVIDAD", color: Hud.green, echo: Hud.mane) {
                        Text("Copos de nieve cayendo, lucecitas y sus frases navideñas. Es opcional: apagado hasta que lo enciendas. Se queda quieto si apagaste sus animaciones o tienes el ahorro de batería.")
                            .font(HudFont.body(13))
                            .foregroundStyle(Hud.paper2)
                            .fixedSize(horizontal: false, vertical: true)
                        HudSettingsToggle("Activado", isOn: $xmas)
                    }

                    HudSettingsSection("TAMAÑO Y MOVIMIENTO", color: Hud.yellow, echo: nil) {
                        HudSettingsHeading("Tamaño")
                        HudSettingsChoice(Self.sizes, selected: cfg.double("scale", 0.6)) { value in
                            cfg.set("scale", value)
                        }
                        HudSettingsHeading("Movimiento")
                        HudSettingsChoice(Self.movement, selected: cfg.string("lively") ?? "normal") { value in
                            cfg.set("lively", value)
                        }
                    }

                    HudSettingsSection("FANTASMA Y GRAVEDAD", color: Hud.yellow) {
                        HudSettingsHeading(
                            "Modo fantasma",
                            how: "Se queda en tu pantalla pero tus toques la atraviesan y llegan a tus apps. Su cara sí se puede tocar: arrástrala de ahí o mantenla presionada para su menú.")
                        HudSettingsToggle("Activado", isOn: cfg.binding("ghost", default: false))

                        HudSettingsHeading(
                            "También sus tarjetas",
                            how: "Con el modo fantasma, tus toques también atraviesan sus tarjetas de notificaciones y de música. Apagado: solo ella deja pasar los toques y sus tarjetas se siguen pudiendo tocar.")
                        HudSettingsToggle("Activado", isOn: cfg.binding("ghostCards", default: false))

                        HudSettingsHeading(
                            "Sin gravedad",
                            how: "Se queda justo donde la pongas, aunque sea en el aire: la sueltas y ahí flota. No se va a pasear sola ni brinca a tus notificaciones, y si la avientas no sale volando, así que no se enoja. Ponla en una esquina o junto a tus chats y ahí se queda.")
                        HudSettingsToggle("Activado", isOn: cfg.binding("float", default: false))
                    }

                    HudSettingsSection("CANCIONES Y MÚSICA", color: Hud.yellow) {
                        HudSettingsHeading(
                            "Las canciones que le pidas",
                            how: "Cuando le pides una canción, suena aquí (Spotify solo si lo tienes instalado; si no, se abre en la web).")
                        HudSettingsChoice(Self.musicApps, selected: cfg.string("musicApp") ?? "youtube") { value in
                            cfg.set("musicApp", value)
                        }

                        HudSettingsHeading("Barra de música")
                        HudSettingsChoice(Self.musicBar, selected: musicBarValue) { value in
                            setMusicBar(value)
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle("Capri en tu pantalla")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// «Siempre», «Un rato» o «Nunca» (Android: musicCard + musicStay).
    private var musicBarValue: String {
        cfg.flag("musicCard", true) ? (cfg.string("musicStay") ?? "while") : "off"
    }

    private func setMusicBar(_ value: String) {
        if value == "off" {
            cfg.set("musicCard", false)
        } else {
            cfg.set("musicCard", true)
            cfg.set("musicStay", value)
        }
    }
}
