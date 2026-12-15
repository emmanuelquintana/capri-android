import SwiftUI

// Tus actividades (Agenda.kt, tarjeta «Tus actividades» de MainActivity.kt): clases, estudio, trabajo, gym,
// concentración u otra, con días y hora; pomodoro; y «Empezar ahora». Se abre desde Funciones y desde Tú.

/// Hora de una actividad como Date de hoy, y de vuelta a horas y minutos.
enum ActivityTime {
    static func date(hour: Int, minute: Int) -> Date {
        Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: Date()) ?? Date()
    }

    static func parts(of date: Date) -> (hour: Int, minute: Int) {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        return (parts.hour ?? 0, parts.minute ?? 0)
    }

    /// Días en orden de lunes a domingo (valores de Calendar) y sus abreviaturas.
    static let weekOrder = [2, 3, 4, 5, 6, 7, 1]
    static let shortDays: [Int: String] = [2: "Lun", 3: "Mar", 4: "Mié", 5: "Jue", 6: "Vie", 7: "Sáb", 1: "Dom"]

    /// «Lun · Mié · 8:00 · 60 min · 25/5», como la fila de Android.
    static func summary(_ activity: Activity) -> String {
        let days = weekOrder.filter { activity.days.contains($0) }.compactMap { shortDays[$0] }.joined(separator: " · ")
        let time = date(hour: activity.hour, minute: activity.minute).formatted(date: .omitted, time: .shortened)
        var line = "\(days) · \(time)"
        if activity.durationMinutes > 0 { line += " · \(activity.durationMinutes) min" }
        if activity.hasPomodoro { line += " · \(activity.focusMinutes)/\(activity.breakMinutes)" }
        return line
    }
}

struct ActivitiesView: View {
    @ObservedObject private var store = ActivityStore.shared
    @State private var nowKind: ActivityKind = .focus
    @State private var editor: EditTarget?

    /// Qué se edita: una actividad existente (su posición) o una nueva.
    struct EditTarget: Identifiable {
        let id = UUID()
        let index: Int?
        let activity: Activity?
    }

    var body: some View {
        SettingsScreen(title: "Tus actividades", intro: "Clases, estudio, trabajo, gym o concentración: días y hora. Con el modo pomodoro te aviso al empezar, en cada cambio de foco y descanso, y al terminar. Todo se queda en tu teléfono.") {
            nowCard
            listCard
        }
        .onAppear {
            Task { await store.refresh() }
        }
        .sheet(item: $editor) { target in
            ActivityEditor(existing: target.activity) { activity in
                save(activity, at: target.index)
            }
        }
    }

    // MARK: - Empezar ahora

    private var nowCard: some View {
        SettingsCard(frame: Hud.green) {
            SettingsTitle(text: "Empezar ahora", color: Hud.green)
            if let rush = store.rush {
                TimelineView(.periodic(from: .now, by: 30)) { context in
                    rushInfo(rush, now: context.date)
                }
                Button("Parar") {
                    Task { await store.stopNow() }
                }
                .buttonStyle(HudButtonStyle(.line))
            } else {
                SettingsBody(text: "Un pomodoro ahora mismo, sin programarlo: 25 minutos de foco y 5 de descanso, cuatro vueltas. Gym: una hora.")
                SettingsChoice(
                    options: ActivityKind.allCases.filter { $0 != .lesson }.map { (label: $0.title, value: $0) },
                    selection: $nowKind
                )
                Button("Empezar ahora ›") {
                    Task { await store.startNow(nowKind) }
                }
                .buttonStyle(HudButtonStyle(.green))
            }
        }
    }

