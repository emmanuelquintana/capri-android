import CapriCore
import SwiftUI
import UIKit
import QuickLook

/// Ajustes › Celular ↔ PC (Android: la pantalla de enlace de MainActivity.kt). Vincular con el código de 24 letras que
/// muestra la PC, olvidarla, y lo que llegó. Nada de lo recibido se abre solo: se abre, se copia o se quita al tocarlo.
struct LinkSettingsView: View {
    @State private var paired = false
    @State private var pcName = ""
    @State private var codeDraft = ""
    @State private var note = ""
    @State private var busy = false
    @State private var inbox: [LinkInboxItem] = []
    @State private var previewURL: URL?
    @Environment(\.openURL) private var openURL

    var body: some View {
        SettingsScreen(
            title: T("Celular ↔ PC"),
            intro: T("Manda fotos, enlaces, textos y archivos entre tu iPhone y tu PC por tu Wi-Fi, sin servidor de por medio.")
        ) {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Estado"))
                SettingsBody(text: paired
                    ? "\(T("Vinculada con")) «\(pcName)». \(T("Cuando quieras, pregúntale a Capri si sigue conectada."))"
                    : T("Todavía no hay una PC vinculada."))
                if paired {
                    Button {
                        check()
                    } label: {
                        Text(verbatim: T("Comprobar la conexión"))
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)
                }
            }

            if !paired {
                SettingsCard(frame: Hud.yellow) {
                    SettingsTitle(text: T("Vincular una PC"))
                    SettingsBody(text: T("En la PC: Ajustes › Celular › «Vincular un celular». Escribe aquí el código de 24 letras que muestra. Vale 3 minutos y solo una vez."))
                    VoiceField {
                        TextField(T("Código de 24 letras"), text: $codeDraft)
                    }
                    HStack(spacing: 10) {
                        Button {
                            codeDraft = (UIPasteboard.general.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        } label: {
                            Text(verbatim: T("Pegar"))
                        }
                        .buttonStyle(HudButtonStyle(.line))

                        Button {
                            pair()
                        } label: {
                            Text(verbatim: T("Vincular"))
                        }
                        .buttonStyle(HudButtonStyle(.green))
                        .disabled(busy || codeDraft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
            } else {
                SettingsCard(frame: Hud.red) {
                    SettingsTitle(text: T("Olvidar esta PC"))
                    SettingsBody(text: T("Se avisa a la PC si está en tu Wi-Fi, y aquí se borra la llave. Lo que ya llegó se queda en Documentos › Capri."))
                    Button {
                        forget()
                    } label: {
                        Text(verbatim: T("Olvidar esta PC"))
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)
                }
            }

            if !note.isEmpty {
                SettingsBody(text: note, color: Hud.paper, size: 13)
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: T("Lo que llegó"))
                if inbox.isEmpty {
                    SettingsBody(text: T("Nada todavía. Lo que mandes desde la PC aparece aquí."))
                } else {
                    ForEach(inbox.prefix(50)) { item in
                        inboxRow(item)
                    }
                }
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: T("Cómo funciona"))
                SettingsBody(text: T("iPhone solo recoge lo que mandes desde la PC mientras Capri está abierta y hay Wi-Fi: iOS no deja que una app siga despierta en segundo plano."), color: Hud.paper3, size: 12)
                SettingsBody(text: T("La primera vez que Capri busca tu PC, iOS pregunta si puede buscar dispositivos en la red local. Acéptalo: sin eso no la encuentra."), color: Hud.paper3, size: 12)
                SettingsBody(text: T("Nada se abre ni se ejecuta solo. Los enlaces se abren al tocarlos; los textos se copian al tocarlos."), color: Hud.paper3, size: 12)
            }
        }
        .task { await reload() }
        .onReceive(NotificationCenter.default.publisher(for: .capriLinkChanged)) { _ in
            Task { await reload() }
        }
        .quickLookPreview($previewURL)
    }

    // MARK: - Filas de lo recibido

    @ViewBuilder
    private func inboxRow(_ item: LinkInboxItem) -> some View {
        HStack(alignment: .center, spacing: 12) {
            Button {
                open(item)
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: "\(kindLabel(item.kind)) · \(item.from)")
                        .font(HudFont.mono(11))
                        .tracking(0.6)
                        .foregroundStyle(Hud.yellow)
                    Text(verbatim: preview(item))
                        .font(HudFont.body(13))
                        .foregroundStyle(Hud.paper)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)

            Button {
                remove(item)
            } label: {
                Text(verbatim: T("Quitar"))
            }
            .buttonStyle(HudButtonStyle(.line))
        }
        .padding(.vertical, 6)
    }

