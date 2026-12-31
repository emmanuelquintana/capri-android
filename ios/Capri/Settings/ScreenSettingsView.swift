import SwiftUI

/// Pantalla (Android: screenPage() de MainActivity.kt): el intervalo con el que mira, la espera antes de la captura y
/// agitar el teléfono. Las claves son las de config.json (lookIntervalSec, snapDelay, shake).
/// No se porta (solo Android): «Que vea tu pantalla» (la captura de la pantalla con el permiso de Android), «Mira mi
/// pantalla ahora», «Ver en vivo» y la píldora de la hora (Live Bar de Android 16). iPhone y iPad no dejan a una app
/// ver ni capturar otras apps.
struct ScreenSettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared

    private static let intervals: [(String, Double)] = [
        ("10 s", 10), ("20 s", 20), ("30 s", 30), ("45 s", 45),
        (T("1 min"), 60), (T("2 min"), 120), (T("3 min"), 180), (T("5 min"), 300),
        (T("10 min"), 600), (T("15 min"), 900), (T("30 min"), 1800), ("1 h", 3600),
    ]
    private static let snapDelays: [(String, Double)] = [
        ("0 s", 0), ("1 s", 1), ("2 s", 2), ("3 s", 3), ("5 s", 5), ("7 s", 7), ("10 s", 10),
    ]

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel(T("Pantalla"))
                        .padding(.top, 12)

                    Text(T("Lo que ve en tu pantalla y su píldora junto a la hora."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    HudSettingsSection(T("SOLO EN ANDROID"), color: Hud.cyan) {
                        Text(T("En iPhone y iPad Capri no puede ver ni capturar otras apps, así que «Que vea tu pantalla» y su píldora solo existen en la versión de Android."))
                            .font(HudFont.body(13))
                            .foregroundStyle(Hud.paper2)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    HudSettingsSection(T("INTERVALO DE PANTALLA"), color: Hud.green) {
                        HudSettingsHeading(
                            T("Intervalo de pantalla"),
                            how: T("Con la IA gratis, los intervalos menores de 45 s se ajustan a 45 s."))
                        HudSettingsChoice(Self.intervals, selected: cfg.double("lookIntervalSec", 300)) { value in
                            cfg.set("lookIntervalSec", value)
                        }
                    }

                    HudSettingsSection(T("ESPERA ANTES DE LA CAPTURA"), color: Hud.green) {
                        HudSettingsHeading(
                            T("Espera antes de la captura"),
                            how: T("Cuánto espera antes de tomar la imagen de tu pantalla (para verla o traducirla), así tu teclado y su globo se quitan antes."))
                        HudSettingsChoice(Self.snapDelays, selected: cfg.double("snapDelay", 0)) { value in
                            cfg.set("snapDelay", value)
                        }
                    }

                    HudSettingsSection(T("AGITAR EL TELÉFONO"), color: Hud.green) {
                        HudSettingsHeading(
                            T("Agitar el teléfono"),
                            how: T("Agítalo fuerte y se marea. Nunca en modo gamer ni con su chat abierto."))
                        HudSettingsToggle("Activado", isOn: cfg.binding("shake", default: true))
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle(T("Pantalla"))
        .navigationBarTitleDisplayMode(.inline)
    }
}
