import CapriCore
import SwiftUI

// Ajustes (Android: settingsPage() de MainActivity.kt). El menú sigue el mismo orden que Android: primero la tarjeta de
// tu nombre y luego cada grupo como su propia pantalla, en el orden de la app de Android. El idioma de la app y el Modo
// Navidad viven ahora en «Idioma y su IA» y «Capri en tu pantalla». Aquí quedan «Comunidad» y el diagnóstico.
//
// Piezas compartidas de estilo HUD (las usan todas las pantallas de Ajustes): HudSettingsSection, HudSettingsHeading,
// HudSettingsToggle (DESACTIVADO | ACTIVADO), HudSettingsChoice, HudSettingsEntry, HudAppLanguagePicker y el modificador hudUnderline().

struct SettingsView: View {
    @ObservedObject private var cfg = AppConfig.shared
    /// (1.18) «Modo fácil» (EasyMode.swift): el mismo interruptor que el de Android, arriba de los grupos.
    @AppStorage(EasyMode.key) private var easy = false
    @Environment(\.openURL) private var openURL

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    HudLabel(T("Ajustes"))
                        .padding(.top, 12)

                    Text(Ui17Text.text(.setIntro))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    // (1.17) Tú: la tarjeta de tu nombre, primera y sin cambios (como en Android)
                    VStack(alignment: .leading, spacing: 8) {
                        sectionTitle(.secYou)
                        profileCard
                    }

                    // (1.18) Modo fácil: letras más grandes y solo los botones que se necesitan (easy_title, easy_how)
                    easyCard

