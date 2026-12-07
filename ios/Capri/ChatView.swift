import CapriCore
import SwiftUI

struct ChatView: View {
    @EnvironmentObject private var model: AppModel
    @StateObject private var vm = ChatViewModel()

    var body: some View {
        VStack(spacing: 0) {
            header
            transcript
            rule
            if vm.isListening, !vm.partialSpeech.isEmpty {
                Text(vm.partialSpeech)
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.cyan)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal)
                    .padding(.top, 6)
            }
            inputBar
        }
        .background(Hud.ink.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            let app = model
            vm.attach(history: app.history, secrets: app.secrets, settings: { app.settings })
        }
        .onDisappear {
            vm.stopListening()
        }
    }

    // MARK: - Cabecera

    private var header: some View {
        HStack(alignment: .center) {
            Text("/// CAPRI · CHAT")
                .font(HudFont.mono(12))
                .tracking(1.2)
                .foregroundStyle(Hud.cyan)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Spacer()
            Button("Borrar") {
                vm.clearHistory()
            }
            .buttonStyle(HudButtonStyle(.line))
            .disabled(vm.messages.isEmpty || vm.isStreaming)
        }
        .padding(.horizontal)
        .padding(.top, 8)
        .padding(.bottom, 10)
    }

    private var rule: some View {
        Rectangle()
            .fill(Hud.line)
            .frame(height: 1)
    }

    // MARK: - Transcripción

    private var transcript: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    if vm.messages.isEmpty {
                        Text("Pregúntale algo a Capri.")
                            .font(HudFont.mono(13))
                            .foregroundStyle(Hud.paper3)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 40)
                    }
                    ForEach(vm.messages.indices, id: \.self) { index in
                        MessageBubble(message: vm.messages[index])
                    }
                    if let error = vm.errorText {
                        Text(error)
                            .font(HudFont.mono(12))
                            .foregroundStyle(Hud.red)
                    }
                    Color.clear
                        .frame(height: 1)
                        .id("bottom")
                }
                .padding()
            }
            .onChange(of: vm.messages.count) { _, _ in
                proxy.scrollTo("bottom", anchor: .bottom)
            }
            .onChange(of: vm.messages.last?.content) { _, _ in
                proxy.scrollTo("bottom", anchor: .bottom)
            }
        }
    }

    // MARK: - Barra de entrada

    private var canSend: Bool {
        !vm.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var inputBar: some View {
        HStack(alignment: .bottom, spacing: 10) {
            if model.settings.micConsent {
                Button {
                    vm.toggleDictation(language: model.settings.language)
                } label: {
                    Image(systemName: vm.isListening ? "mic.fill" : "mic")
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(vm.isListening ? Hud.red : Hud.yellow)
                        .frame(width: 36, height: 36)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(vm.isListening ? "Detener dictado" : "Dictar")
            }

            VStack(spacing: 0) {
                TextField("Escribe a Capri", text: $vm.draft, axis: .vertical)
                    .font(HudFont.body(17))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .lineLimit(1...4)
                    .padding(.vertical, 6)
                Rectangle()
                    .fill(Hud.yellow)
                    .frame(height: 2)
            }

            if vm.isStreaming {
                Button {
                    vm.cancelStreaming()
                } label: {
                    Text("CANCELAR")
                }
                .buttonStyle(HudButtonStyle(.line))
                .accessibilityLabel("Cancelar respuesta")
            } else {
                Button {
                    vm.send()
                } label: {
                    Text("ENVIAR")
                }
                .buttonStyle(HudButtonStyle(.main))
                .disabled(!canSend)
                .opacity(canSend ? 1 : 0.4)
                .accessibilityLabel("Enviar")
            }
        }
        .padding()
    }
}

// MARK: - Mensajes

private struct MessageBubble: View {
    let message: ChatMessage

    private var isUser: Bool {
        message.role == "user"
    }

    private var shown: String {
        message.content.isEmpty ? "…" : message.content
    }

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 40) }
            Text(shown)
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
                .textSelection(.enabled)
                .padding(12)
                .hudPlate(
                    frame: isUser ? Hud.yellow : Hud.cyan,
                    fill: Hud.ink2,
                    echo: isUser ? Hud.cyan : Hud.red)
                .accessibilityLabel(isUser ? "Tú: \(shown)" : "Capri: \(shown)")
            if !isUser { Spacer(minLength: 40) }
        }
    }
}
