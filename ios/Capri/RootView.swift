import CapriCore
import SwiftUI

/// Pestañas en píldora (ver docs/ios/ESTETICA.md), en el orden de MainActivity.kt: Chat, Novedades, Juegos, Sueño,
/// Vestuario, Música y Ajustes al final. La pestaña Capri (el personaje) va junto a Novedades. Novedades es la inicial.
enum AppTab: Int, CaseIterable {
    case chat
    case news
    case capri
    case games
    case sleep
    case closet
    case music
    case settings

    var title: String {
        switch self {
        case .chat: return T("Chat")
        case .news: return T("Novedades")
        case .capri: return T("Capri")
        case .games: return T("Juegos")
        case .sleep: return T("Sueño")
        case .closet: return T("Vestuario")
        case .music: return T("Música")
        case .settings: return T("Ajustes")
        }
    }

    var icon: String {
        switch self {
        case .chat: return "bubble.left.and.bubble.right"
        case .news: return "sparkles"
        case .capri: return "face.smiling"
        case .games: return "gamecontroller"
        case .sleep: return "moon.zzz"
        case .closet: return "tshirt"
        case .music: return "music.note"
        case .settings: return "slider.horizontal.3"
        }
    }

    /// Los números de antes (NewsView.go: 0 Novedades, 1 Capri, 2 Chat, 3 Trajes, 4 Ajustes).
    static func fromLegacy(_ index: Int) -> AppTab {
        switch index {
        case 0: return .news
        case 1: return .capri
        case 2: return .chat
        case 3: return .closet
        default: return .settings
        }
    }
}

struct RootView: View {
    @State private var selection: AppTab = .news
    /// Pestañas y hojas pedidas desde los ajustes o Novedades (Navigation.swift).
    @ObservedObject private var navigator = AppNavigator.shared
    /// Vestuario nativo (la pantalla de antes). Por defecto, la página de Vestuario de Android (closet.html).
    @AppStorage("capri.nativeCloset") private var nativeCloset = false
    @AppStorage("capri.nativeStage") private var nativeStage = false
    /// (1.17) El último segmento de Mi Capri (Personalizar o Funciones) y de Ocio (Música o Juegos), como AppTab.rawValue.
    @AppStorage("capri.lastMine") private var lastMine = AppTab.closet.rawValue
    @AppStorage("capri.lastFun") private var lastFun = AppTab.music.rawValue
    /// (1.18) «Modo fácil» (EasyMode.swift): con él encendido, la barra deja Chat, Inicio y Ajustes, y las letras crecen.
    @AppStorage(EasyMode.key) private var easy = false
    /// La bienvenida de la primera vez (como OnboardingActivity en Android).
    @State private var showWelcome = OnboardingView.shouldShow
    /// La oferta del oído neuronal («Oye Capri»), una vez al abrir si aún no lo tiene.
    @State private var showEarsOffer = false
    /// (1.17) Para el aviso de datos del celular al activar la voz (EarsController.confirmCellular).
    @ObservedObject private var ears = EarsController.shared
    /// (1.16.0) La oferta única de Tu recap tras actualizar a 1.16 («¿Quieres ver tu recap?», Sí / Luego).
    @State private var showRecapOffer = false
    /// Aviso breve tras una acción de un widget (capri://…, WidgetLinks.swift).
    @State private var widgetNotice: String?
    @EnvironmentObject private var appModel: AppModel
    /// Volver a la app: el modo zen cuenta la vuelta y las actividades anotan lo que terminó (Activities/).
    @Environment(\.scenePhase) private var scenePhase
    /// Movimiento reducido (Ajustes del sistema): sin rayo, solo fundido.
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Pestaña que ya se ve: va un paso por detrás de `selection` (se actualiza en onChange). Con ella se sabe
    /// hacia dónde va el cambio en el momento en que la pestaña nueva entra.
    @State private var shownTab: AppTab = .news
    /// Progreso del rayo de transición (0 → 1; 1 = apagado) y su sentido (+1 hacia la derecha).
    @State private var boltProgress: CGFloat = 1
    @State private var boltDirection: CGFloat = 1
    /// (1.16) cuánto se mueve la app (HudMotion): 2 todo, 1 ligero, 0 ultra ligero / animaciones desactivadas.
    @State private var motionLevel = 2

