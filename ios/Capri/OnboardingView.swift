import AVFoundation
import Foundation
import Speech
import SwiftUI
import UserNotifications

// Bienvenida de la primera vez (Android: OnboardingActivity.kt). Mismas páginas y mismo tono, con textos de
// values-es/strings.xml. Las páginas de Android que dependen de cosas de Android (mostrarse sobre otras apps,
// accesibilidad, acceso a notificaciones de otras apps) se cambian por una sola página «Permisos» con lo que iPhone sí
// deja pedir: micrófono, reconocimiento de voz y notificaciones.
//
// Uso:
//   .fullScreenCover(isPresented: $showWelcome) {
//       OnboardingView(onFinish: { showWelcome = false }, onOpenAISettings: { ... })
//   }
// con showWelcome = OnboardingView.shouldShow al arrancar. Al terminar (EMPEZAR, o «Elegir su IA») se guarda
// OnboardingView.seenKey. onOpenAISettings se llama después de onFinish.

struct OnboardingView: View {
    var onFinish: () -> Void
    var onOpenAISettings: () -> Void

    /// Clave de UserDefaults: true cuando la bienvenida ya se terminó.
    static let seenKey = "capri.onboarding.done"

    /// Hay que mostrar la bienvenida si nunca se terminó.
    static var shouldShow: Bool {
        // (debug de capturas) Con «-capriShots» la bienvenida ya está hecha, para que se vean las pestañas.
        if CommandLine.arguments.contains("-capriShots") { return false }
        return !UserDefaults.standard.bool(forKey: seenKey)
    }

    @Environment(\.scenePhase) private var scenePhase
    @State private var step: OnboardingStep = .boot
    @State private var name: String = AppConfig.shared.string("userName") ?? ""
    @State private var linked = false
    @State private var micOK = false
    @State private var speechOK = false
    @State private var notifOK = false

    init(onFinish: @escaping () -> Void, onOpenAISettings: @escaping () -> Void) {
        self.onFinish = onFinish
        self.onOpenAISettings = onOpenAISettings
    }

    var body: some View {
        HudScreen {
            VStack(spacing: 0) {
                progress

                ScrollView {
                    pageContent
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 20)
                        .padding(.top, 16)
                        .padding(.bottom, 24)
                }
                .scrollIndicators(.hidden)

                if step != .boot {
                    navBar
                        .padding(.horizontal, 20)
                        .padding(.top, 8)
                        .padding(.bottom, 20)
                }
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active && step == .permissions {
                refreshPermissions()
            }
        }
    }

    // MARK: - Estructura

    /// Cinco o seis segmentos (dónde estás) y 01/06.
    private var progress: some View {
        HStack(spacing: 12) {
            HStack(spacing: 4) {
                ForEach(OnboardingStep.allCases, id: \.self) { s in
                    Rectangle()
                        .fill(s.rawValue <= step.rawValue ? Hud.yellow : Hud.lineStrong)
                        .frame(height: 4)
                }
            }
            Text(verbatim: String(format: "%02d/%02d", step.rawValue + 1, OnboardingStep.allCases.count))
                .font(HudFont.mono(11))
                .foregroundStyle(Hud.paper3)
        }
        .padding(.horizontal, 20)
        .padding(.top, 20)
        .padding(.bottom, 4)
    }

    @ViewBuilder
    private var pageContent: some View {
        switch step {
        case .boot: bootPage
        case .name: namePage
        case .language: languagePage
        case .ai: aiPage
        case .permissions: permissionsPage
        case .done: donePage
        }
    }

    /// Atrás (desde la segunda página) y Siguiente, o EMPEZAR en la última.
    private var navBar: some View {
        HStack(spacing: 12) {
            Button("Atrás") {
                if let previous = OnboardingStep(rawValue: step.rawValue - 1) {
                    go(previous)
                }
            }
            .buttonStyle(HudButtonStyle(.line))

            if step == .done {
                Button {
                    finishOnboarding()
                } label: {
                    Text("EMPEZAR").frame(maxWidth: .infinity)
                }
                .buttonStyle(HudButtonStyle(.main))
            } else {
                Button {
                    if let following = OnboardingStep(rawValue: step.rawValue + 1) {
                        go(following)
                    }
                } label: {
                    Text("Siguiente").frame(maxWidth: .infinity)
                }
                .buttonStyle(HudButtonStyle(.main))
            }
        }
    }

