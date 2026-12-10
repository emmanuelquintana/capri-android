import EventKit
import SwiftUI
import UIKit

// MARK: - Piezas comunes de las pantallas de Ajustes (estética Hud, docs/ios/ESTETICA.md)

/// Lo que comparten las pantallas de Ajustes de iOS (portadas de MainActivity.kt): abrir pantallas de la capa web,
/// enlaces, bindings numéricos sobre AppConfig y las piezas visuales (cabecera, placas, elección en píldoras, notas).
enum SettingsKit {
    /// Pide a la app que abra una pantalla (lo que en Android eran los Intent): AppNavigator cambia de pestaña o
    /// presenta la hoja (ver Navigation.swift).
    static func open(_ screen: String, _ extra: [String: String] = [:]) {
        AppNavigator.shared.open(screen, extra: extra)
    }

    static func openLink(_ text: String) {
        guard let url = URL(string: text) else { return }
        UIApplication.shared.open(url)
    }

    static func openAppSettings() {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
        UIApplication.shared.open(url)
    }

    /// Entero de config.json (por defecto si falta), como Store.configNumber en Android.
    static func int(_ key: String, _ def: Int) -> Binding<Int> {
        Binding(
            get: { AppConfig.shared.int(key, def) },
            set: { AppConfig.shared.set(key, $0) }
        )
    }

    /// Decimal de config.json (por defecto si falta).
    static func double(_ key: String, _ def: Double) -> Binding<Double> {
        Binding(
            get: { AppConfig.shared.double(key, def) },
            set: { AppConfig.shared.set(key, $0) }
        )
    }
}

/// Pantalla de Ajustes: fondo Hud, cabecera «// TÍTULO», texto de introducción y contenido con desplazamiento.
struct SettingsScreen<Content: View>: View {
    let title: String
    let intro: String?
    private let content: Content

    init(title: String, intro: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.intro = intro
        self.content = content()
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel(title, color: Hud.yellow)
                    if let intro = intro {
                        SettingsBody(text: intro, color: Hud.paper2, size: 14)
                    }
                    content
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
        }
    }
}

/// Tarjeta en placa Hud (marco amarillo por defecto, copia opcional detrás).
struct SettingsCard<Content: View>: View {
    let frame: Color
    let echo: Color?
    private let content: Content

    init(frame: Color = Hud.yellow, echo: Color? = nil, @ViewBuilder content: () -> Content) {
        self.frame = frame
        self.echo = echo
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            content
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: frame, echo: echo)
    }
}

/// Título de tarjeta en la fuente de cabecera.
struct SettingsTitle: View {
    let text: String
    var color: Color = Hud.paper

    var body: some View {
        Text(text.uppercased())
            .font(HudFont.head(17))
            .foregroundStyle(color)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// Texto de cuerpo, con el interlineado de Android (1.15).
struct SettingsBody: View {
    let text: String
    var color: Color = Hud.paper2
    var size: CGFloat = 13

    var body: some View {
        Text(text)
            .font(HudFont.body(size))
            .foregroundStyle(color)
            .lineSpacing(3)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// Nota «no disponible en iPhone»: lo que depende de Android se muestra, pero explicando que aquí no funciona.
struct SettingsUnavailable: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("NO DISPONIBLE EN IPHONE")
                .font(HudFont.mono(12))
                .tracking(1.2)
                .foregroundStyle(Hud.yellow)
            SettingsBody(text: text, color: Hud.paper3, size: 12)
        }
    }
}

/// Una elección en píldoras: la opción activa en verde, las demás con marco fino (como las opciones de Ui.kt).
struct SettingsChoice<T: Hashable>: View {
    let options: [(label: String, value: T)]
    @Binding var selection: T

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 6)], alignment: .leading, spacing: 6) {
            ForEach(options.indices, id: \.self) { index in
                let option = options[index]
                let chosen = option.value == selection
                Button {
                    selection = option.value
                } label: {
                    Text(option.label.uppercased())
                        .font(HudFont.mono(11))
                        .tracking(0.4)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(chosen ? Hud.ink : Hud.paper)
                        .frame(maxWidth: .infinity, minHeight: 34)
                        .padding(.horizontal, 6)
                        .background(chosen ? Hud.green : Color.clear)
                        .overlay(Rectangle().stroke(chosen ? Hud.green : Hud.lineStrong, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(option.label)
                .accessibilityAddTraits(chosen ? [.isButton, .isSelected] : .isButton)
            }
        }
    }
}

/// Fila de entrada a una subpantalla (como `entry(...)` de Android): título, explicación y una flecha.
struct SettingsEntryLabel: View {
    let title: String
    let how: String

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title.uppercased())
                    .font(HudFont.head(16))
                    .foregroundStyle(Hud.paper)
                SettingsBody(text: how, color: Hud.paper2, size: 13)
            }
            Spacer(minLength: 8)
            Text("›")
                .font(HudFont.mono(18))
                .foregroundStyle(Hud.yellow)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.lineStrong)
    }
}