    /// (1.17) La barra muestra cinco botones con nombre (como Android): Chat, Inicio, Mi Capri, Ocio y Ajustes.
    /// Los ids son los de cada botón (0 … 4); las ocho pantallas (AppTab) siguen igual.
    /// (1.18) Con el modo fácil solo quedan los botones de EasyMode.barSlots (0 Chat, 1 Inicio, 4 Ajustes).
    private var tabs: [PillTab] {
        let all = [
            PillTab(id: 0, icon: "bubble.left.and.bubble.right", title: Ui17Text.text(.tabChat)),
            PillTab(id: 1, icon: "house", title: Ui17Text.text(.tabNews)),
            PillTab(id: 2, icon: "tshirt", title: Ui17Text.text(.tabMine)),
            PillTab(id: 3, icon: "music.note", title: Ui17Text.text(.tabFun)),
            PillTab(id: 4, icon: "slider.horizontal.3", title: Ui17Text.text(.tabSettings)),
        ]
        let slots = EasyMode.barSlots(on: easy)
        return all.filter { slots.contains($0.id) }
    }

    /// El botón de la barra donde cae una pantalla (0 Chat, 1 Inicio, 2 Mi Capri, 3 Ocio, 4 Ajustes).
    private func barSlot(for tab: AppTab) -> Int {
        switch tab {
        case .chat, .capri: return 0
        case .news: return 1
        case .closet, .sleep: return 2
        case .music, .games: return 3
        case .settings: return 4
        }
    }

    /// La pantalla que abre un botón: Mi Capri y Ocio abren la pantalla de su segmento que se vio por última vez.
    private func primaryTab(forSlot slot: Int) -> AppTab {
        switch slot {
        case 0: return .chat
        case 1: return .news
        case 2: return AppTab(rawValue: lastMine) ?? .closet
        case 3: return AppTab(rawValue: lastFun) ?? .music
        default: return .settings
        }
    }

    private var selectionIndex: Binding<Int> {
        Binding(
            get: { barSlot(for: selection) },
            set: { slot in
                motionLevel = HudMotion.level(reduceMotion: reduceMotion) // (1.16) el modo de ahora, antes de moverse
                selection = primaryTab(forSlot: slot)
            }
        )
    }

    /// +1 si la pestaña nueva está a la derecha de la que se ve, -1 si a la izquierda.
    private var travelDirection: CGFloat {
        selection.rawValue >= shownTab.rawValue ? 1 : -1
    }

