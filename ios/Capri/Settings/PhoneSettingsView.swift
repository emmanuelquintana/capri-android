import SwiftUI

/// Ajustes › Rendimiento y teléfono (phonePage de MainActivity.kt): el modo de rendimiento (perfMode) y las animaciones
/// (motion). Las estadísticas anónimas y los ajustes de Huawei/Honor no existen todavía en iPhone.
struct PhoneSettingsView: View {
    @ObservedObject private var config = AppConfig.shared

    /// Igual que en Android: el modo «Ultra ligero» apaga las animaciones, y al salir de él vuelven a «Automático».
    private var performance: Binding<String> {
        let mode = AppConfig.shared.stringBinding("perfMode", default: "auto")
        let motion = AppConfig.shared.stringBinding("motion", default: "auto")
        return Binding(
            get: { mode.wrappedValue },
            set: { newValue in
                let wasUltra = mode.wrappedValue == "ultra"
                mode.wrappedValue = newValue
                if newValue == "ultra" {
                    motion.wrappedValue = "off"
                } else if wasUltra {
                    motion.wrappedValue = "auto"
                }
            }
        )
    }

    var body: some View {
        SettingsScreen(title: "Rendimiento y teléfono", intro: "Modo ligero para teléfonos viejos y las animaciones de Capri.") {
            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: "Rendimiento")
                SettingsBody(text: "El modo ligero la dibuja con menos píxeles y quita el desenfoque detrás de sus menús: va más fluida en teléfonos viejos y gasta menos batería. En automático se activa sola en teléfonos con poca memoria o un sistema antiguo.")
                SettingsChoice(
                    options: [
                        (label: "Automático", value: "auto"),
                        (label: "Ligero", value: "lite"),
                        (label: "Completo", value: "full"),
                        (label: "Ultra ligero", value: "ultra"),
                    ],
                    selection: performance
                )
                SettingsBody(text: "Modo ultra ligero (teléfonos muy modestos): Ligero + Animaciones desactivadas. Capri se queda quieta y habla por diálogos.", color: Hud.paper3, size: 12)
            }

            SettingsCard(frame: Hud.yellow) {
                SettingsTitle(text: "Animaciones")
                SettingsBody(text: "Desactivadas mantiene a Capri quieta y oculta los efectos visuales; sus diálogos y controles siguen disponibles.")
                SettingsChoice(
                    options: [
                        (label: "Sistema", value: "auto"),
                        (label: "Completas", value: "full"),
                        (label: "Reducidas", value: "reduced"),
                        (label: "Desactivadas", value: "off"),
                    ],
                    selection: AppConfig.shared.stringBinding("motion", default: "auto")
                )
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: "Estadísticas anónimas")
                SettingsUnavailable(text: "Las estadísticas anónimas todavía no se envían desde el iPhone.")
            }
        }
    }
}