// MARK: - Tú (youPage de MainActivity.kt)

/// Ajustes › Tú: cómo te llama, cuenta, lo que recuerda, historial, neurodanzas, cumpleaños, trato, agenda, modo sueño
/// y el escáner (que en iPhone no puede existir). Cada parte es una subpantalla, como en Android.
struct YouSettingsView: View {
    var body: some View {
        SettingsScreen(
            title: "Tú",
            intro: "Lo que Capri sabe de ti: cómo te llama, tu cumpleaños, lo que recuerda y cómo te cuida."
        ) {
            NameCard()

            NavigationLink {
                AccountSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Tu cuenta", how: "Tu memoria y tus ajustes guardados en la nube.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                MemorySettingsPage()
            } label: {
                SettingsEntryLabel(title: "Lo que recuerda de ti", how: "Lo que recuerda de ti y lo que quieres que olvide.")
            }
            .buttonStyle(.plain)

            Button {
                SettingsKit.open("chatlog")
            } label: {
                SettingsEntryLabel(title: "Historial de chat", how: "Todas tus pláticas con ella.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                NeuroSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Neurodanzas", how: "Las neurodanzas que graba para ti.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                BirthdaySettingsPage()
            } label: {
                SettingsEntryLabel(title: "Tu cumpleaños", how: "Ese día te celebra.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                TreatSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Cómo te trata", how: "Tus pronombres, su personalidad y algunos detalles.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                AgendaSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Tus clases y tu calendario", how: "Tus clases y, si quieres, tu calendario.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                SleepSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Modo sueño", how: "Capri duerme contigo y, si quieres, te despierta.")
            }
            .buttonStyle(.plain)

            NavigationLink {
                ScanSettingsPage()
            } label: {
                SettingsEntryLabel(title: "Escáner de seguridad", how: "Revisa tus apps y archivos buscando señales de alerta.")
            }
            .buttonStyle(.plain)
        }
    }
}

/// «Cómo te llama»: el nombre o apodo (userName), hasta 24 letras.
private struct NameCard: View {
    @ObservedObject private var config = AppConfig.shared

    private var name: Binding<String> {
        let source = AppConfig.shared.stringBinding("userName", default: "")
        return Binding(
            get: { source.wrappedValue },
            set: { source.wrappedValue = String($0.prefix(24)) }
        )
    }

