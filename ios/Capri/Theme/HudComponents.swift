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

/// Marco de cada pestaña dentro de la barra (espacio «pillbar»): así se sabe qué pestaña queda bajo el dedo.
private struct PillFramesKey: PreferenceKey {
    static let defaultValue: [Int: CGRect] = [:]

    static func reduce(value: inout [Int: CGRect], nextValue: () -> [Int: CGRect]) {
        value.merge(nextValue()) { _, new in new }
    }
}

/// Barra flotante en píldora: fondo ink, contorno rojo; la pestaña activa es una cápsula amarilla con icono y título.
/// (1.16, Emma: «al poner el dedo sobre el menú se ponga arriba como que se alce pero dentro del mismo elemento»)
/// Un solo gesto sobre la barra: el dedo levanta la pestaña bajo él DENTRO de la barra; al soltar, se elige.
struct PillTabBar: View {
    let tabs: [PillTab]
    @Binding var selection: Int
    /// (1.16) cuánto se mueve (HudMotion.level): 2 resortes, 1 corto, 0 nada (solo el tic).
    var motionLevel: Int = 2

    /// Un solo indicador amarillo que viaja entre pestañas (matchedGeometryEffect, no un salto).
    @Namespace private var pillNamespace
    /// La pestaña que se alza bajo el dedo (nil si ninguna).
    @State private var lifted: Int?
    /// Marcos de las pestañas en el espacio «pillbar» (los llena PillFramesKey).
    @State private var frames: [Int: CGRect] = [:]
    /// Destello rojo del borde al cambiar de pestaña (0,12 s).
    @State private var flashOn = false

    var body: some View {
        // Cinco botones (Chat, Inicio, Mi Capri, Ocio, Ajustes), cada uno con su nombre; cabe en un teléfono estrecho.
        HStack(spacing: 2) {
            ForEach(tabs) { tab in
                pillItem(tab)
            }
        }
        .onPreferenceChange(PillFramesKey.self) { frames = $0 }
        .padding(6)
        // el área del gesto es toda la píldora, también el margen de 6 pt
        .contentShape(Capsule())
        .coordinateSpace(name: "pillbar")
        .gesture(scrubGesture)
        .background(Capsule().fill(Hud.ink))
        // el borde: más grueso y más brillante mientras el dedo está en la barra
        .overlay(
            Capsule()
                .stroke(Hud.red.opacity(lifted == nil ? 0.8 : 1), lineWidth: lifted == nil ? 2 : 2.5)
                .shadow(color: Hud.red.opacity(lifted == nil ? 0 : 0.9), radius: 5)
        )
        // destello rápido del borde al cambiar de pestaña
        .overlay(
            Capsule()
                .stroke(Hud.red, lineWidth: 4)
                .opacity(flashOn ? 1 : 0)
                .animation(.easeOut(duration: 0.15), value: flashOn)
        )
        // la barra entera se alza 2 pt con el dedo encima
        .offset(y: lifted == nil || motionLevel < 2 ? 0 : -3)
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
        // muelle con un poco de rebote para el indicador (la selección llega desde RootView con su propia animación)
        .animation(motionLevel == 2 ? .spring(response: 0.4, dampingFraction: 0.66) : motionLevel == 1 ? .easeOut(duration: 0.18) : nil, value: selection)
        .onChange(of: selection) { _, _ in
            flashBorder()
        }
    }

    /// Una pestaña. Sin Button: los toques llegan por el gesto de la barra; VoiceOver usa la acción de accesibilidad.
    private func pillItem(_ tab: PillTab) -> some View {
        let active = tab.id == selection
        let isLifted = lifted == tab.id
        // (1.17, Emma: «no encuentran las opciones») cada botón muestra su nombre siempre, debajo del icono
        return VStack(spacing: 3) {
            Image(systemName: tab.icon)
                .font(.system(size: 16, weight: .semibold))
            Text(verbatim: tab.title)
                .font(HudFont.head(11))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .foregroundStyle(active ? Hud.ink : Hud.paper2)
        .padding(.horizontal, 6)
        .frame(minWidth: 58, minHeight: 50)
        .background {
            if active {
                Capsule()
                    .fill(Hud.yellow)
                    .matchedGeometryEffect(id: "pill", in: pillNamespace)
            }
        }
        // línea roja corta bajo el icono, dentro de la barra, solo mientras la pestaña está alzada
        .overlay(alignment: .bottom) {
            Capsule()
                .fill(Hud.red)
                .frame(width: 18, height: 2)
                .shadow(color: Hud.red, radius: 4)
                .padding(.bottom, 5)
                .opacity(isLifted ? 1 : 0)
        }
        .background {
            GeometryReader { proxy in
                Color.clear.preference(key: PillFramesKey.self, value: [tab.id: proxy.frame(in: .named("pillbar"))])
            }
        }
        .scaleEffect(isLifted && motionLevel > 0 ? 1.14 : 1)
        .offset(y: isLifted && motionLevel > 0 ? -6 : 0)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(tab.title)
        .accessibilityAddTraits(active ? [.isButton, .isSelected] : .isButton)
        .accessibilityAction(.default) { selection = tab.id }
    }

    /// Arrastrar por la barra: la pestaña bajo el dedo se alza (con tic háptico); soltar la elige.
    private var scrubGesture: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .named("pillbar"))
            .onChanged { value in
                // más de 80 pt por encima de la barra: cancelar, sin cambiar de pestaña
                if value.location.y < -80 {
                    setLifted(nil)
                } else {
                    setLifted(tabID(atX: value.location.x))
                }
            }
            .onEnded { _ in
                guard let target = lifted else { return }
                withAnimation(liftAnimation) { lifted = nil }
                if target != selection { selection = target }
            }
    }

    /// Cambia la pestaña alzada con un tic háptico y un muelle corto.
    private func setLifted(_ id: Int?) {
        guard id != lifted else { return }
        if id != nil { Haptics.selection() }
        withAnimation(liftAnimation) { lifted = id }
    }

    /// La pestaña cuyo marco contiene x; entre pestañas o al salirse por los lados, la más cercana.
    private func tabID(atX x: CGFloat) -> Int? {
        var nearest: (id: Int, dist: CGFloat)?
        for tab in tabs {
            guard let f = frames[tab.id] else { continue }
            if x >= f.minX && x <= f.maxX { return tab.id }
            let d = min(abs(x - f.minX), abs(x - f.maxX))
            if let n = nearest, n.dist <= d { continue }
            nearest = (tab.id, d)
        }
        return nearest?.id
    }

    /// (1.16) el alzarse: un resorte con rebote; en ligero, corto; en ultra ligero, sin animación.
    private var liftAnimation: Animation? {
        motionLevel == 2 ? .spring(response: 0.3, dampingFraction: 0.55) : motionLevel == 1 ? .easeOut(duration: 0.12) : nil
    }

    private func flashBorder() {
        guard motionLevel == 2 else { return }
        flashOn = true
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 120_000_000)
            flashOn = false
        }
    }
}
