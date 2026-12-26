import Foundation

/// Métodos de Android que iOS no implementa (apps instaladas, llamadas, contactos, control del teléfono, overlay,
/// notificaciones de otras apps, y lo que aún falta portar: Spotify, Ollama local, cámara, GPT Live…). Cada uno
/// responde con el valor vacío que la página espera, nunca en silencio. Lo que sí existe en iOS está en CoreHandlers,
/// FetchHandler, VoiceHandlers y MoreHandlers, y se resta de esta tabla.
enum UnsupportedHandlers {
    /// Lo que devuelve cada método sin soporte.
    enum Empty {
        case null
        case bool(Bool)
        case text(String)
        case list
        case object
        case dict([String: Any])
        /// Falla a propósito: la página tomaría un resultado vacío como éxito (p. ej. `.then(() => true)`).
        case fails(String)

        var value: Any {
            switch self {
            case .null, .fails: return NSNull()
            case .bool(let flag): return flag
            case .text(let text): return text
            case .list: return [Any]()
            case .object: return [String: Any]()
            case .dict(let dict): return dict
            }
        }
    }

    /// Todos los métodos de ios/CapriTests/bridge-methods.txt que no registran CoreHandlers ni FetchHandler.
    private static let table: [String: Empty] = [
        "addon:open": .fails("iOS no abre archivos de addons en otra app"),
        "addon:save": .fails("iOS no guarda addons en una carpeta del sistema"),
        "app:open": .bool(false),
        "app:quit": .null,
        "apps:close": .dict(["error": "iOS does not let apps close other apps"]),
        "apps:find": .null,
        "apps:launch": .fails("iOS does not open other apps"),
        "apps:launchables": .list,
        "apps:list": .list,
        "apps:media": .bool(false),
        "apps:music-default": .text(""),
        "apps:review": .list,
        "audio:record": .null,
        "bridge:lan": .null,
        "bills:sync": .null,
        "boot:set": .null,
        "call:dial": .bool(false),
        "clock:set": .bool(false),
        "collections-load": .object,
        "collections-save": .null,
        "contacts:ask": .bool(false),
        "contacts:list": .list,
        "contacts:status": .bool(false),
        "control:do": .bool(false),
        "control:settings": .bool(false),
        "control:state": .bool(false),
        "data": .null,
        "decrease_speed": .bool(false),
        "files:open": .fails("iOS does not open files from Capri"),
        "gpu:lost": .null,
        "home:request": .dict(["status": 0, "error": "not set up"]),
        "home:status": .dict(["configured": false, "host": ""]),
        "hooks:copy": .dict(["ok": false, "error": "not available on iOS"]),
        "increase_speed": .bool(false),
        "link:forget": .bool(true),
        "link:pair": .fails("iOS does not link to a PC yet"),
        "link:ping": .dict(["found": false]),
        "link:pull": .dict(["got": false]),
        "link:send": .fails("iOS does not link to a PC yet"),
        "link:state": .dict(["on": false, "devices": [Any]()]),
        "list": .list,
        "live:status": .dict(["running": false, "status": "", "hasKey": false]),
        "live:toggle": .text("nokey"),
        "look:circle": .null,
        "look:live": .bool(false),
        "look:snap": .null,
        // (1.18) Modo coche (Bluetooth del auto, mensajes de otras apps): no existe en iPhone, la página lo ve apagado
        "car:inbox": .list,
        "car:listen": .bool(false),
        "car:set": .bool(false),
        "car:status": .dict(["on": false, "supported": false]),
        // (1.18) Leen avisos de otras apps o el Wi-Fi de casa en segundo plano: iOS no lo permite, las páginas lo ven apagado
        // (1.18) Las cifras de la máquina mientras juegas: en iPhone no hay un juego aparte que medir
        "game:vitals": .object,
        "arrive:set": .bool(false),
        "arrive:status": .dict(["on": false, "supported": false]),
        "parcels:state": .dict(["on": false, "allowed": false, "supported": false]),
        "vip:clear": .bool(false),
        "vip:set": .bool(false),
        "vip:state": .dict(["supported": false]),
        "mail:compose": .text("none"),
        "mail:last": .list,
        "mail:state": .dict(["supported": false]),
        "media:control": .bool(false),
        "media:now": .object,
        "media:open": .bool(false),
        "missed:clear": .bool(true),
        "missed:get": .list,
        "missed:state": .dict(["on": false, "ai": false, "allowed": false]),
        "msg:compose": .fails("iOS does not open a chat with a text typed in it"),
        "msg:share": .null,
        "music:app": .fails("iOS does not open other music apps"),
        "music:choice": .dict(["items": [Any](), "collections": [String: Any]()]),
        "music:explicit-spotify": .bool(false),
        "music:external": .bool(false),
        "music:request": .bool(false),
        "neuro:add": .null,
        "note:open": .bool(false),
        "note:reply": .null,
        "notes:settings": .null,
        "notify:update": .null,
        "notify:wink": .null,
        "ollama:start": .dict(["ok": false, "error": "not available on iOS"]),
        "overlay:blur": .null,
        "overlay:focus": .null,
        "overlay:restart": .null,
        "page:open": .null,
        "pc:do": .bool(false),
        "pick": .null,
        "play": .bool(false),
        "remove": .bool(false),
        "set_cover_position": .bool(false),
        "set_percentage": .bool(false),
        "set_temperature": .bool(false),
        "settings": .null,
        "short:circuit": .null,
        "sleep:start": .null,
        "sleep:stop": .null,
        "search:do": .fails("iOS does not open the search in the phone browser"),
        "sounds:open": .null,
        "source": .null,
        "spotify-devices": .list,
        "spotify-play": .bool(false),
        "spotify-playlists": .list,
        "spotify-search": .list,
        "spotify-status": .dict(["connected": false]),
        "spotify-tracks": .list,
        "spotify-transfer": .bool(false),
        "touch:regions": .null,
        "turn_on": .bool(false),
        "voice:off": .null,
        "voice:packs": .object,
        "voice:say": .null,
        "voice:sound": .null,
        "voice:stop": .null,
        "voice:torch": .bool(false),
        "voice:warm": .null,
        "volume_down": .bool(false),
        "volume_set": .bool(false),
        "volume_up": .bool(false),
    ]

    /// Los nombres que registra este archivo: la tabla menos lo que ya registran Core, Fetch, Voice, More, Data y Doctor.
    static let names: [String: Empty] = table.filter { entry in
        !CoreHandlers.handled.contains(entry.key)
            && !FetchHandler.handled.contains(entry.key)
            && !VoiceHandlers.handled.contains(entry.key)
            && !MoreHandlers.handled.contains(entry.key)
            && !DataHandlers.handled.contains(entry.key)
            && !DoctorHandlers.handled.contains(entry.key)
            && !LinkHandlers.handled.contains(entry.key)
            && !PageOpenHandlers.handled.contains(entry.key)
            && !QuickReportHandlers.handled.contains(entry.key)
            && !CustomWidgetHandlers.handled.contains(entry.key)
            && !MeetingHandlers.handled.contains(entry.key)
            && !InterpreterHandlers.handled.contains(entry.key)
            && !SubtitlesHandlers.handled.contains(entry.key)
    }
}

/// Registra cada método sin soporte con su valor vacío (o con un error, en los de `.fails`).
func registerUnsupportedHandlers(_ bridge: CapriBridge) {
    for (method, empty) in UnsupportedHandlers.names {
        bridge.register(method) { _ in
            if case .fails(let message) = empty {
                throw CapriBridgeError(message: message, code: "unsupported")
            }
            return empty.value
        }
    }
}
