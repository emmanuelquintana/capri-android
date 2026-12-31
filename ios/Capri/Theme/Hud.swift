import CapriCore
import SwiftUI

/// Colores de Capri (los mismos que Hud.kt en Android, en sRGB). Plano: nada de degradados ni sombras suaves.
enum Hud {
    static let ink = Color(red: 19.0 / 255, green: 18.0 / 255, blue: 13.0 / 255)
    static let ink2 = Color(red: 31.0 / 255, green: 30.0 / 255, blue: 23.0 / 255)
    static let paper = Color(red: 242.0 / 255, green: 241.0 / 255, blue: 232.0 / 255)
    static let paper2 = Color(red: 207.0 / 255, green: 206.0 / 255, blue: 197.0 / 255)
    static let paper3 = Color(red: 146.0 / 255, green: 145.0 / 255, blue: 136.0 / 255)
    static let yellow = Color(red: 246.0 / 255, green: 236.0 / 255, blue: 0.0 / 255)
    static let cyan = Color(red: 0.0 / 255, green: 223.0 / 255, blue: 234.0 / 255)
    static let red = Color(red: 255.0 / 255, green: 32.0 / 255, blue: 82.0 / 255)
    static let mane = Color(red: 250.0 / 255, green: 4.0 / 255, blue: 72.0 / 255)
    static let green = Color(red: 54.0 / 255, green: 255.0 / 255, blue: 122.0 / 255)
    /// Paper al 10 %
    static let line = Hud.paper.opacity(0.10)
    /// Paper al 25 %
    static let lineStrong = Hud.paper.opacity(0.25)
}

/// Tipografías incluidas en el bundle (UIAppFonts). Los nombres son los PostScript de cada .ttf.
enum HudFont {
    /// (1.18) «Modo fácil»: con el interruptor encendido, cada letra es EasyMode.scale veces más grande (lee UserDefaults).
    private static func size(_ size: CGFloat) -> CGFloat {
        CGFloat(EasyMode.scaled(Double(size), on: EasyMode.isOn))
    }

    /// Títulos: ChakraPetch-Bold
    static func head(_ size: CGFloat) -> Font {
        .custom("ChakraPetch-Bold", size: self.size(size), relativeTo: .body)
    }

    /// Cuerpo: ChakraPetch-SemiBold
    static func body(_ size: CGFloat) -> Font {
        .custom("ChakraPetch-SemiBold", size: self.size(size), relativeTo: .body)
    }

    /// Etiquetas: JetBrainsMono-Regular
    static func mono(_ size: CGFloat) -> Font {
        .custom("JetBrainsMono-Regular", size: self.size(size), relativeTo: .body)
    }
}
