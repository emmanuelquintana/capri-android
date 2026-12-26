import SwiftUI

/// Modos (Android: modesPage() de MainActivity.kt): consejos mientras juegas, noticias del día y el enlace del directo
/// para el modo streaming (audiencia, prefijo, intervalo y clave de YouTube sellada). Las claves son las de config.json.
/// No se porta (solo Android): el modo gamer, el modo gamer automático, el interruptor del modo streaming y la comprobación
/// de la conexión, porque dependen de la mirada en vivo de Capri sobre otras apps, que iOS no permite.
struct ModesSettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared

    @State private var urlDraft = ""
    @State private var prefixDraft = ""
    @State private var keyDraft = ""
    @State private var status: String?

    private static let audience: [(String, String)] = [
        (T("Todos"), "all"), (T("Moderadores"), "mods"), (T("Suscriptores"), "subs"), (T("Seguidores"), "followers"),
    ]
    private static let intervals: [(String, Double)] = [
        ("10 s", 10), ("20 s", 20), ("30 s", 30), ("45 s", 45),
        (T("1 min"), 60), (T("2 min"), 120), (T("3 min"), 180), (T("5 min"), 300),
        (T("10 min"), 600), (T("15 min"), 900), (T("30 min"), 1800), ("1 h", 3600),
    ]

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel(T("Modos"))
                        .padding(.top, 12)

                    Text(T("Modo gamer, sus consejos mientras juegas y el modo streaming."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    HudSettingsSection(T("SUS MODOS"), color: Hud.green) {
                        HudSettingsHeading(
                            T("Consejos mientras juegas"),
                            how: T("En modo gamer, con su mirada en vivo encendida (está viendo tu pantalla), cada pocos minutos te da un consejo para el juego que tienes abierto. También se lo puedes pedir cuando quieras: «Capri, dame un consejo», «¿qué hago aquí?». Su IA tiene que poder ver imágenes."))
                        HudSettingsToggle("Activado", isOn: cfg.binding("gameTips", default: true))

                        HudSettingsHeading(
                            T("Noticias del día"),
                            how: T("De vez en cuando, por su cuenta, te cuenta un titular del día con voz (Google News en tu idioma; nada tuyo se envía). Apagado: solo sus comentarios de siempre."))
                        HudSettingsToggle("Activado", isOn: cfg.binding("dailyNews", default: true))
                    }

                    HudSettingsSection("STREAMING", color: Hud.green) {
                        HudSettingsHeading(
                            T("Enlace de tu directo"),
                            how: T("Enlace de tu directo. Con Twitch y Kick no necesitas clave: pega el enlace de tu canal (twitch.tv/tu_canal, kick.com/tu_canal) y leo el chat. TikTok no da su chat: pon tu @usuario (o déjalo vacío) y leo los comentarios en tu pantalla. Para YouTube Live pega el enlace y tu clave de YouTube Data API (se activa en Google Cloud). Vacía el enlace para leer la pantalla. Los comentarios se envían a la IA configurada."))

                        TextField(T("Enlace de tu directo (Twitch, Kick, YouTube o @TikTok)"), text: $urlDraft)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .keyboardType(.URL)
                            .hudUnderline()

                        SecureField(T("Clave de YouTube Data API (solo para YouTube)"), text: $keyDraft)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .hudUnderline()

                        TextField(T("Solo comentarios que empiecen con… (ej. #)"), text: $prefixDraft)
                            .font(HudFont.body(16))
                            .foregroundStyle(Hud.paper)
                            .tint(Hud.yellow)
                            .autocorrectionDisabled()
                            .hudUnderline()

                        Button("GUARDAR") {
                            saveLink()
                        }
                        .buttonStyle(HudButtonStyle(.main))

                        Button(T("QUITAR CLAVE")) {
                            cfg.set("streamYoutubeKey", nil)
                            keyDraft = ""
                            status = T("Clave quitada.")
                        }
                        .buttonStyle(HudButtonStyle(.line))

                        if let status {
                            Text(status)
                                .font(HudFont.body(13))
                                .foregroundStyle(Hud.paper2)
                        }

                        HudSettingsHeading(
                            T("Quién puede hablarle"),
                            how: T("El filtro de quién aplica en Twitch, Kick y YouTube (seguidores solo donde la plataforma lo indica). Leyendo tu pantalla (TikTok) solo vale el prefijo."))
                        HudSettingsChoice(Self.audience, selected: cfg.string("streamAudience") ?? "all") { value in
                            cfg.set("streamAudience", value)
                        }

                        HudSettingsHeading(T("Intervalo del stream"), how: T("Con la IA gratis, los intervalos menores de 45 s se ajustan a 45 s."))
                        HudSettingsChoice(Self.intervals, selected: cfg.double("streamIntervalSec", 45)) { value in
                            cfg.set("streamIntervalSec", value)
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle(T("Modos"))
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            urlDraft = cfg.string("streamUrl") ?? ""
            prefixDraft = cfg.string("streamPrefix") ?? ""
        }
    }

    /// Guarda el enlace y el prefijo; la clave solo si escribiste una (se sella, como Store.seal en Android).
    private func saveLink() {
        let url = urlDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        let prefix = prefixDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        let urlValue: String? = url.isEmpty ? nil : url
        let prefixValue: String? = prefix.isEmpty ? nil : prefix
        cfg.set("streamUrl", urlValue)
        cfg.set("streamPrefix", prefixValue)

        let key = keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        if !key.isEmpty {
            do {
                try cfg.setSealed("streamYoutubeKey", key)
            } catch {
                status = "No se pudo guardar la clave: \(error.localizedDescription)"
                return
            }
        }
        keyDraft = ""
        status = "Guardado."
    }
}
