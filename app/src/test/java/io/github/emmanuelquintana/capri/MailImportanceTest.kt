package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MailImportanceTest {
    @Test fun important() {
        assertTrue(MailImportance.isImportant("Banco Nu", "Tu código de verificación"))
        assertTrue(MailImportance.isImportant("Ana", "URGENTE: la reunión es hoy"))
        assertTrue(MailImportance.isImportant("Amazon", "Your order has shipped"))
        assertTrue(MailImportance.isImportant("RH", "Entrevista de trabajo mañana"))
    }

    @Test fun adsAndNoise() {
        assertFalse(MailImportance.isImportant("Tienda", "50% off este fin, gran oferta"))
        assertFalse(MailImportance.isImportant("Blog", "Newsletter de la semana"))
        assertFalse(MailImportance.isImportant("Juan", "jaja mira este meme"))
        assertFalse(MailImportance.isImportant("", ""))
    }

    @Test fun accents() {
        assertTrue(MailImportance.isImportant("Luz", "Factura próxima a vencer"))
    }

    @Test fun banksAreFlagged() {
        assertTrue(MailImportance.looksBanky("Banco Nu", "Hola"))
        assertTrue(MailImportance.looksBanky("Ana", "Transferencia recibida"))
        assertTrue(MailImportance.looksBanky("BBVA", "Tu estado de cuenta"))
        assertTrue(MailImportance.looksBanky("Tu tarjeta", "Compra aprobada"))
    }

    @Test fun ordinaryMailIsNotBanky() {
        assertFalse(MailImportance.looksBanky("Ana", "Nos vemos mañana"))
        assertFalse(MailImportance.looksBanky("Amazon", "Your order has shipped"))
        assertFalse(MailImportance.looksBanky("", ""))
    }
}
