import CapriCore
import SwiftUI

/// (1.17) Los ajustes que le van a este teléfono, una vez por versión menor y antes que cualquier otro aviso (como
/// recommendedOnce en Android): un interruptor por renglón (todos encendidos), y si apagas alguno avisa de que Capri puede ir
/// lenta. «Aplicar» pone los que quedaron encendidos; los demás se cambian a mano en Ajustes.
@MainActor
struct RecommendedView: View {
    let onClose: () -> Void

    @State private var rows = SetupVoice.rows()
    @State private var on: [RecommendedSettings.Key: Bool] = [:]

    private var warn: Bool { rows.contains { on[$0.key] == false } }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(verbatim: SetupText.text(.title))
                        .font(HudFont.head(26))
                        .foregroundStyle(Hud.yellow)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(verbatim: SetupText.text(.how))
                        .font(HudFont.body(15))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)
                    ForEach(rows, id: \.key) { row in
                        HudSettingsToggle(label(row), isOn: Binding(
                            get: { on[row.key] ?? true },
                            set: { on[row.key] = $0 }
                        ))
                    }
                    if warn {
                        Text(verbatim: SetupText.text(.warn))
                            .font(HudFont.mono(12))
                            .foregroundStyle(Hud.yellow)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Button { apply() } label: { Text(verbatim: SetupText.text(.apply)) }
                        .buttonStyle(HudButtonStyle(.main))
                    Button { keep() } label: { Text(verbatim: SetupText.text(.keep)) }
                        .buttonStyle(HudButtonStyle(.line))
                    Button { openSettings() } label: { Text(verbatim: SetupText.text(.openSettings)) }
                        .buttonStyle(HudButtonStyle(.line))
                }
                .padding(20)
                .hudPlate(frame: Hud.yellow, echo: Hud.mane)
                .padding(.horizontal, 20)
                .padding(.vertical, 16)
            }
        }
        .interactiveDismissDisabled()
    }

    private func label(_ row: RecommendedSettings.Row) -> String {
        switch row.key {
        case .perf:
            switch row.recommended {
            case "ultra": return SetupText.text(.perfUltra)
            case "lite": return SetupText.text(.perfLite)
            default: return SetupText.text(.perfAuto)
            }
        case .ears:
            return SetupText.text(row.recommended == "parakeet" ? .earsParakeet : .earsApple)
        }
    }

    private func apply() {
        let chosen = rows.filter { on[$0.key] ?? true }
        chosen.forEach { SetupVoice.apply($0.key) }
        SetupVoice.say(chosen.isEmpty ? "setup.s3" : "setup.s2")
        onClose()
    }

    private func keep() {
        SetupVoice.say("setup.s3")
        onClose()
    }

    private func openSettings() {
        onClose()
        AppNavigator.shared.requestedTab = .settings
    }
}
