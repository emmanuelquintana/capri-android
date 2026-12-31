import Foundation
import SwiftUI

/// Ajustes › Casa inteligente (homePage de MainActivity.kt): la dirección y el token de tu Home Assistant. La dirección
/// y el token los guarda HomeStore (token sellado); «Probar» pide /api/states como hace home:request en la web.
struct HomeSettingsView: View {
    @State private var configured = false
    @State private var host = ""
    @State private var address = ""
    @State private var token = ""
    @State private var note: String?
    @State private var busy = false

    private static let controllable: Set<String> = ["light", "switch", "fan", "climate", "cover", "media_player", "scene", "script"]

    var body: some View {
        SettingsScreen(
            title: T("Casa inteligente"),
            intro: T("Conecta tu casa y dile «Capri, apaga las luces», «pon el aire a 22 grados» o «abre las persianas», hablando o en su chat. Funciona con Home Assistant, y a él le puedes conectar Alexa, Google Home, Hue, IKEA, Tuya, Xiaomi y casi todo lo demás.")
        ) {
            SettingsCard(frame: Hud.cyan) {
                SettingsTitle(text: T("Home Assistant"), color: Hud.cyan)
                SettingsBody(text: configured ? "Conectada a \(host)." : T("Todavía no está conectada."), color: Hud.paper, size: 13)

                SettingsTitle(text: T("Dirección de tu Home Assistant"), color: Hud.paper)
                TextField("http://homeassistant.local:8123", text: $address)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .padding(.bottom, 6)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(Hud.yellow).frame(height: 1)
                    }

                SettingsTitle(text: T("Token de acceso"), color: Hud.paper)
                SecureField(T("Pega aquí tu token de larga duración"), text: $token)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .font(HudFont.body(16))
                    .foregroundStyle(Hud.paper)
                    .tint(Hud.yellow)
                    .padding(.bottom, 6)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(Hud.yellow).frame(height: 1)
                    }

                Button(configured ? T("Guardar de nuevo ›") : T("Conectar ›")) {
                    save()
                }
                .buttonStyle(HudButtonStyle(.green))
                .disabled(busy)

                if configured {
                    Button(T("Probar ▶")) {
                        test()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)

                    Button(T("Olvidar mi casa")) {
                        forget()
                    }
                    .buttonStyle(HudButtonStyle(.line))
                    .disabled(busy)
                }

                if let note = note {
                    SettingsBody(text: note, color: Hud.cyan, size: 12)
                }
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: T("Cómo conectarla"))
                SettingsBody(text: T("1. Abre Home Assistant (en tu navegador o su app).\n2. Toca tu nombre abajo a la izquierda › Seguridad › Tokens de acceso de larga duración › Crear token.\n3. Cópialo, vuelve aquí, pégalo arriba junto con la dirección y toca Conectar.\nSi estás en tu Wi-Fi usa la dirección de tu red (http://192.168.x.x:8123 o http://homeassistant.local:8123). Para usarla desde fuera de casa necesitas una dirección https (por ejemplo Nabu Casa). Una dirección http solo se acepta dentro de tu propia red."))
                Button(T("Instalar Home Assistant ↗")) {
                    SettingsKit.openLink("https://www.home-assistant.io/installation/")
                }
                .buttonStyle(HudButtonStyle(.line))
            }

            SettingsCard(frame: Hud.yellow) {
                SettingsTitle(text: T("¿Y Alexa o Google Home?"))
                SettingsBody(text: T("Amazon y Google no dejan que otras apps controlen sus aparatos directamente. Lo que sí funciona: tus focos, enchufes, aires y teles (los que sean) se agregan a Home Assistant, que habla con casi todas las marcas, y desde ahí yo los controlo. Si ya tienes Alexa o Google Home, tus aparatos suelen poder agregarse también en Home Assistant (Ajustes › Dispositivos y servicios)."))
            }

            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: T("Qué le puedes decir"))
                SettingsBody(text: T("• «Capri, apaga las luces» / «enciende la luz de la sala»\n• «pon la luz al 40 %» / «ponla roja» / «más luz»\n• «pon el aire a 22 grados»\n• «apaga la tele» / «abre las persianas»\n• «activa la escena cine»\n• «¿está prendida la luz del cuarto?»\nLos nombres de los cuartos son los que tienes en Home Assistant."))
            }
        }
        .task {
            refresh()
        }
    }

    private func refresh() {
        let status = HomeStore.status()
        configured = (status["configured"] as? Bool) ?? false
        host = (status["host"] as? String) ?? ""
        if let stored = HomeStore.stored() {
            address = stored.url
        }
    }

    /// Guarda la casa: Home Assistant debe responder en /api/ y aceptar el token (HomeStore.save).
    private func save() {
        if configured && token.trimmingCharacters(in: .whitespaces).isEmpty {
            note = explain("badtoken")
            return
        }
        let typedAddress = address
        let typedToken = token
        busy = true
        note = T("Un momento…")
        Task {
            let why = await HomeStore.save(rawURL: typedAddress, rawToken: typedToken)
            busy = false
            if why == nil {
                token = ""
            }
            note = explain(why)
            refresh()
        }
    }

    /// Prueba la conexión: cuántos de sus dispositivos puede controlar Capri.
    private func test() {
        busy = true
        Task {
            let result = await HomeStore.request(method: "GET", path: "/api/states", body: nil)
            busy = false
            let status = (result["status"] as? Int) ?? 0
            guard status == 200,
                  let text = result["body"] as? String,
                  let all = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [[String: Any]] else {
                note = explain("offline")
                return
            }
            let count = all.filter { entity in
                let id = (entity["entity_id"] as? String) ?? ""
                return Self.controllable.contains(String(id.prefix(while: { $0 != "." })))
            }.count
            note = "Todo bien: encontré \(count) dispositivos que puedo controlar."
        }
    }

    /// Olvida la casa: borra home.json (la dirección y el token sellado).
    private func forget() {
        try? FileManager.default.removeItem(at: BridgeStorage.url(HomeStore.fileName))
        address = ""
        token = ""
        note = nil
        refresh()
    }

    /// Los mensajes de HomeAssistant.kt, según la razón que devuelve HomeStore.save.
    private func explain(_ why: String?) -> String {
        guard let why = why else {
            return T("Listo, mi casa está conectada.")
        }
        switch why {
        case "badurl":
            return T("Esa dirección no sirve. Ejemplo: http://192.168.1.20:8123")
        case "badtoken":
            return T("Falta el token, o Home Assistant no lo aceptó.")
        case "offline":
            return T("No pude llegar a Home Assistant. ¿Estás en la misma red Wi-Fi y está encendido?")
        case "notha":
            return T("Esa dirección responde, pero no parece un Home Assistant.")
        default:
            return "No funcionó: \(why)"
        }
    }
}
