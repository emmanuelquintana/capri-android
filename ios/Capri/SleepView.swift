import SwiftUI

/// Sueño (Sleep.kt y la tarjeta «Modo sueño» de MainActivity.kt): «Buenas noches», la alarma y la última noche.
/// La noche la guarda SleepStore (sleep.json), la misma que lee la capa web con sleep:state.
struct SleepView: View {
    @AppStorage("sleep.lastAlarm") private var lastAlarm = 7 * 60
    @State private var night: [String: Any] = [:]
    @State private var lastNight: [String: Double]?
    @State private var pickingAlarm = false
    @State private var alarmTime = Date()

    var body: some View {
        HudScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HudLabel("SUEÑO")
                        .padding(.top, 12)

                    Text("Capri duerme contigo: lleva la cuenta de tu noche, cuántas veces prendiste la pantalla y te despierta a tu hora.")
                        .font(HudFont.body(14))
                        .foregroundStyle(Hud.paper2)

                    stateCard
                    alarmCard
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
        }
        .onAppear(perform: reload)
        .sheet(isPresented: $pickingAlarm) {
            alarmSheet
        }
    }

    // MARK: - Tarjetas

    private var stateCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(stateText)
                .font(HudFont.body(15))
                .foregroundStyle(Hud.paper)
                .frame(maxWidth: .infinity, alignment: .leading)

            Button(isOn ? "Ya desperté" : "Buenas noches") {
                toggleNight()
            }
            .buttonStyle(HudButtonStyle(.main))
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.cyan, fill: Hud.ink2, echo: Hud.mane)
    }

    private var alarmCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HudLabel("ALARMA", color: Hud.cyan)

            Button(lastAlarm < 0 ? "Sin alarma" : "Alarma a las \(clockText(minutes: lastAlarm))") {
                alarmTime = nextAlarmDate(minutes: max(0, lastAlarm))
                pickingAlarm = true
            }
            .buttonStyle(HudButtonStyle(.line))
            .disabled(isOn)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .hudPlate(frame: Hud.lineStrong, fill: Hud.ink2)
    }

    private var alarmSheet: some View {
        HudScreen {
            VStack(spacing: 20) {
                DatePicker("Hora de la alarma", selection: $alarmTime, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel)
                    .labelsHidden()
                    .colorScheme(.dark)

                Button("Guardar") {
                    lastAlarm = minutes(of: alarmTime)
                    pickingAlarm = false
                }
                .buttonStyle(HudButtonStyle(.main))

                Button("Sin alarma") {
                    lastAlarm = -1
                    pickingAlarm = false
                }
                .buttonStyle(HudButtonStyle(.line))
            }
            .padding(24)
        }
    }

    // MARK: - Estado

    private var isOn: Bool {
        (night["on"] as? Bool) == true
    }

    private var stateText: String {
        if isOn {
            let start = (night["start"] as? Double) ?? 0
            let since = Date(timeIntervalSince1970: start / 1000).formatted(date: .omitted, time: .shortened)
            return "Durmiendo desde las \(since). Si prendes la pantalla, te lo cuento al despertar."
        }
        if let lastNight {
            return "Última noche: " + Self.summary(lastNight)
        }
        return "Aún no hay noches guardadas."
    }

    /// «Dormiste 7 h 12 min · prendiste la pantalla 3 veces (14 min)», como Sleep.describe.
    static func summary(_ night: [String: Double]) -> String {
        let start = night["start"] ?? 0
        let end = night["end"] ?? 0
        let awake = night["awakeMs"] ?? 0
        let sleptMinutes = max(0, Int((end - start - awake) / 60_000))
        let base = "Dormiste \(sleptMinutes / 60) h \(sleptMinutes % 60) min"
        let times = Int(night["times"] ?? 0)
        if times == 0 {
            return base + " · no prendiste la pantalla"
        }
        let awakeMinutes = Int(awake / 60_000)
        return base + " · prendiste la pantalla \(times) \(times == 1 ? "vez" : "veces") (\(awakeMinutes) min)"
    }

    // MARK: - Acciones

    private func reload() {
        night = SleepStore.state()
        lastNight = Self.readNights().last
    }

    private func toggleNight() {
        if isOn {
            _ = SleepStore.stop()
            reload()
        } else {
            let alarmMs: Double = lastAlarm < 0 ? 0 : nextAlarmDate(minutes: lastAlarm).timeIntervalSince1970 * 1000
            Task {
                _ = await SleepStore.start(alarmMs: alarmMs)
                reload()
            }
        }
    }

    /// Las noches guardadas en sleep.json (la misma forma que escribe SleepStore).
    private static func readNights() -> [[String: Double]] {
        guard let data = BridgeStorage.readData(SleepStore.fileName),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let nights = object["nights"] as? [[String: Any]] else {
            return []
        }
        return nights.map { (night: [String: Any]) -> [String: Double] in
            var values: [String: Double] = [:]
            for (key, value) in night {
                if let number = value as? NSNumber {
                    values[key] = number.doubleValue
                }
            }
            return values
        }
    }

    /// La próxima vez que sea esa hora (como Sleep: si ya pasó, mañana).
    private func nextAlarmDate(minutes: Int) -> Date {
        let calendar = Calendar.current
        var parts = calendar.dateComponents([.year, .month, .day], from: Date())
        parts.hour = minutes / 60
        parts.minute = minutes % 60
        parts.second = 0
        var date = calendar.date(from: parts) ?? Date()
        if date.timeIntervalSinceNow < 60 {
            date = calendar.date(byAdding: .day, value: 1, to: date) ?? date
        }
        return date
    }

    private func minutes(of date: Date) -> Int {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        return (parts.hour ?? 7) * 60 + (parts.minute ?? 0)
    }

    private func clockText(minutes: Int) -> String {
        nextAlarmDate(minutes: minutes).formatted(date: .omitted, time: .shortened)
    }
}
