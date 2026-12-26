import CapriCore
import Foundation
import PhotosUI
import SwiftUI
import UIKit

/// Estado del chat de la pestaña Chat. Como AppChat.kt de Android, la respuesta la da el cerebro web (la página
/// de la renderer, "app:chat"); aquí solo se muestra. El historial es chatlog.json: lo escribe la página, no la app.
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
    /// (1.17) «Deshacer» bajo la última respuesta: el texto del botón y el id del cambio. Solo la última lo tiene.
    @Published var undo: (label: String, id: String)?

    /// Lo que se muestra si no llega respuesta en este tiempo.
    private static let timeoutSeconds: UInt64 = 90
    private static let connectionLostLine = "Se me enredó la conexión. Prueba otra vez."
    /// Cuántos pares pregunta/respuesta del registro se muestran.
    private static let maxPairs = 60

    private var noticeTask: Task<Void, Never>?
    private var listenTask: Task<Void, Never>?
    private var recognizer: AppleSpeechRecognizer?
    /// La petición en curso: el id que va con "app:chat", y la posición de su globo de respuesta.
    /// Mientras haya una, el historial no se recarga (las posiciones deben seguir valiendo).
    private var pendingId: String?
    private var placeholderIndex: Int?
    private var timeoutTask: Task<Void, Never>?
    /// (1.17) El id de la última respuesta buena: a esa, y solo a esa, se le puede poner «Deshacer».
    private var answeredId: String?

    /// Se llama al aparecer la vista (cada vez): enlaza los oyentes de AppChatCenter y, si no hay una petición en
    /// curso, carga los mensajes desde chatlog.json.
    func attach() {
        let center = AppChatCenter.shared
        center.onPartial = { [weak self] id, text in
            self?.receivePartial(id: id, text: text)
        }
        center.onReply = { [weak self] id, text, ok in
            self?.receiveReply(id: id, text: text, ok: ok)
        }
        center.onReplyUndo = { [weak self] id, label, undoId in
            self?.receiveUndoOffer(id: id, label: label, undoId: undoId)
        }
        center.onUndone = { [weak self] id, text, _ in
            self?.receiveUndone(id: id, text: text)
        }
        // (debug de capturas) Con «-capriShots» solo se muestra la conversación de ejemplo, en memoria.
        if Self.shotSeed {
            if messages.isEmpty { seedForShots() }
        } else if pendingId == nil {
            messages = Self.messagesFromLog()
        }
    }

    /// (debug de capturas) Solo con el argumento «-capriShots» (UI test ShotsTests y el CI ios-shots).
    static var shotSeed: Bool { CommandLine.arguments.contains("-capriShots") }

    /// (debug de capturas) Una conversación de ejemplo solo en memoria: no lee ni escribe chatlog.json ni pide nada a la página.
    /// Termina con el globo de espera de una respuesta que no llega nunca (no hay plazo ni petición).
    private func seedForShots() {
        messages = [
            ChatMessage(role: "user", content: "Gasté 120 en comida"),
            ChatMessage(role: "assistant", content: "Listo, anoté 120 en comida."),
            ChatMessage(role: "user", content: "¿Cuánto llevo en comida este mes?"),
            ChatMessage(role: "assistant", content: ""),
        ]
        undo = (label: "Deshacer", id: "shot")
        pendingId = "shot"
        placeholderIndex = messages.count - 1
        isStreaming = true
    }

    /// Lo que oyó el oído neuronal («Capri, …»): se manda como si lo hubieras escrito. Vacío = solo dijo su nombre.
    func heard(_ text: String) {
        // (1.18, modo llamada) «cuelga» y «llámame» se atienden aquí, antes que la IA (como listen.js en Android).
        if CallModeController.shared.heard(text) { return }
        guard !isStreaming, !isListening else { return }
        let said = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !said.isEmpty else { return }
        draft = said
        send()
    }

    func send() {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !isStreaming else { return }

        // Un mensaje largo va como texto, igual que en Android (appchat.js): partes «Parte 1/3:», el tope INPUT_MAX
        // y el historial acotado los decide la página (longtext.js). No se convierte en documento.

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
        // Una respuesta anterior que se canceló y aún no llegó: su globo vacío se quita (si llega, el historial la trae).
        dropStalePlaceholder()
        undo = nil
        draft = ""
        errorText = nil
        // Lo primero que escribes le pone nombre a una conversación sin nombre (como ChatTab.send en Android).
        Conversations.shared.autoName(Conversations.shared.activeId, text: text)
        messages.append(ChatMessage(role: "user", content: text))
        messages.append(ChatMessage(role: "assistant", content: ""))
        let id = UUID().uuidString
        pendingId = id
        placeholderIndex = messages.count - 1
        isStreaming = true
        armTimeout(id)
        AppChatCenter.shared.ask(id: id, text: text)
    }

    // MARK: - Conversaciones (Conversations.kt)

    /// Abre otra conversación: su historial aquí y su contexto para la IA allí. No mientras ella contesta
    /// (la respuesta caería en la equivocada), como openConversation() en Android.
    @discardableResult
    func openConversation(_ id: String) -> Bool {
        guard !isStreaming else {
            showNotice("Espera su respuesta primero.")
            return false
        }
        Conversations.shared.setActive(id)
        reloadConversation()
        return true
    }

    /// Una conversación nueva y vacía, abierta. Devuelve false si ella aún contesta.
    @discardableResult
    func newConversation() -> Bool {
        guard !isStreaming else {
            showNotice("Espera su respuesta primero.")
            return false
        }
        Conversations.shared.create()
        reloadConversation()
        return true
    }

    /// Borra una conversación (con su historial y su contexto). Si era la abierta, se muestra la que queda.
    func deleteConversation(_ id: String) {
        guard !isStreaming else {
            showNotice("Espera su respuesta primero.")
            return
        }
        Conversations.shared.delete(id)
        reloadConversation()
    }

    /// Vuelve a leer el historial de la conversación abierta (no mientras hay una petición en curso).
    func reloadConversation() {
        guard pendingId == nil else { return }
        messages = Self.messagesFromLog()
        errorText = nil
        // (1.17) «Deshacer» es de la conversación en la que se guardó el cambio: al cambiar, se quita.
        undo = nil
        answeredId = nil
    }

    /// Solo para el botón de parar: quita el indicador de escritura. Si la respuesta llega después, aún se muestra.
    func cancelStreaming() {
        isStreaming = false
    }

    /// Muestra un aviso local unos segundos.
    func showNotice(_ text: String) {
        notice = text
        noticeTask?.cancel()
        noticeTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            guard !Task.isCancelled else { return }
            self?.notice = nil
        }
    }

    /// Borra la conversación en pantalla y chatlog.json (BridgeStorage.clearChat).
    func clearHistory() {
        cancelTimeout()
        pendingId = nil
        placeholderIndex = nil
        isStreaming = false
        messages = []
        errorText = nil
        undo = nil
        answeredId = nil
        try? BridgeStorage.clearChat()
    }

    // MARK: - Archivos y fotos (📷 y 📎)

    /// Una foto de Fotos (📷): se lee y se da como una foto de la cámara.
    func givePhoto(_ item: PhotosPickerItem) async {
        guard !isStreaming else { return }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let photo = UIImage(data: data) else {
            showNotice("No pude leer esa foto.")
            return
        }
        giveResult(Attachments.image(photo))
    }

    /// Un archivo del 📎 (una copia en la app).
    func giveFile(_ url: URL) async {
        guard !isStreaming else { return }
        giveResult(await Attachments.file(at: url))
    }

    func giveResult(_ result: AttachmentResult) {
        switch result {
        case .item(let item):
            give(item)
        case .ignored:
            break
        case .failed:
            showNotice("No pude leer ese archivo.")
        }
    }

    /// Como ChatTab.attached() y send() de Android: tu globo (la etiqueta, y lo que tenías escrito), su globo vacío
    /// que se irá llenando, y el archivo en SharePending. Luego se avisa a la página (share:in): toma el archivo con
    /// share:take y responde con este id (appchat:reply), que aquí llega a receiveReply como cualquier respuesta.
    private func give(_ item: SharedItem) {
        guard !isStreaming else { return }
        notice = nil
        dropStalePlaceholder()
        undo = nil
        let note = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        draft = ""
        errorText = nil
        messages.append(ChatMessage(role: "user", content: note.isEmpty ? item.label : "\(item.label)\n\(note)"))
        messages.append(ChatMessage(role: "assistant", content: ""))
        let id = UUID().uuidString
        pendingId = id
        placeholderIndex = messages.count - 1
        isStreaming = true
        armTimeout(id)
        SharePending.shared.put(item.payload(text: note, app: id))
        CapriBridge.shared.emit("share:in", [:])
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

    /// Lo que pide Siri, un atajo o el botón de acción (SiriInbox). «Escúchame» abre el dictado; «pregúntale» espera a
    /// que la página esté lista y manda el texto como si lo hubieras escrito.
    func handleSiri(_ request: SiriRequest, language: String) async {
        switch request {
        case .listen:
            if !isListening {
                toggleDictation(language: language)
            }
        case .ask(let text):
            await SiriInbox.waitForBrain()
            if isStreaming {
                showNotice("Espera su respuesta primero.")
                return
            }
            if isListening {
                stopListening()
            }
            draft = text
            send()
        }
    }

    // MARK: - Respuestas de la página

    /// Lo que va escribiendo ella: el globo de la petición se actualiza y el plazo vuelve a contar.
    private func receivePartial(id: String, text: String) {
        guard id == pendingId, let index = placeholderIndex, index < messages.count else { return }
        messages[index] = ChatMessage(role: "assistant", content: text)
        armTimeout(id)
    }

    /// Su respuesta final. Con ok false, el texto ya es una línea amable (localizada por la página) y se muestra tal cual.
    /// Con ok true, el historial ya tiene el par: se recarga; si aún no está, se queda lo que hay en memoria.
    private func receiveReply(id: String, text: String, ok: Bool) {
        guard id == pendingId, let index = placeholderIndex, index < messages.count else { return }
        cancelTimeout()
        pendingId = nil
        placeholderIndex = nil
        isStreaming = false
        // (1.17) Solo la última respuesta tiene «Deshacer»: una respuesta nueva sin él lo quita.
        undo = nil
        answeredId = nil
        let shown = text.isEmpty ? "…" : text
        messages[index] = ChatMessage(role: "assistant", content: shown)
        guard ok else { return }
        answeredId = id
        let fresh = Self.messagesFromLog()
        if fresh.last == ChatMessage(role: "assistant", content: shown) {
            messages = fresh
        }
    }

    /// (1.17) La respuesta buena trae «Deshacer» (llega justo después de receiveReply, con el mismo id).
    private func receiveUndoOffer(id: String, label: String, undoId: String) {
        guard id == answeredId, !label.isEmpty, !undoId.isEmpty else { return }
        undo = (label: label, id: undoId)
    }

    /// (1.17) «Deshacer» se tocó (o la página lo deshizo): ella dice lo suyo como una respuesta más, bajo el cambio.
    /// Si el botón era de ese cambio, se quita.
    private func receiveUndone(id: String, text: String) {
        if undo?.id == id {
            undo = nil
        }
        let said = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !said.isEmpty else { return }
        messages.append(ChatMessage(role: "assistant", content: said))
    }

    /// (1.17) Toca «Deshacer»: la página lo deshace si sigue siendo el último cambio (AppChatCenter.undo, app:undo).
    func performUndo() {
        guard let current = undo else { return }
        undo = nil
        AppChatCenter.shared.undo(id: current.id)
    }

    /// Si no llega respuesta a tiempo, el globo se cambia por la línea de error y se deja de escribir.
    private func timedOut(id: String) {
        guard id == pendingId, let index = placeholderIndex, index < messages.count else { return }
        messages[index] = ChatMessage(role: "assistant", content: Self.connectionLostLine)
        timeoutTask = nil
        pendingId = nil
        placeholderIndex = nil
        isStreaming = false
    }

    private func armTimeout(_ id: String) {
        timeoutTask?.cancel()
        timeoutTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: Self.timeoutSeconds * 1_000_000_000)
            guard !Task.isCancelled else { return }
            self?.timedOut(id: id)
        }
    }

    private func cancelTimeout() {
        timeoutTask?.cancel()
        timeoutTask = nil
    }

    /// Quita el globo vacío de una petición anterior que ya no se espera (tras cancelar).
    private func dropStalePlaceholder() {
        if let index = placeholderIndex, index < messages.count, messages[index].content.isEmpty {
            messages.remove(at: index)
        }
        cancelTimeout()
        pendingId = nil
        placeholderIndex = nil
    }

    // MARK: - Historial

    /// Los últimos pares de la conversación abierta (chatlog.json, con «c») como mensajes: la pregunta y luego la respuesta.
    private static func messagesFromLog() -> [ChatMessage] {
        var out: [ChatMessage] = []
        for entry in BridgeStorage.chatLog(conv: Conversations.shared.activeId).suffix(maxPairs) {
            let question = entry["q"] as? String ?? ""
            let answer = entry["a"] as? String ?? ""
            if !question.isEmpty {
                out.append(ChatMessage(role: "user", content: question))
            }
            if !answer.isEmpty {
                out.append(ChatMessage(role: "assistant", content: answer))
            }
        }
        return out
    }
}