    var body: some View {
        SettingsCard {
            SettingsTitle(text: "Cómo te llama")
            TextField("Tu nombre o apodo", text: name)
                .font(HudFont.body(17))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .textInputAutocapitalization(.words)
                .submitLabel(.done)
                .padding(.bottom, 6)
                .overlay(alignment: .bottom) {
                    Rectangle().fill(Hud.yellow).frame(height: 1)
                }
        }
    }
}

/// Tú › Tu cuenta. La cuenta (Account.kt) depende del inicio de sesión de Android: en iPhone se ve, pero no funciona.
private struct AccountSettingsPage: View {
    var body: some View {
        SettingsScreen(title: "Tu cuenta") {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: "Tu cuenta", color: Hud.cyan)
                SettingsBody(text: "Entra y su memoria de ti, tus ajustes, tus clases y tu chat se guardan en la nube: en un teléfono nuevo o al reinstalar, te sigue recordando. Tus claves de IA nunca salen de este teléfono.")
                SettingsBody(text: "Sin cuenta", color: Hud.paper, size: 14)
                SettingsUnavailable(text: "La cuenta todavía no está en iPhone. Por ahora tu memoria, tus ajustes y tus clases se quedan en este teléfono.")
            }
        }
    }
}

/// Tú › Lo que recuerda de ti: si Capri guarda lo importante de sus charlas (longMemory).
private struct MemorySettingsPage: View {
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: "Lo que recuerda de ti") {
            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Lo que recuerda de ti")
                SettingsBody(text: "Después de una charla, Capri apunta lo importante (lo que te gusta, la gente de la que hablas, lo que te pasa) para acordarse la próxima vez. Se queda solo en este teléfono; para apuntarlo le pregunta a su IA una vez por charla.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: AppConfig.shared.binding("longMemory", default: true)
                )
            }
        }
    }
}

/// Tú › Neurodanzas: cuántas hay guardadas (neuro.json) y el acceso a la página.
private struct NeuroSettingsPage: View {
    var body: some View {
        SettingsScreen(title: "Neurodanzas") {
            SettingsCard(frame: Hud.mane, echo: Hud.cyan) {
                SettingsTitle(text: "Neurodanzas", color: Hud.mane)
                SettingsBody(text: "Neurodanzas: recuerdos suyos, grabados para ti. Dale mucho cariño (acaríciala, platica con ella) y de vez en cuando te graba una para que la veas. Luego te dice qué opina. También se la puedes pedir: «Capri, dame una neurodanza».")
                Text(countText)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper)
                Button("Ver sus neurodanzas ›") {
                    SettingsKit.open("neuro")
                }
                .buttonStyle(HudButtonStyle(.line))
            }
        }
    }

    /// Las neurodanzas guardadas: las de neuro.json (lista JSON). Sin ninguna, el mensaje de Android.
    private var countText: String {
        let count: Int
        if let data = BridgeStorage.readData(NeuroStore.fileName),
           let list = (try? JSONSerialization.jsonObject(with: data)) as? [Any] {
            count = list.count
        } else {
            count = 0
        }
        if count == 0 { return "Todavía ninguna. Dale cariño." }
        return count == 1 ? "1 neurodanza guardada" : "\(count) neurodanzas guardadas"
    }
}

// MARK: Cumpleaños

/// Fechas de Tú (birthday, classes, lastAlarm…) que no son Bool/String: se leen de config.json y se escriben con AppConfig.
private enum YouData {
    /// El cumpleaños guardado como {m, d} (sin año: solo importa el día), o nil.
    static func birthday() -> (month: Int, day: Int)? {
        guard let object = BridgeStorage.readConfig()["birthday"] as? [String: Any],
              let month = object["m"] as? Int,
              let day = object["d"] as? Int,
              (1...12).contains(month), (1...31).contains(day) else {
            return nil
        }
        return (month, day)
    }

    /// Un día de 2000 (año bisiesto) con ese mes y día, para mostrarlo en un DatePicker.
    static func date(month: Int, day: Int) -> Date {
        var parts = DateComponents()
        parts.year = 2000
        parts.month = month
        parts.day = day
        return Calendar(identifier: .gregorian).date(from: parts) ?? Date()
    }

