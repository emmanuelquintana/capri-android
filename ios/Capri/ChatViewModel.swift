import CapriCore
import Foundation

/// Estado del chat: streaming desde el proveedor, cancelación, historial y dictado.
@MainActor
final class ChatViewModel: ObservableObject {
    @Published private(set) var messages: [ChatMessage] = []
    @Published var draft = ""
    @Published private(set) var isStreaming = false
    @Published var errorText: String?
    @Published private(set) var isListening = false
    @Published private(set) var partialSpeech = ""
    /// Aviso local de una línea (p. ej. el canal beta activado). No se guarda en el historial.
    @Published var notice: String?

    private var history: ChatHistory?
    private var streamTask: Task<Void, Never>?
    private var noticeTask: Task<Void, Never>?
    private var listenTask: Task<Void, Never>?
    private var recognizer: AppleSpeechRecognizer?
    /// Sube en cada «borrar»: las respuestas de turnos anteriores se descartan.
    private var generation = 0

    /// Se llama una vez al aparecer la vista; enlaza el historial. La IA sale de la configuración unificada (UnifiedAI).
    func attach(history: ChatHistory) {
        guard self.history == nil else { return }
        self.history = history
        messages = history.messages
    }

    func send() {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !isStreaming, let history else { return }

        // El código de beta: se comprueba en silencio; ni va a la IA ni al historial.
        if Beta.looksLikeCode(text) {
            draft = ""
            Task { [weak self] in
                let why = await Beta.unlock(text)
                guard let self else { return }
                if why == nil {
                    await UpdateChecker.shared.refreshBeta()
                    self.showNotice("Canal beta activado. Míralo en Actualizaciones.")
                } else {
                    self.showNotice(why ?? "Código no válido")
                }
            }
            return
        }

        notice = nil
        let user = ChatMessage(role: "user", content: text)
        draft = ""
        errorText = nil
        messages.append(user)
        try? history.append(user)

        let request = messages
        messages.append(ChatMessage(role: "assistant", content: ""))
        let index = messages.count - 1
        let turn = generation
        let provider = OpenAICompatibleProvider(config: UnifiedAI.chatProvider(), secrets: UnifiedAI.secrets, session: .shared)

        isStreaming = true
        streamTask = Task { [weak self] in
            var reply = ""
            do {
                for try await piece in provider.stream(request) {
                    reply += piece
                    self?.updateAssistant(reply, index: index, turn: turn)
                }
            } catch {
                if !Task.isCancelled {
                    self?.errorText = error.localizedDescription
                }
            }
            self?.finishTurn(reply: reply, index: index, turn: turn)
        }
    }

    /// Cancela la respuesta en curso; lo recibido hasta ahora se conserva.
    func cancelStreaming() {
        streamTask?.cancel()
    }

    /// Muestra un aviso local unos segundos.
    private func showNotice(_ text: String) {
        notice = text
        noticeTask?.cancel()
        noticeTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            guard !Task.isCancelled else { return }
            self?.notice = nil
        }
    }

    func clearHistory() {
        streamTask?.cancel()
        streamTask = nil
        generation += 1
        isStreaming = false
        messages = []
        errorText = nil
        try? history?.clear()
    }

    // MARK: - Dictado

    func toggleDictation(language: String) {
        if isListening {
            stopListening()
            return
        }
        listenTask?.cancel()
        let speech = AppleSpeechRecognizer()
        recognizer = speech
        let locale = VoiceService.voiceLanguage(for: language) ?? "es-MX"
        isListening = true
        partialSpeech = ""
        errorText = nil

        listenTask = Task { [weak self] in
            for await event in speech.events {
                guard let self else { break }
                self.handle(event)
            }
        }
        Task { [weak self] in
            do {
                try await speech.start(language: locale)
            } catch {
                self?.errorText = error.localizedDescription
                self?.isListening = false
            }
        }
    }

    func stopListening() {
        recognizer?.stop()
        isListening = false
        partialSpeech = ""
    }

    private func handle(_ event: SpeechEvent) {
        switch event {
        case .partial(let text):
            partialSpeech = text
        case .final(let text):
            draft = text
            partialSpeech = ""
        case .endOfSpeech:
            isListening = false
        case .error(let message):
            errorText = message
            isListening = false
        }
    }

    // MARK: - Turnos

    private func updateAssistant(_ text: String, index: Int, turn: Int) {
        guard turn == generation, index < messages.count else { return }
        messages[index] = ChatMessage(role: "assistant", content: text)
    }

    private func finishTurn(reply: String, index: Int, turn: Int) {
        guard turn == generation else { return }
        isStreaming = false
        streamTask = nil
        guard index < messages.count else { return }
        if reply.isEmpty {
            // Sin texto (error o cancelación inmediata): quitar el globo vacío.
            messages.remove(at: index)
        } else {
            let answer = ChatMessage(role: "assistant", content: reply)
            messages[index] = answer
            try? history?.append(answer)
        }
    }
}
