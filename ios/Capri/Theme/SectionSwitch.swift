import SwiftUI

/// El selector de dos pantallas bajo el buscador (como el de Android en 1.17): Mi Capri (Personalizar, Funciones) y
/// Ocio (Música, Juegos). La elegida va en amarillo; la otra, en placa oscura. Usa las placas HUD (hudPlate).
struct SectionSwitch: View {
    let first: String
    let second: String
    /// Verdadero si la primera opción es la que se ve.
    let firstSelected: Bool
    let onFirst: () -> Void
    let onSecond: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            segment(first, on: firstSelected, action: onFirst)
            segment(second, on: !firstSelected, action: onSecond)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
    }

    private func segment(_ title: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(verbatim: title.uppercased())
                .font(HudFont.mono(12))
                .tracking(1.2)
                .foregroundStyle(on ? Hud.ink : Hud.paper2)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .hudPlate(frame: on ? Hud.yellow : Hud.lineStrong, fill: on ? Hud.yellow : Hud.ink, cut: 8, stroke: 1)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
    }
}
