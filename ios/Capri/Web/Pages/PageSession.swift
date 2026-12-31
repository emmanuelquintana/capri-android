import CapriCore
import Foundation
import OSLog
import UIKit
import WebKit

/// Una página de la capa web con su objeto puente (`window.CapriPage` o `window.CapriCloset`), como PageActivity.kt
/// y ClosetActivity.kt. WebKit no devuelve valores de forma síncrona, así que lo que la página lee al instante
/// (`info()`, `chatlog()`, `skins()`, `device()`…) va en un script de inicio con los valores del momento, y cambia con
/// `set`. El resto de métodos se reenvía a Swift (`forward`); si hace falta responder, se llama a la página con `run`.
final class PageSession: ObservableObject {
    let page: WebPage
    /// El puente de esta página: sus handlers, y el WKWebView que atiende (lo fija CapriWebView).
    let bridge = CapriBridge()
    /// Lo que hace `done()` de la página: cerrar la pantalla, si la hay.
    var onClose: (() -> Void)?
    /// Objetos que viven mientras dura la sesión (p. ej. el oyente de voz de la cara de Cast).
    var lifetime: [AnyObject] = []

    /// Valores de retorno de texto, tal cual los lee la página (JSON o texto plano).
    private var texts: [String: String] = [:]
    /// Valores de retorno booleanos (p. ej. `say()` devuelve false: en iOS la página no habla por Capri).
    private var flags: [String: Bool] = [:]
    /// Métodos reenviados a Swift.
    private var forwarded: [String] = []
    /// Métodos que responden al instante con un booleano fijo (y se reenvían a Swift). Tu recap: recapName, recapShare…
    private var replies: [String: Bool] = [:]
    /// Métodos de dos argumentos que responden al instante con una tabla [arg1][arg2] (o "") y se reenvían a Swift.
    private var lookups: [String: [String: [String: String]]] = [:]

    /// Observadores del teclado (se sueltan con la sesión).
    private var keyboardTokens: [NSObjectProtocol] = []

    init(page: WebPage) {
        self.page = page
        watchKeyboard()
    }

    deinit {
        for token in keyboardTokens { NotificationCenter.default.removeObserver(token) }
    }

    /// (1.18) Con el teclado arriba, la página web no se encoge sola como en Android: el campo que escribes queda tapado.
    /// Se agrega un espacio al final de su zona con desplazamiento (el alto del teclado) y se centra el campo; al bajar
    /// el teclado se quita el espacio. Solo se toca lo que la página ya tiene: no cambia su diseño.
    private func watchKeyboard() {
        guard page.bridgeGlobal != nil else { return }
        let center = NotificationCenter.default
        keyboardTokens.append(center.addObserver(forName: UIResponder.keyboardDidShowNotification, object: nil, queue: .main) { [weak self] note in
            let frame = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect) ?? .zero
            let height = Int(frame.height.rounded())
            guard height > 0 else { return }
            self?.run("""
            (function(h){var a=document.activeElement;if(!a||a===document.body||a===document.documentElement)return;
            var old=document.getElementById('capri-kb-pad');if(old)old.remove();
            var box=a.parentElement;
            while(box&&box!==document.body){var o=getComputedStyle(box).overflowY;if((o==='auto'||o==='scroll')&&box.scrollHeight>box.clientHeight)break;box=box.parentElement;}
            if(!box||box===document.body)box=document.body;
            var pad=document.createElement('div');pad.id='capri-kb-pad';pad.setAttribute('aria-hidden','true');
            pad.style.cssText='height:'+h+'px;flex:none;pointer-events:none';box.appendChild(pad);
            setTimeout(function(){try{a.scrollIntoView({block:'center',behavior:'smooth'});}catch(e){a.scrollIntoView();}},120);
            })(\(height))
            """)
        })
        keyboardTokens.append(center.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { [weak self] _ in
            self?.run("var p=document.getElementById('capri-kb-pad');if(p)p.remove();")
        })
    }

    /// Nombre del objeto global de la página.
    var global: String { page.bridgeGlobal ?? "CapriPage" }

    /// Declara un valor de retorno de texto (se da tal cual, p. ej. un JSON ya escrito).
    func text(_ name: String, _ value: String) {
        texts[name] = value
    }

    /// Declara un valor de retorno booleano.
    func flag(_ name: String, _ value: Bool) {
        flags[name] = value
    }

    /// Un método que la página llama y que Swift atiende. El handler recibe los argumentos (ver PageArgs).
    func forward(_ name: String, _ handler: @escaping CapriBridge.Handler) {
        if !forwarded.contains(name) {
            forwarded.append(name)
        }
        bridge.register(name, handler)
    }

    /// Un método que la página llama, que responde al instante con `value` y que Swift atiende después (sin valor de
    /// retorno propio). WebKit no devuelve nada de forma síncrona: la respuesta va en el script de la página.
    func reply(_ name: String, _ value: Bool, _ handler: @escaping CapriBridge.Handler) {
        replies[name] = value
        bridge.register(name, handler)
    }

    /// Un método de dos argumentos que responde al instante con `table[arg1][arg2]` ("" si no hay) y se reenvía a Swift
    /// con los dos argumentos (p. ej. la frase grabada de un evento en un idioma).
    func lookup(_ name: String, _ table: [String: [String: String]], _ handler: @escaping CapriBridge.Handler) {
        lookups[name] = table
        bridge.register(name, handler)
    }

    /// Cambia un valor de texto y lo entrega a la página (p. ej. las skins tras añadir una).
    func set(text name: String, _ value: String) {
        texts[name] = value
        run("window.\(global)&&window.\(global).__set(\(CapriBridge.jsString(name)),\(CapriBridge.jsString(value)))")
    }

    /// Cambia un valor booleano y lo entrega a la página.
    func set(flag name: String, _ value: Bool) {
        flags[name] = value
        run("window.\(global)&&window.\(global).__set(\(CapriBridge.jsString(name)),\(value ? "true" : "false"))")
    }

    /// Ejecuta JavaScript en la página (respuestas tardías). Sin página cargada no hace nada.
    func run(_ script: String) {
        Task { @MainActor [weak self] in
            self?.bridge.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    /// El script de inicio: crea `window.<global>` con los valores y los reenvíos antes de que cargue la página.
    func userScript() -> WKUserScript? {
        guard page.bridgeGlobal != nil else { return nil }
        let source = """
        (function () {
          const TEXTS = \(Self.literal(texts));
          const FLAGS = \(Self.literal(flags));
          const FWD = \(Self.literal(forwarded));
          const REPLIES = \(Self.literal(replies));
          const LOOKUPS = \(Self.literal(lookups));
          const post = (method, args) => window.webkit.messageHandlers.capri.postMessage({ id: '', method: method, args: JSON.stringify(args) });
          const api = {};
          for (const k of Object.keys(TEXTS)) api[k] = () => TEXTS[k];
          for (const k of Object.keys(FLAGS)) api[k] = () => FLAGS[k];
          for (const m of FWD) api[m] = (...args) => post(m, args);
          for (const k of Object.keys(REPLIES)) api[k] = (...args) => { post(k, args); return REPLIES[k]; };
          for (const k of Object.keys(LOOKUPS)) api[k] = (a, b) => { post(k, [a, b]); const row = (LOOKUPS[k][a] || {})[b]; return typeof row === 'string' ? row : ''; };
          api.__set = (k, v) => { if (typeof v === 'boolean') FLAGS[k] = v; else TEXTS[k] = v; };
          Object.defineProperty(window, '\(global)', { value: api, configurable: true });
        })();
        """
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    private static func literal(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]),
              let text = String(data: data, encoding: .utf8) else {
            return "{}"
        }
        return text
    }

    /// La sesión de una página, con sus handlers (cada página en su archivo de Pages/). `onClose` es lo que hace `done()`.
    static func make(_ page: WebPage, onClose: (() -> Void)? = nil) -> PageSession {
        let session = PageSession(page: page)
        session.onClose = onClose

        // Lo que la consola de la página escribe (ConsoleCapture) llega como método «log», como en Android.
        session.bridge.register("log") { args in
            let text = PageArgs.object(args, 0)["text"] as? String ?? ""
            pageLogger.info("\(text, privacy: .private)")
            return NSNull()
        }
        session.forward("haptic") { _ in
            await MainActor.run { PageHaptic.tap() }
            return NSNull()
        }
        session.forward("done") { [weak session] _ in
            await MainActor.run {
                session?.onClose?()
            }
            return NSNull()
        }

        switch page {
        case .renderer:
            break
        case .cast:
            CastPage.setUp(session)
        case .closet:
            ClosetPage.setUp(session)
        case .games(let game):
            GamesPage.setUp(session, game: game)
        case .chatlog:
            ChatlogPage.setUp(session)
        case .neuro:
            NeuroPage.setUp(session)
        case .music:
            MusicPage.setUp(session)
        case .recap:
            RecapPage.setUp(session)
        case .tool(let name):
            ToolPages.setUp(session, name: name)
        }
        return session
    }
}

