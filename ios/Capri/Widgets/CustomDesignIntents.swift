import AppIntents
import Foundation

// (1.18) El parámetro «Diseño» de los widgets a tu medida. Compartido por la app (widget:placed cuenta los widgets que
// muestran cada diseño) y por CapriWidgets (CustomWidgets.swift lo usa para configurar cada widget). Un tipo por tamaño:
// cada EntityQuery lista solo los diseños de su tamaño (2x2, 4x2, 4x4). Sin App Group, la lista sale vacía.
// Si la persona no elige ninguno, el widget usa el primero de su tamaño (CustomDesignProvider).

struct SmallDesignEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Diseño 2x2"
    static var defaultQuery = SmallDesignQuery()

    let id: String
    let name: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)")
    }
}

struct SmallDesignQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [SmallDesignEntity] {
        CustomDesignStore.list(size: "s")
            .filter { identifiers.contains($0.id) }
            .map { SmallDesignEntity(id: $0.id, name: $0.name) }
    }

    func suggestedEntities() async throws -> [SmallDesignEntity] {
        CustomDesignStore.list(size: "s").map { SmallDesignEntity(id: $0.id, name: $0.name) }
    }
}

struct SmallDesignIntent: WidgetConfigurationIntent, CustomDesignChoice {
    static var title: LocalizedStringResource = "Widget a tu medida 2x2"
    static var description = IntentDescription("Elige el diseño que muestra este widget.")

    @Parameter(title: "Diseño")
    var design: SmallDesignEntity?

    var designId: String? { design?.id }
}

struct MediumDesignEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Diseño 4x2"
    static var defaultQuery = MediumDesignQuery()

    let id: String
    let name: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)")
    }
}

struct MediumDesignQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [MediumDesignEntity] {
        CustomDesignStore.list(size: "m")
            .filter { identifiers.contains($0.id) }
            .map { MediumDesignEntity(id: $0.id, name: $0.name) }
    }

    func suggestedEntities() async throws -> [MediumDesignEntity] {
        CustomDesignStore.list(size: "m").map { MediumDesignEntity(id: $0.id, name: $0.name) }
    }
}

struct MediumDesignIntent: WidgetConfigurationIntent, CustomDesignChoice {
    static var title: LocalizedStringResource = "Widget a tu medida 4x2"
    static var description = IntentDescription("Elige el diseño que muestra este widget.")

    @Parameter(title: "Diseño")
    var design: MediumDesignEntity?

    var designId: String? { design?.id }
}

struct LargeDesignEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Diseño 4x4"
    static var defaultQuery = LargeDesignQuery()

    let id: String
    let name: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)")
    }
}

struct LargeDesignQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [LargeDesignEntity] {
        CustomDesignStore.list(size: "l")
            .filter { identifiers.contains($0.id) }
            .map { LargeDesignEntity(id: $0.id, name: $0.name) }
    }

    func suggestedEntities() async throws -> [LargeDesignEntity] {
        CustomDesignStore.list(size: "l").map { LargeDesignEntity(id: $0.id, name: $0.name) }
    }
}

struct LargeDesignIntent: WidgetConfigurationIntent, CustomDesignChoice {
    static var title: LocalizedStringResource = "Widget a tu medida 4x4"
    static var description = IntentDescription("Elige el diseño que muestra este widget.")

    @Parameter(title: "Diseño")
    var design: LargeDesignEntity?

    var designId: String? { design?.id }
}
