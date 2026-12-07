import CapriCore
import SwiftUI

struct ChatView: View {
    @EnvironmentObject private var model: AppModel
    @StateObject private var vm = ChatViewModel()

    var body: some View {
        VStack(spacing: 0) {
            transcript
            Divider()
            if vm.isListening, !vm.partialSpeech.isEmpty {
                Text(vm.partialSpeech)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal)
                    .padding(.top, 6)
            }
            inputBar
        }
        .navigationTitle("Chat")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Borrar", role: .destructive) {
                    vm.clearHistory()
                }
                .disabled(vm.messages.isEmpty || vm.isStreaming)
            }
        }
        .onAppear {
            let app = model
            vm.attach(history: app.history, secrets: app.secrets, settings: { app.settings })
        }
        .onDisappear {
            vm.stopListening()
        }
    }

    private var transcript: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 10) {
                    if vm.messages.isEmpty {
                        Text("Pregúntale algo a Capri.")
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 40)
                    }
                    ForEach(vm.messages.indices, id: \.self) { index in
                        MessageBubble(message: vm.messages[index])
                    }
                    if let error = vm.errorText {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(.red)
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

    private var inputBar: some View {
        HStack(alignment: .bottom, spacing: 8) {
            if model.settings.micConsent {
                Button {
                    vm.toggleDictation(language: model.settings.language)
                } label: {
                    Image(systemName: vm.isListening ? "mic.fill" : "mic")
                        .font(.title3)
                        .foregroundStyle(vm.isListening ? Color.red : Color.accentColor)
                }
                .accessibilityLabel(vm.isListening ? "Detener dictado" : "Dictar")
            }

            TextField("Escribe a Capri", text: $vm.draft, axis: .vertical)
                .lineLimit(1...4)
                .textFieldStyle(.roundedBorder)

            if vm.isStreaming {
                Button {
                    vm.cancelStreaming()
                } label: {
                    Image(systemName: "stop.circle.fill")
                        .font(.title2)
                }
                .accessibilityLabel("Cancelar respuesta")
            } else {
                Button {
                    vm.send()
                } label: {
                    Image(systemName: "arrow.up.circle.fill")
                        .font(.title2)
                }
                .disabled(vm.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityLabel("Enviar")
            }
        }
        .padding()
    }
}

private struct MessageBubble: View {
    let message: ChatMessage

    private var isUser: Bool {
        message.role == "user"
    }

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 40) }
            Text(message.content.isEmpty ? "…" : message.content)
                .textSelection(.enabled)
                .padding(12)
                .background(
                    isUser ? Color.accentColor.opacity(0.2) : Color(.secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 14))
            if !isUser { Spacer(minLength: 40) }
        }
    }
}
