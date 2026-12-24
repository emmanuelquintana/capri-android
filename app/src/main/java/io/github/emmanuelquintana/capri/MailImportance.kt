package io.github.emmanuelquintana.capri

import java.text.Normalizer

/**
 * (1.17, Emma: "que Capri se vincule a Gmail y avise de los correos importantes") Decides, on the phone and
 * from the notice's sender and subject only, whether a mail notification sounds important. Nothing is read
 * from the mailbox itself and nothing leaves the device: no Google permission is needed.
 */
internal object MailImportance {
    /** Mail apps whose notices are looked at (Gmail first). */
    val MAIL_APPS = setOf(
        "com.google.android.gm", "com.google.android.gm.lite", "com.microsoft.office.outlook",
        "com.yahoo.mobile.client.android.mail", "ch.protonmail.android", "me.proton.android.mail",
        "com.samsung.android.email.provider", "com.android.email", "com.fastmail.android",
        "com.my.mail", "com.tutanota.mail", "de.tutao.tutanota", "me.bluemail.mail",
    )

    private val PROMO = listOf(
        "oferta", "descuento", "promo", "rebaja", "newsletter", "boletin", "suscri", "unsubscribe", "darse de baja",
        "% off", "sale", "deal", "coupon", "cupon", "black friday", "cyber monday", "gratis", "free shipping",
        "soldes", "reduction", "desconto", "angebot", "rabatt", "sconto", "offerta", "скидк", "акци", "セール", "割引",
    )

    private val IMPORTANT = listOf(
        "urgente", "urgent", "importante", "important", "accion requerida", "action required", "required", "requerido",
        "factura", "invoice", "recibo", "receipt", "pago", "payment", "cobro", "charge", "vence", "vencimiento", "expires",
        "expira", "due ", "deadline", "plazo", "fecha limite", "ultimo aviso", "final notice", "reminder", "recordatorio",
        "codigo", "code", "verifica", "verification", "verify", "seguridad", "security", "alerta", "alert",
        "contrasena", "password", "inicio de sesion", "sign-in", "sign in", "acceso", "suspend", "suspendid", "bloquead",
        "entrevista", "interview", "cita ", "appointment", "reunion", "meeting", "invitacion", "invitation", "calendar",
        "pedido", "order", "envio", "shipped", "entrega", "delivery", "delivered", "tracking", "paquete", "package",
        "contrato", "contract", "boleto", "ticket", "vuelo", "flight", "reserva", "booking", "reservation",
        "banco", "bank", "transferencia", "transfer", "deposito", "deposit", "impuesto", "tax", "sat ", "hacienda",
        "examen", "exam", "tarea", "assignment", "calificacion", "grade", "beca", "scholarship", "inscripcion", "enrol",
        "facture", "paiement", "rendez-vous", "rechnung", "zahlung", "termin", "fattura", "pagamento", "appuntamento",
        "fatura", "consulta", "счёт", "счет", "оплата", "срочно", "請求", "支払", "緊急", "重要",
        "hoja de vida", "oferta de trabajo", "job offer", "tu solicitud", "your application", "aplicacion",
    )

    /** Money words of a bank (plain): a mail that sounds like one is never kept for a reply (CapriNotifications.keepForMailReply). */
    private val BANKY = listOf(
        "banco", "bank", "banca", "banque", "bancaria", "bancario", "bbva", "santander", "bancolombia", "bancomer",
        "banorte", "nubank", "iban", "tarjeta", "credit", "debit", "saldo", "balance", "transferencia", "transfer",
        "cajero", "cuenta bancaria", "bank account", "deposito", "deposit", "retiro", "withdraw", "virement",
        "bonifico", "uberweisung", "kontoauszug", "банк", "перевод", "銀行", "振込",
    )

    /** Lower case without accents, so «Código» matches «codigo». */
    fun plain(text: String): String =
        Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "")

    /** True when the sender or the subject sounds important and does not look like an ad. */
    fun isImportant(sender: String, subject: String): Boolean {
        val text = " " + plain("$sender $subject") + " "
        if (text.isBlank()) return false
        val important = IMPORTANT.any { text.contains(it) }
        val promo = PROMO.any { text.contains(it) }
        // «Pedido enviado» next to «20% off»: an ad shouting; a payment word alone beats a promo word
        return important && !promo
    }

    /** True when the sender or the subject has a bank's words (see BANKY): such a mail is never kept for a reply. */
    fun looksBanky(sender: String, subject: String): Boolean {
        val text = plain("$sender $subject")
        return BANKY.any { text.contains(it) }
    }
}
