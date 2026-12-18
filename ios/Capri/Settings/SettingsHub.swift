import SwiftUI

// Ajustes (Android: settingsPage() de MainActivity.kt). El menú sigue el mismo orden que Android: primero la tarjeta de
// tu nombre y luego cada grupo como su propia pantalla, en el orden de la app de Android. El idioma de la app y el Modo
// Navidad viven ahora en «Idioma y su IA» y «Capri en tu pantalla». Aquí quedan «Comunidad» y el diagnóstico.
//
// Piezas compartidas de estilo HUD (las usan todas las pantallas de Ajustes): HudSettingsSection, HudSettingsHeading,
// HudSettingsToggle (DESACTIVADO | ACTIVADO), HudSettingsChoice, HudSettingsEntry, HudAppLanguagePicker y el modificador hudUnderline().

struct SettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared
    @Environment(\.openURL) private var openURL

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    HudLabel("AJUSTES")
                        .padding(.top, 12)

                    Text("Lo general: sus permisos, el idioma, su IA, su oído, sus modos y cómo funciona la app.")
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    profileCard

                    // Mismo orden que el menú de Ajustes de Android.
                    VStack(spacing: 10) {
                        // Lo primero del menú: sus tutoriales (TikTok), igual que el botón 🎬 del chat.
                        Button {
                            openURL(Tutorials.url)
                        } label: {
                            HudSettingsEntry(title: "Tutoriales",
                                             how: "Tutoriales de Capri en TikTok: cómo sacarle partido.",
                                             icon: "movieclapper", color: Hud.red)
                        }
                        .buttonStyle(.plain)
                        link("Ajustes de voz",
                             how: "Su voz: bajarla, sus motores para respuestas nuevas (cada uno se añade o se quita, más o menos fiel), sus frases, sus oídos y la voz del teléfono.",
                             icon: "mic", color: Hud.mane, to: VoiceSettingsView())
                        link("Reproductor",
                             how: "Conecta Spotify y elige cómo suena la música.",
                             icon: "music.note", color: Hud.cyan, to: PlayerSettingsView())
                        link("Permisos",
                             how: "Lo que puede hacer en tu teléfono, y qué hacer si una app de banco se queja.",
                             icon: "checkmark.shield", color: Hud.green, to: PermissionsSettingsView())
                        link("Idioma y su IA",
                             how: "El idioma de la app y el suyo, y qué IA te contesta.",
                             icon: "globe", color: Hud.cyan, to: AILanguageSettingsView())
                        NavigationLink {
                            PersonaSettingsView()
                        } label: {
                            VStack(alignment: .leading, spacing: 10) {
                                HudSettingsEntry(title: "Personalidad de Capri",
                                                 how: "Sus personalidades, su ánimo y qué tan unidos están",
                                                 icon: "sparkles", color: Hud.red, framed: false)
                                MoodBars(compact: true).padding(.horizontal, 14).padding(.bottom, 14)
                            }
                            .hudPlate(frame: Hud.red)
                        }
                        .buttonStyle(.plain)
                        link("Capri en tu pantalla",
                             how: "Su tamaño, cómo se mueve, el modo fantasma, cuando se asoma en tus notificaciones y cuando usa tu celular por ti.",
                             icon: "sparkles", color: Hud.mane, to: HerSettingsView())
                        link("Pantalla",
                             how: "Lo que ve en tu pantalla y su píldora junto a la hora.",
                             icon: "eye", color: Hud.green, to: ScreenSettingsView())
                        link("Modos",
                             how: "Modo gamer, sus consejos mientras juegas y el modo streaming.",
                             icon: "gamecontroller", color: Hud.green, to: ModesSettingsView())
                        // (1.16.0) los temas, lo que te importa y las fuentes de sus noticias
                        link("Noticias",
                             how: "Los temas y las fuentes de las noticias que te cuenta",
                             icon: "newspaper", color: Hud.yellow, to: NewsSettingsView())
                        link("Rendimiento y teléfono",
                             how: "Modo ligero para teléfonos viejos, lo que tu teléfono necesita, estadísticas y la bienvenida.",
                             icon: "iphone", color: Hud.yellow, to: PhoneSettingsView())
                        link("Casa inteligente",
                             how: "Luces, aire, tele y más con tu voz (Home Assistant, Alexa, Google Home)",
                             icon: "house", color: Hud.cyan, to: HomeSettingsView())
                        link("Reportar un fallo",
                             how: "Cuéntale a Emma qué pasó, directo a Discord.",
                             icon: "exclamationmark.triangle", color: Hud.red, to: ReportSettingsView())
                    }

                    // Extra de iOS: la comunidad sigue enlazada al final.
                    link("Comunidad",
                         how: "Novedades de Capri antes que nadie, ideas, bugs y gente que también la tiene en su teléfono. Ven al Discord y sígueme en TikTok.",
                         icon: "person.3", color: Hud.red, to: CommunitySettingsView())

                    DiagnosticsSection()

                    Text(versionText)
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper3)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                }
                .padding(.horizontal)
                // Espacio para la barra de pestañas flotante.
                .padding(.bottom, 100)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle("Ajustes")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// Versión de la app (CFBundleShortVersionString) al final de la pantalla.
    private var versionText: String {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        return "IOS // v\(version)"
    }

    /// Tarjeta de perfil (Android: profileCard): tu nombre y «Editar perfil», que abre Ajustes personales.
    private var profileCard: some View {
        NavigationLink {
            YouSettingsView()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(cfg.string("userName") ?? "Tu nombre")
                    .font(HudFont.head(20))
                    .foregroundStyle(Hud.paper)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Text("EDITAR PERFIL ›")
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
                    .tracking(1.2)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.yellow, echo: Hud.mane)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Ajustes personales")
    }

    /// Fila que abre una pantalla de Ajustes: icono, nombre, qué hay dentro y un chevron.
    private func link<Destination: View>(
        _ title: String,
        how: String?,
        icon: String,
        color: Color,
        to destination: Destination
    ) -> some View {
        NavigationLink {
            destination
        } label: {
            HudSettingsEntry(title: title, how: how, icon: icon, color: color)
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Piezas compartidas

/// Sección HUD: etiqueta «// TÍTULO», tarjeta de placa con el contenido y un pie opcional.
struct HudSettingsSection<Content: View>: View {
    let title: String
    let footer: String?
    let color: Color
    let echo: Color?
    let content: Content

    init(
        _ title: String,
        footer: String? = nil,
        color: Color = Hud.green,
        echo: Color? = nil,
        @ViewBuilder content: () -> Content
    ) {
        self.title = title
        self.footer = footer
        self.color = color
        self.echo = echo
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel(title, color: color)
            VStack(alignment: .leading, spacing: 14) {
                content
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: color, echo: echo)
            if let footer {
                Text(footer)
                    .font(HudFont.body(12))
                    .foregroundStyle(Hud.paper3)
            }
        }
    }
}

/// Título de un ajuste dentro de una tarjeta, con una línea de explicación opcional.
struct HudSettingsHeading: View {
    let title: String
    let how: String?

    init(_ title: String, how: String? = nil) {
        self.title = title
        self.how = how
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(HudFont.head(15))
                .foregroundStyle(Hud.paper)
            if let how {
                Text(how)
                    .font(HudFont.body(13))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// Interruptor como en Android: dos botones «DESACTIVADO | ACTIVADO», el activo en verde. Si el título es «Activado»
/// (el que llevan las tarjetas que ya tienen su título encima), no se repite.
struct HudSettingsToggle: View {
    let title: String
    let isOn: Binding<Bool>

    init(_ title: String, isOn: Binding<Bool>) {
        self.title = title
        self.isOn = isOn
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if title != "Activado" {
                Text(title)
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
            }
            HStack(spacing: 8) {
                HudOnOffButton(label: "DESACTIVADO", selected: !isOn.wrappedValue) {
                    isOn.wrappedValue = false
                }
                HudOnOffButton(label: "ACTIVADO", selected: isOn.wrappedValue) {
                    isOn.wrappedValue = true
                }
            }
        }
    }
}

/// Una mitad del par DESACTIVADO | ACTIVADO: placa con esquina cortada, verde cuando está elegida.
private struct HudOnOffButton: View {
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(HudFont.mono(13))
                .tracking(1.0)
                .foregroundStyle(selected ? Hud.ink : Hud.paper2)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
                .hudPlate(
                    frame: selected ? Hud.green : Hud.lineStrong,
                    fill: selected ? Hud.green : Hud.ink,
                    cut: 8,
                    stroke: 1
                )
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isButton, .isSelected] : .isButton)
    }
}

