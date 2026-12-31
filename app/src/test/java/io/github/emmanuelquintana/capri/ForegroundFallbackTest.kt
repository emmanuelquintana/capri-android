package io.github.emmanuelquintana.capri

import android.content.pm.ServiceInfo
import org.junit.Assert.assertEquals
import org.junit.Test

/** 1.18.1: the foreground fallback never asks for every manifest type again (that is what failed the first time). */
class ForegroundFallbackTest {
    @Test fun android14UsesSpecialUseOnly() {
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE, Compat.fallbackForegroundType(34))
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE, Compat.fallbackForegroundType(36))
    }
    @Test fun android10To13UsesNoType() {
        assertEquals(0, Compat.fallbackForegroundType(29))
        assertEquals(0, Compat.fallbackForegroundType(33))
    }
    @Test fun olderUsesPlainCall() {
        assertEquals(-1, Compat.fallbackForegroundType(28))
        assertEquals(-1, Compat.fallbackForegroundType(24))
    }
}
