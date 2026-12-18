import SwiftUI

/// El rayo de Capri (Edgerunners): un zigzag diagonal de arriba abajo, en el cuadro de su propio marco.
struct BoltShape: Shape {
    /// Cinco puntos en el cuadro unidad (0…1): el trazo baja en zigzag de arriba a abajo.
    private static let points: [CGPoint] = [
        CGPoint(x: 0.66, y: 0.00),
        CGPoint(x: 0.34, y: 0.26),
        CGPoint(x: 0.62, y: 0.48),
        CGPoint(x: 0.36, y: 0.72),
        CGPoint(x: 0.58, y: 1.00),
    ]

    func path(in rect: CGRect) -> Path {
        var p = Path()
        for (i, pt) in Self.points.enumerated() {
            let q = CGPoint(x: rect.minX + pt.x * rect.width, y: rect.minY + pt.y * rect.height)
            if i == 0 {
                p.move(to: q)
            } else {
                p.addLine(to: q)
            }
        }
        return p
    }
}

/// Recorrido del rayo: `progress` 0 → 1 cruza el ancho de la pantalla en el sentido del cambio
/// (`direction` +1 = hacia la derecha, -1 = hacia la izquierda). Es Animatable, así que la interpolación
/// la hace SwiftUI en cada cuadro (solo transform y opacidad, barato).
struct BoltSweep: ViewModifier, Animatable {
    var progress: CGFloat
    let direction: CGFloat
    let width: CGFloat
    let boltWidth: CGFloat

    var animatableData: CGFloat {
        get { progress }
        set { progress = newValue }
    }

    func body(content: Content) -> some View {
        let start: CGFloat = direction > 0 ? -boltWidth : width
        let end: CGFloat = direction > 0 ? width : -boltWidth
        // se ve hasta dos tercios del recorrido y se apaga en el último tercio
        let fade = min(1, max(0, (1 - progress) / 0.33))
        return content
            .offset(x: start + (end - start) * progress)
            .opacity(Double(fade))
    }
}

/// Overlay de la transición entre pestañas: el rayo rojo con eco amarillo y una banda de escaneo.
/// Va encima del contenido y debajo de la píldora, y nunca recibe toques (lo pone RootView).
struct BoltWipe: View {
    /// 0 = fuera de pantalla (inicio del recorrido), 1 = apagado (reposo).
    let progress: CGFloat
    /// +1 si la pestaña nueva está a la derecha, -1 si está a la izquierda.
    let direction: CGFloat

    private let boltWidth: CGFloat = 96
    private static let stroke = StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .miter)

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                // eco amarillo al 60 %, desplazado +3,+3, detrás del rayo
                BoltShape()
                    .stroke(Hud.yellow.opacity(0.6), style: BoltWipe.stroke)
                    .offset(x: 3, y: 3)
                // el rayo rojo, con un brillo suave
                BoltShape()
                    .stroke(Hud.red, style: BoltWipe.stroke)
                    .shadow(color: Hud.red.opacity(0.8), radius: 6)
                // banda de escaneo: fina, al 40 %, pegada al rayo
                Rectangle()
                    .fill(Hud.red.opacity(0.4))
                    .frame(width: 2)
                    .offset(x: boltWidth / 2)
            }
            .frame(width: boltWidth, height: geo.size.height)
            .modifier(BoltSweep(
                progress: progress,
                direction: direction,
                width: geo.size.width,
                boltWidth: boltWidth))
        }
        .clipped()
        .allowsHitTesting(false)
    }
}

/// Entrada de la pestaña nueva: desde `x` pt (±22 hacia el lado del cambio) hasta su sitio, con fundido.
/// Se usa como `.modifier(active:identity:)` dentro de una transición.
struct TabEnterOffset: ViewModifier {
    let x: CGFloat
    let opacity: Double

    func body(content: Content) -> some View {
        content
            .offset(x: x)
            .opacity(opacity)
    }
}

/// (1.16, Emma: «revisar los modos ultra ligero, ligero… que funcione en todos los dispositivos») cuánto se mueve la app:
/// 2 = todo (resortes, rayo), 1 = ligero / «reducidas» / ahorro de batería (fundidos cortos, sin rayo), 0 = ultra ligero,
/// animaciones desactivadas o Reducir movimiento del sistema (nada se mueve). Lee config.json: llamarlo al cambiar, no en cada cuadro.
enum HudMotion {
    static func level(reduceMotion: Bool) -> Int {
        if reduceMotion { return 0 }
        let mode = AppConfig.shared.string("perfMode") ?? "auto"
        let motion = AppConfig.shared.string("motion") ?? "auto"
        if mode == "ultra" || motion == "off" { return 0 }
        if mode == "lite" || motion == "reduced" || ProcessInfo.processInfo.isLowPowerModeEnabled { return 1 }
        return 2
    }
}