                    // (1.17) Los siete grupos de Android, en su orden. Cada grupo es una sola placa con filas compactas.
                    group(.secVoice) {
                        row(T("Ajustes de voz"),
                            status: T("Su voz, sus oídos y sus motores de voz"),
                            icon: "mic", color: Hud.mane, to: VoiceSettingsView())
                    }
                    group(.secAI) {
                        row(T("Idioma y su IA"),
                            status: T("El idioma de la app, su IA y tus claves"),
                            icon: "globe", color: Hud.cyan, to: AILanguageSettingsView())
                        row(T("Personalidad de Capri"),
                            status: T("Sus personalidades, su ánimo y qué tan unidos están"),
                            icon: "sparkles", color: Hud.red, to: PersonaSettingsView())
                    }
                    group(.secScreen) {
                        row(T("Capri en tu pantalla"),
                            status: T("Tamaño, modo fantasma y cuándo se asoma"),
                            icon: "face.smiling", color: Hud.mane, to: HerSettingsView())
                        row(T("Pantalla"),
                            status: T("Lo que ve en tu pantalla y su píldora"),
                            icon: "eye", color: Hud.green, to: ScreenSettingsView())
                        row(T("Modos"),
                            status: T("Gamer, consejos mientras juegas y streaming"),
                            icon: "gamecontroller", color: Hud.green, to: ModesSettingsView())
                    }
                    group(.secPhone) {
                        row(T("Permisos"),
                            status: T("Lo que puede hacer en tu teléfono"),
                            icon: "checkmark.shield", color: Hud.green, to: PermissionsSettingsView())
                        row(T("Celular ↔ PC"),
                            status: T("Manda fotos, enlaces y textos a tu PC por tu Wi-Fi"),
                            icon: "desktopcomputer", color: Hud.cyan, to: LinkSettingsView())
                        row(T("Rendimiento y teléfono"),
                            status: T("Modo ligero, estadísticas y la bienvenida"),
                            icon: "iphone", color: Hud.yellow, to: PhoneSettingsView())
                    }
                    group(.secConnect) {
                        row(T("Reproductor"),
                            status: T("Spotify y cómo suena la música"),
                            icon: "music.note", color: Hud.cyan, to: PlayerSettingsView())
                        row(T("Noticias"),
                            status: T("Temas y fuentes de lo que te cuenta"),
                            icon: "newspaper", color: Hud.yellow, to: NewsSettingsView())
                        row(T("Casa inteligente"),
                            status: T("Luces, aire y tele con tu voz"),
                            icon: "house", color: Hud.cyan, to: HomeSettingsView())
                    }
                    group(.secHelp) {
                        actionRow(T("Tutoriales"),
                                  status: T("Tutoriales de Capri en TikTok"),
                                  icon: "movieclapper", color: Hud.red) {
                            openURL(Tutorials.url)
                        }
                        actionRow(Ui17Text.text(.guideAgain),
                                  status: Ui17Text.text(.guideHow),
                                  icon: "list.bullet.rectangle", color: Hud.yellow) {
                            AppNavigator.shared.sheet = .tour
                        }
                        row(T("Comunidad"),
                            status: T("Discord, TikTok y las novedades antes que nadie"),
                            icon: "person.3", color: Hud.red, to: CommunitySettingsView())
                        row(T("Reportar un fallo"),
                            status: T("Cuéntale a Emma qué pasó, directo a Discord"),
                            icon: "exclamationmark.triangle", color: Hud.red, to: ReportSettingsView())
                    }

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
        .navigationTitle(T("Ajustes"))
        .navigationBarTitleDisplayMode(.inline)
        // (1.18) la pantalla ya tiene su propio encabezado («// AJUSTES»): la barra del sistema solo ponía el título en
        // negro sobre fondo oscuro. Se oculta en esta raíz; las pantallas que se abren desde aquí conservan la suya.
        .toolbar(.hidden, for: .navigationBar)
    }

    /// (1.18) «Modo fácil»: el interruptor y su explicación. Al cambiarlo, toda la app se vuelve a dibujar (RootView).
    private var easyCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudSettingsToggle(T("Modo fácil"), isOn: $easy)
            Text(T("Letra más grande y solo los botones que necesitas. Todo sigue ahí cuando lo apagas."))
                .font(HudFont.body(13))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.yellow)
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
                Text(cfg.string("userName") ?? T("Tu nombre"))
                    .font(HudFont.head(20))
                    .foregroundStyle(Hud.paper)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Text(T("EDITAR PERFIL ›"))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.yellow)
                    .tracking(1.2)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.yellow, echo: Hud.mane)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(T("Ajustes personales"))
    }

    /// (1.17) Un encabezado de sección: «// TÚ», «// VOZ Y OÍDOS»… en cian, en mayúsculas.
    private func sectionTitle(_ key: Ui17Text.Key) -> some View {
        Text(verbatim: Ui17Text.text(key).uppercased())
            .font(HudFont.mono(12))
            .tracking(1.2)
            .foregroundStyle(Hud.cyan)
    }

    /// (1.17) Un grupo: su encabezado y sus filas dentro de una sola placa (una raya fina separa cada fila).
    private func group<Rows: View>(_ key: Ui17Text.Key, @ViewBuilder rows: () -> Rows) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            sectionTitle(key)
            VStack(spacing: 0) {
                rows()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .hudPlate(frame: Hud.lineStrong)
        }
    }

    /// (1.17) Una fila que abre una pantalla de Ajustes: icono, nombre, una línea de estado y un chevron.
    private func row<Destination: View>(
        _ title: String,
        status: String,
        icon: String,
        color: Color,
        to destination: Destination
    ) -> some View {
        NavigationLink {
            destination
        } label: {
            compactLabel(title: title, status: status, icon: icon, color: color)
        }
        .buttonStyle(.plain)
    }

    /// (1.17) Una fila que hace algo al tocarla (abrir un enlace o la guía), con el mismo aspecto que `row`.
    private func actionRow(
        _ title: String,
        status: String,
        icon: String,
        color: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            compactLabel(title: title, status: status, icon: icon, color: color)
        }
        .buttonStyle(.plain)
    }

    /// El contenido de una fila compacta, con una raya fina debajo.
    private func compactLabel(title: String, status: String, icon: String, color: Color) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(color)
                .frame(width: 24)
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: title)
                    .font(HudFont.head(15))
                    .foregroundStyle(Hud.paper)
                    .lineLimit(2)
                Text(verbatim: status)
                    .font(HudFont.body(12))
                    .foregroundStyle(Hud.paper2)
                    .lineLimit(2)
            }
            Spacer(minLength: 8)
            Text("›")
                .font(HudFont.head(20))
                .foregroundStyle(color)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(Hud.lineStrong)
                .frame(height: 1)
        }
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
            if title != "Activado" && title != T("Activado") {
                Text(title)
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
            }
            HStack(spacing: 8) {
                HudOnOffButton(label: Ui17Text.text(.off).uppercased(), selected: !isOn.wrappedValue) {
                    isOn.wrappedValue = false
                }
                HudOnOffButton(label: Ui17Text.text(.on).uppercased(), selected: isOn.wrappedValue) {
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
                        .lineLimit(2)
                        .minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(HudButtonStyle(options[index].1 == selected ? .main : .line))
                .accessibilityLabel(options[index].0)
                .accessibilityValue(options[index].1 == selected ? T("seleccionada") : "")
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
        (T("Automático"), "auto"),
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
