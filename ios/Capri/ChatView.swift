import CapriCore
import PhotosUI
import SwiftUI
import UIKit

/// Chat (pestaña 2), como ChatTab.kt de Android: cabecera con la cara, «CAPRI» y el estado, cuatro botones,
/// el chip de la IA, la transcripción en burbujas y la barra de entrada.
struct ChatView: View {
    @EnvironmentObject private var model: AppModel
    @StateObject private var vm = ChatViewModel()
    /// Para que el chip se actualice si cambia el proveedor en Ajustes.
    @ObservedObject private var config = AppConfig.shared
    @ObservedObject private var ears = EarsController.shared
    /// (1.18) La llamada («En llamada» y «Colgar» sobre la barra de entrada; «Llamar» en la cabecera).
    @ObservedObject private var call = CallModeController.shared
    /// (1.18, notas de clase) La barra roja «● Grabando · mm:ss · Pausar · Parar» mientras Capri toma notas (MeetingBar.swift).
    @ObservedObject private var meeting = MeetingRecorder.shared
    /// (Siri) Lo que piden Siri o los Atajos («Hablar con Capri», «Preguntarle a Capri»), SiriInbox.swift.
    @ObservedObject private var siri = SiriInbox.shared
    @Environment(\.scenePhase) private var scenePhase
    @State private var showCommands = false
    /// 📷: la hoja «Cámara» / «Fotos»; luego la cámara, Fotos o el selector de archivos (📎).
    @State private var showSource = false
    @State private var showCamera = false
    @State private var showPhotos = false
    @State private var photoItem: PhotosPickerItem?
    @State private var showFiles = false
    /// 🔍: la barra de búsqueda sobre la transcripción (cerrarla borra la búsqueda).
    @State private var showSearch = false
    @State private var search = ""
    @FocusState private var searchFocused: Bool
    /// Las conversaciones (la hoja con la lista) y el campo donde escribes (el «＋» lo enfoca).
    @ObservedObject private var conversations = Conversations.shared
    @State private var showConversations = false
    /// El chip «IA · …»: al tocarlo, qué IA le contesta y el enlace a Ajustes › Idioma y su IA.
    @State private var showProviderMenu = false
    @FocusState private var inputFocused: Bool
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(spacing: 0) {
            header
            conversationRow
            providerChip
            rule
            if showSearch {
                searchBar
            }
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
            if let notice = vm.notice {
                Text(verbatim: notice)
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.cyan)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal)
                    .padding(.top, 6)
            }
            if meeting.active {
                MeetingBar()
            }
            if call.on {
                callPill
            } else if ears.followUpOpen {
                followUpPill
            }
            inputBar
        }
        .background(Hud.ink.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            vm.attach()
            ears.setAppLanguage(model.settings.language)
            ears.onHeard = { [weak vm] text in vm?.heard(text) }
            ears.setChatVisible(scenePhase == .active)
            consumeSiri()
        }
        .onDisappear {
            vm.stopListening()
            ears.onHeard = nil
            ears.setChatVisible(false)
        }
        .onChange(of: scenePhase) { _, phase in
            ears.setChatVisible(phase == .active)
        }
        .onChange(of: siri.pending) { _, new in
            if new != nil {
                consumeSiri()
            }
        }
        .onChange(of: vm.isStreaming || vm.isListening) { _, busy in
            ears.setChatBusy(busy)
        }
        .sheet(isPresented: $showCommands) {
            CommandsSheet()
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showConversations) {
            ConversationSheet(vm: vm)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .confirmationDialog(ChatProviderText.text(.pick), isPresented: $showProviderMenu, titleVisibility: .visible) {
            Button(ChatProviderText.text(.settings)) {
                openAfterDialog { AppNavigator.shared.open("ai", extra: [:]) }
            }
            Button(ChatProviderText.text(.cancel), role: .cancel) {}
        }
        .confirmationDialog("Darle una foto a Capri", isPresented: $showSource, titleVisibility: .hidden) {
            Button("Cámara") {
                openCamera()
            }
            Button("Fotos") {
                openAfterDialog { showPhotos = true }
            }
            Button("Cancelar", role: .cancel) {}
        }
        .photosPicker(isPresented: $showPhotos, selection: $photoItem, matching: .images)
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            photoItem = nil
            Task { await vm.givePhoto(item) }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker(
                onImage: { image in vm.giveResult(Attachments.image(image)) },
                onDone: { showCamera = false }
            )
            .ignoresSafeArea()
        }
        .sheet(isPresented: $showFiles) {
            DocumentPicker { url in
                showFiles = false
                Task { await vm.giveFile(url) }
            }
        }
        .onChange(of: showSearch) { _, open in
            if open {
                searchFocused = true
            }
        }
    }

    // MARK: - Cabecera

    private var header: some View {
        // 1.15.2: la campanita (arriba a la derecha) y los cuatro botones se quitaban el sitio al nombre: ahora el
        // nombre y su estado tienen la fila de arriba (con el hueco de la campanita) y los botones, la de abajo.
        VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .top, spacing: 12) {
            faceAvatar
            VStack(alignment: .leading, spacing: 4) {
                Text("CAPRI")
                    .font(HudFont.head(44))
                    .foregroundStyle(Hud.yellow)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                Text("EN LÍNEA · ESCRÍBELE")
                    .font(HudFont.mono(11))
                    .tracking(1)
                    .foregroundStyle(Hud.paper3)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.trailing, 56)

            HStack(spacing: 6) {
                Button {
                    showSource = true
                } label: {
                    squareBox(Image(systemName: "camera")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.yellow))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Cámara")

                Button {
                    showFiles = true
                } label: {
                    squareBox(Image(systemName: "paperclip")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.yellow))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Adjuntar")

                Button {
                    toggleSearch()
                } label: {
                    squareBox(Image(systemName: "magnifyingglass")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.yellow))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Buscar en el chat")

                // Sus tutoriales (TikTok), una toque desde el chat (como el 🎬 de ChatTab.kt).
                Button {
                    openURL(Tutorials.url)
                } label: {
                    squareBox(Image(systemName: "movieclapper")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.yellow))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Tutoriales")

                Button {
                    showCommands = true
                } label: {
                    squareBox(Image(systemName: "questionmark.circle")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.yellow))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Comandos")

                // (1.18, modo llamada) «Llamar»: abre la llamada (como el botón de llamada de ChatTab.kt).
                if !call.on {
                    Button {
                        if !call.start() {
                            vm.showNotice(T("Ahorita no puedo abrir la llamada: activa su oído en Ajustes."))
                        }
                    } label: {
                        squareBox(Image(systemName: "phone")
                            .font(.system(size: 15, weight: .regular))
                            .foregroundStyle(Hud.yellow))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(T("Llamar"))
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 10)
    }

    /// (1.18) «En llamada 02:13» y «Colgar», mientras la llamada está puesta (la pastilla de Android).
    /// (1.18, conversación seguida) «Te sigo escuchando»: mientras la ventana está abierta, lo que digas va para ella sin su
    /// nombre. Solo se ve; no se guarda en el chat. Su look es el de la pastilla de la llamada.
    private var followUpPill: some View {
        HStack(spacing: 10) {
            Circle()
                .fill(Hud.cyan)
                .frame(width: 8, height: 8)
            Text(verbatim: T("Te sigo escuchando"))
                .font(HudFont.mono(12))
                .foregroundStyle(Hud.paper)
            Spacer(minLength: 8)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }

    private var callPill: some View {
        HStack(spacing: 10) {
            Circle()
                .fill(Hud.green)
                .frame(width: 8, height: 8)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                Text(verbatim: "\(T("En llamada")) \(Self.clock(since: call.startedAt, now: context.date))")
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.paper)
            }
            Spacer(minLength: 8)
            Button {
                call.hangUp(goodbye: false)
            } label: {
                Text(verbatim: T("Colgar"))
                    .font(HudFont.mono(12))
                    .foregroundStyle(Hud.ink)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .hudPlate(frame: Hud.red, fill: Hud.red, echo: nil, cut: 6, stroke: 0)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(T("Colgar"))
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
    }

    /// Mm:ss desde que empezó la llamada.
    private static func clock(since start: Date, now: Date) -> String {
        let s = max(0, Int(now.timeIntervalSince(start)))
        return String(format: "%02d:%02d", s / 60, s % 60)
    }

    private var faceAvatar: some View {
        Group {
            if let face = ChatAssets.capriFace {
                face
                    .resizable()
                    .scaledToFill()
            } else {
                Hud.ink2
            }
        }
        .frame(width: 56, height: 56)
        .clipped()
        .padding(4)
        .hudPlate(frame: Hud.yellow, fill: Hud.ink2, echo: Hud.mane, cut: 8, stroke: 2)
        .accessibilityHidden(true)
    }

    /// Botón cuadrado de contorno amarillo con esquina cortada (como los de ChatTab.kt).
    private func squareBox<Content: View>(_ content: Content, size: CGFloat = 38) -> some View {
        content
            .frame(width: size, height: size)
            .hudPlate(frame: Hud.yellow, fill: Hud.ink, echo: nil, cut: 8, stroke: 1.5)
    }

    /// La cámara, si el aparato la tiene (el simulador no).
    private func openCamera() {
        guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
            vm.showNotice("Este aparato no tiene cámara.")
            return
        }
        openAfterDialog { showCamera = true }
    }

    /// La hoja de la cámara o de Fotos se abre cuando la hoja de opciones ya se ha cerrado (SwiftUI no presenta dos a la vez).
    private func openAfterDialog(_ open: @escaping () -> Void) {
        Task {
            try? await Task.sleep(nanoseconds: 350_000_000)
            open()
        }
    }

    /// Toma la petición de Siri o de un atajo (si hay) y la atiende: escuchar o preguntar (ChatViewModel.handleSiri).
    private func consumeSiri() {
        guard let request = siri.take() else {
            return
        }
        Task {
            await vm.handleSiri(request, language: model.settings.language)
        }
    }

    private func toggleSearch() {
        if showSearch {
            closeSearch()
        } else {
            showSearch = true
        }
    }

    private func closeSearch() {
        showSearch = false
        searchFocused = false
        search = ""
    }

    /// Lo que se busca ahora (vacío si la barra está cerrada).
    private var searchQuery: String {
        showSearch ? search.trimmingCharacters(in: .whitespacesAndNewlines) : ""
    }

    /// Los mensajes que se muestran: todos, o los que contienen la búsqueda (sin distinguir mayúsculas ni acentos).
    private var visibleMessages: [ChatMessage] {
        let query = searchQuery
        guard !query.isEmpty else {
            return vm.messages
        }
        return vm.messages.filter { message in
            message.content.range(of: query, options: [.caseInsensitive, .diacriticInsensitive], locale: .current) != nil
        }
    }

    /// La barra de búsqueda sobre la transcripción (como el buscador del historial de Android).
    private var searchBar: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 14, weight: .regular))
                .foregroundStyle(Hud.paper3)
                .accessibilityHidden(true)
            TextField("Buscar en el chat", text: $search)
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($searchFocused)
            Button {
                closeSearch()
            } label: {
                Image(systemName: "xmark.circle")
                    .font(.system(size: 16, weight: .regular))
                    .foregroundStyle(Hud.paper3)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cerrar búsqueda")
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .hudPlate(frame: Hud.paper3, fill: Hud.ink2, echo: nil, cut: 10, stroke: 1)
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 4)
    }

    /// La conversación abierta (tocarla abre la lista) y el «＋» de una nueva, junto a él (como ChatTab.kt).
    private var conversationRow: some View {
        HStack(spacing: 8) {
            Button {
                showConversations = true
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "bubble.left")
                        .font(.system(size: 13, weight: .regular))
                        .accessibilityHidden(true)
                    Text("\(activeConvTitle.uppercased())  ▾")
                        .font(HudFont.mono(13))
                        .tracking(1.2)
                        .lineLimit(1)
                }
                .foregroundStyle(Hud.green)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .hudPlate(frame: Hud.green, fill: Hud.ink, echo: nil, cut: 8, stroke: 1)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Conversaciones")

            Button {
                newConversation()
            } label: {
                squareBox(Image(systemName: "plus")
                    .font(.system(size: 15, weight: .regular))
                    .foregroundStyle(Hud.yellow))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Nueva conversación")
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 10)
    }

    /// El nombre de la conversación abierta («Chat principal», el suyo o «Conversación N»).
    private var activeConvTitle: String {
        guard let conv = conversations.active else { return Conversations.mainTitle }
        return conversations.title(conv)
    }

    /// «＋»: una conversación nueva, vacía, y el cursor en la línea para escribir (como en Android).
    private func newConversation() {
        if vm.newConversation() {
            inputFocused = true
        }
    }

    /// «IA · GEMINI ▾». Al tocarlo abre la pregunta «¿Qué IA le contesta?» con el acceso a Ajustes › Idioma y su IA.
    private var providerChip: some View {
        Button {
            showProviderMenu = true
        } label: {
            Text("IA · \(providerLabel) ▾")
                .font(HudFont.mono(13))
                .tracking(1.2)
                .foregroundStyle(Hud.yellow)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .hudPlate(frame: Hud.yellow, fill: Hud.ink, echo: nil, cut: 8, stroke: 1)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.bottom, 10)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(ChatProviderText.text(.pick))
    }

    /// Nombre del proveedor elegido en Ajustes (UnifiedAI.provider); «pollinations» es la IA automática.
    private var providerLabel: String {
        let id = UnifiedAI.provider
        if id == "pollinations" {
            return "AUTOMÁTICA"
        }
        return (UnifiedAI.service(id)?.name ?? id).uppercased()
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
                    } else {
                        Text(ChatDate.todayLabel)
                            .font(HudFont.mono(11))
                            .tracking(1.2)
                            .foregroundStyle(Hud.paper3)
                            .frame(maxWidth: .infinity)
                    }
                    if !searchQuery.isEmpty, visibleMessages.isEmpty {
                        Text(verbatim: "Nada con «\(searchQuery)».")
                            .font(HudFont.mono(13))
                            .foregroundStyle(Hud.paper3)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 24)
                    }
                    ForEach(visibleMessages.indices, id: \.self) { index in
                        MessageBubble(message: visibleMessages[index])
                    }
                    // (1.17) «Deshacer» bajo su última respuesta, cuando acaba de guardar un cambio (como ChatTab.kt).
                    if let undo = vm.undo, searchQuery.isEmpty {
                        Button {
                            vm.performUndo()
                        } label: {
                            Text(verbatim: undo.label)
                        }
                        .buttonStyle(HudButtonStyle(.line))
                        .frame(maxWidth: .infinity, alignment: .leading)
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
                    squareBox(Image(systemName: "mic")
                        .font(.system(size: 18, weight: .regular))
                        .foregroundStyle(vm.isListening ? Hud.red : Hud.yellow), size: 52)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(vm.isListening ? "Detener dictado" : "Dictar")
            }

            TextField("Escríbele…", text: $vm.draft, axis: .vertical)
                .font(HudFont.body(16))
                .foregroundStyle(Hud.paper)
                .tint(Hud.yellow)
                .lineLimit(1...4)
                .focused($inputFocused)
                .padding(.horizontal, 12)
                .padding(.vertical, 12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .hudPlate(frame: Hud.paper3, fill: Hud.ink2, echo: nil, cut: 10, stroke: 1)

            if vm.isStreaming {
                Button {
                    vm.cancelStreaming()
                } label: {
                    squareBox(Image(systemName: "stop")
                        .font(.system(size: 15, weight: .regular))
                        .foregroundStyle(Hud.red), size: 52)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Cancelar respuesta")
            } else {
                Button {
                    vm.send()
                } label: {
                    Image(systemName: "paperplane")
                        .font(.system(size: 20, weight: .regular))
                        .foregroundStyle(Hud.ink)
                        .frame(width: 56, height: 52)
                        .hudPlate(frame: Hud.yellow, fill: Hud.yellow, echo: Hud.mane, cut: 10, stroke: 0)
                }
                .buttonStyle(.plain)
                .disabled(!canSend)
                .opacity(canSend ? 1 : 0.4)
                .accessibilityLabel("Enviar")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
    }
}

// MARK: - Recursos y fechas

/// La cara de Capri del bundle (la misma que Novedades).
private enum ChatAssets {
    static var capriFace: Image? {
        guard let url = AssetStore.shared.url(for: "capri-face.png"),
              let image = UIImage(contentsOfFile: url.path) else {
            return nil
        }
        return Image(uiImage: image)
    }
}

private enum ChatDate {
    static let formatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "es_MX")
        formatter.dateFormat = "d MMM yyyy"
        return formatter
    }()

    /// «// 5 DIC 2026», como el separador de ChatTab.kt. Los mensajes no guardan fecha: se usa la de hoy.
    static var todayLabel: String {
        "// " + formatter.string(from: Date()).uppercased()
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
        if isUser {
            HStack(alignment: .top, spacing: 10) {
                Spacer(minLength: 40)
                bubble
                UserAvatar()
            }
        } else {
            HStack(alignment: .top, spacing: 10) {
                CapriAvatar()
                bubble
                Spacer(minLength: 40)
            }
        }
    }

    /// Capri: placa ink2 con marco rojo; el usuario: amarillo sólido, texto negro y esquina cortada arriba a la derecha.
    private var bubble: some View {
        Text(shown)
            .font(HudFont.body(16))
            .foregroundStyle(isUser ? Hud.ink : Hud.paper)
            .textSelection(.enabled)
            .padding(12)
            .hudPlate(
                frame: isUser ? Hud.yellow : Hud.red,
                fill: isUser ? Hud.yellow : Hud.ink2,
                echo: nil,
                cut: 10,
                stroke: isUser ? 0 : 1.5)
            .accessibilityLabel(isUser ? "Tú: \(shown)" : "Capri: \(shown)")
    }
}

