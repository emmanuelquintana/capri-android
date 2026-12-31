package io.github.emmanuelquintana.capri

/**
 * (1.18, «Seguir mis paquetes») a cheap filter before a notice goes to the page: a carrier's or shop's app, or words that
 * talk about a shipment. Mirrors the sets in assets/android/parcels-core.js; the page makes the real decision.
 */
internal object ParcelApps {
    /** Carriers and shops, by a segment of the package name (com.fedex.ida.android → fedex). */
    private val SHIP_SEGMENTS = setOf(
        "dhl", "fedex", "ups", "estafeta", "correos", "usps", "aliexpress", "temu", "shein", "17track",
        "cainiao", "shopee", "redpack", "paquetexpress", "mercadolibre", "mshop", "shopping",
    )

    /** Words that talk about a shipment, in the 9 languages (the same list as SHIP_WORDS in parcels-core.js). */
    private val SHIP_WORDS = Regex(
        "env[ií]o|paquete|pedido|entrega|rastreo|gu[ií]a de|tracking|shipped|shipment|out for delivery|delivered|package|" +
            "parcel|your order|colis|livraison|paket|lieferung|pacco|consegna|encomenda|посылк|доставк|đơn hàng|荷物|配達|" +
            "a reparto|llega hoy|sale hoy",
        RegexOption.IGNORE_CASE,
    )

    /** True for a carrier's or shop's app, whatever the notice says. */
    fun isShipping(pkg: String): Boolean = pkg.lowercase().split('.').any { it in SHIP_SEGMENTS }

    /** Whether a notice is worth handing to the page: a shipping app, or a title/text that talks about a shipment. */
    fun mayBeParcel(pkg: String, text: String): Boolean = isShipping(pkg) || SHIP_WORDS.containsMatchIn(text)
}