private let pageLogger = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "page")

/// Lectura de los argumentos que llegan de la página: un array JSON (la página hace JSON.stringify(arguments)).
enum PageArgs {
    static func list(_ value: Any?) -> [Any] {
        value as? [Any] ?? []
    }

    static func string(_ value: Any?, _ index: Int) -> String {
        let items = list(value)
        guard items.indices.contains(index) else { return "" }
        return items[index] as? String ?? ""
    }

    static func int(_ value: Any?, _ index: Int) -> Int? {
        let items = list(value)
        guard items.indices.contains(index) else { return nil }
        return (items[index] as? NSNumber)?.intValue
    }

    /// Un argumento que es texto JSON (la página lo escribe con JSON.stringify): se lee como valor.
    static func json(_ value: Any?, _ index: Int) -> Any? {
        let text = string(value, index)
        guard let data = text.data(using: .utf8) else { return nil }
        return try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
    }

    static func object(_ value: Any?, _ index: Int) -> [String: Any] {
        json(value, index) as? [String: Any] ?? [:]
    }
}

/// Lo que `info()` devuelve en Android (PageActivity, MusicTab): idioma, movimiento, nombre y juego.
enum PageInfo {
    static func json(game: String = "", extra: [String: Any] = [:]) -> String {
        let cfg = BridgeStorage.readConfig()
        var out: [String: Any] = [
            "lang": BridgeLanguage.forHer(saved: cfg["lang"] as? String ?? "auto"),
            "motion": cfg["motion"] as? String ?? "auto",
            "name": cfg["userName"] as? String ?? "",
            "game": game,
            // (1.18) «Modo fácil»: a11y.js (la misma página de Android) sube el zoom de la página; pageZoom lo dice en números
            "easy": EasyMode.isOn,
            "pageZoom": EasyMode.isOn ? EasyMode.pageZoom : 1.0,
        ]
        for (key, value) in extra {
            out[key] = value
        }
        return JSONText.make(out)
    }
}

/// JSON de un valor para la página ("null" si no se puede escribir).
enum JSONText {
    static func make(_ value: Any?) -> String {
        (try? CapriBridge.jsonText(value)) ?? "null"
    }
}

/// La vibración corta de la página (overlay.haptic en Android).
enum PageHaptic {
    @MainActor
    static func tap() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }
}
