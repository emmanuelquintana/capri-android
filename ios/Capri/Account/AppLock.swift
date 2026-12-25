import CapriCore
import Foundation
import LocalAuthentication
import SwiftUI

/// (1.18) El bloqueo de Capri con Face ID, Touch ID o el código del iPhone (AppLock.kt de Android). La decisión (si está
/// bloqueada, cuánto puede estar fuera) es AppLockState de CapriCore; aquí van el aviso del sistema y la elección guardada.
/// Solo en memoria queda lo abierto: al abrir la app empieza bloqueada. Sin código ni biometría en el iPhone, el bloqueo
/// no se puede pedir: se apaga solo y se avisa.
///
/// Lo usan LockView.swift (la pantalla que tapa la app), la tarjeta «Bloqueo» de AccountSettingsView y, para el puente
/// web, `AppLock.shared.isLocked` (ver el informe: qué métodos contestan «locked»).
final class AppLock: ObservableObject {
    static let shared = AppLock()

    private static let enabledKey = "capri.lock.enabled"
    private static let graceKey = "capri.lock.grace"

    /// Se lee desde el puente (otro hilo) y se cambia desde la pantalla: por eso va con un candado.
    private let guardLock = NSLock()
    private var state: AppLockState
    /// Solo se toca en el hilo principal.
    private var authenticating = false
    /// El contexto del aviso que está en curso (se guarda mientras dura).
    private var pending: LAContext?
    /// Un aviso de la tarjeta «Bloqueo», por ejemplo «Primero pon un código en tu iPhone».
    @Published var notice: String?

    init() {
        let defaults = UserDefaults.standard
        state = AppLockState(enabled: defaults.bool(forKey: Self.enabledKey), graceIndex: defaults.integer(forKey: Self.graceKey))
    }

    // MARK: - Lectura (cualquier hilo)

    var enabled: Bool { read { $0.enabled } }

    var graceIndex: Int { read { $0.graceIndex } }

    /// Verdadero mientras Capri está bloqueada.
    var isLocked: Bool { read { $0.isLocked(now: Date()) } }

    /// La pantalla de bloqueo tapa la app con el bloqueo puesto: siempre que no está activa (selector de apps)
    /// y mientras está bloqueada.
    func covers(_ phase: ScenePhase) -> Bool {
        enabled && (phase != .active || isLocked)
    }

    // MARK: - Cambios

    /// La app cambia de fase (la llama AppLockGate): al volver se decide si pide el código; al salir empieza la gracia.
    func phaseChanged(_ phase: ScenePhase) {
        switch phase {
        case .active:
            foregrounded()
        case .background:
            update { $0.leave(now: Date()) }
        default:
            break
        }
    }

    /// Pide el código ahora (el botón «Desbloquear» y al volver a la app bloqueada).
    func askDevice() {
        guard isLocked else { return }
        authenticate(reason: T("Desbloquear Capri")) { [weak self] success in
            if success {
                self?.update { $0.unlock() }
            }
        }
    }

    /// Pone o quita el bloqueo. Antes pide el aviso del sistema (como el «confirm» de Android).
    func request(enabled on: Bool) {
        guard on != enabled else { return }
        guard canUseDeviceLock() else {
            notice = T("Primero pon un código en tu iPhone (Ajustes › Face ID y código, o Touch ID y código).")
            return
        }
        authenticate(reason: on ? T("Activar el bloqueo de Capri") : T("Quitar el bloqueo de Capri")) { [weak self] success in
            guard let self, success else { return }
            UserDefaults.standard.set(on, forKey: Self.enabledKey)
            self.update { $0.setEnabled(on) }
            self.notice = on ? T("Bloqueo activado.") : nil
        }
    }

    /// Elige cuánto puede estar fuera antes de pedir el código (índice de AppLockState.graceMinutes).
    func setGrace(_ index: Int) {
        update { $0.setGrace(index) }
        UserDefaults.standard.set(graceIndex, forKey: Self.graceKey)
    }

    // MARK: - Privado

    /// La app pasa a primer plano: si el bloqueo está puesto y el iPhone ya no tiene código, se apaga; si la app no está
    /// abierta, se pide el código.
    private func foregrounded() {
        guard enabled else { return }
        guard canUseDeviceLock() else {
            turnOffWithoutDeviceLock()
            return
        }
        update { $0.foreground(now: Date()) }
        askDevice()
    }

    private func turnOffWithoutDeviceLock() {
        UserDefaults.standard.set(false, forKey: Self.enabledKey)
        update { $0.setEnabled(false) }
        notice = T("Tu iPhone ya no tiene código ni Face ID, así que el bloqueo de Capri se apagó.")
    }

    private func canUseDeviceLock() -> Bool {
        LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }

    /// El aviso del sistema (Face ID, Touch ID o el código del iPhone). [done] corre en el hilo principal.
    private func authenticate(reason: String, done: @escaping (Bool) -> Void) {
        guard !authenticating else { return }
        guard canUseDeviceLock() else {
            turnOffWithoutDeviceLock()
            done(false)
            return
        }
        authenticating = true
        let context = LAContext()
        pending = context
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
            DispatchQueue.main.async {
                self.authenticating = false
                self.pending = nil
                done(success)
            }
        }
    }

    private func read<Value>(_ body: (AppLockState) -> Value) -> Value {
        guardLock.lock()
        defer { guardLock.unlock() }
        return body(state)
    }

    private func update(_ change: (inout AppLockState) -> Void) {
        guardLock.lock()
        change(&state)
        guardLock.unlock()
        // objectWillChange sale en el hilo principal (SwiftUI); update puede llamarse desde cualquier hilo.
        if Thread.isMainThread {
            objectWillChange.send()
        } else {
            DispatchQueue.main.async { self.objectWillChange.send() }
        }
    }
}
