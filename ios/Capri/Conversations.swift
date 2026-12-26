import Foundation

/// Varias conversaciones (Conversations.kt de Android, 1.16.0; fijadas y carpetas 1.17.0). Cada una tiene su
/// historial en chatlog.json (cada entrada lleva "c") y su propio contexto para la IA, que lo lleva la página
/// (host.js, memory.convHistory). Aquí solo se guarda la lista y se avisa a la página del cambio ("app:conv").
///
/// Archivo: Application Support/capri/conversations.json, con el mismo formato que Android:
///   { "active": "main", "items": [{ "id", "name", "created", "updated", "pinned", "folder", "manual", "mt" }], "deleted": [...] }
/// «main» es el Chat principal: el chat de antes de las conversaciones. Sus entradas de chatlog.json no tienen "c",
/// así que no hace falta migrar nada: el chat actual pasa a ser «main» tal cual.

/// Una conversación. `at` es su última actividad (en Android, «updated»); `created` ordena «Conversación N».
struct Conv: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var created: Int64
    var at: Int64
    var pinned: Bool = false
    var folder: String = ""
    var manual: Bool = false
    var mt: Int64 = 0

    enum CodingKeys: String, CodingKey {
        case id, name, created, pinned, folder, manual, mt
        case at = "updated"
    }

    init(id: String, name: String, created: Int64, at: Int64, pinned: Bool = false, folder: String = "", manual: Bool = false, mt: Int64 = 0) {
        self.id = id
        self.name = name
        self.created = created
        self.at = at
        self.pinned = pinned
        self.folder = folder
        self.manual = manual
        self.mt = mt
    }

    /// Los campos que faltan (archivos de antes de 1.17.0) valen lo de por defecto, como en Android.
    init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        id = try box.decode(String.self, forKey: .id)
        name = try box.decodeIfPresent(String.self, forKey: .name) ?? ""
        created = try box.decodeIfPresent(Int64.self, forKey: .created) ?? 0
        at = try box.decodeIfPresent(Int64.self, forKey: .at) ?? 0
        pinned = try box.decodeIfPresent(Bool.self, forKey: .pinned) ?? false
        folder = (try box.decodeIfPresent(String.self, forKey: .folder) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        manual = try box.decodeIfPresent(Bool.self, forKey: .manual) ?? false
        mt = try box.decodeIfPresent(Int64.self, forKey: .mt) ?? 0
    }
}

/// Lo que se ve en la lista: fijadas, carpetas (la más reciente primero) y el resto.
struct ConvFolderGroup: Equatable {
    let name: String
    let convs: [Conv]
}

struct ConvArranged: Equatable {
    let pinned: [Conv]
    let folders: [ConvFolderGroup]
    let loose: [Conv]
}

/// El archivo tal cual lo escribe Android.
struct ConvFile: Codable, Equatable {
    var active: String
    var items: [Conv]
    var deleted: [String]
}

@MainActor
final class Conversations: ObservableObject {
    static let shared = Conversations()

    static let mainId = "main"
    static let mainTitle = "Chat principal"
    static let nameMax = 40
    static let folderMax = 30
    static let fileName = "conversations.json"

    @Published private(set) var file: ConvFile

    private init() {
        file = Self.load()
    }

    // MARK: - Archivo

    private static func load() -> ConvFile {
        if let data = BridgeStorage.readData(fileName),
           let saved = try? JSONDecoder().decode(ConvFile.self, from: data),
           !saved.items.isEmpty {
            return saved
        }
        return ConvFile(active: mainId, items: [Conv(id: mainId, name: "", created: 0, at: 0)], deleted: [])
    }

    /// Vuelve a leer conversations.json (después de importar una copia).
    func reloadFromDisk() {
        file = Self.load()
    }

    private func save() {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        if let data = try? encoder.encode(file) {
            try? BridgeStorage.writeData(data, Self.fileName)
            AccountService.noteChange() // (1.18) la cuenta guarda sola cuando hay silencio
        }
    }

    private static func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    // MARK: - Lectura

    /// Más reciente primero; a igual actividad, la más antigua antes (como Conversations.list).
    var list: [Conv] {
        file.items.sorted { a, b in
            a.at != b.at ? a.at > b.at : a.created < b.created
        }
    }

    /// La abierta. Si el archivo apunta a una que ya no existe, la primera.
    var activeId: String {
        if file.items.contains(where: { $0.id == file.active }) {
            return file.active
        }
        return file.items.first?.id ?? Self.mainId
    }

    var active: Conv? {
        let id = activeId
        return file.items.first { $0.id == id }
    }

    /// Lo que la página lee al empezar (host.js «conv:state»): la abierta y todas las que existen.
    func state() -> [String: Any] {
        ["active": activeId, "ids": file.items.map { $0.id }]
    }

    /// El nombre a mostrar: el suyo, o «Chat principal» / «Conversación N» (N por orden de creación).
    func title(_ conv: Conv) -> String {
        let name = conv.name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !name.isEmpty { return name }
        if conv.id == Self.mainId { return Self.mainTitle }
        let order = file.items.sorted { $0.created < $1.created }
        let n = (order.firstIndex { $0.id == conv.id } ?? -1) + 1
        return "Conversación \(max(n, 2))"
    }

