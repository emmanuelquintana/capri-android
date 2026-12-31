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
            Text(T("NO DISPONIBLE EN IPHONE"))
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
            intro: T("Lo que Capri sabe de ti: cómo te llama, tu cumpleaños, lo que recuerda y cómo te cuida.")
        ) {
            NameCard()

            NavigationLink {
                AccountSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Tu cuenta"), how: T("Tu memoria y tus ajustes guardados en la nube."))
            }
            .buttonStyle(.plain)

            NavigationLink {
                MemorySettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Lo que recuerda de ti"), how: T("Lo que recuerda de ti y lo que quieres que olvide."))
            }
            .buttonStyle(.plain)

            Button {
                SettingsKit.open("chatlog")
            } label: {
                SettingsEntryLabel(title: T("Historial de chat"), how: T("Todas tus pláticas con ella."))
            }
            .buttonStyle(.plain)

            // Como youPage de Android: «Tu día» (agenda, listas, pagos, hábitos, rutinas) y «Lo que ella guarda».
            HudLabel(T("Tu día"), color: Hud.paper2)
            ToolPageEntry(page: "calendar", title: T("Mi agenda"), how: T("Tus eventos y tu calendario por día, y planea tu día."))
            ToolPageEntry(page: "lists", title: T("Listas"), how: T("Tus listas por voz: di «agrega leche al súper» y ella las guarda, en tu celular y en tu PC."))
            ToolPageEntry(page: "bills", title: T("Pagos y presupuesto"), how: T("Tus pagos fijos y tu presupuesto por categoría."))
            ToolPageEntry(page: "habits", title: T("Hábitos"), how: T("Tus hábitos con racha: cuenta lo que haces cada día (agua, ejercicio, lectura…) y di «Capri, tomé un vaso de agua»."))
            ToolPageEntry(page: "routines", title: T("Rutinas"), how: T("Tus propias rutinas: dices un nombre y ella hace varias cosas seguidas."))
            // (1.18) Las páginas nuevas de Android: solo se muestran si su archivo está en el bundle.
            if ToolPages.isBundled("breaks") {
                ToolPageEntry(page: "breaks", title: T("Pausas activas"), how: T("Te recuerdo de vez en cuando estirarte, tomar agua o caminar un poco."))
            }
            if ToolPages.isBundled("breathe") {
                ToolPageEntry(page: "breathe", title: T("Respirar juntas"), how: T("Respiramos al ritmo de la pantalla. También di «respiremos»."))
            }
            if ToolPages.isBundled("cook") {
                ToolPageEntry(page: "cook", title: T("Cocinar juntas"), how: T("Cocina contigo con las manos libres: paso a paso, según lo que tengas."))
            }
            if ToolPages.isBundled("leave") {
                ToolPageEntry(page: "leave", title: T("Hora de salir"), how: T("Dime tus trayectos y te digo a qué hora tienes que salir."))
            }
            if ToolPages.isBundled("meds") {
                ToolPageEntry(page: "meds", title: T("Medicinas"), how: T("Tus medicinas y sus horas. Solo te recuerdo y cuento lo que queda."))
            }
            if ToolPages.isBundled("school") {
                ToolPageEntry(page: "school", title: T("Escuela"), how: T("Estudiar y preparar trabajos: tarjetas de repaso y tus apuntes."))
            }
            // (1.18) Automatizaciones: solo se muestra si su página está en el bundle (como Momentos y Mis widgets).
            if ToolPages.isBundled("automations") {
                ToolPageEntry(page: "automations", title: T("Automatizaciones"), how: T("Cuando pase algo, Capri hace lo que elijas. En iPhone solo mientras Capri esté abierta."))
            }

            // (1.18) Notas de clase y reuniones: solo si su página está en el bundle.
            if ToolPages.isBundled("meetings") {
                ToolPageEntry(page: "meetings", title: T("Notas de clase y reuniones"), how: T("Tus notas de clase y reuniones: di «Capri, toma notas de la clase» y las escribo en este aparato, con los pendientes al final. Nada sale de tu aparato."))
            }

            HudLabel(T("Lo que ella guarda"), color: Hud.paper2)
            ToolPageEntry(page: "places", title: T("Dónde dejé mis cosas"), how: T("Dónde dejas las cosas, como me lo dijiste. Se queda en este teléfono."))
            if ToolPages.isBundled("journal") {
                ToolPageEntry(page: "journal", title: T("Diario"), how: T("Tu diario por voz: di «querido diario, hoy…». Se queda en este teléfono."))
            }
            if ToolPages.isBundled("mood") {
                ToolPageEntry(page: "mood", title: T("Tu ánimo"), how: T("Marca cómo estás hoy con una cara. El mes se ve como un calendario de colores."))
            }
            if ToolPages.isBundled("room") {
                ToolPageEntry(page: "room", title: T("Su cuarto"), how: T("Su espacio: lo decoras, y el clima le pone paraguas o abrigo."))
            }
            if ToolPages.isBundled("care") {
                ToolPageEntry(page: "care", title: T("Cuidar mi dinero"), how: T("Garantías, vencimientos, suscripciones y metas de ahorro."))
            }
            if ToolPages.isBundled("friends") {
                ToolPageEntry(page: "friends", title: T("Amigos"), how: T("Visitas y retos con los amigos de tu Capri."))
            }
            if ToolPages.isBundled("stories") {
                ToolPageEntry(page: "stories", title: T("Cuentos para dormir"), how: T("Ella inventa un cuento y lo lee en voz alta hasta que te duermes."))
            }
            // (1.18) Momentos y Mis widgets llegan con la unión de la 1.18: solo se muestran si su página está en el bundle.
            if ToolPages.isBundled("moments") {
                ToolPageEntry(page: "moments", title: T("Momentos"), how: T("Los momentos que guardas con ella."))
            }

            NavigationLink {
                NeuroSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Neurodanzas"), how: T("Las neurodanzas que graba para ti."))
            }
            .buttonStyle(.plain)

            if ToolPages.isBundled("widgets") {
                ToolPageEntry(page: "widgets", title: T("Mis widgets"), how: T("Los widgets de Capri para tu pantalla."))
            }

            NavigationLink {
                BirthdaySettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Tu cumpleaños"), how: T("Ese día te celebra."))
            }
            .buttonStyle(.plain)

            NavigationLink {
                TreatSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Cómo te trata"), how: T("Tus pronombres y algunos detalles."))
            }
            .buttonStyle(.plain)

            NavigationLink {
                AgendaSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Tus clases y tu calendario"), how: T("Tus clases y, si quieres, tu calendario."))
            }
            .buttonStyle(.plain)

            NavigationLink {
                SleepSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Modo sueño"), how: T("Capri duerme contigo y, si quieres, te despierta."))
            }
            .buttonStyle(.plain)

            NavigationLink {
                ScanSettingsPage()
            } label: {
                SettingsEntryLabel(title: T("Escáner de seguridad"), how: T("Revisa tus apps y archivos buscando señales de alerta."))
            }
            .buttonStyle(.plain)
        }
    }
}

