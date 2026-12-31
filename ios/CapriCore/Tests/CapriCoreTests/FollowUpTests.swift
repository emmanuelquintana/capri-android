import XCTest
@testable import CapriCore

/// Los mismos casos que app/src/test/.../FollowUpTest.kt (la versión de Android).
final class FollowUpTests: XCTestCase {
    func testWindowLengthFollowsTheSetting() {
        XCTAssertEqual(FollowUp.windowMs(setting: "off", lastSpoken: "hola"), 0)
        XCTAssertEqual(FollowUp.windowMs(setting: "short", lastSpoken: "hola"), 5_000)
        XCTAssertEqual(FollowUp.windowMs(setting: "normal", lastSpoken: "hola"), 8_000)
        XCTAssertEqual(FollowUp.windowMs(setting: "long", lastSpoken: "hola"), 12_000)
        // falta o no se entiende: normal
        XCTAssertEqual(FollowUp.windowMs(setting: nil, lastSpoken: "hola"), 8_000)
        XCTAssertEqual(FollowUp.windowMs(setting: "bogus", lastSpoken: "hola"), 8_000)
    }

    func testAQuestionAddsFourSeconds() {
        XCTAssertEqual(FollowUp.windowMs(setting: "normal", lastSpoken: "¿Qué hora es?"), 12_000)
        XCTAssertEqual(FollowUp.windowMs(setting: "short", lastSpoken: "Son las tres?"), 9_000)
        XCTAssertEqual(FollowUp.windowMs(setting: "off", lastSpoken: "¿Seguimos?"), 0)
        XCTAssertEqual(FollowUp.windowMs(setting: "normal", lastSpoken: "Son las tres."), 8_000)
    }

    func testOpensOnlyAfterAVoiceAnswerToAVoiceRequest() {
        func ms(setting: String? = "normal", answer: Bool = true, byVoice: Bool = true, live: Bool = false,
                screenOn: Bool = true, restricted: Bool = false) -> Int {
            FollowUp.answerMs(setting: setting, lastSpoken: "Listo.", answer: answer, askedByVoice: byVoice,
                              live: live, screenOn: screenOn, restricted: restricted)
        }
        XCTAssertEqual(ms(), 8_000)
        // no es una respuesta (un aviso, un recordatorio, una frase suelta)
        XCTAssertEqual(ms(answer: false), 0)
        // no se pidió en voz (escrito en el chat)
        XCTAssertEqual(ms(byVoice: false), 0)
        // la llamada en vivo ya escucha
        XCTAssertEqual(ms(live: true), 0)
        // pantalla apagada
        XCTAssertEqual(ms(screenOn: false), 0)
        // modo de ahorro o de juego
        XCTAssertEqual(ms(restricted: true), 0)
        // el ajuste apagado
        XCTAssertEqual(ms(setting: "off"), 0)
    }

    func testABargeInChangeOpensAtLeastEightSeconds() {
        XCTAssertEqual(FollowUp.changeMs(setting: "off", lastSpoken: "Listo.", live: false, screenOn: true, restricted: false), 8_000)
        XCTAssertEqual(FollowUp.changeMs(setting: "short", lastSpoken: "Listo.", live: false, screenOn: true, restricted: false), 8_000)
        XCTAssertEqual(FollowUp.changeMs(setting: "long", lastSpoken: "Listo.", live: false, screenOn: true, restricted: false), 12_000)
        XCTAssertEqual(FollowUp.changeMs(setting: "normal", lastSpoken: "Listo.", live: true, screenOn: true, restricted: false), 0)
        XCTAssertEqual(FollowUp.changeMs(setting: "normal", lastSpoken: "Listo.", live: false, screenOn: false, restricted: false), 0)
        XCTAssertEqual(FollowUp.changeMs(setting: "normal", lastSpoken: "Listo.", live: false, screenOn: true, restricted: true), 0)
    }

    func testDismissWordsCloseTheWindowInEveryLanguage() {
        let words = ["gracias", "nada", "nada más", "eso es todo", "ya", "ok", "vale", "no", "déjalo así",
                     "thanks", "thank you", "nothing", "that's all", "merci", "rien", "c'est tout", "obrigado", "só isso",
                     "danke", "nichts", "das wars", "grazie", "niente", "basta così", "спасибо", "ничего",
                     "cảm ơn", "không có gì", "ありがとう", "なんでもない"]
        for word in words {
            XCTAssertTrue(FollowUp.isDismiss(word), word)
        }
        XCTAssertTrue(FollowUp.isDismiss("Gracias!"))
        XCTAssertTrue(FollowUp.isDismiss("¡Eso es todo!"))
    }

    func testALongerSentenceIsNotADismissal() {
        XCTAssertFalse(FollowUp.isDismiss("no quiero nada de eso ahora mismo ya"))
        XCTAssertFalse(FollowUp.isDismiss("gracias por la receta"))
        XCTAssertFalse(FollowUp.isDismiss(""))
    }

    func testAcceptsAShortRequestAndRejectsNoise() {
        XCTAssertTrue(FollowUp.accepts("qué hora es", ownSpoken: "Son las tres."))
        XCTAssertFalse(FollowUp.accepts("sí", ownSpoken: "Claro."))     // dos letras
        XCTAssertFalse(FollowUp.accepts("ok", ownSpoken: "Claro."))
        XCTAssertFalse(FollowUp.accepts("", ownSpoken: "Claro."))
    }

    func testAcceptsUpToFourteenWords() {
        let fourteen = (1...14).map { _ in "palabra" }.joined(separator: " ")
        let fifteen = (1...15).map { _ in "palabra" }.joined(separator: " ")
        XCTAssertTrue(FollowUp.accepts(fourteen, ownSpoken: "Claro."))
        XCTAssertFalse(FollowUp.accepts(fifteen, ownSpoken: "Claro."))
    }

    func testRejectsHerOwnVoiceComingBack() {
        XCTAssertFalse(FollowUp.accepts("hola como estas hoy", ownSpoken: "Hola, ¿cómo estás hoy, Emma?"))
        XCTAssertTrue(FollowUp.accepts("pon música de jazz", ownSpoken: "Hola, ¿cómo estás hoy, Emma?"))
    }
}
