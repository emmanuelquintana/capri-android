import Foundation
import SwiftUI

/// Modo Navidad (como XmasView.kt): nieve cayendo y una guirnalda de bombillas arriba.
/// No recibe toques. Con Reducir movimiento no cae nieve y la guirnalda queda fija encendida.
struct XmasOverlay: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduceMotion)) { timeline in
            XmasFrame(time: timeline.date.timeIntervalSinceReferenceDate, reduceMotion: reduceMotion)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Un fotograma del modo Navidad: copos y guirnalda dibujados con Canvas.
private struct XmasFrame: View {
    let time: Double
    let reduceMotion: Bool

    private let palette: [Color] = [Hud.red, Hud.green, Hud.cyan, Hud.yellow]
    private let flakeCount = 40
    private let bulbCount = 9

    var body: some View {
        let t = time
        let still = reduceMotion
        let colors = palette
        let flakes = flakeCount
        let bulbs = bulbCount

        Canvas { context, size in
            let w = Double(size.width)
            let h = Double(size.height)
            if !still {
                let span = h + 20
                for i in 0..<flakes {
                    let fi = Double(i)
                    let speed = 22 + xmasUnit(fi, 1) * 34
                    let r = 1.2 + xmasUnit(fi, 4) * 2.2
                    let sway = 6 + xmasUnit(fi, 5) * 14
                    let phase = xmasUnit(fi, 6) * 6.28
                    let fy = (xmasUnit(fi, 2) * h + speed * t).truncatingRemainder(dividingBy: span) - 10
                    let fx = xmasUnit(fi, 3) * w + sin(t * 0.8 + phase) * sway
                    let alpha: Double = r > 2.4 ? 0.92 : 0.67
                    let rect = CGRect(x: CGFloat(fx - r), y: CGFloat(fy - r), width: CGFloat(r * 2), height: CGFloat(r * 2))
                    context.fill(Path(ellipseIn: rect), with: .color(Color.white.opacity(alpha)))
                }
            }

            // la guirnalda: un cable que cuelga entre los dos lados y las bombillas a lo largo
            let topY: CGFloat = 4
            let sag: CGFloat = 14
            var wire = Path()
            wire.move(to: CGPoint(x: 0, y: topY))
            wire.addQuadCurve(to: CGPoint(x: size.width, y: topY), control: CGPoint(x: size.width / 2, y: topY + sag * 2))
            context.stroke(
                wire,
                with: .color(Color(red: 90.0 / 255, green: 100.0 / 255, blue: 110.0 / 255).opacity(0.59)),
                lineWidth: 2
            )

            for i in 0...bulbs {
                let u = CGFloat(i) / CGFloat(bulbs)
                let x = u * size.width
                let y = topY + sag * 4 * u * (1 - u) + 5
                let lit = still || sin(t * 2.2 + Double(i) * 0.9) > -0.35
                let color = colors[i % colors.count]
                if lit {
                    let halo = CGRect(x: x - 8, y: y - 8, width: 16, height: 16)
                    context.fill(Path(ellipseIn: halo), with: .color(color.opacity(0.22)))
                }
                let bulb = CGRect(x: x - 3.6, y: y - 3.6, width: 7.2, height: 7.2)
                context.fill(Path(ellipseIn: bulb), with: .color(color.opacity(lit ? 1 : 0.27)))
            }
        }
    }
}

/// Pseudoaleatorio determinista en [0, 1) para colocar cada copo siempre igual.
private func xmasUnit(_ n: Double, _ salt: Double) -> Double {
    let v = sin(n * 12.9898 + salt * 78.233) * 43758.5453
    return v - floor(v)
}