/// Fila de una página propia de Android (ToolPages): abre su hoja por nombre, como el Intent de Android.
private struct ToolPageEntry: View {
    let page: String
    let title: String
    let how: String

    var body: some View {
        Button {
            SettingsKit.open(page)
        } label: {
            SettingsEntryLabel(title: title, how: how)
        }
        .buttonStyle(.plain)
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
            SettingsTitle(text: T("Cómo te llama"))
            TextField(T("Tu nombre o apodo"), text: name)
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

/// Tú › Tu cuenta: la pantalla completa (cuenta, copia privada, claves y bloqueo) está en Account/AccountSettingsView.swift.
private struct AccountSettingsPage: View {
    var body: some View {
        AccountSettingsView()
    }
}

/// Tú › Lo que recuerda de ti: si Capri guarda lo importante de sus charlas (longMemory).
private struct MemorySettingsPage: View {
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: T("Lo que recuerda de ti")) {
            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: T("Lo que recuerda de ti"))
                SettingsBody(text: T("Después de una charla, Capri apunta lo importante (lo que te gusta, la gente de la que hablas, lo que te pasa) para acordarse la próxima vez. Se queda solo en este teléfono; para apuntarlo le pregunta a su IA una vez por charla."))
                SettingsChoice(
                    options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
                    selection: AppConfig.shared.binding("longMemory", default: true)
                )
            }
        }
    }
}

