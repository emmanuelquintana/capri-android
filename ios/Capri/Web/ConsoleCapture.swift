import WebKit

/// Captura la consola de la página (console.log/info/debug/warn/error), `window.onerror` y las promesas sin capturar,
/// y envía cada línea al puente con el método `log` ({level, text}), igual que el canal `log` de Android.
/// Niveles como en Android: I (log, info, debug), W (warn), E (error y fallos). Sigue escribiendo también en la consola original.
/// Se inyecta al inicio del documento (CapriWebView). No usa window.CapriNative: va directo al mensaje del WKScriptMessageHandler.
enum ConsoleCapture {
    static let userScript = WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true)

    static let script = #"""
    (function () {
      if (window.__capriConsoleCapture) return;
      window.__capriConsoleCapture = true;

      function send(level, text) {
        try {
          window.webkit.messageHandlers.capri.postMessage({
            id: '',
            method: 'log',
            args: JSON.stringify({ level: level, text: String(text).slice(0, 2000) })
          });
        } catch (e) {
          // sin puente (página abierta fuera de Capri): nada que registrar
        }
      }

      function show(value) {
        if (value instanceof Error) return value.stack || value.message;
        if (typeof value === 'string') return value;
        try { return JSON.stringify(value); } catch (e) { return String(value); }
      }

      function line(args) {
        return Array.prototype.map.call(args, function (v) { return show(v); }).join(' ');
      }

      var levels = { log: 'I', info: 'I', debug: 'I', warn: 'W', error: 'E' };
      Object.keys(levels).forEach(function (name) {
        var original = console[name];
        console[name] = function () {
          send(levels[name], line(arguments));
          if (original) original.apply(console, arguments);
        };
      });

      var previous = window.onerror;
      window.onerror = function (message, source, lineNo, colNo, error) {
        send('E', (error && error.stack) || (message + ' (' + source + ':' + lineNo + ':' + colNo + ')'));
        if (typeof previous === 'function') return previous.apply(this, arguments);
        return false;
      };

      window.addEventListener('unhandledrejection', function (event) {
        send('E', 'promesa sin capturar: ' + show(event.reason));
      });
    })();
    """#
}
