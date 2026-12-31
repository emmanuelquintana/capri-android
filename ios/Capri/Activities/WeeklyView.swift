import SwiftUI

// «Tu semana con Capri» (tarjeta de MainActivity.kt, weeklyCard) en iPhone: los últimos 7 días, las barras de foco y las
// rachas. Se calcula al abrir la tarjeta, con lo que el teléfono guarda (WeeklyStore).

struct WeeklyView: View {
    @State private var summary = WeeklyStore.compute()
    @State private var remind = WeeklyStore.remindOn()

    var body: some View {
        SettingsScreen(title: "Tu semana", intro: "Los últimos 7 días, solo en este teléfono: tu sueño, tu foco, tus sesiones zen y tus rachas. Cada domingo a las 20:00 te lo cuento.") {
            summaryCard
            streaksCard
            remindCard
        }
        .onAppear(perform: reload)
    }

    // MARK: - Resumen

    private var summaryCard: some View {
        SettingsCard(frame: Hud.yellow) {
            SettingsTitle(text: "Esta semana", color: Hud.yellow)
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                    SettingsBody(text: line, color: Hud.paper, size: 14)
                }
            }
            SettingsBody(text: toneText, color: Hud.paper2, size: 13)
            Text("Foco por día (min)")
                .font(HudFont.mono(12))
                .foregroundStyle(Hud.paper3)
                .padding(.top, 6)
            bars
        }
    }

    private var lines: [String] {
        var out: [String] = []
        if let avg = summary.avgHours {
            out.append("Sueño medio: \(hours(avg)) h")
            if let best = summary.bestNight, let worst = summary.worstNight {
                out.append("Mejor noche: \(hours(best.hours)) h · peor: \(hours(worst.hours)) h")
            }
        } else {
            out.append("Sin noches registradas esta semana.")
        }
        out.append("Sesiones zen: \(summary.sessions) (limpias: \(summary.clean)) · veces que volviste a abrirme: \(summary.opens)")
        out.append("Foco: \(summary.minutes) min · actividades terminadas: \(summary.done) · días activos: \(summary.activeDays) de 7")
        for (kind, minutes) in summary.byKind.sorted(by: { $0.value > $1.value }) {
            out.append("\(ActivityKind(rawValue: kind)?.title ?? "Otra"): \(minutes) min")
        }
        return out
    }

    private var toneText: String {
        switch summary.tone {
        case .good: return "¡Buen ritmo, choom!"
        case .normal: return "Vamos bien."
        case .low: return "Semana tranquila; mañana empezamos de nuevo."
        }
    }

    /// Una barra por día: el foco en minutos; hoy, en amarillo.
    private var bars: some View {
        let maxMinutes = max(1, summary.days.map { $0.focusMinutes }.max() ?? 1)
        return HStack(alignment: .bottom, spacing: 6) {
            ForEach(Array(summary.days.enumerated()), id: \.offset) { index, day in
                VStack(spacing: 4) {
                    Text(day.focusMinutes > 0 ? "\(day.focusMinutes)" : " ")
                        .font(HudFont.mono(10))
                        .foregroundStyle(Hud.paper2)
                    Rectangle()
                        .fill(index == summary.days.count - 1 ? Hud.yellow : Hud.green)
                        .frame(height: max(2, 90 * CGFloat(day.focusMinutes) / CGFloat(maxMinutes)))
                    Text(Self.weekdayLetter(day.key))
                        .font(HudFont.mono(11))
                        .foregroundStyle(Hud.paper3)
                }
                .frame(maxWidth: .infinity, alignment: .bottom)
            }
        }
        .frame(height: 130, alignment: .bottom)
    }

    // MARK: - Rachas

    private var streaksCard: some View {
        SettingsCard(frame: Hud.lineStrong) {
            SettingsTitle(text: "Rachas")
            streakRow("Actividad", now: summary.streakActivity, best: summary.best.activity)
            streakRow("Dormir 7 h o más", now: summary.streakSleep, best: summary.best.sleep)
            streakRow("Zen limpio", now: summary.zenStreak, best: summary.best.zen)
        }
    }

    private func streakRow(_ name: String, now: Int, best: Int) -> some View {
        SettingsBody(text: "🔥 \(name): \(Self.days(now)) (mejor: \(Self.days(best)))", color: Hud.yellow, size: 14)
    }

    // MARK: - Aviso del domingo

    private var remindCard: some View {
        SettingsCard(frame: Hud.lineStrong) {
            SettingsTitle(text: "Avisarme cada domingo")
            SettingsChoice(
                options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
                selection: Binding(
                    get: { remind },
                    set: { value in
                        remind = value
                        Task { await WeeklyStore.setRemind(value) }
                    }
                )
            )
        }
    }

    // MARK: - Ayudas

    private func reload() {
        summary = WeeklyStore.compute()
    }

    private func hours(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(1)))
    }

    private static func days(_ n: Int) -> String {
        "\(n) \(n == 1 ? "día" : "días")"
    }

    /// La inicial del día de una clave «yyyy-MM-dd» (L, M, X…), en el idioma del teléfono.
    private static func weekdayLetter(_ key: String) -> String {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return "" }
        var components = DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12)
        components.calendar = Calendar.current
        guard let date = Calendar.current.date(from: components) else { return "" }
        let weekday = Calendar.current.component(.weekday, from: date)
        return Calendar.current.veryShortWeekdaySymbols[weekday - 1]
    }
}
