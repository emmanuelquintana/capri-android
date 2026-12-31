import AppIntents
import SwiftUI
import WidgetKit

// (1.18) Widgets a tu medida: los diseños que describiste a Capri (equivalentes a CustomWidgets.kt y CapriCustomS/M/L).
// Tres tamaños: 2x2 (systemSmall), 4x2 (systemMedium) y 4x4 (systemLarge). Cada uno se configura con su «Diseño»
// (CustomDesignIntents.swift; sin elección, el primero de su tamaño). Los diseños y lo que la app escribe
// (batería, frase, en línea, próxima actividad) vienen del App Group (CustomDesignStore.swift, WidgetShared.swift).
//
// Límites de iOS, dichos aquí para que no se pierdan:
// - La batería, la frase y «en línea» los escribe la app (WidgetSync.device): el widget no las lee en vivo. El reloj
//   y la fecha sí van en vivo (Text(date, style: .time / .date)).
// - La «cara» (face) no se dibuja todavía en iOS.
// - Los botones son enlaces capri://… (WidgetLinks.swift): abren la app; «Hablar» abre el chat, los demás solo la app.
// - Sin App Group compartido (firma sin el entitlement), el widget muestra su tarjeta neutra.

/// Lo que la app escribió en vivo para los widgets a tu medida (batería, frase, en línea, la próxima actividad).
struct CustomLive {
    /// Batería en %, o nil si la app aún no la ha escrito o iOS no la sabe.
    let battery: Int?
    /// La frase del momento, o nil si la app aún no la ha escrito.
    let line: String?
    /// Si Capri está en línea (el oído), o nil si no se sabe.
    let online: Bool?
    let nextTitle: String
    let nextStart: Date?

    static func read() -> CustomLive {
        let defaults = UserDefaults(suiteName: WidgetShared.resolvedSuite)
        let level = defaults?.object(forKey: WidgetShared.batteryLevel) as? Int
        let nextStart = defaults?.double(forKey: WidgetShared.nextStart) ?? 0
        return CustomLive(
            battery: (level ?? -1) >= 0 ? level : nil,
            line: defaults?.string(forKey: WidgetShared.line),
            online: defaults?.object(forKey: WidgetShared.online) as? Bool,
            nextTitle: defaults?.string(forKey: WidgetShared.nextTitle) ?? "",
            nextStart: nextStart > 0 ? Date(timeIntervalSince1970: nextStart) : nil)
    }
}

struct CustomDesignEntry: TimelineEntry {
    let date: Date
    let size: String
    /// nil: no hay diseño que mostrar (no existe, o el elegido ya se borró): la tarjeta neutra.
    let design: CustomDesign?
    let live: CustomLive
}

/// El proveedor de un tamaño: lee el diseño que eligió la persona y lo vuelve a leer cada 15 minutos.
struct CustomDesignProvider<Choice: WidgetConfigurationIntent & CustomDesignChoice>: AppIntentTimelineProvider {
    let size: String

    func placeholder(in context: Context) -> CustomDesignEntry {
        CustomDesignEntry(date: Date(), size: size, design: nil, live: CustomLive.read())
    }

    func snapshot(for configuration: Choice, in context: Context) async -> CustomDesignEntry {
        entry(for: configuration, at: Date())
    }

    func timeline(for configuration: Choice, in context: Context) async -> Timeline<CustomDesignEntry> {
        let now = Date()
        return Timeline(entries: [entry(for: configuration, at: now)],
                        policy: .after(now.addingTimeInterval(15 * 60)))
    }

    private func entry(for configuration: Choice, at date: Date) -> CustomDesignEntry {
        CustomDesignEntry(date: date, size: size,
                          design: design(for: configuration.designId),
                          live: CustomLive.read())
    }

    /// El diseño elegido; sin elección, el primero de su tamaño. Si el elegido ya no existe, nil (tarjeta neutra).
    private func design(for id: String?) -> CustomDesign? {
        let list = CustomDesignStore.list(size: size)
        guard let id else { return list.first }
        return list.first { $0.id == id }
    }
}

struct CustomDesignView: View {
    @Environment(\.widgetFamily) private var family
    let entry: CustomDesignEntry

    var body: some View {
        if let design = entry.design {
            designView(design)
        } else {
            neutralView
        }
    }

