import SwiftUI

/// Hoja «VER TODOS LOS COMANDOS»: solo lo que la app iOS hace hoy.
struct CommandsSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Lo que le puedes pedir a Capri desde la app.")
                        .font(HudFont.body(15))
                        .foregroundStyle(Hud.paper2)
                        .fixedSize(horizontal: false, vertical: true)

                    ForEach(Self.groups) { group in
                        CommandCard(group: group)
                    }

                    Button("CERRAR") {
                        dismiss()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .frame(maxWidth: .infinity)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
        }
    }

    private static let groups: [CommandGroup] = [
        CommandGroup(
            id: "chat",
            title: "CHAT",
            items: [
                "Escríbele a Capri en la pestaña Chat y pulsa enviar.",
                "Dicta tu mensaje con el micrófono del chat. El botón aparece solo si permitiste el micrófono en Ajustes.",
                "Borra la conversación con «Borrar», arriba a la derecha.",
            ]),
        CommandGroup(
            id: "trajes",
            title: "TRAJES",
            items: [
                "Toca un traje en la pestaña Trajes para que Capri se lo ponga.",
            ]),
        CommandGroup(
            id: "ajustes",
            title: "AJUSTES",
            items: [
                "Modo bajo consumo: reduce la animación a 30 fotogramas por segundo.",
                "Clips de voz: activa o apaga la voz de Capri y descarga o elimina sus paquetes de idioma.",
                "Permitir micrófono: hace falta para dictar en el chat.",
            ]),
    ]
}

private struct CommandGroup: Identifiable {
    let id: String
    let title: String
    let items: [String]
}

private struct CommandCard: View {
    let group: CommandGroup

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HudLabel(group.title, color: Hud.yellow)
            ForEach(group.items, id: \.self) { item in
                Text(item)
                    .font(HudFont.body(15))
                    .foregroundStyle(Hud.paper)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .hudPlate()
    }
}