private struct CapriAvatar: View {
    var body: some View {
        Group {
            if let face = ChatAssets.capriFace {
                face
                    .resizable()
                    .scaledToFill()
            } else {
                Hud.ink2
            }
        }
        .frame(width: 30, height: 30)
        .clipped()
        .accessibilityHidden(true)
    }
}

/// Círculo naranja con aro amarillo y la inicial del nombre (no hay foto del usuario en iOS).
private struct UserAvatar: View {
    private var initial: String {
        let name = AppConfig.shared.string("userName") ?? ""
        guard let first = name.first else {
            return "Tú"
        }
        return String(first).uppercased()
    }

    var body: some View {
        ZStack {
            Circle()
                .fill(Color.orange)
            Circle()
                .stroke(Hud.yellow, lineWidth: 2)
            Text(initial)
                .font(HudFont.head(13))
                .foregroundStyle(Hud.ink)
        }
        .frame(width: 30, height: 30)
        .accessibilityHidden(true)
    }
}

/// Los textos del chip de la IA («¿Qué IA le contesta?», «Ajustes de IA», «Cancelar») en los 9 idiomas de la app,
/// con la misma tabla que RecapText: el idioma es el de la app (o el del teléfono) y sin traducción cae a inglés.
enum ChatProviderText {
    enum Key: String {
        case pick
        case settings
        case cancel
    }

