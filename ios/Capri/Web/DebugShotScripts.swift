import Foundation

/// (debug de capturas) Con «-capriShots -capriShotsScript <nombre>» se ejecuta un guion dentro de la página web, con eventos
/// reales de toque y clic, y su resultado queda a la vista en un cuadro verde/rojo arriba (lo captura el UI test ShotsTests).
/// Sirve para comprobar en el simulador, sin pulsar con XCUITest (que no ve los botones de la página), lo que ya se
/// comprueba en Android con tools/ci/*-cdp.mjs. Sin ese argumento no hace nada.
enum DebugShotScripts {
    static func source(for page: WebPage) -> String? {
        let args = CommandLine.arguments
        guard args.contains("-capriShots"), let at = args.firstIndex(of: "-capriShotsScript"), at + 1 < args.count else { return nil }
        switch (args[at + 1], page) {
        case ("mood", .tool("mood")):
            return wrap(mood)
        default:
            return nil
        }
    }

    /// Espera a que la página arranque y corre el guion; los resultados se pintan en un cuadro fijo.
    private static func wrap(_ body: String) -> String {
        """
        setTimeout(async function () {
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          const out = [];
          const box = document.createElement('pre');
          box.id = 'capri-shot-report';
          box.style.cssText = 'position:fixed;left:0;right:0;top:70px;z-index:99999;margin:0;padding:8px;background:#000;color:#3f6;font:13px monospace;white-space:pre-wrap;pointer-events:none';
          document.body.appendChild(box);
          const show = () => { box.textContent = out.join('\\n'); if (out.some((l) => l.startsWith('FAIL'))) box.style.color = '#f55'; };
          const check = (name, ok, extra) => { out.push((ok ? 'ok   ' : 'FAIL ') + name + (extra ? ' ' + extra : '')); show(); };
          const tap = async (sel) => {
            const e = document.querySelector(sel);
            if (!e) return false;
            e.scrollIntoView({ block: 'center' });
            await sleep(250);
            for (const t of ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'click']) {
              try { e.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); } catch (x) {}
            }
            await sleep(500);
            return true;
          };
          try {
        \(body)
          } catch (err) { check('script', false, String(err)); }
          out.push('DONE'); show();
        }, 4000);
        """
    }

    /// «Tu ánimo»: elegir una cara enciende «Guardar», guardar anota el día, borrarlo muestra «Deshacer» y «Deshacer» lo devuelve
    /// (los mismos pasos de tools/ci/mood-cdp.mjs en Android).
    private static let mood = """
        const q = (s) => document.querySelector(s);
        const today = () => q('#todayCount') ? q('#todayCount').textContent : '';
        const t0 = today();
        check('«Guardar» empieza apagado', q('#save') && q('#save').disabled === true);
        check('toca una cara', await tap('#faces button[data-score="4"]'));
        check('«Guardar» se enciende', q('#save') && q('#save').disabled === false);
        check('la cara queda elegida', q('#faces button[data-score="4"]') && q('#faces button[data-score="4"]').getAttribute('aria-pressed') === 'true');
        check('toca Guardar', await tap('#save'));
        const t1 = today();
        check('el día quedó guardado', t1 !== t0, JSON.stringify(t0) + ' -> ' + JSON.stringify(t1));
        check('«Guardar» vuelve a apagarse', q('#save') && q('#save').disabled === true);
        check('toca borrar (arma)', await tap('#dayBox .danger'));
        check('toca borrar otra vez (borra)', await tap('#dayBox .danger'));
        check('aparece la barra «Deshacer»', q('#toast') && !q('#toast').hidden && q('#undo') && !q('#undo').hidden);
        check('el día se fue', today() === t0, JSON.stringify(today()));
        check('toca Deshacer', await tap('#undo'));
        check('«Deshacer» devolvió el día', today() === t1, JSON.stringify(today()));
        """
}