/// Selector de una opción entre varias (Android: choice / choiceText): la elegida va en amarillo, las demás en estilo line.
struct HudSettingsChoice<Value: Hashable>: View {
    let options: [(String, Value)]
    let selected: Value
    let onPick: (Value) -> Void

    init(_ options: [(String, Value)], selected: Value, onPick: @escaping (Value) -> Void) {
        self.options = options
        self.selected = selected
        self.onPick = onPick
    }

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 92), spacing: 6)], alignment: .leading, spacing: 6) {
            ForEach(0..<options.count, id: \.self) { index in
                Button {
                    onPick(options[index].1)
                } label: {
                    Text(options[index].0)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(HudButtonStyle(options[index].1 == selected ? .main : .line))
                .accessibilityLabel(options[index].0)
                .accessibilityValue(options[index].1 == selected ? "seleccionada" : "")
            }
        }
    }
}

/// Fila de menú: icono de color, nombre, qué hay dentro y un chevron (Android: entry()).
struct HudSettingsEntry: View {
    let title: String
    let how: String?
    let icon: String
    let color: Color
    /// Falso cuando la tarjeta que la contiene ya pone el marco (la entrada con barras de ánimo).
    var framed: Bool = true

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(color)
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(HudFont.head(16))
                    .foregroundStyle(Hud.paper)
                if let how {
                    Text(how)
                        .font(HudFont.body(12))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 8)
            Text("›")
                .font(HudFont.head(22))
                .foregroundStyle(color)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .modifier(OptionalPlate(frame: color, on: framed))
    }
}

