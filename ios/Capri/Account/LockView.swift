import SwiftUI

/// (1.18) La pantalla de bloqueo (UnlockActivity.kt de Android): tapa la app mientras está bloqueada. Sin bloqueo pendiente,
/// se ve solo la placa negra (así el selector de apps tampoco enseña nada de Capri).
struct LockView: View {
    @ObservedObject private var lock = AppLock.shared

    var body: some View {
        ZStack {
            Hud.ink.ignoresSafeArea()
            if lock.isLocked {
                VStack(spacing: 18) {
                    Text(T("Capri está bloqueada").uppercased())
                        .font(HudFont.head(22))
                        .foregroundStyle(Hud.yellow)
                        .multilineTextAlignment(.center)
                    SettingsBody(text: T("Desbloquea con tu huella, tu cara o el código del iPhone."), color: Hud.paper2, size: 14)
                        .multilineTextAlignment(.center)
                    Button {
                        lock.askDevice()
                    } label: {
                        Text(T("Desbloquear"))
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.main))
                }
                .padding(32)
            }
        }
    }
}

/// Pone la pantalla de bloqueo sobre la app (ver LockView) y avisa al bloqueo de cada cambio de fase.
/// RootView lo añade con `.appLockGate()` al final de su cuerpo.
struct AppLockGate: ViewModifier {
    @Environment(\.scenePhase) private var phase
    @ObservedObject private var lock = AppLock.shared

    func body(content: Content) -> some View {
        content
            .overlay {
                if lock.covers(phase) {
                    LockView()
                }
            }
            .onAppear {
                lock.phaseChanged(phase)
            }
            .onChange(of: phase) { _, now in
                lock.phaseChanged(now)
            }
    }
}

extension View {
    /// El bloqueo de Capri: tapa la app cuando está bloqueada o fuera de primer plano (ver AppLockGate).
    func appLockGate() -> some View {
        modifier(AppLockGate())
    }
}