    /// Lo que corre: la actividad, la fase, y la cuenta atrás hasta el siguiente cambio (Text(timerInterval:)).
    @ViewBuilder
    private func rushInfo(_ rush: ActivityRush, now: Date) -> some View {
        let state = ActivityPlanner.state(of: rush.activity, start: rush.started, now: now)
        VStack(alignment: .leading, spacing: 8) {
            SettingsBody(text: "Hay un pomodoro en marcha. Te aviso en cada cambio.", color: Hud.yellow, size: 13)
            if let state {
                Text(state.focus ? "Foco · \(rush.activity.kind.title)" : "Descanso")
                    .font(HudFont.head(18))
                    .foregroundStyle(state.focus ? Hud.green : Hud.cyan)
                Text(timerInterval: now...state.next, countsDown: true)
                    .font(HudFont.mono(28))
                    .foregroundStyle(Hud.paper)
            }
        }
    }

    // MARK: - Lista

    private var listCard: some View {
        SettingsCard(frame: Hud.cyan) {
            SettingsTitle(text: "Tus actividades", color: Hud.cyan)
            if store.activities.isEmpty {
                SettingsBody(text: "Aún no anotas ninguna actividad.", color: Hud.paper3, size: 13)
            }
            ForEach(store.activities.indices, id: \.self) { index in
                row(index)
            }
            Button("Añadir actividad ›") {
                editor = EditTarget(index: nil, activity: nil)
            }
            .buttonStyle(HudButtonStyle(.green))
            SettingsBody(text: "Toca una actividad para editarla.", color: Hud.paper3, size: 12)
        }
    }

    private func row(_ index: Int) -> some View {
        let activity = store.activities[index]
        return HStack(spacing: 10) {
            Button {
                editor = EditTarget(index: index, activity: activity)
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text(activity.label)
                        .font(HudFont.head(15))
                        .foregroundStyle(Hud.paper)
                    Text(ActivityTime.summary(activity))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.cyan)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)

            Button("Quitar") {
                remove(at: index)
            }
            .buttonStyle(HudButtonStyle(.line))
        }
    }

    // MARK: - Cambios

    private func save(_ activity: Activity, at index: Int?) {
        var list = store.activities
        if let index, list.indices.contains(index) {
            list[index] = activity
        } else {
            list.append(activity)
        }
        Task { await store.replaceActivities(list) }
    }

    private func remove(at index: Int) {
        var list = store.activities
        guard list.indices.contains(index) else { return }
        list.remove(at: index)
        Task { await store.replaceActivities(list) }
    }
}

/// Hoja para añadir o editar una actividad: tipo, nombre (clase u otra), días, hora, duración y pomodoro.
struct ActivityEditor: View {
    let existing: Activity?
    let onSave: (Activity) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var kind: ActivityKind
    @State private var name: String
    @State private var days: Set<Int>
    @State private var time: Date
    @State private var hasLength: Bool
    @State private var length: Int
    @State private var usePomodoro: Bool
    @State private var focus: Int
    @State private var rest: Int

    init(existing: Activity?, onSave: @escaping (Activity) -> Void) {
        self.existing = existing
        self.onSave = onSave
        let base = existing ?? Activity(days: [], hour: 8, minute: 0)
        _kind = State(initialValue: existing?.kind ?? .lesson)
        _name = State(initialValue: existing?.name ?? "")
        _days = State(initialValue: base.days)
        _time = State(initialValue: ActivityTime.date(hour: base.hour, minute: base.minute))
        _hasLength = State(initialValue: existing.map { $0.durationMinutes > 0 } ?? true)
        _length = State(initialValue: existing.map { $0.durationMinutes > 0 ? $0.durationMinutes : 60 } ?? 60)
        _usePomodoro = State(initialValue: existing?.hasPomodoro ?? true)
        _focus = State(initialValue: existing.map { $0.focusMinutes > 0 ? $0.focusMinutes : 25 } ?? 25)
        _rest = State(initialValue: existing.map { $0.breakMinutes > 0 ? $0.breakMinutes : 5 } ?? 5)
    }

    /// Las clases y «otra» tienen nombre; los demás tipos son su propio nombre. Gym no lleva pomodoro.
    private var takesName: Bool { kind == .lesson || kind == .other }
    private var takesPomodoro: Bool { kind != .lesson && kind != .gym }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel(existing == nil ? "Añadir actividad" : "Editar actividad", color: Hud.yellow)

