package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CarModeTest {
    private val own = "io.github.emmanuelquintana.capri"

    @Test fun startsOnlyWhenEnabledAndAChosenDeviceIsConnected() {
        assertTrue(CarModeRules.shouldStart(true, setOf("bt:Car"), setOf("bt:Car")))
        assertTrue(CarModeRules.shouldStart(true, setOf("bt:Car", "bt:Other"), setOf("bt:Other")))
        assertFalse(CarModeRules.shouldStart(false, setOf("bt:Car"), setOf("bt:Car")))
        assertFalse(CarModeRules.shouldStart(true, emptySet(), setOf("bt:Car")))
        assertFalse(CarModeRules.shouldStart(true, setOf("bt:Car"), setOf("bt:Phone")))
        assertFalse(CarModeRules.shouldStart(true, setOf("bt:Car"), emptySet()))
    }

    @Test fun messagesAreReadInTheCarOrWhenAnsweringAnywhereIsOn() {
        assertTrue(CarModeRules.readsMessages(true, false))
        assertTrue(CarModeRules.readsMessages(false, true))
        assertTrue(CarModeRules.readsMessages(true, true))
        assertFalse(CarModeRules.readsMessages(false, false))
    }

    @Test fun messagesFromAppsAreRead() {
        assertTrue(CarModeRules.isMessage("msg", false, false, false, false, false, "com.whatsapp", own))
        assertTrue(CarModeRules.isMessage(null, true, false, false, false, false, "org.telegram.messenger", own))
        assertTrue(CarModeRules.isMessage("msg", true, false, false, false, false, "com.whatsapp", own))
    }

    @Test fun banksOngoingSummariesMediaAndOwnNoticesAreNotMessages() {
        assertFalse(CarModeRules.isMessage("msg", true, true, false, false, false, "com.bank.app", own))
        assertFalse(CarModeRules.isMessage("msg", true, false, true, false, false, "com.whatsapp", own))
        assertFalse(CarModeRules.isMessage("msg", true, false, false, true, false, "com.whatsapp", own))
        assertFalse(CarModeRules.isMessage("msg", true, false, false, false, true, "com.spotify.music", own))
        assertFalse(CarModeRules.isMessage("msg", true, false, false, false, false, own, own))
    }

    @Test fun otherNoticesAreNotMessages() {
        assertFalse(CarModeRules.isMessage("email", false, false, false, false, false, "com.google.android.gm", own))
        assertFalse(CarModeRules.isMessage("promo", false, false, false, false, false, "com.shop.app", own))
        assertFalse(CarModeRules.isMessage(null, false, false, false, false, false, "com.shop.app", own))
    }

    @Test fun inboxKeepsTheNewestTenOldestFirst() {
        val now = 10_000_000_000L
        val items = (0 until 12).map { now - (12 - it) * 1_000L }
        assertEquals((2..11).toList(), CarModeRules.trimInbox(items, now))
        assertEquals(listOf(10, 11), CarModeRules.trimInbox(items, now, max = 2))
    }

    @Test fun inboxDropsWhatIsOlderThanTwoHours() {
        val now = 10_000_000_000L
        val hour = 3_600_000L
        val items = listOf(now - 3 * hour, now - 2 * hour - 1, now - 60_000L, now - 1_000L)
        assertEquals(listOf(2, 3), CarModeRules.trimInbox(items, now))
        assertEquals(emptyList<Int>(), CarModeRules.trimInbox(emptyList(), now))
    }

    @Test fun onlyBluetoothAudioTypesAreCarDevices() {
        assertTrue(BluetoothWatch.isBluetoothType(8)) // A2DP
        assertTrue(BluetoothWatch.isBluetoothType(7)) // SCO
        assertTrue(BluetoothWatch.isBluetoothType(26)) // BLE headset
        assertTrue(BluetoothWatch.isBluetoothType(27)) // BLE speaker
        assertFalse(BluetoothWatch.isBluetoothType(2)) // built-in speaker
        assertFalse(BluetoothWatch.isBluetoothType(3)) // wired headset
        assertFalse(BluetoothWatch.isBluetoothType(0))
    }
}
