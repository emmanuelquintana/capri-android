package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class OnboardingFlowTest {
    @Test fun lineOrder() {
        assertEquals(1, OnboardingFlow.after(0))
        assertEquals(5, OnboardingFlow.after(1))
        assertEquals(3, OnboardingFlow.after(5))
        assertEquals(4, OnboardingFlow.after(3))
        assertEquals(6, OnboardingFlow.after(4))
    }
    @Test fun backSteps() {
        assertEquals(4, OnboardingFlow.before(6))
        assertEquals(3, OnboardingFlow.before(4))
        assertEquals(5, OnboardingFlow.before(3))
        assertEquals(1, OnboardingFlow.before(5))
        assertEquals(0, OnboardingFlow.before(1))
        assertEquals(-1, OnboardingFlow.before(0))
    }
    @Test fun aiIsOffTheLine() {
        assertFalse(OnboardingFlow.flow.contains(2))
        assertEquals(1, OnboardingFlow.before(2))
        assertEquals(6, OnboardingFlow.before(2, aiDetour = true))
        assertEquals(3, OnboardingFlow.afterAi(aiDetour = false))
        assertEquals(6, OnboardingFlow.afterAi(aiDetour = true))
    }
    @Test fun positionInTheBar() {
        assertEquals(5, OnboardingFlow.position(6))
        assertEquals(0, OnboardingFlow.position(0))
        assertEquals(3, OnboardingFlow.position(3))
        assertEquals(5, OnboardingFlow.position(2, aiDetour = true))
    }
}
