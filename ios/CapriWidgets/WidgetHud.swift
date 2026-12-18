import SwiftUI

// Colores de Capri para el widget: copia de Capri/Theme/Hud.swift (una extensión no puede importar el target de la
// app). Tipografía del sistema: las fuentes de la app no están en la extensión.
enum WidgetHud {
    static let ink = Color(red: 19.0 / 255, green: 18.0 / 255, blue: 13.0 / 255)
    static let ink2 = Color(red: 31.0 / 255, green: 30.0 / 255, blue: 23.0 / 255)
    static let paper = Color(red: 242.0 / 255, green: 241.0 / 255, blue: 232.0 / 255)
    static let paper2 = Color(red: 207.0 / 255, green: 206.0 / 255, blue: 197.0 / 255)
    static let yellow = Color(red: 246.0 / 255, green: 236.0 / 255, blue: 0.0 / 255)
    static let cyan = Color(red: 0.0 / 255, green: 223.0 / 255, blue: 234.0 / 255)
    static let mane = Color(red: 250.0 / 255, green: 4.0 / 255, blue: 72.0 / 255)
    static let green = Color(red: 54.0 / 255, green: 255.0 / 255, blue: 122.0 / 255)

    static func label(_ size: CGFloat) -> Font {
        .system(size: size, weight: .semibold, design: .monospaced)
    }

    static func body(_ size: CGFloat) -> Font {
        .system(size: size, weight: .semibold, design: .default)
    }
}

/// Un botón plano del widget: un enlace capri://… con el texto en negro sobre color.
struct WidgetButton: View {
    let title: String
    let url: URL
    let color: Color

    var body: some View {
        Link(destination: url) {
            Text(title)
                .font(WidgetHud.body(14))
                .foregroundStyle(WidgetHud.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(color)
        }
    }
}
