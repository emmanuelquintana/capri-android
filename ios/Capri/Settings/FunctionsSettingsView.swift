import SwiftUI

/// Funciones (Android: funcsPage() de MainActivity.kt y las tarjetas «Te cuida» de funcsCare): el modo sueño (abre la
/// pantalla que ya existe, SleepView), y el cuidado: avisos de batería, ahorro de batería y descansos. Las claves son
/// las de config.json (batteryAlerts, batteryFull, batteryLow, saver, saverAt, breaks, breakHours).
/// «Tus actividades», «Modo Zen» y «Tu semana» viven en FunctionsTabView (Activities/). No se porta (solo Android):
/// el escaneo de apps y archivos con VirusTotal, porque depende de APIs de Android que iOS no tiene.
struct FunctionsSettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared

    private static let fullLevels: [(String, Double)] = [
        ("80%", 80), ("85%", 85), ("90%", 90), ("95%", 95), ("100%", 100),
    ]
    private static let lowLevels: [(String, Double)] = [
        ("5%", 5), ("10%", 10), ("15%", 15), ("20%", 20), ("30%", 30),
    ]
    private static var saverLevels: [(String, Double)] { [
        (Ui17Text.text(.off), 0), ("15%", 15), ("20%", 20), ("30%", 30),
    ] }
    private static var breakLevels: [(String, Double)] { [
        (Ui17Text.text(.off), 0), ("1 h", 1), ("2 h", 2), ("3 h", 3),
    ] }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel(T("Funciones"))
                        .padding(.top, 12)

                    Text(T("Lo que hace por ti cada día: duerme contigo, te recuerda tus clases y te cuida."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    HudSettingsSection(T("MODO SUEÑO"), color: Hud.cyan, echo: Hud.mane) {
                        HudSettingsHeading(
                            T("Modo sueño"),
                            how: T("Capri duerme contigo: se acurruca en tu pantalla, cuenta cuántas veces la prendes en la noche y, si quieres, te despierta con su alarma (y no para hasta que la apagues). Tus noches se quedan solo en este teléfono."))
                        NavigationLink {
                            SleepView()
                        } label: {
                            Text(T("ABRIR MODO SUEÑO ›"))
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(HudButtonStyle(.main))
                    }

                    HudSettingsSection(T("TE CUIDA"), color: Hud.yellow) {
                        HudSettingsHeading(
                            T("Avisos de batería"),
                            how: T("Te avisa cuando tu teléfono se carga al porcentaje que elijas y cuando se está quedando sin pila. Android le dice la batería; no necesita permisos."))
                        HudSettingsToggle("Activado", isOn: cfg.binding("batteryAlerts", default: true))

                        HudSettingsHeading(T("Avisarme al cargar hasta"))
                        HudSettingsChoice(Self.fullLevels, selected: cfg.double("batteryFull", 100)) { value in
                            cfg.set("batteryFull", value)
                        }

                        HudSettingsHeading(T("Avisarme cuando baje a"))
                        HudSettingsChoice(Self.lowLevels, selected: cfg.double("batteryLow", 15)) { value in
                            cfg.set("batteryLow", value)
                        }

                        HudSettingsHeading(
                            T("Ahorro de batería"),
                            how: T("Cuando la batería baje a este nivel (y no esté cargando), lo que más batería gasta descansa hasta que cargues: sus oídos, su mirada en vivo a tu pantalla, sus animaciones y reacciones, y se dibuja menos veces."))
                        HudSettingsChoice(Self.saverLevels, selected: saverValue) { value in
                            setSaver(value)
                        }

                        HudSettingsHeading(
                            T("Descansos"),
                            how: T("Después de este rato en el teléfono sin soltarlo, te dice que descanses la vista. Apagar la pantalla cinco minutos cuenta como descanso."))
                        HudSettingsChoice(Self.breakLevels, selected: breaksValue) { value in
                            setBreaks(value)
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle(T("Funciones"))
        .navigationBarTitleDisplayMode(.inline)
    }

    /// 0 si el ahorro está apagado; si no, el porcentaje guardado (Android: saver + saverAt).
    private var saverValue: Double {
        cfg.flag("saver", false) ? cfg.double("saverAt", 20) : 0
    }

    private func setSaver(_ value: Double) {
        if value > 0 {
            cfg.set("saver", true)
            cfg.set("saverAt", Int(value))
        } else {
            cfg.set("saver", false)
        }
    }

    /// 0 si los descansos están apagados; si no, las horas guardadas (Android: breaks + breakHours).
    private var breaksValue: Double {
        cfg.flag("breaks", true) ? cfg.double("breakHours", 2) : 0
    }

    private func setBreaks(_ value: Double) {
        if value > 0 {
            cfg.set("breaks", true)
            cfg.set("breakHours", value)
        } else {
            cfg.set("breaks", false)
        }
    }
}
