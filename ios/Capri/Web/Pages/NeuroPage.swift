import Foundation

/// Neurodanzas (neuro.html, PageActivity «neuro»): las que Capri graba para ti (neuro.json, lo escribe NeuroStore),
/// para verlas y calificarlas. Lo visto y la calificación (1 a 3) se guardan como en Neuro.seen.
enum NeuroPage {
    static func setUp(_ session: PageSession) {
        session.text("info", PageInfo.json())
        session.text("neuroList", JSONText.make(list()))
        // En iOS la página no habla por Capri: el texto de cada escena se lee en pantalla.
        session.flag("say", false)

        session.forward("neuroSeen") { args in
            markSeen(id: PageArgs.string(args, 0), rating: PageArgs.int(args, 1) ?? 0)
            return NSNull()
        }
        session.forward("hush") { _ in NSNull() }
    }

    /// Las danzas guardadas, la más nueva primero.
    static func list() -> [[String: Any]] {
        guard let data = BridgeStorage.readData(NeuroStore.fileName),
              let items = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return items
    }

    /// Marca una danza como vista y, si la calificaste de 1 a 3, guarda la calificación.
    static func markSeen(id: String, rating: Int) {
        var items = list()
        for index in items.indices where (items[index]["id"] as? String) == id {
            items[index]["seen"] = true
            if (1...3).contains(rating) {
                items[index]["rating"] = rating
            }
        }
        guard let data = try? JSONSerialization.data(withJSONObject: items, options: []) else { return }
        try? BridgeStorage.writeData(data, NeuroStore.fileName)
    }
}
