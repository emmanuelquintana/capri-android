import CapriCore
import SpriteKit
import UIKit

/// Escena del personaje. Toque = evento pet, arrastre = evento drag (con háptica).
/// Las hojas de animación se leen del bundle (assets/capri/assets/capri/anims) y se recortan
/// con SKTexture(rect:in:); el origen de SpriteKit es abajo-izquierda.
@MainActor
final class CapriScene: SKScene {
    /// Recibe cada evento de interacción (la app lo usa para los clips de voz).
    var onEvent: ((CapriEvent) -> Void)?

    /// Traje elegido: "default" (capri-full.png) o id de wardrobe/catalog.json.
    var outfitID: String = "default" {
        didSet {
            guard oldValue != outfitID, currentAnim == nil else { return }
            showIdle()
        }
    }

    private let characterNode = SKSpriteNode()
    private let assets = AssetStore.shared
    private var engine: CharacterEngine?
    private var specs: [String: AnimSpec] = [:]
    /// Animación mostrada ahora (nil = silueta en reposo).
    private var currentAnim: String?
    /// Puntos por píxel de la silueta (capri-full.png mide 420 px de alto).
    private var unit: CGFloat = 1
    private var homePosition = CGPoint.zero
    private var lastTick: TimeInterval = 0
    private var touchStart: CGPoint?
    private var isDragging = false
    private(set) var lowPower = false
    private var reduceMotion = false

    /// Ajusta modo bajo consumo y reducir movimiento (sin respiración si hay reducir movimiento).
    func configure(lowPower: Bool, reduceMotion: Bool) {
        self.lowPower = lowPower
        self.reduceMotion = reduceMotion
        if reduceMotion {
            stopBreathing()
        } else if currentAnim == nil {
            startBreathing()
        }
    }

    /// Dispara un evento del personaje (saludo al abrir, toques, etc.).
    func trigger(_ event: CapriEvent) {
        guard let engine else { return }
        apply(engine.handle(event), force: true)
        onEvent?(event)
    }

    override func didMove(to view: SKView) {
        backgroundColor = .clear
        if engine == nil {
            // Si anims.json no se puede leer, el motor arranca sin catálogo: solo silueta.
            specs = (try? assets.animSpecs()) ?? [:]
            engine = CharacterEngine(catalog: specs, now: { Date() })
        }
        if characterNode.parent == nil {
            characterNode.anchorPoint = CGPoint(x: 0.5, y: 0)
            addChild(characterNode)
        }
        layoutCharacter()
        showIdle()
    }

    override func didChangeSize(_ oldSize: CGSize) {
        super.didChangeSize(oldSize)
        layoutCharacter()
        if let name = currentAnim, let spec = specs[name] {
            characterNode.size = animationSize(spec)
        } else if currentAnim == nil {
            showIdle()
        }
    }

    /// Avanza el motor una vez por segundo (la hora la usa el motor para dormir de noche).
    override func update(_ currentTime: TimeInterval) {
        guard currentTime - lastTick >= 1 else { return }
        lastTick = currentTime
        guard let engine else { return }
        let hour = Calendar.current.component(.hour, from: Date())
        apply(engine.tick(hour: hour))
    }

    // MARK: - Toque y arrastre

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = touches.first else { return }
        let point = touch.location(in: self)
        // Solo cuenta si el toque empieza sobre el personaje.
        touchStart = characterNode.frame.insetBy(dx: -24, dy: -24).contains(point) ? point : nil
        isDragging = false
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = touches.first, let start = touchStart else { return }
        let point = touch.location(in: self)
        if !isDragging {
            let distance = hypot(point.x - start.x, point.y - start.y)
            guard distance > 16 else { return }
            isDragging = true
            Haptics.impact()
            trigger(.drag)
        }
        characterNode.position = CGPoint(
            x: min(max(point.x, 0), size.width),
            y: homePosition.y + (point.y - start.y))
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        defer { touchStart = nil }
        guard touchStart != nil else { return }
        if isDragging {
            isDragging = false
            returnHome()
        } else {
            Haptics.tap()
            trigger(.pet)
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        touchStart = nil
        isDragging = false
        returnHome()
    }

    private func returnHome() {
        let back = SKAction.move(to: homePosition, duration: 0.25)
        back.timingMode = .easeOut
        characterNode.run(back, withKey: "return")
    }

    // MARK: - Estado visual

    private func apply(_ state: CharacterState, force: Bool = false) {
        let target = state.anim
        if !force, target == currentAnim { return }
        currentAnim = target
        guard let name = target,
              let spec = specs[name],
              let frames = try? assets.frameTextures(for: spec),
              !frames.isEmpty else {
            showIdle()
            return
        }
        playAnimation(spec: spec, frames: frames)
    }

    private func playAnimation(spec: AnimSpec, frames: [SKTexture]) {
        stopBreathing()
        characterNode.removeAction(forKey: "anim")
        characterNode.texture = frames[0]
        characterNode.size = animationSize(spec)
        let play = SKAction.animate(with: frames, timePerFrame: 1.0 / max(spec.fps, 1.0))
        characterNode.run(spec.loop ? SKAction.repeatForever(play) : play, withKey: "anim")
    }

    /// Muestra la silueta del traje elegido. No cambia currentAnim.
    private func showIdle() {
        characterNode.removeAction(forKey: "anim")
        guard let texture = idleTexture() else { return }
        characterNode.texture = texture
        let pixels = texture.size()
        characterNode.size = CGSize(width: pixels.width * unit, height: pixels.height * unit)
        startBreathing()
    }

    private func idleTexture() -> SKTexture? {
        let path = outfitID == "default" ? "capri-full.png" : "wardrobe/outfit-\(outfitID).png"
        return assets.imageTexture(relativePath: path) ?? assets.imageTexture(relativePath: "capri-full.png")
    }

    /// Tamaño en puntos de una hoja: misma escala que la silueta, sin salirse de la pantalla.
    private func animationSize(_ spec: AnimSpec) -> CGSize {
        let fit = min(unit, size.width * 0.95 / CGFloat(max(spec.w, 1)))
        return CGSize(width: CGFloat(spec.w) * fit, height: CGFloat(spec.h) * fit)
    }

    private func layoutCharacter() {
        unit = size.height * 0.8 / 420
        homePosition = CGPoint(x: size.width / 2, y: size.height * 0.08)
        if !isDragging {
            characterNode.position = homePosition
        }
    }

    /// Respiración suave de la silueta (escala vertical desde los pies).
    private func startBreathing() {
        characterNode.removeAction(forKey: "breath")
        characterNode.yScale = 1
        guard !reduceMotion else { return }
        let up = SKAction.scaleY(to: 1.02, duration: 1.8)
        up.timingMode = .easeInEaseOut
        let down = SKAction.scaleY(to: 1.0, duration: 1.8)
        down.timingMode = .easeInEaseOut
        characterNode.run(SKAction.repeatForever(SKAction.sequence([up, down])), withKey: "breath")
    }

    private func stopBreathing() {
        characterNode.removeAction(forKey: "breath")
        characterNode.yScale = 1
    }
}