/// Tú › Neurodanzas: cuántas hay guardadas (neuro.json) y el acceso a la página.
private struct NeuroSettingsPage: View {
    var body: some View {
        SettingsScreen(title: T("Neurodanzas")) {
            SettingsCard(frame: Hud.mane, echo: Hud.cyan) {
                SettingsTitle(text: T("Neurodanzas"), color: Hud.mane)
                SettingsBody(text: T("Neurodanzas: recuerdos suyos, grabados para ti. Dale mucho cariño (acaríciala, platica con ella) y de vez en cuando te graba una para que la veas. Luego te dice qué opina. También se la puedes pedir: «Capri, dame una neurodanza»."))
                Text(countText)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper)
                Button(T("Ver sus neurodanzas ›")) {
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
        SettingsScreen(title: T("Tu cumpleaños")) {
            SettingsCard(frame: Hud.red) {
                SettingsTitle(text: T("Tu cumpleaños"), color: Hud.red)
                SettingsBody(text: T("Ese día te festeja: confeti, te felicita en voz alta y hace su fiesta. También te lo puede preguntar en su chat."))
                Text(shownText)
                    .font(HudFont.head(17))
                    .foregroundStyle(Hud.paper)

                Button(picking ? T("Cerrar") : T("Elegir la fecha ›")) {
                    if !picking, let saved = saved {
                        picked = YouData.date(month: saved.month, day: saved.day)
                    }
                    picking.toggle()
                }
                .buttonStyle(HudButtonStyle(.green))

                if picking {
                    DatePicker(T("Fecha"), selection: $picked, displayedComponents: .date)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)
                    Button(T("Guardar fecha")) {
                        save()
                    }
                    .buttonStyle(HudButtonStyle(.main))
                }

                if saved != nil {
                    Button(T("Quitar")) {
                        clear()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                }
            }
        }
    }

    private var shownText: String {
        guard let saved = saved else { return T("Todavía sin fecha") }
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

/// Tú › Cómo te trata: pronombres, doble toque y el lore de Edgerunners (lo de su personalidad está en Personalidad de Capri).
private struct TreatSettingsPage: View {
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: T("Cómo te trata")) {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Tus pronombres"), color: Hud.cyan)
                SettingsBody(text: T("Cómo se refiere a ti. «No suponer» evita adivinar por tu nombre o tu voz."))
                SettingsChoice(
                    options: [
                        (label: T("No suponer"), value: "auto"),
                        (label: T("Ella"), value: "she"),
                        (label: "Él", value: "he"),
                        (label: T("Elle"), value: "they"),
                        (label: T("Solo mi nombre"), value: "none"),
                    ],
                    selection: AppConfig.shared.stringBinding("userPronouns", default: "auto")
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: T("Doble toque para acariciarla"))
                SettingsBody(text: T("Tócala dos veces rápido y se recarga en tu mano."))
                SettingsChoice(
                    options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
                    selection: AppConfig.shared.binding("petDouble", default: true)
                )
            }

            SettingsCard(frame: Hud.mane) {
                SettingsTitle(text: T("Lore de Edgerunners"))
                SettingsBody(text: T("Conoce la serie y sus personajes, y solo los menciona si tú lo haces."))
                SettingsChoice(
                    options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
                    selection: AppConfig.shared.binding("lore", default: true)
                )
            }
        }
    }
}

// MARK: Agenda

/// Tú › Tus clases y tu calendario: tus actividades (la misma lista que Funciones › Tus actividades, ActivityStore)
/// y el permiso del calendario con EventKit.
private struct AgendaSettingsPage: View {
    @State private var calendarAllowed = EKEventStore.authorizationStatus(for: .event) == .fullAccess
    @State private var calendarNote: String?
    @ObservedObject private var config = AppConfig.shared