    /// Fijadas primero, luego las carpetas (por su actividad más reciente), luego el resto por actividad.
    func arrange() -> ConvArranged {
        let sorted = list
        let rest = sorted.filter { !$0.pinned }
        var names: [String] = []
        for conv in rest where !conv.folder.isEmpty && !names.contains(conv.folder) {
            names.append(conv.folder)
        }
        let groups = names.map { name in
            ConvFolderGroup(name: name, convs: rest.filter { $0.folder == name })
        }
        .sorted { a, b in
            (a.convs.map { $0.at }.max() ?? 0) > (b.convs.map { $0.at }.max() ?? 0)
        }
        return ConvArranged(
            pinned: sorted.filter { $0.pinned },
            folders: groups,
            loose: rest.filter { $0.folder.isEmpty }
        )
    }

    /// Las carpetas que tienen conversaciones, por la actividad más reciente.
    var folders: [String] {
        arrange().folders.map { $0.name }
    }

    /// Lo que se dijo en una conversación (chatlog.json): las entradas sin "c" son de la principal.
    func history(of id: String) -> [[String: Any]] {
        BridgeStorage.chatLog(conv: id)
    }

    // MARK: - Cambios

    /// Abre otra conversación. La página recibe el cambio ("app:conv") y su contexto para la IA pasa a ser el suyo.
    func setActive(_ id: String) {
        guard file.items.contains(where: { $0.id == id }), file.active != id else { return }
        file.active = id
        save()
        tell(active: id, drop: [])
    }

    /// Una conversación nueva y vacía, y es la abierta. Devuelve su id.
    @discardableResult
    func create() -> String {
        let now = Self.nowMs()
        let id = "c" + String(now, radix: 36) + String(Int.random(in: 0..<1296), radix: 36)
        file.items.append(Conv(id: id, name: "", created: now, at: now))
        file.active = id
        save()
        RecapStore.bump("convos") // (1.16.0) Tu recap: una conversación más
        tell(active: id, drop: [])
        return id
    }

    func rename(_ id: String, to name: String) {
        let clean = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.nameMax))
        guard !clean.isEmpty else { return }
        edit(id) { conv in
            conv.name = clean
            conv.manual = true
        }
    }

    /// Lo primero que escribes da nombre a una conversación sin nombre (nunca a la principal: tiene historia de antes).
    func autoName(_ id: String, text: String) {
        guard let conv = file.items.first(where: { $0.id == id }),
              id != Self.mainId, conv.name.isEmpty, !conv.manual else { return }
        let line = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        guard !line.isEmpty else { return }
        let name: String
        if line.count > Self.nameMax {
            name = String(line.prefix(Self.nameMax - 1)).trimmingCharacters(in: .whitespaces) + "…"
        } else {
            name = line
        }
        edit(id) { $0.name = name }
    }

    /// Fijar (o quitar) va arriba de la lista; su sitio por actividad no cambia.
    func setPinned(_ id: String, _ pinned: Bool) {
        edit(id) { $0.pinned = pinned }
    }

    /// Mueve a una carpeta ("" = sin carpeta).
    func setFolder(_ id: String, _ folder: String) {
        let clean = String(folder.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.folderMax))
        edit(id) { $0.folder = clean }
    }

    /// Renombra una carpeta en todas sus conversaciones (si el nombre nuevo ya existe, se juntan).
    func renameFolder(_ from: String, to: String) {
        moveAll(from: from, to: String(to.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.folderMax)))
    }

    /// Borra la carpeta: sus conversaciones se quedan, sin carpeta.
    func deleteFolder(_ name: String) {
        moveAll(from: name, to: "")
    }

    /// Tiene algo nuevo: sube a lo alto de la lista.
    func touch(_ id: String, at: Int64) {
        guard let conv = file.items.first(where: { $0.id == id }), at - conv.at >= 1000 else { return }
        edit(id) { $0.at = at }
    }

    /// Borra una conversación con su historial y su contexto para la IA. Siempre queda una (nueva si era la última).
    @discardableResult
    func delete(_ id: String) -> String {
        file.items.removeAll { $0.id == id }
        if !file.deleted.contains(id) { file.deleted.append(id) }
        if file.items.isEmpty {
            let now = Self.nowMs()
            let fresh = "c" + String(now, radix: 36)
            file.items.append(Conv(id: fresh, name: "", created: now, at: now))
            file.active = fresh
        } else if file.active == id, let newest = file.items.max(by: { $0.at < $1.at }) {
            file.active = newest.id
        }
        save()
        BridgeStorage.removeChat(conv: id)
        tell(active: file.active, drop: [id])
        return file.active
    }

    // MARK: - Ayudas

    private func edit(_ id: String, _ change: (inout Conv) -> Void) {
        guard let index = file.items.firstIndex(where: { $0.id == id }) else { return }
        change(&file.items[index])
        file.items[index].mt = Self.nowMs()
        save()
    }

    private func moveAll(from: String, to: String) {
        guard !from.isEmpty, from != to else { return }
        let now = Self.nowMs()
        for index in file.items.indices where file.items[index].folder == from {
            file.items[index].folder = to
            file.items[index].mt = now
        }
        save()
    }

    /// Avisa a la página (host.js «app:conv»). Si aún no está en pantalla, el evento se pierde: al empezar, la
    /// página lee «conv:state» y descarta lo de las conversaciones que ya no existen.
    private func tell(active: String, drop: [String]) {
        CapriBridge.shared.emit("app:conv", ["active": active, "drop": drop])
    }
}

/// Registra «conv:state» (lo llama la página al empezar, como HostBridge.kt "conv:state").
func registerConversationHandlers(_ bridge: CapriBridge) {
    bridge.register("conv:state") { _ in
        let state: [String: Any] = await MainActor.run { Conversations.shared.state() }
        return state
    }
}
