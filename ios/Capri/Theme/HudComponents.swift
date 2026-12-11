import SwiftUI

/// Rectángulo con la esquina superior derecha cortada en diagonal.
struct CutCorner: InsettableShape {
    var cut: CGFloat
    var insetAmount: CGFloat = 0

    func path(in rect: CGRect) -> Path {
        let r = rect.insetBy(dx: insetAmount, dy: insetAmount)
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX - cut, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY + cut))
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY))
        p.closeSubpath()
        return p
    }

    func inset(by amount: CGFloat) -> CutCorner {
        var copy = self
        copy.insetAmount += amount
        return copy
    }
}

/// La «placa»: relleno, marco y esquina cortada; con `echo`, una copia desplazada abajo-derecha detrás.
/// Con eco, la placa deja `offset` pt libres a la derecha y abajo para que la copia no tape el contenido.
struct HudPlateModifier: ViewModifier {
    let frame: Color
    let fill: Color
    let echo: Color?
    let cut: CGFloat
    let stroke: CGFloat
    let offset: CGFloat

    func body(content: Content) -> some View {
        let margin: CGFloat = echo == nil ? 0 : offset
        return content
            .padding(.trailing, margin)
            .padding(.bottom, margin)
            .background(alignment: .topLeading) {
                ZStack(alignment: .topLeading) {
                    if let echo {
                        CutCorner(cut: cut)
                            .fill(echo)
                            .padding(.leading, offset)
                            .padding(.top, offset)
                    }
                    ZStack {
                        CutCorner(cut: cut)
                            .fill(fill)
                        if stroke > 0 {
                            CutCorner(cut: cut)
                                .strokeBorder(frame, lineWidth: stroke)
                        }
                    }
                    .padding(.trailing, margin)
                    .padding(.bottom, margin)
                }
            }
    }
}

extension View {
    /// Placa de Capri (ver Hud.kt): marco fino, esquina superior derecha cortada y, opcionalmente, copia desplazada.
    func hudPlate(
        frame: Color = Hud.lineStrong,
        fill: Color = Hud.ink2,
        echo: Color? = nil,
        cut: CGFloat = 10,
        stroke: CGFloat = 1
    ) -> some View {
        modifier(HudPlateModifier(frame: frame, fill: fill, echo: echo, cut: cut, stroke: stroke, offset: 4))
    }
}

/// Aspecto de los botones de Ui.kt: MAIN (amarillo con copia mane), GREEN (verde) y LINE (contorno amarillo).
/// Al pulsar se rellenan con el color del marco (en LINE, el texto pasa a ink).
struct HudButtonStyle: ButtonStyle {
    enum Kind {
        case main
        case green
        case line
    }

    let kind: Kind

    init(_ kind: Kind = .main) {
        self.kind = kind
    }

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .modifier(HudButtonSkin(kind: kind, pressed: configuration.isPressed))
    }
}

private struct HudButtonSkin: ViewModifier {
    let kind: HudButtonStyle.Kind
    let pressed: Bool

    func body(content: Content) -> some View {
        let isMain = kind == .main
        let isLine = kind == .line
        let frame: Color = isMain ? Hud.mane : Hud.yellow
        let fill: Color
        if isMain {
            fill = pressed ? Hud.mane : Hud.yellow
        } else if isLine {
            fill = pressed ? Hud.yellow : Hud.ink
        } else {
            fill = pressed ? Hud.yellow : Hud.green
        }
        let textColor: Color = (isLine && !pressed) ? Hud.yellow : Hud.ink
        let echo: Color? = isMain ? Hud.mane : nil
        let stroke: CGFloat = isLine ? 1 : 0
        let cut: CGFloat = isMain ? 14 : 8
        let offset: CGFloat = isMain ? 5 : 4

        return content
            .font(isMain ? HudFont.head(17) : HudFont.mono(13))
            .textCase(.uppercase)
            .tracking(isMain ? 1.4 : 1.0)
            .foregroundStyle(textColor)
            .padding(.horizontal, isMain ? 18 : 12)
            .padding(.top, isMain ? 14 : 10)
            .padding(.bottom, isMain ? 14 : 10)
            .modifier(HudPlateModifier(frame: frame, fill: fill, echo: echo, cut: cut, stroke: stroke, offset: offset))
    }
}

/// «// TEXTO» en mono 12, mayúsculas, en verde por defecto.
struct HudLabel: View {
    let text: String
    let color: Color

    init(_ text: String, color: Color = Hud.green) {
        self.text = text
        self.color = color
    }

    var body: some View {
        Text(verbatim: "// " + text.uppercased())
            .font(HudFont.mono(12))
            .tracking(1.4)
            .foregroundStyle(color)
    }
}

private struct XmasPresentKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Verdadero dentro de un HudScreen que ya dibuja la Navidad: los HudScreen anidados no la repiten.
    var xmasPresent: Bool {
        get { self[XmasPresentKey.self] }
        set { self[XmasPresentKey.self] = newValue }
    }
}

/// Fondo ink a pantalla completa, el contenido y, si está activada, la Navidad (`capri.xmas`, por defecto apagada).
struct HudScreen<Content: View>: View {
    @AppStorage("capri.xmas") private var xmas = false
    @Environment(\.xmasPresent) private var xmasPresent
    private let content: Content

    init(@ViewBuilder _ content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        ZStack {
            Hud.ink.ignoresSafeArea()
            content.environment(\.xmasPresent, xmasPresent || xmas)
            if xmas && !xmasPresent {
                XmasOverlay()
            }
        }
    }
}

/// Una pestaña de la píldora.
struct PillTab: Identifiable {
    let id: Int
    let icon: String
    let title: String
}

/// Barra flotante en píldora: fondo ink, contorno rojo; la pestaña activa es una cápsula amarilla con icono y título.
struct PillTabBar: View {
    let tabs: [PillTab]
    @Binding var selection: Int

    var body: some View {
        // Con ocho pestañas (Chat … Ajustes) cabe: solo la activa lleva título, y este es más pequeño que antes.
        HStack(spacing: 2) {
            ForEach(tabs) { tab in
                let active = tab.id == selection
                Button {
                    selection = tab.id
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: tab.icon)
                            .font(.system(size: 16, weight: .semibold))
                        if active {
                            Text(verbatim: tab.title)
                                .font(HudFont.head(13))
                                .lineLimit(1)
                                .minimumScaleFactor(0.6)
                        }
                    }
                    .foregroundStyle(active ? Hud.ink : Hud.paper2)
                    .padding(.horizontal, active ? 11 : 8)
                    .frame(minHeight: 44)
                    .background {
                        if active {
                            Capsule().fill(Hud.yellow)
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.title)
                .accessibilityAddTraits(active ? [.isButton, .isSelected] : .isButton)
            }
        }
        .padding(6)
        .background(Capsule().fill(Hud.ink))
        .overlay(Capsule().stroke(Hud.red, lineWidth: 2))
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
    }
}