    var body: some View {
        SettingsScreen(title: T("Tus clases y tu calendario")) {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Tus actividades"), color: Hud.cyan)
                SettingsBody(text: T("Dime qué días tienes clase y a qué hora: una hora antes te llega mi aviso. También puedes anotar estudio, trabajo, gym o concentración. Todo se queda en tu teléfono."))
                NavigationLink {
                    ActivitiesView()
                } label: {
                    SettingsEntryLabel(title: T("Abrir tus actividades"), how: T("Añadir, editar o quitar, y Empezar ahora."))
                }
                .buttonStyle(.plain)
            }

            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Tu calendario"), color: Hud.paper)
                SettingsBody(text: T("Si quieres, leo tu calendario para recordarte lo que se acerca. Solo lo leo, nunca cambio nada, y nada sale de tu teléfono."))
                SettingsChoice(
                    options: [(label: Ui17Text.text(.off), value: false), (label: Ui17Text.text(.on), value: true)],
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
                SettingsTitle(text: T("Tus contactos"))
                SettingsUnavailable(text: T("«Capri, llama a mamá» busca el nombre en tus contactos de Android y abre el teléfono con el número listo. En iPhone no está disponible."))
            }
        }
    }

    /// Encender pide el permiso de calendario (EventKit, acceso completo); sin él, queda apagado.
    private func setCalendar(_ on: Bool) {
        guard on else {
            AppConfig.shared.set("calendar", false)
            calendarNote = nil
            return
        }
        guard Bundle.main.object(forInfoDictionaryKey: "NSCalendarsFullAccessUsageDescription") != nil else {
            calendarNote = T("El permiso de calendario todavía no está disponible en esta versión de la app.")
            return
        }
        Task {
            let granted = (try? await EKEventStore().requestFullAccessToEvents()) ?? false
            calendarAllowed = granted
            AppConfig.shared.set("calendar", granted)
            calendarNote = granted ? nil : T("Sin permiso no puedo leer tu calendario. Puedes darlo en Ajustes del iPhone.")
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
        SettingsScreen(title: T("Modo sueño")) {
            SettingsCard(frame: Hud.cyan, echo: Hud.mane) {
                SettingsTitle(text: T("Modo sueño"), color: Hud.cyan)
                SettingsBody(text: T("Capri duerme contigo: se acurruca en tu pantalla, cuenta cuántas veces la prendes en la noche y, si quieres, te despierta con su alarma (y no para hasta que la apagues). Tus noches se quedan solo en este teléfono."))

                if on {
                    SettingsBody(text: "Durmiendo desde las \(Date(timeIntervalSince1970: startedAt / 1000).formatted(date: .omitted, time: .shortened))", color: Hud.paper, size: 14)
                }

                SettingsChoice(
                    options: [(label: T("Sin alarma"), value: false), (label: T("Con alarma"), value: true)],
                    selection: alarmOn
                )
                if alarmMinutes.wrappedValue >= 0 {
                    DatePicker(T("Alarma"), selection: alarmTime, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .colorScheme(.dark)
                        .tint(Hud.yellow)
                }

                Button(on ? T("Ya desperté") : T("Dormir con Capri")) {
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
        SettingsScreen(title: T("Escáner de seguridad")) {
            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: T("Escáner de seguridad"), color: Hud.green)
                SettingsUnavailable(text: T("El escáner revisa las apps instaladas y sus permisos de Android. iPhone no deja a una app ver las demás apps ni sus permisos, así que aquí no hay nada que escanear."))
            }
        }
    }
}