    static func lang() -> String {
        BridgeLanguage.forHer(saved: BridgeStorage.readConfig()["lang"] as? String ?? "auto")
    }

    static func text(_ key: Key, lang: String = ChatProviderText.lang()) -> String {
        guard let row = table[key] else { return "" }
        return row[lang] ?? row["en"] ?? ""
    }

    private static let table: [Key: [String: String]] = [
        .pick: [
            "es": "¿Qué IA le contesta?", "en": "Which AI answers her?", "fr": "Quelle IA lui répond ?",
            "pt": "Qual IA responde por ela?", "ru": "Какой ИИ ей отвечает?", "vi": "AI nào trả lời cho cô ấy?",
            "ja": "どのAIが返事をする?", "de": "Welche KI antwortet für sie?", "it": "Quale IA le risponde?",
        ],
        .settings: [
            "es": "Ajustes de IA", "en": "AI settings", "fr": "Réglages de l'IA", "pt": "Ajustes de IA",
            "ru": "Настройки ИИ", "vi": "Cài đặt AI", "ja": "AIの設定", "de": "KI-Einstellungen", "it": "Impostazioni IA",
        ],
        .cancel: [
            "es": "Cancelar", "en": "Cancel", "fr": "Annuler", "pt": "Cancelar", "ru": "Отмена", "vi": "Hủy",
            "ja": "キャンセル", "de": "Abbrechen", "it": "Annulla",
        ],
    ]
}