    static func monthDay(of date: Date) -> (month: Int, day: Int) {
        let parts = Calendar(identifier: .gregorian).dateComponents([.month, .day], from: date)
        return (parts.month ?? 1, parts.day ?? 1)
    }

    /// Una hora de hoy a partir de minutos desde medianoche.
    static func time(minutes: Int) -> Date {
        var parts = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        parts.hour = minutes / 60
        parts.minute = minutes % 60
        parts.second = 0
        return Calendar.current.date(from: parts) ?? Date()
    }

    /// La próxima vez que sea esa hora (si ya pasó hace un minuto o más, mañana), en ms desde epoch, como Sleep en Android.
    static func nextAlarmMs(minutes: Int) -> Double {
        var date = time(minutes: minutes)
        if date.timeIntervalSinceNow <= 60 {
            date = Calendar.current.date(byAdding: .day, value: 1, to: date) ?? date
        }
        return date.timeIntervalSince1970 * 1000
    }
}

/// Tú › Tu cumpleaños: la fecha (sin año) que Capri celebra. Se guarda como {m, d} en la clave birthday.
private struct BirthdaySettingsPage: View {
    @State private var saved: (month: Int, day: Int)? = YouData.birthday()
    @State private var picked: Date = YouData.date(month: 1, day: 1)
    @State private var picking = false

    var body: some View {
        SettingsScreen(title: "Tu cumpleaños") {
            SettingsCard(frame: Hud.red) {
                SettingsTitle(text: "Tu cumpleaños", color: Hud.red)
                SettingsBody(text: "Ese día te festeja: confeti, te felicita en voz alta y hace su fiesta. También te lo puede preguntar en su chat.")
                Text(shownText)
                    .font(HudFont.head(17))
                    .foregroundStyle(Hud.paper)

                Button(picking ? "Cerrar" : "Elegir la fecha ›") {
                    if !picking, let saved = saved {
                        picked = YouData.date(month: saved.month, day: saved.day)
                    }
                    picking.toggle()
                }
                .buttonStyle(HudButtonStyle(.green))

                if picking {
                    DatePicker("Fecha", selection: $picked, displayedComponents: .date)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)
                    Button("Guardar fecha") {
                        save()
                    }
                    .buttonStyle(HudButtonStyle(.main))
                }

                if saved != nil {
                    Button("Quitar") {
                        clear()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
            }
        }
    }

    private var shownText: String {
        guard let saved = saved else { return "Todavía sin fecha" }
        return YouData.date(month: saved.month, day: saved.day)
            .formatted(.dateTime.day().month(.wide))
    }

    private func save() {
        let parts = YouData.monthDay(of: picked)
        AppConfig.shared.set("birthday", ["m": parts.month, "d": parts.day])
        saved = parts
        picking = false
    }

    private func clear() {
        AppConfig.shared.set("birthday", nil)
        saved = nil
        picking = false
    }
}

// MARK: Cómo te trata

/// Tú › Cómo te trata: pronombres, personalidad, doble toque, «te extraña», el lore de Edgerunners y el ánimo propio.
private struct TreatSettingsPage: View {
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: "Cómo te trata") {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: "Tus pronombres", color: Hud.cyan)
                SettingsBody(text: "Cómo se refiere a ti. «No suponer» evita adivinar por tu nombre o tu voz.")
                SettingsChoice(
                    options: [
                        (label: "No suponer", value: "auto"),
                        (label: "Ella", value: "she"),
                        (label: "Él", value: "he"),
                        (label: "Elle", value: "they"),
                        (label: "Solo mi nombre", value: "none"),
                    ],
                    selection: AppConfig.shared.stringBinding("userPronouns", default: "auto")
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Su personalidad")
                SettingsBody(text: "Cómo se porta contigo. Se suma a como ya es.")
                SettingsChoice(
                    options: [
                        (label: "Normal", value: "default"),
                        (label: "Cariñosa", value: "tender"),
                        (label: "Sarcástica", value: "tsundere"),
                        (label: "Tímida y tranquila", value: "calm"),
                        (label: "Enérgica", value: "playful"),
                    ],
                    selection: AppConfig.shared.stringBinding("personality", default: "default")
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Doble toque para acariciarla")
                SettingsBody(text: "Tócala dos veces rápido y se recarga en tu mano.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: AppConfig.shared.binding("petDouble", default: true)
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Te extraña")
                SettingsBody(text: "Si pasas días sin hablarle, se pone un poco celosa cuando vuelves.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: AppConfig.shared.binding("awayJealous", default: true)
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Lore de Edgerunners")
                SettingsBody(text: "Conoce la serie y sus personajes, y solo los menciona si tú lo haces.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: AppConfig.shared.binding("lore", default: true)
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: "Ánimo propio")
                SettingsBody(text: "Capri tiene su propio ánimo según cómo la tratas: puede enojarse, ponerse triste o aburrirse, y se nota en cómo habla y en cómo se ve. Apagado: siempre igual.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: AppConfig.shared.binding("feelings", default: true)
                )
            }
        }
    }
}

// MARK: Agenda

/// Una clase: días (1 = domingo … 7 = sábado, como Calendar), hora, minuto y materia. Se guarda como en Android.
private struct Lesson {
    var days: [Int]
    var hour: Int
    var minute: Int
    var name: String

