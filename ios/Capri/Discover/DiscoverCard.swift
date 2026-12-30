import CapriCore
import SwiftUI

/// (1.18) «Descubre a Capri» en Novedades (como weekBlock de Android): una cosa de Capri por semana que no has probado,
/// con «Probarlo» (la abre y la marca probada), «Ya la uso» (solo la marca) y el conteo «3 de 18». Nunca avisa.
/// Oculta del todo con el Modo fácil encendido. El estado vive en UserDefaults: discTried, discId, discWeek.
struct DiscoverCard: View {
    /// Se sube al cambiar algo, para que la tarjeta se vuelva a dibujar.
    @State private var version = 0

    var body: some View {
        let _ = version
        if EasyMode.isOn {
            EmptyView()
        } else {
            let tried = DiscoverStore.tried
            if let id = DiscoverStore.current(applies: Self.applies), let item = Self.item(id) {
                plate {
                    Text(verbatim: T("Esta semana en Capri").uppercased())
                        .font(HudFont.mono(12))
                        .tracking(1.2)
                        .foregroundStyle(Hud.yellow)
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: item.icon)
                            .font(.system(size: 20))
                            .foregroundStyle(item.color)
                            .frame(width: 28)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(verbatim: item.title)
                                .font(HudFont.head(15))
                                .foregroundStyle(Hud.paper)
                            Text(verbatim: item.how)
                                .font(HudFont.body(12))
                                .foregroundStyle(Hud.paper2)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 0)
                    }
                    Button(T("Probarlo")) {
                        DiscoverStore.markTried(id)
                        if id == "easy" {
                            EasyMode.set(true)
                        } else {
                            AppNavigator.shared.open(id, extra: [:])
                        }
                        version += 1
                    }
                    .buttonStyle(HudButtonStyle(.main))
                    .frame(maxWidth: .infinity)
                    Button(T("Ya la uso")) {
                        DiscoverStore.markTried(id)
                        version += 1
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                    Text(verbatim: String(format: T("%1$d de %2$d probadas"),
                                          Int32(Discover.triedCount(tried: tried)),
                                          Int32(Discover.order.count)))
                        .font(HudFont.mono(11))
                        .tracking(1.2)
                        .foregroundStyle(Hud.paper3)
                }
            } else if !tried.isEmpty {
                plate {
                    Text(verbatim: T("¡Ya probaste todo lo que Capri te enseñó! Muy bien."))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else {
                EmptyView()
            }
        }
    }

