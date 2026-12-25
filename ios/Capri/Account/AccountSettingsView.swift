import CapriCore
import SwiftUI
import UIKit

/// (1.18) Tú › Tu cuenta: entrar o crear la cuenta, guardar y traer tu copia, la copia privada cifrada, las claves de IA
/// guardadas y el bloqueo de Capri. Las mismas reglas que Account.kt, Vault.kt y AppLock.kt de Android (ver AccountService).
struct AccountSettingsView: View {
    @ObservedObject private var account = AccountService.shared
    @ObservedObject private var lock = AppLock.shared

    @State private var email = ""
    @State private var password = ""
    @State private var secretDraft = ""
    @State private var newSecretDraft = ""
    @State private var secretKind: SecretKind = .code
    @State private var changing = false
    @State private var danger: Danger?

    /// Un código de recuperación que Capri hace, o una contraseña propia.
    private enum SecretKind: Hashable {
        case code
        case own
    }

    /// Lo que pide confirmar antes de hacerlo.
    private enum Danger {
        case deleteAccount
        case disablePrivate
        case lostSecret
        case dropKeys
    }

    var body: some View {
        SettingsScreen(
            title: T("Tu cuenta"),
            intro: T("Tu memoria, tus ajustes y tu chat, guardados en la nube: en un teléfono nuevo o al reinstalar, Capri te sigue recordando. Tus claves de IA no salen de este iPhone, salvo que tú las guardes cifradas.")
        ) {
            if let code = account.recoveryCode {
                recoveryBox(code)
            }
            if let note = account.notice {
                SettingsBody(text: note, color: Hud.yellow, size: 13)
            }
            if account.busy {
                ProgressView()
                    .tint(Hud.yellow)
            }
            accountCard
            privateCard
            keysCard
            lockCard

            // (la copia en ZIP sigue funcionando aquí, con o sin cuenta)
            CopyBackupCard()
        }
        .onDisappear {
            account.recoveryCode = nil
        }
        .confirmationDialog(dangerText.title, isPresented: dangerShown, titleVisibility: .visible) {
            Button(dangerText.button, role: .destructive) {
                performDanger()
            }
            Button(T("Cancelar"), role: .cancel) {}
        } message: {
            Text(dangerText.message)
        }
    }

    // MARK: - Cuenta