    /// La pestaña nueva entra desde 22 pt del lado del cambio (con fundido); la que sale solo se desvanece.
    private var tabTransition: AnyTransition {
        if motionLevel == 0 { return .identity }
        if motionLevel == 1 { return .opacity }
        let dir = travelDirection
        return .asymmetric(
            insertion: .modifier(
                active: TabEnterOffset(x: 30 * dir, opacity: 0),
                identity: TabEnterOffset(x: 0, opacity: 1)),
            removal: .opacity)
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            // El cerebro y el personaje de Android viven aquí siempre (el chat y la voz dependen de él);
            // la pestaña Capri solo lo deja a la vista, las demás lo tapan.
            if !nativeStage {
                CapriWebView(page: .renderer, bridge: CapriBridge.shared)
                    .ignoresSafeArea(edges: .top)
            }
            // (1.18) Modo fácil: la pestaña, el rayo y la barra se reconstruyen al cambiar el interruptor (letras nuevas).
            // El cerebro de arriba NO se reconstruye (la voz depende de él).
            ZStack(alignment: .bottom) {
                // Solo la pestaña cambia (con transición). El WebView de arriba NO lleva .id: no se recrea.
                currentTab
                    .id(selection)
                    .transition(tabTransition)
                // El rayo de la transición: encima del contenido, debajo de la píldora, sin tocar nada.
                BoltWipe(progress: boltProgress, direction: boltDirection)
                // (1.16, Emma: «mejora explícitamente la experiencia de usuario y la UI») un fundido oscuro detrás de la píldora:
                // el texto de la pestaña ya no corre justo debajo de la barra. No toca nada.
                LinearGradient(colors: [Hud.ink.opacity(0), Hud.ink.opacity(0.85), Hud.ink], startPoint: .top, endPoint: .bottom)
                    .frame(height: 84)
                    .ignoresSafeArea(edges: .bottom)
                    .allowsHitTesting(false)
                PillTabBar(tabs: tabs, selection: selectionIndex, motionLevel: motionLevel)
            }
            .id(easy)
        }
        // Un solo muelle para todo lo que cambia con la pestaña; la píldora tiene el suyo dentro (PillTabBar).
        // (1.16, Emma: «más fluidas») un resorte suave que se asienta solo; en ligero, un fundido corto; en ultra ligero, nada
        .animation(motionLevel == 2 ? .spring(response: 0.42, dampingFraction: 0.82) : motionLevel == 1 ? .easeOut(duration: 0.16) : nil, value: selection)
        .onChange(of: selection) { old, new in
            // (1.17) recuerda el último segmento de Mi Capri y de Ocio
            switch new {
            case .closet, .sleep: lastMine = new.rawValue
            case .music, .games: lastFun = new.rawValue
            default: break
            }
            // el rayo va en el sentido del cambio; con movimiento reducido no hay rayo
            let dir: CGFloat = new.rawValue >= old.rawValue ? 1 : -1
            shownTab = new
            guard motionLevel == 2 else { return } // el rayo solo con todo encendido
            boltDirection = dir
            boltProgress = 0
            // un cuadro después, para que SwiftUI pinte el inicio y luego corra el recorrido
            DispatchQueue.main.async {
                withAnimation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.34)) { boltProgress = 1 }
            }
        }
        // La campanita de novedades: arriba a la derecha, en todas las pestañas (la franja del buscador).
        .overlay(alignment: .topTrailing) {
            NewsBell()
                .padding(.top, 4)
                .padding(.trailing, 12)
        }
        // el aviso de un botón de widget: discreto, arriba, se quita solo
        .overlay(alignment: .top) {
            if let widgetNotice {
                Text(widgetNotice)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .hudPlate(frame: Hud.cyan, fill: Hud.ink2)
                    .padding(.top, 56)
                    .padding(.horizontal, 24)
                    .transition(.opacity)
            }
        }
        // iOS: capri://… lo mandan los botones de los widgets (WidgetLinks.swift). capri://talk y capri://ask?text=…
        // los usan Siri y los Atajos (SiriRequest.swift, Siri/CapriIntents.swift); no hay otro esquema de la app.
        .onOpenURL { url in
            if let request = SiriRequest.parse(url) {
                SiriInbox.shared.post(request)
                return
            }
            WidgetLinks.handle(url) { text in
                showWidgetNotice(text)
            }
        }
        .onChange(of: navigator.requestedTab) { _, tab in
            guard let tab else { return }
            selection = tab
            navigator.requestedTab = nil
        }
        // (1.18) Modo fácil: si la pantalla que se ve ya no tiene botón en la barra, se va a Inicio (Novedades)
        .onChange(of: easy) { _, on in
            if !EasyMode.barSlots(on: on).contains(barSlot(for: selection)) {
                selection = .news
            }
        }
        .fullScreenCover(isPresented: $showWelcome) {
            OnboardingView(
                onFinish: { showWelcome = false },
                onOpenAISettings: { navigator.requestedTab = .settings })
        }
        .sheet(item: $navigator.sheet) { sheet in
            sheetContent(sheet)
        }
        .onAppear { motionLevel = HudMotion.level(reduceMotion: reduceMotion) }
        .onChange(of: scenePhase) { old, phase in
            if phase == .active { motionLevel = HudMotion.level(reduceMotion: reduceMotion) }
            // (1.18) «Reportar con un toque»: la marca de sesión, para notar un cierre inesperado (Report/QuickReport.swift)
            if phase == .active { QuickReport.shared.opened() }
            if phase == .background { QuickReport.shared.leftApp() }
            // (1.18) recordatorios con la app cerrada: al salir se programan los avisos; al abrir, se quitan (la página suena)
            if phase == .active { ReminderScheduler.shared.clearForForeground() }
            if phase == .background { Task { await ReminderScheduler.shared.syncForBackground() } }
            guard phase == .active else { return }
            Task {
                await ActivityStore.shared.refresh()
                await ZenStore.shared.didBecomeActive(fromBackground: old == .background)
            }
        }
        .task {
            // (debug de capturas) «-capriEasy» enciende el Modo fácil; sin él, las capturas salen con el modo normal
            if CommandLine.arguments.contains("-capriShots") { EasyMode.set(CommandLine.arguments.contains("-capriEasy")) }
            AutomationSignals.shared.start() // (1.18) audífonos y batería para las automatizaciones (solo con la app abierta)
            QuickReport.shared.start() // (1.18) ¿la sesión anterior terminó mal? (una pregunta, tras unos segundos tranquilos)
            // al abrir la app: lo que terminó, el foco y el modo zen (si la sesión ya acabó)
            await ActivityStore.shared.refresh()
            await ZenStore.shared.didBecomeActive(fromBackground: false)
            RecapStore.bumpDay() // (1.16.0) Tu recap: hoy usaste Capri
            // espera a que se cierre la bienvenida de la primera vez
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            // (debug de capturas) «-capriShotsOpen nombre» abre esa pantalla y no se suma ningún otro aviso (UI test ShotsTests)
            if CommandLine.arguments.contains("-capriShots") {
                if let at = CommandLine.arguments.firstIndex(of: "-capriShotsOpen"), at + 1 < CommandLine.arguments.count {
                    let name = CommandLine.arguments[at + 1]
                    if name.hasPrefix("games:") {
                        AppNavigator.shared.open("games", extra: ["game": String(name.dropFirst(6))])
                    } else {
                        AppNavigator.shared.open(name, extra: [:])
                    }
                }
                return
            }
            let ears = EarsController.shared
            ears.setAppLanguage(appModel.settings.language)
            SetupVoice.keepFresh() // (1.17) sus frases al día sin que nadie toque nada
            // (1.17) los ajustes recomendados para este teléfono, una vez por versión menor y antes que cualquier otro aviso
            if !showWelcome, SetupVoice.due() {
                let hasRows = !SetupVoice.rows().isEmpty
                SetupVoice.markSeen()
                if hasRows {
                    SetupVoice.say("setup.s1")
                    AppNavigator.shared.sheet = .recommended
                    return
                }
            }
            // (1.17) la vista guiada de lo nuevo, una vez por versión. Como en Android, no se suma ningún otro aviso esa vez.
            if !showWelcome, Tour.due() {
                AppNavigator.shared.sheet = .tour
                return
            }
            if !showWelcome, ears.shouldOffer() { showEarsOffer = true }
            // (1.16.0) la oferta de Tu recap, una vez tras actualizar, después de la del oído (nunca las dos a la vez)
            if !showWelcome, !showEarsOffer, RecapStore.offerDue() { showRecapOffer = true }
        }
        .alert(T("Motor de voz nuevo"), isPresented: $showEarsOffer) {
            Button(T("Sí, bajarlo")) { EarsController.shared.offerAccepted() }
            Button(T("Más tarde")) { EarsController.shared.offerLater() }
            Button(T("No, gracias"), role: .cancel) { EarsController.shared.offerNever() }
        } message: {
            Text(String(format: T("Capri ya puede oír su nombre sin que toques nada: dile «Oye Capri» con el chat abierto. Hay que bajar unos modelos con Wi-Fi (unos %d MB). ¿Lo bajo?"), max(EarsController.shared.needMb, 1)))
        }
        .alert(SetupText.text(.metered, mb: max(ears.needMb, 1)), isPresented: $ears.confirmCellular) {
            Button(SetupText.text(.cont)) { EarsController.shared.continueOnCellular() }
            Button(SetupText.text(.cancel), role: .cancel) { EarsController.shared.cancelCellular() }
        }
        .alert(RecapText.text(.offerTitle), isPresented: $showRecapOffer) {
            Button(RecapText.text(.offerYes)) {
                RecapStore.markOffered()
                AppNavigator.shared.open("recap", extra: [:])
            }
            Button(RecapText.text(.offerLater), role: .cancel) {
                RecapStore.markOffered()
            }
        } message: {
            Text(RecapText.text(.offerText))
        }
    }

    /// Muestra `text` unos segundos (el aviso de un widget).
    private func showWidgetNotice(_ text: String) {
        withAnimation { widgetNotice = text }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            if widgetNotice == text {
                withAnimation { widgetNotice = nil }
            }
        }
    }

    /// La hoja pedida: una página de la capa web (Historial, Neurodanzas, Cast, la tienda o un juego) o Ajustes › Voz.
    @ViewBuilder
    private func sheetContent(_ sheet: AppSheet) -> some View {
        switch sheet {
        case .page(let page):
            HudScreen {
                PageScreen(page: page, onClose: { AppNavigator.shared.sheet = nil })
            }
        case .voice:
            NavigationStack {
                VoiceSettingsView()
            }
            .hudNavigationChrome()
        case .ai:
            NavigationStack {
                AILanguageSettingsView()
            }
            .hudNavigationChrome()
        case .sleep:
            SleepView()
        case .tour:
            TourView(onClose: { AppNavigator.shared.sheet = nil })
        case .recommended:
            RecommendedView(onClose: { AppNavigator.shared.sheet = nil })
        case .quickReport:
            QuickReportSheet()
        }
    }

    /// «Busca cualquier cosa en Capri»: salta a la pestaña (o pantalla de voz) del resultado.
    private var searchBar: some View {
        CapriSearchBar { hit in
            if hit.destination == "voice" {
                AppNavigator.shared.open("voice", extra: [:])
            } else {
                selection = hit.tab
            }
        }
        .padding(.top, 8)
        // Deja sitio a la campanita (40 pt más 12 pt de margen) para que el campo no quede debajo.
        .padding(.trailing, 48)
    }

    /// (1.17) El selector de Mi Capri: Personalizar (el vestuario) o Funciones (modo sueño, etc.).
    private var mineSwitch: some View {
        SectionSwitch(
            first: Ui17Text.text(.tabStyle),
            second: Ui17Text.text(.tabFuncs),
            firstSelected: selection == .closet,
            onFirst: { selection = .closet },
            onSecond: { selection = .sleep })
    }

    /// (1.17) El selector de Ocio: Música o Juegos.
    private var funSwitch: some View {
        SectionSwitch(
            first: Ui17Text.text(.tabMusic),
            second: Ui17Text.text(.tabGames),
            firstSelected: selection == .music,
            onFirst: { selection = .music },
            onSecond: { selection = .games })
    }

    /// Solo la pestaña elegida. Cada una va en HudScreen y deja ~90 pt abajo para la píldora.
    @ViewBuilder
    private var currentTab: some View {
        switch selection {
        case .news:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    NewsView(go: { selection = AppTab.fromLegacy($0) })
                }
                .padding(.bottom, 90)
            }
        case .capri:
            if nativeStage {
                HudScreen {
                    HomeView()
                        .padding(.bottom, 90)
                }
            } else {
                Color.clear.allowsHitTesting(false)
            }
        case .chat:
            HudScreen {
                NavigationStack {
                    ChatView()
                }
                .hudNavigationChrome()
                .padding(.bottom, 90)
            }
        case .games:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    funSwitch
                    GamesTabView(
                        openGame: { AppNavigator.shared.sheet = .page(.games(game: $0)) },
                        openRoom: { AppNavigator.shared.sheet = .page(.games(game: "")) })
                }
                .padding(.bottom, 90)
            }
        case .sleep:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    mineSwitch
                    FunctionsTabView(openSleep: { AppNavigator.shared.sheet = .sleep })
                }
                .padding(.bottom, 90)
            }
        case .closet:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    mineSwitch
                    if nativeCloset {
                        NavigationStack {
                            ClosetView()
                        }
                        .hudNavigationChrome()
                    } else {
                        StyleTabView(
                            openCloset: { AppNavigator.shared.sheet = .page(.closet(store: false)) },
                            openStore: { AppNavigator.shared.sheet = .page(.closet(store: true)) })
                    }
                }
                .padding(.bottom, 90)
            }
        case .music:
            HudScreen {
                VStack(spacing: 0) {
                    funSwitch
                    MusicTabView()
                }
                .padding(.bottom, 90)
            }
        case .settings:
            HudScreen {
                VStack(spacing: 0) {
                    searchBar
                    NavigationStack {
                        SettingsView()
                    }
                    .hudNavigationChrome()
                }
                .padding(.bottom, 90)
            }
        }
    }
}

private extension View {
    /// Barra de navegación del sistema sin fondo y con colores de modo oscuro, para que encaje sobre el ink.
    func hudNavigationChrome() -> some View {
        self
            .toolbarBackground(.hidden, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
    }
}
