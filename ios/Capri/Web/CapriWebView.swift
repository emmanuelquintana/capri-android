import SwiftUI
import WebKit

/// La capa web de Android (personaje y páginas) dentro de un WKWebView, con el puente CapriBridge.
/// Con `session` (páginas: Juegos, Vestuario, Música…) la página recibe su objeto `window.CapriPage` o `window.CapriCloset`
/// y el puente es el de esa sesión; sin ella (el personaje) es el puente compartido `CapriNative`.
struct CapriWebView: UIViewRepresentable {
    let page: WebPage
    let bridge: CapriBridge
    /// La sesión de la página (su objeto de puente y sus handlers). Nil para el personaje.
    var session: PageSession? = nil

    /// Se inyecta al inicio del documento principal: window.CapriNative, con las llamadas que usan
    /// native.js (invoke), fetch.js (fetchStart, fetchAbort) y compat.js (lite, flat). Lo usan también las páginas,
    /// porque su fetch pasa por el puente.
    static let bootstrapJS = #"""
    (function () {
      // La capa web mira esta bandera para lo que iOS no puede (p. ej. zen.js no cuenta las apps abiertas).
      window.capriPlatform = 'ios';
      const post = (msg) => window.webkit.messageHandlers.capri.postMessage(msg);
      window.CapriNative = {
        invoke(id, m, a) { post({ id: id, method: m, args: a }); },
        fetchStart(id, u, m, h, b) {
          post({ id: '', method: 'fetch:start', args: JSON.stringify({ id: id, url: u, method: m, headers: h, body: b }) });
        },
        fetchAbort(id) { post({ id: '', method: 'fetch:abort', args: JSON.stringify({ id: id }) }); },
        lite() { return false; },
        flat() { return false; }
      };
    })();
    """#

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        let controller = configuration.userContentController
        // La consola de la página llega al registro de la app (ConsoleCapture), antes de cualquier script de la página.
        controller.addUserScript(ConsoleCapture.userScript)
        controller.addUserScript(
            WKUserScript(source: Self.bootstrapJS, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        if let script = session?.userScript() {
            controller.addUserScript(script)
        }
        // (debug de capturas) un guion de prueba dentro de la página, solo con «-capriShots -capriShotsScript nombre»
        if let source = DebugShotScripts.source(for: page) {
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        configuration.setURLSchemeHandler(context.coordinator.schemeHandler, forURLScheme: AssetSchemeHandler.scheme)
        controller.add(bridge, name: "capri")
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.underPageBackgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsBackForwardNavigationGestures = false
        webView.navigationDelegate = context.coordinator
        #if DEBUG
        webView.isInspectable = true
        #endif

        bridge.webView = webView
        context.coordinator.loaded = page
        webView.load(URLRequest(url: page.url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        bridge.webView = webView
        // solo recarga si cambia la página pedida, no en cada redibujado de SwiftUI
        if context.coordinator.loaded != page {
            context.coordinator.loaded = page
            webView.load(URLRequest(url: page.url))
        }
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "capri")
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        let schemeHandler = AssetSchemeHandler()
        /// Página pedida la última vez.
        var loaded: WebPage?

        /// Como Overlay.kt: solo se navega dentro de las páginas propias; lo demás no se abre aquí.
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            let scheme = navigationAction.request.url?.scheme ?? ""
            let allowed = [AssetSchemeHandler.scheme, "about", "blob", "data"].contains(scheme)
            decisionHandler(allowed ? .allow : .cancel)
        }
    }
}
