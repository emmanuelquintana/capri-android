package io.github.emmanuelquintana.capri.ears2

/** Nivel de motor de reconocimiento, de menos a más exigente en memoria y CPU. */
enum class EngineTier { LIGHT, MEDIUM, MAX }

/** Elige el nivel de motor según la memoria y la arquitectura del dispositivo. */
object TierSelector {

    /**
     * Reglas, en este orden:
     * 1. Si hay [forced], ese nivel gana siempre.
     * 2. MAX si hay al menos 7500 MB de RAM, un sistema de 64 bits y SDK 29 o superior.
     * 3. MEDIUM si hay al menos 3500 MB de RAM y un sistema de 64 bits.
     * 4. LIGHT en cualquier otro caso.
     */
    fun pick(ramMb: Int, is64Bit: Boolean, sdk: Int, forced: EngineTier? = null): EngineTier {
        forced?.let { return it }
        return when {
            ramMb >= 7500 && is64Bit && sdk >= 29 -> EngineTier.MAX
            ramMb >= 3500 && is64Bit -> EngineTier.MEDIUM
            else -> EngineTier.LIGHT
        }
    }
}