    private func kindLabel(_ kind: String) -> String {
        switch kind {
        case "file": return T("ARCHIVO")
        case "link": return T("ENLACE")
        default: return T("TEXTO")
        }
    }

    private func preview(_ item: LinkInboxItem) -> String {
        switch item.kind {
        case "file": return item.name
        default: return String(item.text.prefix(160))
        }
    }

    /// Tocar: un archivo se muestra en la vista previa del sistema (no se ejecuta); un enlace web se abre; un texto se copia.
    private func open(_ item: LinkInboxItem) {
        switch item.kind {
        case "file":
            guard let url = LinkClient.folderURL()?.appendingPathComponent(item.name),
                  FileManager.default.fileExists(atPath: url.path) else {
                note = T("Ese archivo ya no está en Documentos › Capri.")
                return
            }
            previewURL = url
        case "link":
            guard let url = URL(string: item.text),
                  let scheme = url.scheme?.lowercased(),
                  scheme == "http" || scheme == "https" else {
                note = T("Ese enlace no es una página web, así que no lo abro.")
                return
            }
            openURL(url)
        default:
            UIPasteboard.general.string = item.text
            note = T("Texto copiado.")
        }
    }

    private func remove(_ item: LinkInboxItem) {
        Task {
            await LinkClient.shared.removeFromInbox(item.id)
            await reload()
        }
    }

    // MARK: - Acciones

    private func reload() async {
        let state = await LinkClient.shared.state()
        paired = (state["on"] as? Bool) == true
        let devices = state["devices"] as? [[String: Any]] ?? []
        pcName = (devices.first?["name"] as? String) ?? ""
        inbox = await LinkClient.shared.inbox()
    }

    private func pair() {
        let code = codeDraft
        busy = true
        note = T("Buscando tu PC en el Wi-Fi…")
        Task {
            do {
                let name = try await LinkClient.shared.pair(code: code)
                codeDraft = ""
                note = "\(T("Vinculada con")) «\(name)»."
            } catch let failure as LinkFailure {
                note = Self.message(for: failure.code)
            } catch {
                note = Self.message(for: "")
            }
            busy = false
            await reload()
        }
    }

    private func check() {
        busy = true
        note = T("Buscando tu PC en el Wi-Fi…")
        Task {
            let found = await LinkClient.shared.ping()
            note = found ? T("Tu PC está en este Wi-Fi.") : Self.message(for: "not-found")
            busy = false
        }
    }

    private func forget() {
        busy = true
        Task {
            await LinkClient.shared.forget()
            note = T("Listo: esta PC ya no está vinculada.")
            busy = false
            await reload()
        }
    }

    /// El texto para cada código de fallo del enlace (los mismos códigos que Link.kt).
    private static func message(for code: String) -> String {
        switch code {
        case "bad-code": return T("Ese código no sirve. Son 24 letras, y vale 3 minutos.")
        case "not-found": return T("No encuentro tu PC en el Wi-Fi. Revisa que esté encendida, con Capri abierta y en esta misma red.")
        case "full": return T("Tu PC ya tiene demasiados celulares vinculados.")
        case "too-big": return T("Es más de 25 MB: no se puede mandar.")
        case "too-long": return T("El texto es demasiado largo para mandarlo.")
        case "empty": return T("No hay nada que mandar.")
        case "not-paired": return T("Primero vincula tu PC.")
        default: return T("No se pudo. Inténtalo de nuevo.")
        }
    }
}