    /// Una tarjeta de Novedades: la misma placa que las demás (hudPlate), con el marco amarillo.
    private func plate<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate(frame: Hud.yellow)
    }

    /// Lo que se puede ofrecer: «easy» solo si el Modo fácil está apagado; las páginas de Android solo si su archivo está.
    private static func applies(_ id: String) -> Bool {
        if id == "easy" {
            return !EasyMode.isOn
        }
        if ToolPages.names.contains(id) {
            return ToolPages.isBundled(id)
        }
        return true
    }

    private struct Item {
        let title: String
        let how: String
        let icon: String
        let color: Color
    }

    /// El catálogo (los textos son los de Android: los nombres y los «cómo» de cada pantalla).
    private static func item(_ id: String) -> Item? {
        switch id {
        case "calendar":
            return Item(title: T("Mi agenda"), how: T("Tus eventos y tu calendario por día, y planea tu día."), icon: "calendar", color: Hud.cyan)
        case "lists":
            return Item(title: T("Listas"), how: T("Tus listas por voz: di «agrega leche al súper» y ella las guarda, en tu celular y en tu PC."), icon: "list.bullet", color: Hud.cyan)
        case "habits":
            return Item(title: T("Hábitos"), how: T("Tus hábitos con racha: cuenta lo que haces cada día (agua, ejercicio, lectura…) y di «Capri, tomé un vaso de agua»."), icon: "checkmark.circle", color: Hud.green)
        case "bills":
            return Item(title: T("Pagos y presupuesto"), how: T("Tus pagos fijos y tu presupuesto por categoría. Capri te avisa antes de que cobren."), icon: "creditcard", color: Hud.yellow)
        case "routines":
            return Item(title: T("Rutinas"), how: T("Tus propias rutinas: dices un nombre y ella hace varias cosas seguidas."), icon: "arrow.triangle.2.circlepath", color: Hud.green)
        case "automations":
            return Item(title: T("Automatizaciones"), how: T("Cuando pase algo (audífonos, cargador, batería, una hora), Capri hace lo que elijas."), icon: "bolt", color: Hud.green)
        case "widgets":
            return Item(title: T("Mis widgets"), how: T("Descríbeselos a Capri y ella los arma"), icon: "square.grid.2x2", color: Hud.cyan)
        case "meetings":
            return Item(title: T("Notas de clase y reuniones"), how: T("Tus notas de clase y reuniones: di «Capri, toma notas de la clase» y las escribo en este aparato, con los pendientes al final. Nada sale de tu aparato."), icon: "note.text", color: Hud.green)
        case "places":
            return Item(title: T("Dónde dejé mis cosas"), how: T("Dónde dejas las cosas, como me lo dijiste. Se queda en este teléfono."), icon: "mappin.and.ellipse", color: Hud.yellow)
        case "moments":
            return Item(title: T("Momentos"), how: T("Capri celebra tus fechas especiales y su aniversario contigo, y guarda un álbum de tus recuerdos, solo en tu teléfono."), icon: "heart", color: Hud.red)
        case "easy":
            return Item(title: T("Modo fácil"), how: T("Letra más grande y solo los botones que necesitas. Todo sigue ahí cuando lo apagas."), icon: "textformat.size", color: Hud.mane)
        case "cook":
            return Item(title: T("Cocina"), how: T("Cocina con Capri paso a paso, con las manos libres: di «Capri, cocinemos tacos» o «Capri, ¿qué cocino?» y te leo cada paso y cuento los tiempos. Todo se queda en este aparato."), icon: "fork.knife", color: Hud.yellow)
        case "mood":
            return Item(title: T("Tu ánimo"), how: T("Tu ánimo, guardado solo en este teléfono: marca cómo estás cada día con una cara y mira el mes como calendario. Di «Capri, hoy me siento bien»."), icon: "face.smiling", color: Hud.green)
        case "journal":
            return Item(title: T("Diario"), how: T("Tu diario: di «Capri, querido diario, hoy me fue bien» y se queda solo en este teléfono. Di «mi diario» para leerlo o editarlo."), icon: "book", color: Hud.cyan)
        case "breathe":
            return Item(title: T("Respirar juntas"), how: T("Una pausa para calmarte con un ritmo visible. Di «Capri, respiremos»."), icon: "wind", color: Hud.green)
        case "stories":
            return Item(title: T("Cuentos para dormir"), how: T("Capri inventa un cuento suave para dormir y te lo lee, y luego se apaga sola. Di «Capri, cuéntame un cuento para dormir» o «léeme un cuento de dragones»."), icon: "moon.stars", color: Hud.mane)
        case "room":
            return Item(title: T("Su cuarto"), how: T("Decora el cuarto de Capri; con los días juntas se abren cosas nuevas, y si quieres se viste según el clima. Todo queda en tu teléfono."), icon: "house", color: Hud.cyan)
        case "recap":
            return Item(title: T("Tu recap"), how: T("Tu tiempo con Capri, como un anuario: lo que hicieron juntas y cómo creció."), icon: "sparkles", color: Hud.mane)
        default:
            return nil
        }
    }
}

/// El estado de Descubre en UserDefaults (como las preferencias «app» de Android): la lista de probadas, la elección
/// de esta semana y su número de semana.
private enum DiscoverStore {
    static let triedKey = "discTried"
    static let idKey = "discId"
    static let weekKey = "discWeek"

    static var tried: Set<String> {
        Set(UserDefaults.standard.stringArray(forKey: triedKey) ?? [])
    }

    static func markTried(_ id: String) {
        var set = tried
        set.insert(id)
        UserDefaults.standard.set(Array(set).sorted(), forKey: triedKey)
    }

    /// La elección de esta semana (se guarda, así dura toda la semana), o nil cuando todo está probado.
    static func current(applies: (String) -> Bool) -> String? {
        let defaults = UserDefaults.standard
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        let id = Discover.pick(
            tried: tried,
            storedId: defaults.string(forKey: idKey),
            storedWeek: Int64(defaults.integer(forKey: weekKey)),
            nowMs: now,
            applies: applies
        )
        if let id {
            defaults.set(id, forKey: idKey)
            defaults.set(Int(Discover.week(now)), forKey: weekKey)
        }
        return id
    }
}
