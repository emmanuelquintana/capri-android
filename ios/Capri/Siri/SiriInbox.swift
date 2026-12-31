import CapriCore
import Foundation
import SwiftUI

/// Lo que piden Siri, los Atajos y el botón de acción (CapriIntents.swift; y capri://talk, capri://ask?text=… desde
/// RootView). La petición se guarda aquí hasta que ChatView la toma: así llega aunque la pestaña Chat aún no esté
/// en pantalla.
@MainActor
final class SiriInbox: ObservableObject {
    static let shared = SiriInbox()

    /// La petición que aún no ha tomado ChatView. Una nueva reemplaza a la anterior si nadie la tomó.
    @Published private(set) var pending: SiriRequest?

    /// Guarda la petición, cierra la hoja que hubiera encima y lleva la app a la pestaña Chat.
    func post(_ request: SiriRequest) {
        pending = request
        AppNavigator.shared.sheet = nil
        AppNavigator.shared.requestedTab = .chat
    }

    /// Devuelve la petición pendiente y la borra: una segunda llamada da nil.
    func take() -> SiriRequest? {
        let request = pending
        pending = nil
        return request
    }

    /// Espera a que el cerebro web (la página de la renderer, que atiende el chat) esté lista para recibir una pregunta.
    /// No hay ninguna señal de «listo» desde la página, así que esto es una espera: sondea el WebView cada 0.25 s
    /// hasta que existe y deja de cargar (o pasa `timeout`) y luego espera 0.7 s más, porque la página registra sus
    /// oyentes al cargar.
    static func waitForBrain(timeout: TimeInterval = 10) async {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            if let webView = CapriBridge.shared.webView, !webView.isLoading {
                break
            }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        try? await Task.sleep(nanoseconds: 700_000_000)
    }
}