    init(days: [Int], hour: Int, minute: Int, name: String) {
        self.days = days
        self.hour = hour
        self.minute = minute
        self.name = name
    }

    init?(object: [String: Any]) {
        guard let days = object["d"] as? [Int], !days.isEmpty else { return nil }
        self.days = days
        hour = min(max(object["h"] as? Int ?? 0, 0), 23)
        minute = min(max(object["m"] as? Int ?? 0, 0), 59)
        name = String((object["n"] as? String ?? "").prefix(40))
    }

    var object: [String: Any] {
        ["d": days.sorted(), "h": hour, "m": minute, "n": name]
    }
}

/// Días en orden de lunes a domingo (valores de Calendar) y sus abreviaturas.
private enum WeekDays {
    static let order = [2, 3, 4, 5, 6, 7, 1]
    static let short: [Int: String] = [2: "Lun", 3: "Mar", 4: "Mié", 5: "Jue", 6: "Vie", 7: "Sáb", 1: "Dom"]
}

/// Tú › Tus clases y tu calendario: las clases (classes) y el permiso del calendario con EventKit.
private struct AgendaSettingsPage: View {
    @State private var lessons: [Lesson] = (BridgeStorage.readConfig()["classes"] as? [[String: Any]] ?? [])
        .compactMap { Lesson(object: $0) }
    @State private var editing: Int?
    @State private var showEditor = false
    @State private var calendarAllowed = EKEventStore.authorizationStatus(for: .event) == .fullAccess
    @State private var calendarNote: String?
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: "Tus clases y tu calendario") {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: "Tus clases", color: Hud.cyan)
                SettingsBody(text: "Dime qué días tienes clase y a qué hora: una hora antes te llega mi notificación especial. Todo se queda en tu teléfono.")
                if lessons.isEmpty {
                    SettingsBody(text: "Aún no anotas ninguna clase.", color: Hud.paper3, size: 13)
                }
                ForEach(lessons.indices, id: \.self) { index in
                    lessonRow(index)
                }
                Button("Añadir clase ›") {
                    editing = nil
                    showEditor = true
                }
                .buttonStyle(HudButtonStyle(.green))
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: "Tu calendario", color: Hud.paper)
                SettingsBody(text: "Si quieres, leo tu calendario para recordarte lo que se acerca. Solo lo leo, nunca cambio nada, y nada sale de tu teléfono.")
                SettingsChoice(
                    options: [(label: "Desactivado", value: false), (label: "Activado", value: true)],
                    selection: Binding(
                        get: { AppConfig.shared.flag("calendar", false) && calendarAllowed },
                        set: { setCalendar($0) }
                    )
                )
                if let note = calendarNote {
                    SettingsBody(text: note, color: Hud.yellow, size: 12)
                }
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: "Tus contactos")
                SettingsUnavailable(text: "«Capri, llama a mamá» busca el nombre en tus contactos de Android y abre el teléfono con el número listo. En iPhone no está disponible.")
            }
        }
        .sheet(isPresented: $showEditor) {
            LessonEditor(lesson: editing.flatMap { index in lessons.indices.contains(index) ? lessons[index] : nil }) { lesson in
                save(lesson)
            }
        }
    }

    private func lessonRow(_ index: Int) -> some View {
        let lesson = lessons[index]
        let days = WeekDays.order.filter { lesson.days.contains($0) }.compactMap { WeekDays.short[$0] }.joined(separator: " · ")
        let time = YouData.time(minutes: lesson.hour * 60 + lesson.minute).formatted(date: .omitted, time: .shortened)
        return HStack(spacing: 10) {
            Button {
                editing = index
                showEditor = true
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text(lesson.name.isEmpty ? "Tu clase" : lesson.name)
                        .font(HudFont.head(15))
                        .foregroundStyle(Hud.paper)
                    Text("\(days) · \(time)")
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.cyan)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)

            Button("Quitar") {
                lessons.remove(at: index)
                persist()
            }
            .buttonStyle(HudButtonStyle(.line))
        }
    }

    private func save(_ lesson: Lesson) {
        if let index = editing, lessons.indices.contains(index) {
            lessons[index] = lesson
        } else {
            lessons.append(lesson)
        }
        persist()
    }

    private func persist() {
        AppConfig.shared.set("classes", lessons.map { $0.object })
    }

    /// Encender pide el permiso de calendario (EventKit, acceso completo); sin él, queda apagado.
    private func setCalendar(_ on: Bool) {
        guard on else {
            AppConfig.shared.set("calendar", false)
            calendarNote = nil
            return
        }
        guard Bundle.main.object(forInfoDictionaryKey: "NSCalendarsFullAccessUsageDescription") != nil else {
            calendarNote = "El permiso de calendario todavía no está disponible en esta versión de la app."
            return
        }
        Task {
            let granted = (try? await EKEventStore().requestFullAccessToEvents()) ?? false
            calendarAllowed = granted
            AppConfig.shared.set("calendar", granted)
            calendarNote = granted ? nil : "Sin permiso no puedo leer tu calendario. Puedes darlo en Ajustes del iPhone."
        }
    }
}

