import SwiftUI

// Modo Zen (tarjeta de MainActivity.kt, zenCard) en iPhone. Sesión manual: 30 min, 1 h, 2 h o hasta apagarlo.
// iOS: no se pueden contar los desbloqueos del teléfono ni ver qué apps abres (Apple no deja a una app mirar eso).
// Lo que sí se cuenta: las veces que vuelves a abrir Capri durante la sesión.

struct ZenView: View {
    @ObservedObject private var zen = ZenStore.shared

    private let durations: [(label: String, minutes: Int)] = [
        (label: "30 min", minutes: 30),
        (label: "1 h", minutes: 60),
        (label: "2 h", minutes: 120),
        (label: "Hasta apagarlo", minutes: 0),
    ]

    var body: some View {
        SettingsScreen(title: "Modo Zen", intro: "Enciende una sesión cuando quieras. Cuento las veces que vuelves a abrirme y, si terminas sin volver, te felicito.") {
            nowCard
            historyCard
            iphoneCard
        }
    }

    // MARK: - Estado y botones

    private var nowCard: some View {
        SettingsCard(frame: Hud.green) {
            SettingsTitle(text: "Ahora", color: Hud.green)
            if zen.on {
                TimelineView(.periodic(from: .now, by: 30)) { _ in
                    VStack(alignment: .leading, spacing: 8) {
                        if let until = zen.until, until > Date() {
                            Text("Activo hasta las \(until.formatted(date: .omitted, time: .shortened)). Cuento cuántas veces vuelves a abrirme.")
                                .font(HudFont.body(14))
                                .foregroundStyle(Hud.green)
                                .fixedSize(horizontal: false, vertical: true)
                            Text(timerInterval: Date()...until, countsDown: true)
                                .font(HudFont.mono(26))
                                .foregroundStyle(Hud.paper)
                        } else {
                            Text("Activo. Cuento cuántas veces vuelves a abrirme.")
                                .font(HudFont.body(14))
                                .foregroundStyle(Hud.green)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        Text("Veces que volviste hoy a esta sesión: \(zen.opens)")
                            .font(HudFont.mono(12))
                            .foregroundStyle(Hud.paper2)
                    }
                }
                Button("Apagar modo zen") {
                    Task { await zen.stop() }
                }
                .buttonStyle(HudButtonStyle(.main))
            } else {
                SettingsBody(text: "Apagado. No cuento nada.", color: Hud.paper2, size: 14)
                ForEach(durations.indices, id: \.self) { index in
                    let option = durations[index]
                    Button(option.label) {
                        Task { await zen.start(minutes: option.minutes) }
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
            }
        }
    }

    // MARK: - Historial

    private var historyCard: some View {
        let summary = zen.summary()
        return SettingsCard(frame: Hud.lineStrong) {
            SettingsTitle(text: "Últimos 14 días")
            SettingsBody(text: "\(summary.opens) veces que volviste a abrirme durante una sesión · \(summary.sessions) sesiones", color: Hud.paper, size: 14)
            SettingsBody(text: "Racha de sesiones limpias (sin volver a abrirme): \(summary.streak)", color: Hud.paper2, size: 13)
        }
    }

    // MARK: - Lo que iPhone no me deja ver

    private var iphoneCard: some View {
        SettingsCard(frame: Hud.yellow) {
            SettingsTitle(text: "iPhone no me deja ver tus apps", color: Hud.yellow)
            SettingsBody(text: "Es una regla de Apple: no puedo contar tus desbloqueos ni saber qué apps abres. Por eso solo cuento cuántas veces vuelves a abrirme.")
            SettingsUnavailable(text: "Apps a evitar y avisos cuando abres una, y el conteo de desbloqueos: en Android sí; en iPhone no están disponibles.")
        }
    }
}
