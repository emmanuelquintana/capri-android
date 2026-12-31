import CapriCore
import Foundation
import SwiftUI
import UIKit

/// (1.18) Tu cuenta de Capri en iPhone (Account.kt de Android). La red y el formato son de CapriCore (FirebaseRest,
/// AccountSnapshot, PrivateCrypto, VaultCrypto); aquí van las decisiones de la app: qué se guarda, cuándo y con qué secreto.
///
/// - Sesión: el correo y el uid en UserDefaults; el token de renovación en el llavero. La contraseña nunca se guarda.
/// - Copia normal (data/backup), copia privada cifrada (data/private) y claves de IA cifradas (data/vault).
/// - El secreto que este iPhone recuerda va sellado en el llavero (equivale a «vsec» en Android).
@MainActor
final class AccountService: ObservableObject {
    static let shared = AccountService()

    /// Lo que puede fallar. La pantalla lo dice en español (Problem.text).
    enum Problem: Error, Equatable {
        case firebase(FirebaseError)
        case signIn
        case secretNeeded
        case secretWrong
        case secretNewer
        case secretShort
        case oneSecret
        case check
        case tooBig
        case noCopy
        case noKeys
        case keysWrong
        case keysNewer
        case keysEmpty
    }

    /// De dónde sale el secreto de una acción: lo que se escribió, un código nuevo que hace Capri, o el que este iPhone recuerda.
    enum SecretSource {
        case typed(String)
        case newCode
        case remembered
    }

    private enum Keys {
        static let uid = "capri.account.uid"
        static let email = "capri.account.email"
        static let lastSaved = "capri.account.lastSaved"
        static let localHash = "capri.account.localHash"
        static let cloudHash = "capri.account.cloudHash"
        static let privateOn = "capri.account.private"
        static let stubPending = "capri.account.stubPending"
        static let plainCheckDay = "capri.account.plainCheckDay"
    }

    private enum Secret {
        static let refresh = "refresh"
        static let remembered = "vsec"
    }

    /// Lo que se ve en la pantalla.
    @Published private(set) var uid: String?
    @Published private(set) var email = ""
    @Published private(set) var lastSaved: Date?
    @Published private(set) var isPrivate = false
    /// Este iPhone tiene el secreto de la copia privada y de las claves (en el llavero).
    @Published private(set) var keptSecret = false
    @Published private(set) var busy = false
    @Published var notice: String?
    /// Un código de recuperación recién hecho: se enseña para copiarlo, y se quita de la pantalla cuando se confirma.
    @Published var recoveryCode: String?

    var signedIn: Bool { uid != nil }

    private let defaults = UserDefaults.standard
    private let secrets: SecretStore = KeychainSecretStore(service: "capri.account")
    private let rest = FirebaseRest()
    private var session: FirebaseSession?
    /// El guardado automático pendiente (uno a la vez, como Account.changedIn).
    private var autosaveTask: Task<Void, Never>?
    private var backgroundObserver: NSObjectProtocol?