                    SettingsTitle(text: "¿Qué tipo de actividad?")
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 6)], spacing: 6) {
                        ForEach(ActivityKind.allCases, id: \.self) { option in
                            chip(option.title, chosen: kind == option) {
                                kind = option
                            }
                        }
                    }

                    if takesName {
                        TextField(kind == .lesson ? "Materia (opcional)" : "Nombre de la actividad", text: Binding(
                            get: { name },
                            set: { name = String($0.prefix(40)) }
                        ))
                        .font(HudFont.body(17))
                        .foregroundStyle(Hud.paper)
                        .tint(Hud.yellow)
                        .padding(.bottom, 6)
                        .overlay(alignment: .bottom) {
                            Rectangle().fill(Hud.yellow).frame(height: 1)
                        }
                    }

                    SettingsTitle(text: "¿Qué días?")
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 6)], spacing: 6) {
                        ForEach(ActivityTime.weekOrder, id: \.self) { day in
                            chip((ActivityTime.shortDays[day] ?? "").uppercased(), chosen: days.contains(day)) {
                                if days.contains(day) { days.remove(day) } else { days.insert(day) }
                            }
                        }
                    }

                    SettingsTitle(text: "¿A qué hora empieza?")
                    DatePicker("Hora", selection: $time, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)

                    SettingsTitle(text: "¿Cuánto dura?")
                    Toggle(isOn: $hasLength) {
                        Text("Con duración")
                            .font(HudFont.body(15))
                            .foregroundStyle(Hud.paper)
                    }
                    .tint(Hud.yellow)
                    if hasLength {
                        Stepper(value: $length, in: 5...1440, step: 5) {
                            Text("\(length) min")
                                .font(HudFont.mono(14))
                                .foregroundStyle(Hud.cyan)
                        }
                    }

                    if takesPomodoro {
                        SettingsTitle(text: "Modo pomodoro")
                        Toggle(isOn: $usePomodoro) {
                            Text("Pomodoro")
                                .font(HudFont.body(15))
                                .foregroundStyle(Hud.paper)
                        }
                        .tint(Hud.yellow)
                        if usePomodoro {
                            Stepper(value: $focus, in: 1...240) {
                                Text("Foco: \(focus) min")
                                    .font(HudFont.mono(14))
                                    .foregroundStyle(Hud.paper2)
                            }
                            Stepper(value: $rest, in: 1...240) {
                                Text("Descanso: \(rest) min")
                                    .font(HudFont.mono(14))
                                    .foregroundStyle(Hud.paper2)
                            }
                        }
                    }

                    Button("Guardar") {
                        onSave(makeActivity())
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.main))
                    .disabled(days.isEmpty)

                    Button("Cancelar") {
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
        }
        // Una actividad nueva empieza con la duración que Android sugiere: 2 h para estudio, trabajo y concentración.
        .onChange(of: kind) { _, newKind in
            guard existing == nil else { return }
            length = [ActivityKind.study, .work, .focus].contains(newKind) ? 120 : 60
        }
    }

    private func makeActivity() -> Activity {
        let (hour, minute) = ActivityTime.parts(of: time)
        let pomodoro = takesPomodoro && usePomodoro
        return Activity(
            days: days,
            hour: hour,
            minute: minute,
            name: takesName ? name.trimmingCharacters(in: .whitespaces) : "",
            kind: kind,
            durationMinutes: hasLength ? length : 0,
            focusMinutes: pomodoro ? focus : 0,
            breakMinutes: pomodoro ? rest : 0)
    }

    private func chip(_ text: String, chosen: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text)
                .font(HudFont.mono(12))
                .foregroundStyle(chosen ? Hud.ink : Hud.paper)
                .frame(maxWidth: .infinity, minHeight: 38)
                .background(chosen ? Hud.green : Color.clear)
                .overlay(Rectangle().stroke(chosen ? Hud.green : Hud.lineStrong, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(chosen ? [.isButton, .isSelected] : .isButton)
    }
}