/// Hoja para añadir o editar una clase: materia (opcional), días y hora.
private struct LessonEditor: View {
    let lesson: Lesson?
    let onSave: (Lesson) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @State private var days: Set<Int>
    @State private var time: Date

    init(lesson: Lesson?, onSave: @escaping (Lesson) -> Void) {
        self.lesson = lesson
        self.onSave = onSave
        _name = State(initialValue: lesson?.name ?? "")
        _days = State(initialValue: Set(lesson?.days ?? []))
        let minutes = lesson.map { $0.hour * 60 + $0.minute } ?? 8 * 60
        _time = State(initialValue: YouData.time(minutes: minutes))
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel(lesson == nil ? "Añadir clase" : "Editar clase", color: Hud.yellow)

                    TextField("Materia (opcional)", text: Binding(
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

                    SettingsTitle(text: "¿Qué días?")
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 6)], spacing: 6) {
                        ForEach(WeekDays.order, id: \.self) { day in
                            let chosen = days.contains(day)
                            Button {
                                if chosen { days.remove(day) } else { days.insert(day) }
                            } label: {
                                Text((WeekDays.short[day] ?? "").uppercased())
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

                    SettingsTitle(text: "¿A qué hora empieza?")
                    DatePicker("Hora", selection: $time, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)

                    Button("Guardar") {
                        let parts = Calendar.current.dateComponents([.hour, .minute], from: time)
                        onSave(Lesson(
                            days: Array(days),
                            hour: parts.hour ?? 0,
                            minute: parts.minute ?? 0,
                            name: name.trimmingCharacters(in: .whitespaces)
                        ))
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
    }
}

// MARK: Modo sueño

/// Tú › Modo sueño (sleepCard de Android): «Dormir con Capri», la alarma y el estado de la noche (SleepStore).
private struct SleepSettingsPage: View {
    @State private var on = (SleepStore.state()["on"] as? Bool) ?? false
    @State private var startedAt = (SleepStore.state()["start"] as? Double) ?? 0
    @ObservedObject private var config = AppConfig.shared

    /// Minutos desde medianoche de la alarma; -1 = sin alarma (como en Android, por defecto 7:00).
    private var alarmMinutes: Binding<Int> {
        SettingsKit.int("lastAlarm", 7 * 60)
    }

    private var alarmOn: Binding<Bool> {
        let minutes = alarmMinutes
        return Binding(
            get: { minutes.wrappedValue >= 0 },
            set: { minutes.wrappedValue = $0 ? (minutes.wrappedValue >= 0 ? minutes.wrappedValue : 7 * 60) : -1 }
        )
    }

    private var alarmTime: Binding<Date> {
        let minutes = alarmMinutes
        return Binding(
            get: { YouData.time(minutes: max(minutes.wrappedValue, 0)) },
            set: { date in
                let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
                minutes.wrappedValue = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
            }
        )
    }

    var body: some View {
        SettingsScreen(title: "Modo sueño") {
            SettingsCard(frame: Hud.cyan, echo: Hud.mane) {
                SettingsTitle(text: "Modo sueño", color: Hud.cyan)
                SettingsBody(text: "Capri duerme contigo: se acurruca en tu pantalla, cuenta cuántas veces la prendes en la noche y, si quieres, te despierta con su alarma (y no para hasta que la apagues). Tus noches se quedan solo en este teléfono.")

                if on {
                    SettingsBody(text: "Durmiendo desde las \(Date(timeIntervalSince1970: startedAt / 1000).formatted(date: .omitted, time: .shortened))", color: Hud.paper, size: 14)
                }

                SettingsChoice(
                    options: [(label: "Sin alarma", value: false), (label: "Con alarma", value: true)],
                    selection: alarmOn
                )
                if alarmMinutes.wrappedValue >= 0 {
                    DatePicker("Alarma", selection: alarmTime, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)
                }

                Button(on ? "Ya desperté" : "Dormir con Capri") {
                    toggleSleep()
                }
                .buttonStyle(HudButtonStyle(.main))
            }
        }
    }

    private func toggleSleep() {
        if on {
            _ = SleepStore.stop()
            on = false
            return
        }
        let minutes = alarmMinutes.wrappedValue
        let alarmMs = minutes >= 0 ? YouData.nextAlarmMs(minutes: minutes) : 0
        Task {
            _ = await SleepStore.start(alarmMs: alarmMs)
            let state = SleepStore.state()
            on = (state["on"] as? Bool) ?? false
            startedAt = (state["start"] as? Double) ?? 0
        }
    }
}

// MARK: Escáner

/// Tú › Escáner de seguridad (scanCard de Android). Escanea las apps instaladas y sus permisos: iPhone no lo permite.
private struct ScanSettingsPage: View {
    var body: some View {
        SettingsScreen(title: "Escáner de seguridad") {
            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: "Escáner de seguridad", color: Hud.green)
                SettingsUnavailable(text: "El escáner revisa las apps instaladas y sus permisos de Android. iPhone no deja a una app ver las demás apps ni sus permisos, así que aquí no hay nada que escanear.")
            }
        }
    }
}