    private init() {
        uid = defaults.string(forKey: Keys.uid)
        email = defaults.string(forKey: Keys.email) ?? ""
        lastSaved = defaults.object(forKey: Keys.lastSaved) as? Date
        isPrivate = defaults.bool(forKey: Keys.privateOn)
        keptSecret = rememberedSecret() != nil
        backgroundObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.enteredBackground() }
        }
    }

    // MARK: - Entrar y salir

    /// Entra con correo y contraseña, o crea la cuenta. Tras entrar, mira qué hay en la nube y dice qué puede hacer.
    func enter(email typed: String, password: String, create: Bool) async {
        let address = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        await run(nil) {
            let fresh: FirebaseSession
            if create {
                fresh = try await self.rest.signUp(email: address, password: password)
            } else {
                fresh = try await self.rest.signIn(email: address, password: password)
            }
            self.adopt(fresh)
            try await self.firstLook()
        }
    }

    /// «Olvidé mi contraseña»: Firebase manda un enlace para poner una nueva.
    func sendPasswordReset(to typed: String) async {
        let address = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        await run(T("Te mandamos un correo para poner una contraseña nueva. Revisa también la carpeta de spam.")) {
            try await self.rest.sendPasswordReset(email: address)
        }
    }

    /// Cierra la sesión y olvida lo que este iPhone recuerda de la cuenta (el secreto también, como en Android).
    func signOut() {
        forgetAccount()
        notice = T("Cerraste tu sesión. Lo de este iPhone sigue aquí.")
    }

    /// Borra la copia de la nube (normal, privada y claves) y después la cuenta.
    func deleteAccount() async {
        await run(T("Tu cuenta y su copia en la nube se borraron. Lo de este iPhone sigue aquí.")) {
            do {
                try await self.call({ s in try await self.rest.deleteAccount(session: &s) })
            } catch {
                // Firebase pide haber entrado hace poco: la copia ya se borró, así que se sale y se vuelve a entrar.
                if (error as? FirebaseError) == .signInAgain { self.forgetAccount() }
                throw error
            }
            self.forgetAccount()
        }
    }

    /// Primera mirada tras entrar: sin copia, se guarda la de este iPhone; con copia privada, se pide el secreto;
    /// con copia normal, se dice que puede traerla o guardar la de aquí.
    private func firstLook() async throws {
        let record = try await call({ s in try await self.rest.getRecord(.backup, session: &s) })
        guard let record else {
            try await saveCopy(force: true, manual: true)
            notice = T("Cuenta lista. Guardé en la nube la copia de este iPhone.")
            return
        }
        if isStub(record.bytes) {
            setPrivate(true)
            notice = T("Tu cuenta tiene copia privada. Escribe tu secreto abajo para abrirla.")
            return
        }
        notice = T("Ya hay una copia en tu cuenta. «Traer mi copia» la pone en este iPhone; «Guardar ahora» guarda lo de aquí y une el chat con la nube.")
    }

    private func adopt(_ fresh: FirebaseSession) {
        session = fresh
        defaults.set(fresh.uid, forKey: Keys.uid)
        defaults.set(fresh.email, forKey: Keys.email)
        try? secrets.set(Secret.refresh, fresh.refreshToken)
        uid = fresh.uid
        email = fresh.email
    }

    private func forgetAccount() {
        session = nil
        autosaveTask?.cancel()
        autosaveTask = nil
        for key in [Keys.uid, Keys.email, Keys.lastSaved, Keys.localHash, Keys.cloudHash,
                    Keys.privateOn, Keys.stubPending, Keys.plainCheckDay] {
            defaults.removeObject(forKey: key)
        }
        try? secrets.delete(Secret.refresh)
        try? secrets.delete(Secret.remembered)
        uid = nil
        email = ""
        lastSaved = nil
        isPrivate = false
        keptSecret = false
        recoveryCode = nil
    }

    // MARK: - Guardar y traer

    /// «Guardar ahora»: guarda lo de este iPhone aunque no haya cambios.
    func saveNow() async {
        await run(T("Guardado en tu cuenta.")) {
            try await self.saveCopy(force: true, manual: true)
        }
    }

    /// «Traer mi copia»: pone en este iPhone lo que hay en la nube (la privada, con el secreto que este iPhone recuerda).
    func bringCopy() async {
        await run(nil) {
            guard let cloud = try await self.cloudCopy(secret: nil) else { throw Problem.noCopy }
            try self.restoreLocally(cloud)
            self.notice = T("Copia traída. Cierra y vuelve a abrir Capri para verlo todo.")
        }
    }

    /// Abre la copia privada con el secreto escrito (en un teléfono nuevo) y la pone en este iPhone. El secreto se recuerda.
    func openPrivate(with typed: String) async {
        let secret = VaultCrypto.canon(typed)
        await run(nil) {
            guard let cloud = try await self.cloudCopy(secret: secret) else { throw Problem.noCopy }
            try self.restoreLocally(cloud)
            self.rememberSecret(secret)
            self.notice = T("Copia privada abierta. Cierra y vuelve a abrir Capri para verlo todo.")
        }
    }

    /// Guarda lo de este iPhone en la nube (Account.upload). Une primero con la copia de la nube y solo sube si algo cambió.
    /// [manual] marca el guardado como pedido por la persona (lo distingue el servidor del guardado automático).
    private func saveCopy(force: Bool, manual: Bool) async throws {
        guard let uid else { throw Problem.signIn }
        let local = try localFingerprint()
        let restub = defaults.bool(forKey: Keys.stubPending)
        if !force && !restub && local == defaults.string(forKey: Keys.localHash) {
            touchSaved()
            return
        }
        let cloud = try await cloudCopy(secret: nil)
        let at = Self.nowMs()
        let (snap, gz) = try joinAndPack(cloud: cloud, at: at)
        let hash = try AccountSnapshot.fingerprint(snap)
        if !force && cloud != nil && !restub && hash == defaults.string(forKey: Keys.cloudHash) {
            touchSaved()
            return
        }
        let manualFlag = force || manual
        if isPrivate {
            let secret = try requireRemembered()
            let sealed = try PrivateCrypto.seal(secret: secret, uid: uid, plain: gz)
            try await call({ s in
                try await self.rest.patch(.privateCopy, fields: CloudFields.privateCopy(bytes: sealed, at: at, device: Self.device, manual: manualFlag), session: &s)
            })
            if restub {
                try await writeStub()
                defaults.set(false, forKey: Keys.stubPending)
            }
        } else {
            try await call({ s in
                try await self.rest.patch(.backup, fields: CloudFields.plain(bytes: gz, at: at, device: Self.device, manual: manualFlag), session: &s)
            })
        }
        defaults.set(hash, forKey: Keys.cloudHash)
        defaults.set(local, forKey: Keys.localHash)
        touchSaved()
    }

    /// Lo que hay en la nube como snapshot: la copia normal, o la privada abierta con [secret] (o con el que se recuerda).
    /// Nil si no hay copia. Una copia privada que no abre lanza un Problem, y nada se cambia.
    private func cloudCopy(secret given: String?) async throws -> [String: Any]? {
        let day = Self.dayKey()
        // Una cuenta privada mira el documento normal una vez al día (por si una versión vieja escribió encima).
        let checkPlain = !isPrivate || defaults.string(forKey: Keys.plainCheckDay) != day
        var plain: CloudRecord?
        if checkPlain {
            plain = try await call({ s in try await self.rest.getRecord(.backup, session: &s) })
            defaults.set(day, forKey: Keys.plainCheckDay)
        }
        let stubbed = plain.map { isStub($0.bytes) } ?? false
        if !isPrivate && !stubbed {
            return try plain.map { try AccountSnapshot.unpack($0.bytes) }
        }
        let locked = try await privateCopy(secret: given)
        if stubbed || locked != nil {
            setPrivate(true)
        }
        if let plain, !stubbed {
            // Una versión vieja escribió una copia en claro: se unen las dos; el próximo guardado la vuelve a cifrar.
            defaults.set(true, forKey: Keys.stubPending)
            let open = try AccountSnapshot.unpack(plain.bytes)
            guard let locked else { return open }
            return AccountSnapshot.join(open, with: locked)
        }
        return locked
    }

    /// La copia privada abierta con [given] (o con el secreto que se recuerda). Nil si la cuenta no tiene copia privada.
    private func privateCopy(secret given: String?) async throws -> [String: Any]? {
        guard let record = try await call({ s in try await self.rest.getRecord(.privateCopy, session: &s) }) else {
            return nil
        }
        guard let uid else { throw Problem.signIn }
        guard let secret = given ?? rememberedSecret() else { throw Problem.secretNeeded }
        do {
            let gz = try PrivateCrypto.open(secret: secret, uid: uid, bytes: record.bytes)
            return try AccountSnapshot.unpack(gz)
        } catch VaultCrypto.Failure.wrong {
            throw Problem.secretWrong
        } catch {
            throw Problem.secretNewer
        }
    }

    /// Este iPhone unido con la copia de la nube (chat y conversaciones por unión, lo demás: lo de aquí y lo que falte),
    /// empaquetado. Como joinAndPack de Android: lo que la nube tiene del chat llega también a este iPhone.
    private func joinAndPack(cloud: [String: Any]?, at: Int64) throws -> (snap: [String: Any], gz: Data) {
        let source = BridgeAccountSource()
        if let cloud {
            var only: [String: Any] = [:]
            if let chat = cloud["chatlog"] { only["chatlog"] = chat }
            if let convs = cloud["convs"] { only["convs"] = convs }
            try AccountSnapshot.restore(only, from: source, to: BridgeAccountSink())
        }
        var snap = AccountSnapshot.make(from: source, at: at, app: Self.appVersion)
        if let cloud {
            snap = AccountSnapshot.join(snap, with: cloud)
        }
        let gz = try AccountSnapshot.pack(&snap)
        return (snap, gz)
    }

    /// Pone una copia (snapshot) en este iPhone, y la hora de la última copia pasa a la de la nube si es más nueva.
    private func restoreLocally(_ cloud: [String: Any]) throws {
        try AccountSnapshot.restore(cloud, from: BridgeAccountSource(), to: BridgeAccountSink())
        if let ms = (cloud["at"] as? NSNumber)?.doubleValue {
            let cloudDate = Date(timeIntervalSince1970: ms / 1000)
            lastSaved = max(lastSaved ?? .distantPast, cloudDate)
            defaults.set(lastSaved, forKey: Keys.lastSaved)
        }
    }

    /// El resguardo que queda en data/backup cuando la cuenta es privada: una copia vacía, con «pv» = 1.
    private func writeStub() async throws {
        var stub = AccountSnapshot.stub(app: Self.appVersion)
        let gz = try AccountSnapshot.pack(&stub)
        try await call({ s in try await self.rest.patch(.backup, fields: CloudFields.stub(bytes: gz), session: &s) })
    }

    // MARK: - Guardado automático (como Account.changed)

    /// Algo de la cuenta cambió (ajustes, memoria o chat). Se guarda tras 15 min de silencio, como mucho cada 2 horas.
    /// Lo llaman BridgeStorage y los demás guardados a través de noteChange().
    func changed() {
        guard signedIn, autosaveTask == nil else { return }
        // Con copia privada y sin el secreto en este iPhone no hay nada que subir: no se gasta cuota en intentarlo.
        guard !(isPrivate && !keptSecret) else { return }
        scheduleAutosave(wait: AutosavePolicy.quietInterval)
    }

    private func scheduleAutosave(wait: TimeInterval) {
        let delay = AutosavePolicy.delay(wait: wait, now: Date(), lastSaved: lastSaved)
        autosaveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            guard !Task.isCancelled, let self else { return }
            await self.autosaveNow()
        }
    }

    private func autosaveNow() async {
        autosaveTask = nil
        guard signedIn else { return }
        do {
            try await saveCopy(force: false, manual: false)
        } catch FirebaseError.quota {
            // Cupo del día agotado: la copia se queda en el teléfono y se reintenta a los 90 min.
            scheduleAutosave(wait: AutosavePolicy.quotaRetry)
        } catch {
            // Sin red o sin secreto: el próximo cambio lo vuelve a intentar.
        }
    }

    /// Al pasar a segundo plano: si hay algo pendiente y ya pasaron 2 horas desde la última copia, se guarda ahora.
    private func enteredBackground() {
        guard signedIn, autosaveTask != nil else { return }
        guard AutosavePolicy.mayFlushOnBackground(now: Date(), lastSaved: lastSaved) else { return }
        autosaveTask?.cancel()
        autosaveTask = nil
        var task: UIBackgroundTaskIdentifier = .invalid
        task = UIApplication.shared.beginBackgroundTask(withName: "capri.account") {
            UIApplication.shared.endBackgroundTask(task)
        }
        Task { [weak self] in
            await self?.autosaveNow()
            UIApplication.shared.endBackgroundTask(task)
        }
    }

    // MARK: - Copia privada (como Account.privateEnable / privateDisable / privateChange)

    /// Activa la copia privada. Primero une y escribe la copia cifrada, luego la vuelve a leer y la abre comparando;
    /// solo entonces el documento normal pasa a ser el resguardo. Si algo falla antes, la copia normal queda como estaba.
    func enablePrivate(_ source: SecretSource) async {
        await run(T("Copia privada activada. Tu copia en la nube ya va cifrada.")) {
            let (secret, fresh) = try self.resolve(source)
            guard VaultCrypto.acceptable(secret) else { throw Problem.secretShort }
            guard let uid = self.uid else { throw Problem.signIn }
            // Una copia que ya es privada (de otro teléfono) se abre con este secreto; si no abre, aquí se para.
            let cloud = try await self.cloudCopy(secret: secret)
            let at = Self.nowMs()
            let (snap, gz) = try self.joinAndPack(cloud: cloud, at: at)
            let sealed = try PrivateCrypto.seal(secret: secret, uid: uid, plain: gz)
            try await self.call({ s in
                try await self.rest.patch(.privateCopy, fields: CloudFields.privateCopy(bytes: sealed, at: at, device: Self.device, manual: true), session: &s)
            })
            let back = try await self.call({ s in try await self.rest.getRecord(.privateCopy, session: &s) })
            guard let back, (try? PrivateCrypto.open(secret: secret, uid: uid, bytes: back.bytes)) == gz else {
                throw Problem.check
            }
            try await self.writeStub()
            self.rememberSecret(secret)
            self.setPrivate(true)
            self.defaults.set(false, forKey: Keys.stubPending)
            try self.recordSaved(snap)
            if fresh { self.recoveryCode = secret }
        }
    }

    /// Desactiva la copia privada: primero vuelve la copia normal (con lo privado unido), luego borra la privada.
    /// Con [lost] (se perdió el secreto) la copia vuelve a salir solo de los datos de este iPhone.
    func disablePrivate(lost: Bool) async {
        await run(T("Copia privada desactivada. Tu copia normal está otra vez en la nube.")) {
            var cloud: [String: Any]?
            if !lost {
                cloud = try await self.privateCopy(secret: nil)
            }
            let at = Self.nowMs()
            let (snap, gz) = try self.joinAndPack(cloud: cloud, at: at)
            try await self.call({ s in
                try await self.rest.patch(.backup, fields: CloudFields.plain(bytes: gz, at: at, device: Self.device, manual: true), session: &s)
            })
            try await self.call({ s in try await self.rest.deleteDocument(.privateCopy, session: &s) })
            self.setPrivate(false)
            self.defaults.set(false, forKey: Keys.stubPending)
            try self.recordSaved(snap)
        }
    }

    /// Cambia el secreto de la copia privada y de las claves guardadas (Vault.changeAll): lo que está en uso se vuelve a cifrar
    /// y se comprueba; después este iPhone recuerda el nuevo.
    func changeSecret(_ source: SecretSource) async {
        await run(T("Secreto cambiado. Guárdalo: sin él no se abren tus copias.")) {
            let old = try self.requireRemembered()
            let (new, fresh) = try self.resolve(source)
            guard VaultCrypto.acceptable(new) else { throw Problem.secretShort }
            if self.isPrivate {
                try await self.resealPrivate(old: old, new: new)
            }
            if let stored = try await self.call({ s in try await self.rest.getVaultBlob(session: &s) }) {
                let uid = try self.currentUid()
                let plain = try self.openVault(stored.blob, secret: old)
                let blob = try VaultCrypto.seal(secret: new, uid: uid, plain: plain)
                try await self.call({ s in
                    try await self.rest.patch(.vault, fields: CloudFields.vault(blob: blob, at: Self.nowMs(), device: Self.device), session: &s)
                })
            }
            self.rememberSecret(new)
            if fresh { self.recoveryCode = new }
        }
    }

    private func resealPrivate(old: String, new: String) async throws {
        let uid = try currentUid()
        guard let cloud = try await privateCopy(secret: old) else { throw Problem.check }
        let at = Self.nowMs()
        let (_, gz) = try joinAndPack(cloud: cloud, at: at)
        let sealed = try PrivateCrypto.seal(secret: new, uid: uid, plain: gz)
        try await call({ s in
            try await self.rest.patch(.privateCopy, fields: CloudFields.privateCopy(bytes: sealed, at: at, device: Self.device, manual: true), session: &s)
        })
        let back = try await call({ s in try await self.rest.getRecord(.privateCopy, session: &s) })
        guard let back, (try? PrivateCrypto.open(secret: new, uid: uid, bytes: back.bytes)) == gz else {
            throw Problem.check
        }
    }

    // MARK: - Claves de IA en la cuenta (cv1, como Vault.kt)

    /// Guarda las claves de IA y de voz de este iPhone en la cuenta, cifradas con el secreto. Solo cuando la persona lo pide.
    func saveKeys(_ source: SecretSource) async {
        await run(T("Claves guardadas en tu cuenta.")) {
            let (secret, fresh) = try self.resolve(source)
            guard VaultCrypto.acceptable(secret) else { throw Problem.secretShort }
            try self.checkSingleSecret(secret)
            let uid = try self.currentUid()
            let keys = self.collectKeys()
            guard !keys.isEmpty else { throw Problem.keysEmpty }
            let blob = try VaultCrypto.seal(secret: secret, uid: uid, plain: try Self.packKeys(keys))
            try await self.call({ s in
                try await self.rest.patch(.vault, fields: CloudFields.vault(blob: blob, at: Self.nowMs(), device: Self.device), session: &s)
            })
            self.rememberSecret(secret)
            if fresh { self.recoveryCode = secret }
        }
    }

    /// Trae las claves guardadas a este iPhone. Solo añade las que faltan; las que ya tiene se quedan.
    func bringKeys(_ source: SecretSource) async {
        await run(nil) {
            if case .newCode = source { throw Problem.keysWrong }
            let (secret, _) = try self.resolve(source)
            guard let stored = try await self.call({ s in try await self.rest.getVaultBlob(session: &s) }) else {
                throw Problem.noKeys
            }
            let plain = try self.openVault(stored.blob, secret: secret)
            guard let keys = Self.unpackKeys(plain) else { throw Problem.keysNewer }
            let added = try self.applyKeys(keys)
            self.rememberSecret(secret)
            self.notice = added == 0 ? T("Ya tenías esas claves en este iPhone.") : T("Claves traídas a este iPhone.")
        }
    }

    /// Borra las claves de la cuenta. Las de este iPhone siguen aquí.
    func dropKeys() async {
        await run(T("Las claves se borraron de tu cuenta. Las de este iPhone siguen aquí.")) {
            try await self.call({ s in try await self.rest.deleteDocument(.vault, session: &s) })
            if !self.isPrivate {
                self.forgetSecret()
            }
        }
    }

    /// Las claves de este iPhone en claro, solo para cifrarlas: «ai:<servicio>», «fish» y «eleven» (como Vault.collect).
    private func collectKeys() -> [String: String] {
        var out: [String: String] = [:]
        if let apiKeys = BridgeStorage.readConfig()["apiKeys"] as? [String: Any] {
            for (id, value) in apiKeys where Self.isAIId(id) {
                let plain = BridgeStorage.open((value as? String) ?? "")
                if !plain.isEmpty {
                    out["ai:\(id)"] = plain
                }
            }
        }
        // En iPhone la voz usa una sola clave (fishKey), de Fish Audio o de ElevenLabs según fishProvider.
        if let key = AppConfig.shared.sealedString("fishKey") {
            out[AppConfig.shared.string("fishProvider") == "eleven" ? "eleven" : "fish"] = key
        }
        return out
    }

    /// Pone en este iPhone las claves que no tiene (las que tiene se quedan). Devuelve cuántas añadió.
    private func applyKeys(_ keys: [String: String]) throws -> Int {
        var added = 0
        var apiKeys = (BridgeStorage.readConfig()["apiKeys"] as? [String: Any]) ?? [:]
        var changedAI = false
        for name in keys.keys.sorted() {
            guard let plain = keys[name], !plain.isEmpty, plain.count <= 4000 else { continue }
            if name.hasPrefix("ai:") {
                let id = String(name.dropFirst(3))
                guard Self.isAIId(id) else { continue }
                let have = (apiKeys[id] as? String) ?? ""
                if have.isEmpty || !BridgeStorage.canOpen(have) {
                    apiKeys[id] = try BridgeStorage.seal(plain)
                    changedAI = true
                    added += 1
                }
            } else if name == "fish" || name == "eleven" {
                if AppConfig.shared.sealedString("fishKey") == nil {
                    try AppConfig.shared.setSealed("fishKey", plain)
                    added += 1
                }
            }
        }
        if changedAI {
            AppConfig.shared.set("apiKeys", apiKeys)
        }
        return added
    }

    private func openVault(_ blob: String, secret: String) throws -> Data {
        let uid = try currentUid()
        do {
            return try VaultCrypto.open(secret: secret, uid: uid, blob: blob)
        } catch VaultCrypto.Failure.wrong {
            throw Problem.keysWrong
        } catch {
            throw Problem.keysNewer
        }
    }

    /// Con la copia privada puesta, todo usa el secreto que ya tiene este iPhone: no pueden quedar dos.
    private func checkSingleSecret(_ secret: String) throws {
        guard isPrivate else { return }
        guard let kept = rememberedSecret() else { throw Problem.secretNeeded }
        guard kept == secret else { throw Problem.oneSecret }
    }

    private static func packKeys(_ keys: [String: String]) throws -> Data {
        try JSONSerialization.data(withJSONObject: ["keys": keys, "at": nowMs()], options: [.sortedKeys])
    }

    /// Las claves de un bloque abierto. Nil si no es el formato de Capri (una versión más nueva).
    private static func unpackKeys(_ plain: Data) -> [String: String]? {
        guard let object = (try? JSONSerialization.jsonObject(with: plain)) as? [String: Any] else { return nil }
        guard let keys = object["keys"] as? [String: Any] else { return [:] }
        return keys.compactMapValues { $0 as? String }
    }

    private static func isAIId(_ id: String) -> Bool {
        id.range(of: "^[a-z0-9_-]{1,40}$", options: .regularExpression) != nil
    }

    // MARK: - Secretos (llavero)

    /// El secreto que dice la acción. Un código nuevo se hace aquí; «fresh» dice que hay que enseñarlo una vez.
    private func resolve(_ source: SecretSource) throws -> (secret: String, fresh: Bool) {
        switch source {
        case .typed(let text):
            return (VaultCrypto.canon(text), false)
        case .newCode:
            return (VaultCrypto.newCode(), true)
        case .remembered:
            return (try requireRemembered(), false)
        }
    }

    private func rememberedSecret() -> String? {
        guard let value = try? secrets.get(Secret.remembered), !value.isEmpty else { return nil }
        return value
    }

    private func requireRemembered() throws -> String {
        guard let secret = rememberedSecret() else { throw Problem.secretNeeded }
        return secret
    }

    private func rememberSecret(_ secret: String) {
        try? secrets.set(Secret.remembered, VaultCrypto.canon(secret))
        keptSecret = rememberedSecret() != nil
    }

    private func forgetSecret() {
        try? secrets.delete(Secret.remembered)
        keptSecret = false
    }

    // MARK: - Estado y ayudas

    private func currentUid() throws -> String {
        guard let uid else { throw Problem.signIn }
        return uid
    }

    /// La sesión para una llamada: la de memoria, o la que se arma con el token de renovación del llavero.
    private func currentSession() throws -> FirebaseSession {
        if let session { return session }
        guard let uid, let refresh = try? secrets.get(Secret.refresh), !refresh.isEmpty else {
            throw Problem.signIn
        }
        let armed = FirebaseSession(uid: uid, email: email, refreshToken: refresh, idToken: "", idUntil: .distantPast)
        session = armed
        return armed
    }

    /// Una llamada con la sesión: renueva el token si hace falta y guarda el token nuevo aunque la llamada falle.
    private func call<Output>(_ body: (inout FirebaseSession) async throws -> Output) async throws -> Output {
        var current = try currentSession()
        defer { keep(current) }
        return try await body(&current)
    }

    private func keep(_ current: FirebaseSession) {
        let rotated = session?.refreshToken != current.refreshToken
        session = current
        if rotated, !current.refreshToken.isEmpty {
            try? secrets.set(Secret.refresh, current.refreshToken)
        }
    }

    private func setPrivate(_ on: Bool) {
        isPrivate = on
        defaults.set(on, forKey: Keys.privateOn)
    }

    private func touchSaved() {
        lastSaved = Date()
        defaults.set(lastSaved, forKey: Keys.lastSaved)
    }

    /// Hora de la última copia y las huellas de lo que se subió (para no volver a subir lo mismo).
    private func recordSaved(_ snap: [String: Any]) throws {
        let cloudHash = try AccountSnapshot.fingerprint(snap)
        let local = try localFingerprint()
        defaults.set(cloudHash, forKey: Keys.cloudHash)
        defaults.set(local, forKey: Keys.localHash)
        touchSaved()
    }
    private func localFingerprint() throws -> String {
        try AccountSnapshot.fingerprint(AccountSnapshot.make(from: BridgeAccountSource(), at: Self.nowMs(), app: Self.appVersion))
    }

    private func isStub(_ bytes: Data) -> Bool {
        (try? AccountSnapshot.unpack(bytes)).map(AccountSnapshot.isStub) ?? false
    }

    /// Corre una acción de la cuenta: ocupada mientras dura, y lo que falla se dice en la pantalla.
    private func run(_ success: String?, _ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        notice = nil
        defer { busy = false }
        do {
            try await work()
            if let success {
                notice = success
            }
        } catch {
            notice = Self.message(for: error)
        }
    }

    static func message(for error: Error) -> String {
        if let problem = error as? Problem { return problem.text }
        if let firebase = error as? FirebaseError { return firebase.text }
        if (error as? AccountSnapshotError) == .tooBig { return Problem.tooBig.text }
        return T("Algo falló. Inténtalo de nuevo.")
    }

    private static var device: String { "iPhone" }

    private static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
    }

    private static func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    private static func dayKey(_ date: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd"
        return formatter.string(from: date)
    }
}