    private func go(_ to: OnboardingStep) {
        if step == .name {
            saveName()
        }
        withAnimation(.easeInOut(duration: 0.2)) {
            step = to
        }
    }

    // MARK: - 01: Capri arranca

    private var bootPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(verbatim: "/// PROJECT CAPRICORN")
                .font(HudFont.mono(12))
                .tracking(1.7)
                .foregroundStyle(Hud.green)

            Text(verbatim: "CAPRI")
                .font(HudFont.head(64))
                .foregroundStyle(Hud.yellow)

            Rectangle()
                .fill(linked ? Hud.green : Hud.line)
                .frame(height: 6)
                .padding(.top, 6)

            Text(linked ? "OK · v\(appVersion)" : "Conectando con su biochip…")
                .font(HudFont.mono(12))
                .foregroundStyle(linked ? Hud.green : Hud.paper3)

            OnboardingSays(line: "Hola, choom. Soy Capri. Voy a vivir aquí, en la app, charlar contigo y contarte lo que hace tu IA. Antes, cuatro cosas rápidas.")
                .padding(.top, 20)

            if linked {
                Button("Empezar") {
                    go(.name)
                }
                .buttonStyle(HudButtonStyle(.main))
                .padding(.top, 10)
            }
        }
        .task {
            _ = try? await Task.sleep(nanoseconds: 1_300_000_000)
            linked = true
        }
    }

    // MARK: - 02: cómo te llamo

    private var namePage: some View {
        VStack(alignment: .leading, spacing: 18) {
            OnboardingSays(
                line: "¿Cómo quieres que te llame?",
                how: "Tu nombre o un apodo. Lo usaré de vez en cuando. Puedes cambiarlo luego en Ajustes."
            )

            TextField("Tu nombre o apodo", text: $name)
                .font(HudFont.body(18))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .submitLabel(.next)
                .onSubmit {
                    go(.language)
                }
                .hudUnderline()
                .onChange(of: name) { _, value in
                    if value.count > 24 {
                        name = String(value.prefix(24))
                    }
                }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(["choom", "jefe", "netrunner"], id: \.self) { suggestion in
                        Button(suggestion) {
                            name = suggestion
                        }
                        .buttonStyle(HudButtonStyle(.line))
                    }
                }
            }
        }
    }

    // MARK: - Idioma (no está en Android: se usa el selector de Ajustes)

    private var languagePage: some View {
        VStack(alignment: .leading, spacing: 18) {
            HudLabel("Idioma · Language")

            Text("Elige el idioma de la app. Automático sigue el de tu iPhone. Lo puedes cambiar luego en Ajustes › Idioma y su IA.")
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)

            HudAppLanguagePicker()
        }
    }

    // MARK: - 03: su IA

    private var aiPage: some View {
        VStack(alignment: .leading, spacing: 18) {
            OnboardingSays(
                line: "Para hablar contigo necesito una IA, \(callMe).",
                how: "Elige una. Puedes cambiarla cuando quieras en Ajustes."
            )

            Button {
                openAISettings()
            } label: {
                Text("Elegir su IA ›").frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.main))

            Button {
                go(.permissions)
            } label: {
                Text("Ahora no")
                    .font(HudFont.mono(13))
                    .foregroundStyle(Hud.paper3)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: - 04: permisos y para qué

    private var permissionsPage: some View {
        VStack(alignment: .leading, spacing: 14) {
            OnboardingSays(
                line: "Ahora los permisos. Te explico para qué es cada uno.",
                how: "Los necesarios van primero. Los opcionales puedes darlos cuando quieras desde Ajustes › Permisos."
            )

            Text("En iPhone Capri vive dentro de la app: no puede mostrarse sobre otras apps, así que ese permiso de Android no se pide aquí. Tampoco hace falta el acceso a las notificaciones de otras apps.")
                .font(HudFont.body(13))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 4)

            OnboardingPermissionRow(
                title: "Micrófono",
                how: "Solo mientras mantienes pulsado el botón de dictado del chat.",
                granted: micOK,
                grant: requestMicrophone
            )

            OnboardingPermissionRow(
                title: "Reconocimiento de voz",
                how: "Convierte tu voz en texto para escribir en el chat. Si el dispositivo lo permite, el reconocimiento se hace en el propio iPhone.",
                granted: speechOK,
                grant: requestSpeech
            )

            OnboardingPermissionRow(
                title: "Notificaciones",
                how: "Avisos de la alarma, el temporizador y las neurodanzas.",
                granted: notifOK,
                grant: requestNotifications
            )

            Text("Si ya lo rechazaste, iPhone no vuelve a preguntar: dáselo en Ajustes del iPhone › Capri.")
                .font(HudFont.body(12))
                .foregroundStyle(Hud.paper3)
                .fixedSize(horizontal: false, vertical: true)
        }
        .onAppear {
            refreshPermissions()
        }
    }

    // MARK: - 05: listo

    private var donePage: some View {
        OnboardingSays(
            line: "Todo listo, \(callMe). Nos vemos en el chat.",
            how: "Toca mi pestaña para verme, escríbeme en el Chat y pídeme cosas con tu voz."
        )
    }

    // MARK: - Acciones

    private func finishOnboarding() {
        UserDefaults.standard.set(true, forKey: Self.seenKey)
        onFinish()
    }

    /// «Elegir su IA ›»: cierra la bienvenida y luego abre Ajustes › Idioma y su IA.
    private func openAISettings() {
        UserDefaults.standard.set(true, forKey: Self.seenKey)
        onFinish()
        onOpenAISettings()
    }

    private func saveName() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed != AppConfig.shared.string("userName") else { return }
        AppConfig.shared.set("userName", trimmed)
    }

    // MARK: - Permisos de iPhone

    private func refreshPermissions() {
        micOK = AVAudioApplication.shared.recordPermission == .granted
        speechOK = SFSpeechRecognizer.authorizationStatus() == .authorized
        Task {
            let settings = await UNUserNotificationCenter.current().notificationSettings()
            notifOK = settings.authorizationStatus == .authorized
        }
    }

    private func requestMicrophone() {
        AVAudioApplication.requestRecordPermission { granted in
            Task { @MainActor in
                micOK = granted
            }
        }
    }

    private func requestSpeech() {
        SFSpeechRecognizer.requestAuthorization { status in
            Task { @MainActor in
                speechOK = status == .authorized
            }
        }
    }

    private func requestNotifications() {
        Task {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            refreshPermissions()
        }
    }

    // MARK: - Ayudas

    /// Nombre que usa Capri: el que se escribió, o «choom» si está vacío.
    private var callMe: String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "choom" : trimmed
    }

    private var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
    }
}

