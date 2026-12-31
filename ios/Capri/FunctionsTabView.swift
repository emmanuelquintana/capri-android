import SwiftUI

/// Funciones (Android: funcsPage() de MainActivity.kt). «Modo sueño» llama a openSleep; el resto empuja
/// FunctionsSettingsView, que ya tiene el detalle de cada función.
struct FunctionsTabView: View {
    var openSleep: () -> Void

    var body: some View {
        NavigationStack {
            HudScreen {
                ScrollView(.vertical, showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 14) {
                        HudLabel("Funciones")
                            .padding(.top, 12)

                        Text("Lo que hace por ti cada día: duerme contigo, te recuerda tus clases y te cuida.")
                            .font(HudFont.body(14))
                            .foregroundStyle(Hud.paper2)
                            .fixedSize(horizontal: false, vertical: true)

                        Button(action: openSleep) {
                            FunctionCard(
                                title: "Modo sueño",
                                text: "Capri duerme contigo: se acurruca en tu pantalla, cuenta cuántas veces la prendes en la noche y, si quieres, te despierta con su alarma (y no para hasta que la apagues).",
                                frame: Hud.cyan,
                                titleColor: Hud.cyan,
                                echo: Hud.mane
                            )
                        }
                        .buttonStyle(.plain)

                        link(
                            "Tus actividades",
                            "Clases, estudio, trabajo, gym o concentración: días y hora. Una hora antes te llega mi aviso, y con pomodoro te aviso en cada cambio.",
                            frame: Hud.cyan,
                            titleColor: Hud.cyan
                        ) {
                            ActivitiesView()
                        }

                        link(
                            "Modo Zen",
                            "Una sesión de 30 min, 1 h, 2 h o hasta apagarlo. Cuento cuántas veces vuelves a abrirme y te felicito si terminas sin volver.",
                            frame: Hud.green,
                            titleColor: Hud.green
                        ) {
                            ZenView()
                        }

                        link(
                            "Tu semana",
                            "Tu sueño, tu foco y tus rachas de los últimos 7 días. Cada domingo te lo cuento.",
                            frame: Hud.yellow,
                            titleColor: Hud.green
                        ) {
                            WeeklyView()
                        }

                        pushed(
                            "Escáner de seguridad",
                            "Revisa tus apps y cualquier archivo que elijas sin pedir ni un solo permiso peligroso.",
                            frame: Hud.green,
                            titleColor: Hud.green
                        )

                        pushed(
                            "Te cuida",
                            "Te avisa cuando tu teléfono se carga al porcentaje que elijas y cuando se está quedando sin pila.",
                            frame: Hud.yellow,
                            titleColor: Hud.green
                        )

                        pushed(
                            "Ahorro de batería",
                            "Cuando la batería baje a este nivel (y no esté cargando), lo que más batería gasta descansa hasta que cargues.",
                            frame: Hud.yellow,
                            titleColor: Hud.green
                        )

                        pushed(
                            "Descansos",
                            "Después de este rato en el teléfono sin soltarlo, te dice que descanses la vista. Apagar la pantalla cinco minutos cuenta como descanso.",
                            frame: Hud.yellow,
                            titleColor: Hud.green
                        )
                    }
                    .padding(.horizontal)
                    // Espacio para la barra de pestañas flotante.
                    .padding(.bottom, 100)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    /// Una tarjeta que, al tocarla, abre el detalle de Funciones (FunctionsSettingsView).
    private func pushed(_ title: String, _ text: String, frame: Color, titleColor: Color) -> some View {
        NavigationLink {
            FunctionsSettingsView()
        } label: {
            FunctionCard(title: title, text: text, frame: frame, titleColor: titleColor, echo: nil)
        }
        .buttonStyle(.plain)
    }

    /// Una tarjeta que abre su propia pantalla (Tus actividades, Modo Zen, Tu semana).
    private func link<Destination: View>(_ title: String, _ text: String, frame: Color, titleColor: Color,
                                         @ViewBuilder destination: @escaping () -> Destination) -> some View {
        NavigationLink {
            destination()
        } label: {
            FunctionCard(title: title, text: text, frame: frame, titleColor: titleColor, echo: nil)
        }
        .buttonStyle(.plain)
    }
}

/// Tarjeta cortada: encabezado «// TÍTULO», descripción de dos líneas truncada y un ▸ amarillo a la derecha.
private struct FunctionCard: View {
    let title: String
    let text: String
    let frame: Color
    let titleColor: Color
    let echo: Color?

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 8) {
                HudLabel(title, color: titleColor)
                Text(text)
                    .font(HudFont.body(14))
                    .foregroundStyle(Hud.paper)
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Text(verbatim: "▸")
                .font(HudFont.head(18))
                .foregroundStyle(Hud.yellow)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .hudPlate(frame: frame, echo: echo)
    }
}
