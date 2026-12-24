import SwiftUI

// Ajustes › Personalidad de Capri (1.15.3, igual que Android): todo lo de su personalidad en una pantalla,
// con las barras de ánimo en vivo. Las barras se leen de `feelingsState` (lo guarda feelings.js) y el vínculo de `bond.xp`.

/// Las cuatro barras de ánimo (y, si `compact` es falso, el vínculo contigo), siguiendo el config guardado.
struct MoodBars: View {
    var compact: Bool = false
    @State private var values: [Double] = MoodBars.read()
    private let timer = Timer.publish(every: 1.5, on: .main, in: .common).autoconnect()

    private static func read() -> [Double] {
        let config = BridgeStorage.readConfig()
        let feelings = config["feelingsState"] as? [String: Any] ?? [:]
        func number(_ key: String, _ def: Double) -> Double { (feelings[key] as? NSNumber)?.doubleValue ?? def }
        let xp = ((config["bond"] as? [String: Any])?["xp"] as? NSNumber)?.doubleValue ?? 0
        return [number("joy", 60), number("anger", 0), number("sad", 0), number("bored", 20), xp / 10]
    }

    private var rows: [(String, Color)] {
        var list: [(String, Color)] = [("Alegría", Hud.yellow), ("Enojo", Hud.red), ("Tristeza", Hud.cyan), ("Aburrimiento", Hud.mane)]
        if !compact { list.append(("Vínculo contigo", Hud.green)) }
        return list
    }

    var body: some View {
        VStack(spacing: compact ? 4 : 8) {
            ForEach(rows.indices, id: \.self) { i in
                let value = min(max(values[i], 0), 100)
                VStack(spacing: 2) {
                    HStack {
                        Text(rows[i].0.uppercased()).font(HudFont.mono(11)).foregroundStyle(Hud.paper2).tracking(0.4)
                        Spacer()
                        Text("\(Int(value))").font(HudFont.mono(11)).foregroundStyle(Hud.paper2)
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Rectangle().fill(Hud.ink)
                            Rectangle().fill(rows[i].1).frame(width: max(0, (geo.size.width - 4) * value / 100)).padding(2)
                        }
                        .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
                    }
                    .frame(height: compact ? 8 : 12)
                }
            }
        }
        .onReceive(timer) { _ in values = MoodBars.read() }
    }
}

/// Ajustes › Personalidad de Capri.
struct PersonaSettingsView: View {
    @ObservedObject private var config = AppConfig.shared

    private static let all: [(label: String, value: String)] = [
        ("Cariñosa", "tender"), ("Sarcástica", "tsundere"), ("Tímida y tranquila", "calm"), ("Enérgica", "playful"),
        ("Mandona", "bossy"), ("Preguntona", "curious"), ("Celosa", "jealous"), ("Bromista", "joker"), ("Dramática", "dramatic"),
    ]

    /// Las elegidas: la lista nueva, o la personalidad única de antes si todavía no hay lista.
    private var picked: Set<String> {
        let saved = BridgeStorage.readConfig()
        if let list = saved["personalityModes"] as? [String] { return Set(list) }
        if let old = saved["personality"] as? String, old != "default" { return [old] }
        return []
    }

    private func toggle(_ id: String) {
        var now = picked
        if now.contains(id) { now.remove(id) } else { now.insert(id) }
        config.set("personalityModes", Self.all.map { $0.value }.filter { now.contains($0) })
    }

    var body: some View {
        SettingsScreen(title: "Personalidad de Capri") {
            SettingsCard(frame: Hud.red) {
                SettingsTitle(text: "Su ánimo ahora")
                SettingsBody(text: "Barras que se mueven en vivo según cómo la trates.")
                MoodBars()
            }

            toggleCard("Ánimo propio", "Capri tiene su propio ánimo según cómo la tratas: puede enojarse, ponerse triste o aburrirse, y se nota en cómo habla y en cómo se ve. Apagado: siempre igual.", key: "feelings", def: true, frame: Hud.mane)

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Su personalidad")
                SettingsBody(text: "Elige las que quieras: se mezclan. Sin ninguna, es ella misma.")
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 120), spacing: 6)], alignment: .leading, spacing: 6) {
                    ForEach(Self.all.indices, id: \.self) { i in
                        let item = Self.all[i]
                        let on = picked.contains(item.value)
                        Button { toggle(item.value) } label: {
                            Text(item.label.uppercased())
                                .font(HudFont.mono(11))
                                .tracking(0.4)
                                .multilineTextAlignment(.center)
                                .foregroundStyle(on ? Hud.ink : Hud.paper)
                                .frame(maxWidth: .infinity, minHeight: 38)
                                .padding(.horizontal, 6)
                                .background(on ? Hud.green : Color.clear)
                                .overlay(Rectangle().stroke(on ? Hud.green : Hud.lineStrong, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(item.label)
                        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
                    }
                }
            }

            toggleCard("Te extraña", "Si pasas días sin hablarle, se pone un poco celosa cuando vuelves.", key: "awayJealous", def: true, frame: Hud.red)
            toggleCard("Vínculo", "Se va acercando a ti con el tiempo y se nota en cómo te habla.", key: "bondEnabled", def: true, frame: Hud.green)
            toggleCard("Habla por su cuenta", "Te inicia pláticas y dice cosas de vez en cuando sin que se lo pidas.", key: "spontaneous", def: false, frame: Hud.cyan)
        }
    }

    private func toggleCard(_ title: String, _ how: String, key: String, def: Bool, frame: Color) -> some View {
        SettingsCard(frame: frame) {
            SettingsTitle(text: title)
            SettingsBody(text: how)
            SettingsChoice(
                options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
                selection: AppConfig.shared.binding(key, default: def)
            )
        }
    }
}