/// Las páginas de la bienvenida (Android: OnboardingActivity.kt).
private enum OnboardingStep: Int, CaseIterable {
    case boot
    case name
    case language
    case ai
    case permissions
    case done
}

/// Su línea, escrita letra a letra como en su panel (Android: says()), y debajo una explicación opcional.
private struct OnboardingSays: View {
    let line: String
    var how: String? = nil

    @State private var shown = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HudLabel("Capri", color: Hud.mane)

            Text(verbatim: shown)
                .font(HudFont.head(21))
                .foregroundStyle(Hud.paper)
                .fixedSize(horizontal: false, vertical: true)

            if let how {
                Text(how)
                    .font(HudFont.body(15))
                    .foregroundStyle(Hud.paper2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: line) {
            await typeOut()
        }
    }

    private func typeOut() async {
        shown = ""
        for character in line {
            do {
                try await Task.sleep(nanoseconds: 22_000_000)
            } catch {
                return
            }
            shown.append(character)
        }
    }
}

/// Un permiso de iPhone: etiqueta, para qué es y un botón hasta que está concedido («Concedido ✓» después).
private struct OnboardingPermissionRow: View {
    let title: String
    let how: String
    let granted: Bool
    let grant: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("OPCIONAL")
                .font(HudFont.mono(10))
                .tracking(1.2)
                .foregroundStyle(Hud.ink)
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(Hud.paper3)
                .frame(maxWidth: .infinity, alignment: .leading)

            Text(title)
                .font(HudFont.head(17))
                .foregroundStyle(Hud.paper)

            Text(how)
                .font(HudFont.body(14))
                .foregroundStyle(Hud.paper2)
                .fixedSize(horizontal: false, vertical: true)

            if granted {
                Text("Concedido ✓")
                    .font(HudFont.mono(13))
                    .foregroundStyle(Hud.green)
            } else {
                Button {
                    grant()
                } label: {
                    Text("Conceder ›")
                }
                .buttonStyle(HudButtonStyle(.green))
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: granted ? Hud.green : Hud.lineStrong)
    }
}
