package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ParcelAppsTest {
    @Test fun carriersAndShopsAreKept() {
        assertTrue(ParcelApps.isShipping("com.fedex.ida.android"))
        assertTrue(ParcelApps.isShipping("com.amazon.mShop.android.shopping"))
        assertTrue(ParcelApps.mayBeParcel("com.fedex.ida.android", ""))
    }

    @Test fun wordsAboutAShipmentAreKept() {
        assertTrue(ParcelApps.mayBeParcel("com.google.android.gm", "Tu pedido sale hoy a reparto"))
        assertTrue(ParcelApps.mayBeParcel("com.whatsapp", "Tu paquete llega mañana"))
    }

    @Test fun otherNoticesAreDropped() {
        assertFalse(ParcelApps.mayBeParcel("com.example.game", "Tu energía está llena"))
        assertFalse(ParcelApps.isShipping("com.example.groups"))
        assertFalse(ParcelApps.isShipping("com.example.setups"))
    }
}
