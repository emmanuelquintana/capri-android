import SwiftUI
import WidgetKit

// Widgets de Capri para la pantalla de inicio (equivalentes a SleepWidget.kt y PomodoroWidget.kt).
// Sin AppIntents: los botones son enlaces capri://… que abren la app y hacen la misma acción (Capri/Widgets/WidgetLinks.swift).
// (1.18) Los widgets a tu medida (CustomWidgets.swift) sí usan AppIntents para elegir su diseño.
// Estado: UserDefaults del App Group (WidgetShared.swift). Sin App Group, el widget muestra su estado neutro.

@main
struct CapriWidgetBundle: WidgetBundle {
    var body: some Widget {
        CapriSleepWidget()
        CapriPomodoroWidget()
        CapriSmallCustomWidget()
        CapriMediumCustomWidget()
        CapriLargeCustomWidget()
    }
}

// MARK: - Lectura del estado compartido

private func sharedDefaults() -> UserDefaults? {
    UserDefaults(suiteName: WidgetShared.resolvedSuite)
}

struct SleepSnapshot {
    let known: Bool
    let on: Bool
    /// Epoch en ms, como sleep.json.
    let startMs: Double

    static let neutral = SleepSnapshot(known: false, on: false, startMs: 0)

    static func read() -> SleepSnapshot {
        guard let defaults = sharedDefaults(), defaults.object(forKey: WidgetShared.updated) != nil else {
            return .neutral
        }
        return SleepSnapshot(known: true,
                             on: defaults.bool(forKey: WidgetShared.sleepOn),
                             startMs: defaults.double(forKey: WidgetShared.sleepStart))
    }
}

struct PomodoroSnapshot {
    let known: Bool
    let on: Bool
    let title: String
    let focus: Bool
    let isBreak: Bool
    let end: Date
    let nextTitle: String
    let nextStart: Date?

    static let neutral = PomodoroSnapshot(known: false, on: false, title: "", focus: false, isBreak: false,
                                          end: Date(), nextTitle: "", nextStart: nil)

    static func read() -> PomodoroSnapshot {
        guard let defaults = sharedDefaults(), defaults.object(forKey: WidgetShared.updated) != nil else {
            return .neutral
        }
        let nextStart = defaults.double(forKey: WidgetShared.nextStart)
        return PomodoroSnapshot(
            known: true,
            on: defaults.bool(forKey: WidgetShared.pomoOn),
            title: defaults.string(forKey: WidgetShared.pomoTitle) ?? "",
            focus: defaults.bool(forKey: WidgetShared.pomoFocus),
            isBreak: defaults.bool(forKey: WidgetShared.pomoBreak),
            end: Date(timeIntervalSince1970: defaults.double(forKey: WidgetShared.pomoEnd)),
            nextTitle: defaults.string(forKey: WidgetShared.nextTitle) ?? "",
            nextStart: nextStart > 0 ? Date(timeIntervalSince1970: nextStart) : nil)
    }
}

// MARK: - Sueño de Capri

struct SleepEntry: TimelineEntry {
    let date: Date
    let snapshot: SleepSnapshot
}

struct SleepProvider: TimelineProvider {
    func placeholder(in context: Context) -> SleepEntry {
        SleepEntry(date: Date(), snapshot: .neutral)
    }

    func getSnapshot(in context: Context, completion: @escaping (SleepEntry) -> Void) {
        completion(SleepEntry(date: Date(), snapshot: SleepSnapshot.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SleepEntry>) -> Void) {
        let now = Date()
        let entry = SleepEntry(date: now, snapshot: SleepSnapshot.read())
        completion(Timeline(entries: [entry], policy: .after(now.addingTimeInterval(15 * 60))))
    }
}

struct SleepWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SleepEntry