    /// Sin diseño: lo mismo que en Android, con una frase que dice qué hacer.
    private var neutralView: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("CAPRI")
                .font(WidgetHud.label(10))
                .foregroundStyle(WidgetHud.cyan)
            Text("Abre Capri y descríbele un widget")
                .font(WidgetHud.body(entry.size == "s" ? 13 : 15))
                .foregroundStyle(WidgetHud.paper)
                .lineLimit(3)
                .minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(WidgetHud.ink, for: .widget)
    }

    private func designView(_ design: CustomDesign) -> some View {
        let bg = Color.designHex(design.bg, fallback: WidgetHud.ink)
        let panel = Color.designHex(design.panel, fallback: WidgetHud.ink2)
        let accent = Color.designHex(design.accent, fallback: WidgetHud.yellow)
        let text = Color.designHex(design.text, fallback: WidgetHud.paper)
        let sub = Color.designHex(design.sub, fallback: WidgetHud.paper2)
        return VStack(alignment: .leading, spacing: 5) {
            Text(design.name.uppercased())
                .font(WidgetHud.label(10))
                .foregroundStyle(accent)
                .lineLimit(1)
            ForEach(Array(design.rows.enumerated()), id: \.offset) { _, row in
                rowView(row, text: text, sub: sub)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 4)
                    .background(panel)
            }
            Spacer(minLength: 0)
            if !design.buttons.isEmpty {
                HStack(spacing: 6) {
                    ForEach(Array(design.buttons.enumerated()), id: \.offset) { _, name in
                        if let item = button(for: name) {
                            Link(destination: item.url) {
                                Text(item.title)
                                    .font(WidgetHud.label(11))
                                    .foregroundStyle(bg)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .background(accent)
                            }
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(bg, for: .widget)
    }

    @ViewBuilder
    private func rowView(_ row: CustomRow, text: Color, sub: Color) -> some View {
        switch row.m {
        case "clock":
            // Reloj en vivo: el sistema lo actualiza con Text(date, style: .time).
            Text(entry.date, style: .time)
                .font(WidgetHud.label(family == .systemLarge ? 26 : 20))
                .foregroundStyle(text)
                .monospacedDigit()
        case "date":
            // Fecha en vivo: Text(date, style: .date).
            Text(entry.date, style: .date)
                .font(WidgetHud.body(12))
                .foregroundStyle(sub)
                .lineLimit(1)
        case "status":
            Text(statusText)
                .font(WidgetHud.label(12))
                .foregroundStyle(entry.live.online == true ? WidgetHud.green : WidgetHud.mane)
                .lineLimit(1)
        default:
            Text(plainText(row))
                .font(WidgetHud.body(family == .systemLarge ? 15 : 12))
                .foregroundStyle(text)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
        }
    }

    /// Las filas de texto: batería, la próxima actividad, la frase y el texto fijo de la persona.
    private func plainText(_ row: CustomRow) -> String {
        switch row.m {
        case "battery":
            if let level = entry.live.battery { return "⚡ \(level) %" }
            return "Batería: abre Capri"
        case "next":
            guard !entry.live.nextTitle.isEmpty, let start = entry.live.nextStart else {
                return "Nada pronto. Día libre, choom."
            }
            let when = start.formatted(date: .omitted, time: .shortened)
            return "Siguiente: \(entry.live.nextTitle) a las \(when)"
        case "line":
            return entry.live.line ?? "Aquí sigo, choom."
        case "text":
            return row.text
        default:
            return ""
        }
    }

    private var statusText: String {
        guard let online = entry.live.online else { return "Abre Capri para verme" }
        return online ? "● EN LÍNEA" : "○ APAGADA"
    }

    /// El texto y el enlace de un botón (los mismos que los de Android: HABLAR, MIRAR, VESTIR, APP).
    private func button(for name: String) -> (title: String, url: URL)? {
        switch name {
        case "talk": return ("HABLAR", WidgetURL.talk)
        case "look": return ("MIRAR", WidgetURL.look)
        case "dress": return ("VESTIR", WidgetURL.dress)
        case "app": return ("APP", WidgetURL.open)
        default: return nil
        }
    }
}

extension Color {
    /// Un color «#RRGGBB» del diseño. Si está vacío o no es un color válido, el de respaldo: nunca falla.
    static func designHex(_ hex: String, fallback: Color) -> Color {
        let digits = String(hex.dropFirst())
        guard hex.hasPrefix("#"), digits.count == 6, digits.allSatisfy({ $0.isHexDigit }),
              let value = UInt32(digits, radix: 16) else { return fallback }
        return Color(red: Double((value >> 16) & 0xFF) / 255,
                     green: Double((value >> 8) & 0xFF) / 255,
                     blue: Double(value & 0xFF) / 255)
    }
}

// MARK: - Los tres widgets (2x2, 4x2, 4x4)

struct CapriSmallCustomWidget: Widget {
    let kind = "CapriSmallCustomWidget"

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: SmallDesignIntent.self,
                               provider: CustomDesignProvider<SmallDesignIntent>(size: "s")) { entry in
            CustomDesignView(entry: entry)
        }
        .configurationDisplayName("Widget a tu medida 2x2")
        .description("Un widget que describiste a Capri, en pequeño.")
        .supportedFamilies([.systemSmall])
    }
}

struct CapriMediumCustomWidget: Widget {
    let kind = "CapriMediumCustomWidget"

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: MediumDesignIntent.self,
                               provider: CustomDesignProvider<MediumDesignIntent>(size: "m")) { entry in
            CustomDesignView(entry: entry)
        }
        .configurationDisplayName("Widget a tu medida 4x2")
        .description("Un widget que describiste a Capri, en mediano, con sus botones.")
        .supportedFamilies([.systemMedium])
    }
}

struct CapriLargeCustomWidget: Widget {
    let kind = "CapriLargeCustomWidget"

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: LargeDesignIntent.self,
                               provider: CustomDesignProvider<LargeDesignIntent>(size: "l")) { entry in
            CustomDesignView(entry: entry)
        }
        .configurationDisplayName("Widget a tu medida 4x4")
        .description("Un widget que describiste a Capri, en grande, con sus botones.")
        .supportedFamilies([.systemLarge])
    }
}