    private var accountCard: some View {
        SettingsCard(frame: Hud.cyan) {
            SettingsTitle(text: T("Tu cuenta"), color: Hud.cyan)
            if account.signedIn {
                SettingsBody(text: account.email, color: Hud.paper, size: 14)
                SettingsBody(text: T("Último guardado") + ": " + savedText, color: Hud.paper, size: 13)
                SettingsBody(text: T("Con la cuenta, tu copia se guarda sola cuando hay silencio, como mucho cada 2 horas. «Guardar ahora» la guarda al momento."), size: 12)
                action(T("Guardar ahora"), .main) {
                    Task { await account.saveNow() }
                }
                action(T("Traer mi copia")) {
                    Task { await account.bringCopy() }
                }
                action(T("Cerrar sesión")) {
                    account.signOut()
                }
                action(T("Borrar cuenta")) {
                    danger = .deleteAccount
                }
            } else {
                SettingsBody(text: T("Sin cuenta. Entra con tu correo y tu contraseña, o crea una cuenta nueva."), color: Hud.paper, size: 14)
                TextField(T("Correo"), text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .hudField()
                SecureField(T("Contraseña"), text: $password)
                    .hudField()
                action(T("Entrar"), .main) {
                    sendPassword(create: false)
                }
                action(T("Crear cuenta")) {
                    sendPassword(create: true)
                }
                action(T("Olvidé mi contraseña")) {
                    let address = email
                    Task { await account.sendPasswordReset(to: address) }
                }
                SettingsBody(text: T("Si entraste con Google en Android, usa «Olvidé mi contraseña» con ese mismo correo para ponerle contraseña y entrar aquí. Entrar con Google todavía no está en iPhone."), size: 12)
            }
        }
    }

    private var savedText: String {
        guard let date = account.lastSaved else { return T("todavía no") }
        return date.formatted(date: .abbreviated, time: .shortened)
    }

    /// Entra o crea la cuenta. La contraseña sale del campo en cuanto se envía, y no se guarda.
    private func sendPassword(create: Bool) {
        let typed = password
        let address = email
        password = ""
        Task { await account.enter(email: address, password: typed, create: create) }
    }

    // MARK: - Copia privada

    private var privateCard: some View {
        SettingsCard(frame: Hud.yellow) {
            SettingsTitle(text: T("Copia privada cifrada"), color: Hud.yellow)
            if !account.signedIn {
                SettingsBody(text: T("Entra en tu cuenta para activarla."), size: 13)
            } else if account.isPrivate {
                SettingsBody(text: T("Tu copia de la nube va cifrada con tu secreto. Ni Capri puede leerla. Sin el secreto no se abre."))
                if account.keptSecret {
                    SettingsBody(text: T("Este iPhone recuerda tu secreto, así que la copia se guarda sola."), size: 12)
                    if changing {
                        SettingsBody(text: T("Escribe el nuevo secreto: un código de recuperación nuevo, o tu contraseña de 10 caracteres o más."), size: 12)
                        SettingsChoice(options: kindOptions, selection: $secretKind)
                        if secretKind == .own {
                            SecureField(T("Nueva contraseña"), text: $newSecretDraft)
                                .hudField()
                        }
                        action(T("Guardar nuevo secreto"), .main) {
                            changeSecret()
                        }
                        action(T("No cambiarlo")) {
                            changing = false
                            newSecretDraft = ""
                        }
                    } else {
                        action(T("Cambiar secreto")) {
                            changing = true
                        }
                    }
                } else {
                    SettingsBody(text: T("Este iPhone no tiene tu secreto. Escríbelo para abrir tu copia privada."), color: Hud.yellow, size: 13)
                    SecureField(T("Tu secreto"), text: $secretDraft)
                        .hudField()
                    action(T("Abrir mi copia privada"), .main) {
                        openPrivate()
                    }
                }
                action(T("Desactivar copia privada")) {
                    danger = .disablePrivate
                }
                action(T("Perdí mi secreto")) {
                    danger = .lostSecret
                }
            } else {
                SettingsBody(text: T("Tu copia de la nube se cifra con un secreto que solo tú tienes. Elige un código de recuperación de 26 letras (se muestra UNA vez: cópialo y guárdalo), o tu propia contraseña de 10 caracteres o más. Sin el secreto, la copia no se abre."))
                SettingsChoice(options: kindOptions, selection: $secretKind)
                if secretKind == .own {
                    SecureField(T("Tu contraseña (10 caracteres o más)"), text: $secretDraft)
                        .hudField()
                }
                action(T("Activar copia privada"), .main) {
                    enablePrivate()
                }
            }
        }
    }

    private var kindOptions: [(label: String, value: SecretKind)] {
        [
            (label: T("Código de recuperación"), value: SecretKind.code),
            (label: T("Mi contraseña"), value: SecretKind.own),
        ]
    }

    private func enablePrivate() {
        let source: AccountService.SecretSource = secretKind == .code ? .newCode : .typed(secretDraft)
        secretDraft = ""
        Task { await account.enablePrivate(source) }
    }

    private func openPrivate() {
        let typed = secretDraft
        secretDraft = ""
        Task { await account.openPrivate(with: typed) }
    }

    private func changeSecret() {
        let source: AccountService.SecretSource = secretKind == .code ? .newCode : .typed(newSecretDraft)
        newSecretDraft = ""
        changing = false
        Task { await account.changeSecret(source) }
    }

    /// El código recién hecho: se enseña una vez, para copiarlo.
    private func recoveryBox(_ code: String) -> some View {
        SettingsCard(frame: Hud.green) {
            SettingsTitle(text: T("Tu código de recuperación"), color: Hud.green)
            SettingsBody(text: T("Se muestra UNA sola vez. Cópialo y guárdalo en un lugar seguro: sin él no se abre tu copia privada ni tus claves guardadas en otro teléfono."), color: Hud.yellow, size: 13)
            Text(code)
                .font(HudFont.mono(16))
                .foregroundStyle(Hud.green)
                .textSelection(.enabled)
            action(T("Copiar código")) {
                UIPasteboard.general.string = code
            }
            action(T("Ya lo guardé"), .main) {
                account.recoveryCode = nil
            }
        }
    }

    // MARK: - Claves de IA

    private var keysCard: some View {
        SettingsCard(frame: Hud.yellow) {
            SettingsTitle(text: T("Claves en la cuenta"), color: Hud.yellow)
            SettingsBody(text: T("Puedes guardar tus claves de IA y de voz en la cuenta, cifradas con tu secreto. Solo se guardan cuando tú lo pides. Al traerlas, este iPhone solo añade las que no tiene."))
            if !account.signedIn {
                SettingsBody(text: T("Entra en tu cuenta para guardar las claves."), size: 12)
            } else {
                if !account.keptSecret {
                    SettingsBody(text: T("Escribe tu secreto para traer las claves. Para guardarlas, deja el campo vacío y elige «Código de recuperación» para hacer uno nuevo."), size: 12)
                    SettingsChoice(options: kindOptions, selection: $secretKind)
                    SecureField(T("Tu secreto (si ya lo tienes)"), text: $secretDraft)
                        .hudField()
                }
                action(T("Guardar mis claves en la cuenta"), .main) {
                    saveKeys()
                }
                action(T("Traer mis claves")) {
                    bringKeys()
                }
                action(T("Borrar claves de la cuenta")) {
                    danger = .dropKeys
                }
            }
        }
    }

    private func saveKeys() {
        let source: AccountService.SecretSource
        if account.keptSecret {
            source = .remembered
        } else if !secretDraft.isEmpty {
            source = .typed(secretDraft)
        } else {
            source = secretKind == .code ? .newCode : .typed("")
        }
        secretDraft = ""
        Task { await account.saveKeys(source) }
    }

    private func bringKeys() {
        let source: AccountService.SecretSource = account.keptSecret ? .remembered : .typed(secretDraft)
        secretDraft = ""
        Task { await account.bringKeys(source) }
    }

    // MARK: - Bloqueo

    private var lockCard: some View {
        SettingsCard(frame: Hud.cyan) {
            SettingsTitle(text: T("Bloqueo"), color: Hud.cyan)
            SettingsBody(text: T("Opcional. Capri te pide tu huella, tu cara o el código del iPhone. Capri no ve ni guarda nada de eso: usa el bloqueo del propio iPhone. Con el bloqueo puesto, la app no se ve en el selector de apps."))
            SettingsChoice(
                options: [(label: T("Apagado"), value: false), (label: T("Activado"), value: true)],
                selection: lockBinding
            )
            if lock.enabled {
                SettingsBody(text: T("Pedirlo al volver"), color: Hud.paper, size: 13)
                SettingsChoice(
                    options: [
                        (label: T("Al salir"), value: 0),
                        (label: T("Tras 1 minuto"), value: 1),
                        (label: T("Tras 5 minutos"), value: 2),
                        (label: T("Tras 15 minutos"), value: 3),
                    ],
                    selection: graceBinding
                )
            }
            if let note = lock.notice {
                SettingsBody(text: note, color: Hud.yellow, size: 12)
            }
        }
    }

    private var lockBinding: Binding<Bool> {
        Binding(
            get: { AppLock.shared.enabled },
            set: { AppLock.shared.request(enabled: $0) }
        )
    }

    private var graceBinding: Binding<Int> {
        Binding(
            get: { AppLock.shared.graceIndex },
            set: { AppLock.shared.setGrace($0) }
        )
    }

    // MARK: - Confirmaciones

    private var dangerShown: Binding<Bool> {
        Binding(
            get: { danger != nil },
            set: { if !$0 { danger = nil } }
        )
    }

    private var dangerText: (title: String, message: String, button: String) {
        switch danger ?? .deleteAccount {
        case .deleteAccount:
            return (title: T("¿Borrar tu cuenta?"),
                    message: T("Se borran tu copia de la nube, tus claves guardadas y tu cuenta. Lo de este iPhone se queda."),
                    button: T("Borrar cuenta"))
        case .disablePrivate:
            return (title: T("¿Desactivar la copia privada?"),
                    message: T("La copia vuelve a la nube sin cifrar, unida con lo que tiene este iPhone."),
                    button: T("Desactivar"))
        case .lostSecret:
            return (title: T("¿Perdiste tu secreto?"),
                    message: T("La copia privada se borra y la copia normal se rehace solo con lo de este iPhone. Lo que solo estaba en la nube se pierde."),
                    button: T("Perdí mi secreto"))
        case .dropKeys:
            return (title: T("¿Borrar las claves de la cuenta?"),
                    message: T("Las claves guardadas en la nube se borran. Las de este iPhone siguen aquí."),
                    button: T("Borrar claves"))
        }
    }

    private func performDanger() {
        let current = danger
        danger = nil
        switch current {
        case .deleteAccount?:
            Task { await account.deleteAccount() }
        case .disablePrivate?:
            Task { await account.disablePrivate(lost: false) }
        case .lostSecret?:
            Task { await account.disablePrivate(lost: true) }
        case .dropKeys?:
            Task { await account.dropKeys() }
        case nil:
            break
        }
    }

    // MARK: - Piezas

    /// Un botón de la pantalla (estilo Hud). Línea por defecto; «main» para la acción principal de cada tarjeta.
    private func action(_ title: String, _ kind: HudButtonStyle.Kind = .line, _ work: @escaping () -> Void) -> some View {
        Button {
            work()
        } label: {
            Text(title)
                .frame(maxWidth: .infinity)
        }
        .buttonStyle(HudButtonStyle(kind))
    }
}

private extension View {
    /// Campo de texto de Capri: mono, texto claro sobre la placa oscura, marco fino.
    func hudField() -> some View {
        self
            .font(HudFont.mono(14))
            .foregroundStyle(Hud.paper)
            .tint(Hud.yellow)
            .padding(10)
            .background(Hud.ink2)
            .overlay(Rectangle().stroke(Hud.lineStrong, lineWidth: 1))
    }
}