    var body: some View {
        let state = entry.snapshot
        VStack(alignment: .leading, spacing: 8) {
            Text("SUEÑO DE CAPRI")
                .font(WidgetHud.label(10))
                .foregroundStyle(WidgetHud.cyan)
            Text(statusText(state))
                .font(WidgetHud.body(family == .systemSmall ? 13 : 15))
                .foregroundStyle(WidgetHud.paper)
                .lineLimit(3)
                .minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            if family == .systemSmall {
                if state.on {
                    WidgetButton(title: "Ya desperté", url: WidgetURL.sleepStop, color: WidgetHud.yellow)
                } else {
                    WidgetButton(title: "A dormir", url: WidgetURL.sleepStart, color: WidgetHud.yellow)
                }
            } else {
                HStack(spacing: 8) {
                    WidgetButton(title: "A dormir", url: WidgetURL.sleepStart, color: WidgetHud.yellow)
                    WidgetButton(title: "Ya desperté", url: WidgetURL.sleepStop, color: WidgetHud.paper2)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(WidgetHud.ink, for: .widget)
    }

    private func statusText(_ state: SleepSnapshot) -> String {
        guard state.known else { return "Abre Capri para ver tu noche" }
        if state.on {
            let since = Date(timeIntervalSince1970: state.startMs / 1000).formatted(date: .omitted, time: .shortened)
            return "Durmiendo desde las \(since)"
        }
        return "Listo para dormir"
    }
}

struct CapriSleepWidget: Widget {
    let kind = "CapriSleepWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SleepProvider()) { entry in
            SleepWidgetView(entry: entry)
        }
        .configurationDisplayName("Sueño de Capri")
        .description("«A dormir» y «Ya desperté», desde la pantalla de inicio.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Pomodoro de Capri

struct PomodoroEntry: TimelineEntry {
    let date: Date
    let snapshot: PomodoroSnapshot
}

struct PomodoroProvider: TimelineProvider {
    func placeholder(in context: Context) -> PomodoroEntry {
        PomodoroEntry(date: Date(), snapshot: .neutral)
    }

    func getSnapshot(in context: Context, completion: @escaping (PomodoroEntry) -> Void) {
        completion(PomodoroEntry(date: Date(), snapshot: PomodoroSnapshot.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PomodoroEntry>) -> Void) {
        let now = Date()
        let entry = PomodoroEntry(date: now, snapshot: PomodoroSnapshot.read())
        // La cuenta atrás la cuenta el sistema (Text(timerInterval:)); se vuelve a leer cada 15 min o al cambiar la app.
        completion(Timeline(entries: [entry], policy: .after(now.addingTimeInterval(15 * 60))))
    }
}

struct PomodoroWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: PomodoroEntry

    var body: some View {
        let state = entry.snapshot
        VStack(alignment: .leading, spacing: 6) {
            Text("POMODORO DE CAPRI")
                .font(WidgetHud.label(10))
                .foregroundStyle(WidgetHud.cyan)
            if !state.known {
                Text("Abre Capri para ver tu agenda")
                    .font(WidgetHud.body(14))
                    .foregroundStyle(WidgetHud.paper)
            } else if state.on {
                Text(state.title)
                    .font(WidgetHud.body(15))
                    .foregroundStyle(WidgetHud.paper)
                    .lineLimit(1)
                Text(phaseText(state))
                    .font(WidgetHud.label(11))
                    .foregroundStyle(WidgetHud.paper2)
                if state.end > Date() {
                    Text(timerInterval: Date()...state.end, countsDown: true)
                        .font(WidgetHud.label(family == .systemSmall ? 20 : 26))
                        .foregroundStyle(WidgetHud.yellow)
                        .monospacedDigit()
                }
            } else {
                Text("Listo para enfocarte")
                    .font(WidgetHud.body(15))
                    .foregroundStyle(WidgetHud.paper)
                if let next = nextText(state) {
                    Text(next)
                        .font(WidgetHud.label(11))
                        .foregroundStyle(WidgetHud.paper2)
                        .lineLimit(2)
                }
            }
            Spacer(minLength: 0)
            if state.on {
                WidgetButton(title: "Parar", url: WidgetURL.pomodoroStop, color: WidgetHud.paper2)
            } else {
                WidgetButton(title: "Empezar", url: WidgetURL.pomodoroStart, color: WidgetHud.yellow)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(WidgetHud.ink, for: .widget)
    }

    private func phaseText(_ state: PomodoroSnapshot) -> String {
        if state.isBreak { return "Descanso" }
        return state.focus ? "Foco" : "En marcha"
    }

    private func nextText(_ state: PomodoroSnapshot) -> String? {
        guard let start = state.nextStart, !state.nextTitle.isEmpty else { return nil }
        let when = start.formatted(date: .omitted, time: .shortened)
        return "Siguiente: \(state.nextTitle) a las \(when)"
    }
}

struct CapriPomodoroWidget: Widget {
    let kind = "CapriPomodoroWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: PomodoroProvider()) { entry in
            PomodoroWidgetView(entry: entry)
        }
        .configurationDisplayName("Pomodoro de Capri")
        .description("Lo que toca ahora, con su cuenta atrás, y «Empezar» y «Parar».")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
