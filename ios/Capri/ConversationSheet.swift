import SwiftUI

/// Las conversaciones (ChatTab.kt de Android: pickConversation, convMenu, pickFolder): una hoja con la lista, en este
/// orden: fijadas, carpetas plegables (la más reciente primero) y el resto por actividad. Cada fila tiene su «⋯»:
/// fijar, exportar, mover a carpeta, renombrar, borrar. Abajo, «Nueva conversación» y «Exportar todas».
struct ConversationSheet: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = Conversations.shared
    /// La del chat: cambiar de conversación y borrar pasan por ella (no mientras ella contesta).
    let vm: ChatViewModel

    /// Carpetas plegadas. Se recuerdan en este aparato (como Android: conv_ui).
    @State private var closed: Set<String> = Set(UserDefaults.standard.stringArray(forKey: ConversationSheet.closedKey) ?? [])
    @State private var prompt: NamePrompt?
    @State private var nameText = ""
    @State private var deleteTarget: Conv?
    @State private var exportList: [Conv] = []
    @State private var showFormats = false
    @State private var shareFile: ShareFile?
    @State private var problem: String?

    private static let closedKey = "conv_ui.closedFolders"

    /// Lo que pide un nombre (un alert con un campo de texto).
    private enum NamePrompt {
        case rename(Conv)
        case newFolder(Conv)
        case renameFolder(String)
    }

    private struct ShareFile: Identifiable {
        let id = UUID()
        let url: URL
    }

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HudLabel("CONVERSACIONES")
                        .padding(.top, 12)

                    Text("Cada una tiene su propio chat y su propio contexto para ella.")
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper2)

                    if let problem {
                        Text(problem)
                            .font(HudFont.mono(12))
                            .foregroundStyle(Hud.red)
                    }

                    Button {
                        newConversation()
                    } label: {
                        Text("＋ NUEVA CONVERSACIÓN")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.main))

                    list

                    Button {
                        exportList = store.list
                        showFormats = true
                    } label: {
                        Text("EXPORTAR TODAS")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .padding(.bottom, 24)
                }
                .padding(.horizontal)
            }
            .scrollIndicators(.hidden)
        }
        .sheet(item: $shareFile) { file in
            ActivityView(items: [file.url])
        }
        .confirmationDialog("Formato de exportación", isPresented: $showFormats, titleVisibility: .visible) {
            ForEach(ChatExport.Format.allCases, id: \.ext) { format in
                Button(format.label) {
                    export(exportList, format)
                }
            }
            Button("Cancelar", role: .cancel) {}
        }
        .alert(promptTitle, isPresented: Binding(
            get: { prompt != nil },
            set: { if !$0 { prompt = nil } }
        )) {
            TextField("Nombre", text: $nameText)
            Button("Guardar") {
                commit()
            }
            Button("Cancelar", role: .cancel) {
                prompt = nil
            }
        }
        .alert("Borrar conversación", isPresented: Binding(
            get: { deleteTarget != nil },
            set: { if !$0 { deleteTarget = nil } }
        )) {
            Button("Borrar", role: .destructive) {
                if let conv = deleteTarget {
                    vm.deleteConversation(conv.id)
                }
                deleteTarget = nil
            }
            Button("Cancelar", role: .cancel) {
                deleteTarget = nil
            }
        } message: {
            Text("¿Borrar «\(deleteTarget.map { store.title($0) } ?? "")»? Se borra lo que se dijo en ella y lo que recuerda de ella. No se puede deshacer.")
        }
    }

    // MARK: - Lista

    private var list: some View {
        let arranged = store.arrange()
        return VStack(alignment: .leading, spacing: 10) {
            if !arranged.pinned.isEmpty {
                HudLabel("FIJADAS", color: Hud.yellow)
                ForEach(arranged.pinned) { conv in
                    row(conv)
                }
            }
            ForEach(arranged.folders, id: \.name) { group in
                folderLine(group)
                if !closed.contains(group.name) {
                    ForEach(group.convs) { conv in
                        row(conv)
                    }
                }
            }
            if !arranged.loose.isEmpty {
                if !arranged.pinned.isEmpty || !arranged.folders.isEmpty {
                    HudLabel("SIN CARPETA", color: Hud.paper3)
                        .padding(.top, 6)
                }
                ForEach(arranged.loose) { conv in
                    row(conv)
                }
            }
        }
    }

    /// Una conversación: su nombre (tocarla la abre) y su «⋯».
    private func row(_ conv: Conv) -> some View {
        let current = conv.id == store.activeId
        return HStack(spacing: 8) {
            Button {
                pick(conv)
            } label: {
                HStack(spacing: 6) {
                    if conv.pinned {
                        Image(systemName: "pin")
                            .font(.system(size: 13, weight: .regular))
                            .foregroundStyle(current ? Hud.green : Hud.paper)
                            .accessibilityHidden(true)
                    }
                    Text((current ? "● " : "") + store.title(conv))
                        .font(HudFont.head(15))
                        .foregroundStyle(current ? Hud.green : Hud.paper)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .hudPlate(frame: current ? Hud.green : Hud.lineStrong, fill: Hud.ink2, echo: nil, cut: 8, stroke: 1)
            }
            .buttonStyle(.plain)

            Menu {
                menu(for: conv)
            } label: {
                Text("⋯")
                    .font(HudFont.head(18))
                    .foregroundStyle(Hud.yellow)
                    .frame(width: 42, height: 42)
                    .hudPlate(frame: Hud.yellow, fill: Hud.ink, echo: nil, cut: 8, stroke: 1)
            }
            .accessibilityLabel("Opciones de \(store.title(conv))")
        }
    }

    /// La línea de una carpeta: tocarla la pliega o la despliega.
    private func folderLine(_ group: ConvFolderGroup) -> some View {
        let open = !closed.contains(group.name)
        return Button {
            toggle(group.name)
        } label: {
            Text("\(open ? "▾" : "▸") \(group.name) (\(group.convs.count))")
                .font(HudFont.mono(13))
                .tracking(1.2)
                .foregroundStyle(Hud.yellow)
                .lineLimit(1)
                .padding(.top, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(.plain)
    }

    /// El menú «⋯» de una conversación.
    @ViewBuilder
    private func menu(for conv: Conv) -> some View {
        Button {
            store.setPinned(conv.id, !conv.pinned)
        } label: {
            Label(conv.pinned ? "Quitar de fijadas" : "Fijar arriba", systemImage: conv.pinned ? "pin.slash" : "pin")
        }
        Menu {
            ForEach(ChatExport.Format.allCases, id: \.ext) { format in
                Button(format.label) {
                    export([conv], format)
                }
            }
        } label: {
            Label("Exportar", systemImage: "square.and.arrow.up")
        }
        Menu {
            ForEach(store.folders, id: \.self) { name in
                Button {
                    store.setFolder(conv.id, name)
                } label: {
                    Label(name, systemImage: conv.folder == name ? "checkmark" : "folder")
                }
            }
            Button {
                store.setFolder(conv.id, "")
            } label: {
                Label("Sin carpeta", systemImage: "tray")
            }
            Button {
                nameText = ""
                prompt = .newFolder(conv)
            } label: {
                Label("Nueva carpeta…", systemImage: "folder.badge.plus")
            }
        } label: {
            Label("Mover a carpeta", systemImage: "folder")
        }
        Button {
            nameText = store.title(conv)
            prompt = .rename(conv)
        } label: {
            Label("Renombrar…", systemImage: "pencil")
        }
        if !conv.folder.isEmpty {
            Button {
                nameText = conv.folder
                prompt = .renameFolder(conv.folder)
            } label: {
                Label("Renombrar carpeta…", systemImage: "pencil.line")
            }
            Button(role: .destructive) {
                store.deleteFolder(conv.folder)
            } label: {
                Label("Borrar carpeta (sus conversaciones se quedan)", systemImage: "folder.badge.minus")
            }
        }
        Button(role: .destructive) {
            deleteTarget = conv
        } label: {
            Label("Borrar…", systemImage: "trash")
        }
    }

    // MARK: - Acciones

    private var promptTitle: String {
        guard let prompt else { return "" }
        switch prompt {
        case .rename: return "Renombrar"
        case .newFolder: return "Nueva carpeta"
        case .renameFolder: return "Renombrar carpeta"
        }
    }

    /// Guarda lo que se escribió en el alert (nunca vacío).
    private func commit() {
        let text = nameText.trimmingCharacters(in: .whitespacesAndNewlines)
        let asked = prompt
        prompt = nil
        guard !text.isEmpty, let asked else { return }
        switch asked {
        case .rename(let conv):
            store.rename(conv.id, to: text)
        case .newFolder(let conv):
            store.setFolder(conv.id, text)
        case .renameFolder(let from):
            store.renameFolder(from, to: text)
        }
    }

    private func pick(_ conv: Conv) {
        if conv.id != store.activeId {
            guard !vm.isStreaming else {
                problem = "Espera su respuesta primero."
                return
            }
            vm.openConversation(conv.id)
        }
        dismiss()
    }

    private func newConversation() {
        guard !vm.isStreaming else {
            problem = "Espera su respuesta primero."
            return
        }
        vm.newConversation()
        dismiss()
    }

    private func toggle(_ name: String) {
        if closed.contains(name) {
            closed.remove(name)
        } else {
            closed.insert(name)
        }
        UserDefaults.standard.set(Array(closed), forKey: Self.closedKey)
    }

    /// Escribe el archivo (una conversación o todas) y abre la hoja de compartir (también sirve para Archivos).
    private func export(_ convs: [Conv], _ format: ChatExport.Format) {
        let parts = convs.map { conv in
            ChatExport.Part(name: store.title(conv), entries: ChatExport.entries(store.history(of: conv.id)))
        }
        do {
            let url = try ChatExport.write(format, parts, single: convs.count == 1 ? parts[0].name : nil)
            shareFile = ShareFile(url: url)
        } catch {
            problem = "No pude preparar el archivo."
        }
    }
}