private struct OptionalPlate: ViewModifier {
    let frame: Color
    let on: Bool

    func body(content: Content) -> some View {
        if on { content.hudPlate(frame: frame) } else { content }
    }
}

/// Idioma de la app (Android: Lang.set): «Automático» o uno de los nueve idiomas. Guarda config.json y la preferencia de la web.
struct HudAppLanguagePicker: View {
    @ObservedObject private var cfg = AppConfig.shared

    static let options: [(String, String)] = [
        ("Automático", "auto"),
        ("Español", "es"),
        ("English", "en"),
        ("Français", "fr"),
        ("Português", "pt"),
        ("Русский", "ru"),
        ("Tiếng Việt", "vi"),
        ("日本語", "ja"),
        ("Deutsch", "de"),
        ("Italiano", "it"),
    ]

    var body: some View {
        HudSettingsChoice(Self.options, selected: cfg.string("language") ?? "auto") { id in
            cfg.set("language", id)
            BridgeLanguage.setApp(id)
        }
    }
}

extension View {
    /// Subrayado amarillo de 1 pt bajo un campo de texto de Ajustes.
    func hudUnderline() -> some View {
        self
            .padding(.bottom, 4)
            .overlay(alignment: .bottom) {
                Rectangle()
                    .fill(Hud.yellow)
                    .frame(height: 1)
            }
    }
}
