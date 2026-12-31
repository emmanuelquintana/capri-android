import CapriCore
import SwiftUI

/// La barra roja de la grabación en el chat (1.18): «● Grabando · 12:34 · Pausar · Parar». No tiene botón de cerrar: mientras
/// graba se ve, y se para con Parar. Es el mismo aviso que la barra de la página y la notificación de Android.
/// Va sobre la pastilla de la llamada (ChatView), con el mismo aspecto.
struct MeetingBar: View {
    @ObservedObject private var meeting = MeetingRecorder.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 10) {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    Text(verbatim: "● \(meeting.paused ? T("En pausa") : T("Grabando")) · \(MeetingRecorder.clock(meeting.recordedSeconds(now: context.date)))")
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper)
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                Button {
                    meeting.togglePause()
                } label: {
                    Text(verbatim: meeting.paused ? T("Seguir") : T("Pausar"))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.paper)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .hudPlate(frame: Hud.paper, fill: Hud.red, echo: nil, cut: 6, stroke: 1)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(meeting.paused ? T("Seguir") : T("Pausar"))
                Button {
                    meeting.requestStop()
                } label: {
                    Text(verbatim: T("Parar"))
                        .font(HudFont.mono(12))
                        .foregroundStyle(Hud.red)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .hudPlate(frame: Hud.paper, fill: Hud.paper, echo: nil, cut: 6, stroke: 0)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(T("Parar"))
            }
            if let note = meeting.pauseNote {
                Text(verbatim: note)
                    .font(HudFont.mono(11))
                    .foregroundStyle(Hud.paper)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Hud.red)
        .accessibilityElement(children: .contain)
    }
}