extension AccountService {
    /// Lo llaman BridgeStorage (ajustes, memoria, chat) desde cualquier hilo: avisa al guardado automático en el hilo principal.
    nonisolated static func noteChange() {
        Task { @MainActor in
            AccountService.shared.changed()
        }
    }
}

extension AccountService.Problem {
    /// El texto que ve la persona (en su idioma).
    var text: String {
        switch self {
        case .firebase(let error): return error.text
        case .signIn: return T("Entra en tu cuenta para hacer esto.")
        case .secretNeeded: return T("Escribe tu secreto para seguir. Sin él no se abre tu copia privada.")
        case .secretWrong: return T("Ese secreto no abre tu copia privada.")
        case .secretNewer: return T("Tu copia privada es de una versión más nueva de Capri. Actualiza la app para abrirla.")
        case .secretShort: return T("La contraseña debe tener al menos 10 caracteres.")
        case .oneSecret: return T("Usa el mismo secreto que tu copia privada.")
        case .check: return T("No pude comprobar la copia privada, así que no cambié nada. Intenta de nuevo.")
        case .tooBig: return T("Tu memoria es demasiado grande para la nube.")
        case .noCopy: return T("Tu cuenta aún no tiene copia.")
        case .noKeys: return T("No hay claves guardadas en tu cuenta.")
        case .keysWrong: return T("Ese código o contraseña no abre tus claves guardadas.")
        case .keysNewer: return T("Esas claves las guardó una versión más nueva de Capri: actualiza la app.")
        case .keysEmpty: return T("Este iPhone no tiene claves que guardar.")
        }
    }
}

extension FirebaseError {
    /// Lo que cada error de la nube quiere decir, en español (y en los demás idiomas).
    var text: String {
        switch self {
        case .quota: return T("El servidor de cuentas llegó a su límite de hoy. Tu copia está a salvo en el teléfono; Capri lo reintentará más tarde.")
        case .notFound: return T("Tu cuenta aún no tiene copia.")
        case .emailExists: return T("Ese correo ya tiene cuenta: mejor entra.")
        case .weakPassword: return T("La contraseña necesita al menos 6 caracteres.")
        case .invalidEmail: return T("Ese correo no se ve bien.")
        case .tooManyAttempts: return T("Demasiados intentos. Espera unos minutos.")
        case .wrongCredentials: return T("Correo o contraseña incorrectos.")
        case .signInAgain: return T("Tu sesión terminó: vuelve a entrar.")
        case .network: return T("Sin conexión. Inténtalo en un momento.")
        case .other: return T("Algo falló. Inténtalo de nuevo.")
        }
    }
}
