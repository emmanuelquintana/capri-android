package io.github.emmanuelquintana.capri

import android.media.AudioDeviceInfo
import org.junit.Assert.*
import org.junit.Test

class AudioRoutesTest {
    @Test fun headsetInputsBeatBuiltInAndWiredBeatsBluetooth() {
        assertEquals(0, AudioRoutes.priority(AudioDeviceInfo.TYPE_BUILTIN_MIC))
        assertTrue(AudioRoutes.priority(AudioDeviceInfo.TYPE_BLUETOOTH_SCO) > 0)
        assertTrue(AudioRoutes.priority(AudioDeviceInfo.TYPE_BLE_HEADSET) > 0)
        assertTrue(AudioRoutes.priority(AudioDeviceInfo.TYPE_WIRED_HEADSET) > AudioRoutes.priority(AudioDeviceInfo.TYPE_BLUETOOTH_SCO))
        assertTrue(AudioRoutes.priority(AudioDeviceInfo.TYPE_USB_HEADSET) > AudioRoutes.priority(AudioDeviceInfo.TYPE_BLUETOOTH_SCO))
    }
}
