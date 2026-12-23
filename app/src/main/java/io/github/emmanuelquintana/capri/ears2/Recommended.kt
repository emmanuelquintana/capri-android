package io.github.emmanuelquintana.capri.ears2

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import io.github.emmanuelquintana.capri.CapriSettings
import io.github.emmanuelquintana.capri.Perf
import io.github.emmanuelquintana.capri.Store

/**
 * The settings that suit this phone (1.17): the engine tier and speech model for the neural ears, and the
 * performance mode. The startup popup lists only the rows where what is saved differs from what suits the phone.
 */
object Recommended {

    /** One row of the startup popup. */
    enum class Key { PERF, EARS }

    data class Profile(val tier: EngineTier, val asr: ModelPacks.Id /*PARAKEET or WHISPER*/, val perfMode: String /*"auto","lite","ultra"*/, val motion: String /*"auto","off"*/, val lowEnd: Boolean)

    /** Plain codes; the UI maps them to text. [current] is what is saved, [recommended] what suits the phone. */
    data class Row(val key: Key, val current: String, val recommended: String)

    /**
     * PURE (unit-testable). Best accuracy (Parakeet) on MEDIUM and MAX phones, the lighter Whisper on LIGHT ones.
     * Very modest phones get "ultra" with animations off, modest ones "lite".
     */
    fun compute(ramMb: Int, cores: Int, sdk: Int, is64Bit: Boolean, veryModest: Boolean, modest: Boolean): Profile {
        val tier = TierSelector.pick(ramMb, is64Bit, sdk)
        val asr = if (tier == EngineTier.LIGHT) ModelPacks.Id.WHISPER else ModelPacks.Id.PARAKEET
        val (perfMode, motion) = when {
            veryModest -> "ultra" to "off"
            modest -> "lite" to "auto"
            else -> "auto" to "auto"
        }
        return Profile(tier, asr, perfMode, motion, lowEnd = veryModest || modest)
    }

    /** The profile for this phone: RAM from ActivityManager, cores from Runtime, Build.*, and Perf's checks. */
    fun forDevice(context: Context): Profile {
        val am = context.getSystemService(ActivityManager::class.java)
        val mem = ActivityManager.MemoryInfo().also { am?.getMemoryInfo(it) }
        val ramMb = (mem.totalMem / (1024L * 1024L)).toInt()
        return compute(
            ramMb = ramMb,
            cores = Runtime.getRuntime().availableProcessors(),
            sdk = Build.VERSION.SDK_INT,
            is64Bit = Build.SUPPORTED_64_BIT_ABIS.isNotEmpty(),
            veryModest = Perf.veryModest(context),
            modest = Perf.modest(context),
        )
    }

    /** Only the rows whose saved value differs from the recommended one. */
    fun rows(context: Context, p: Profile = forDevice(context)): List<Row> {
        val out = mutableListOf<Row>()
        val savedPerf = Store(context).configString("perfMode") ?: "auto"
        if (savedPerf != p.perfMode) out += Row(Key.PERF, savedPerf, p.perfMode)
        if (Ears2.supported() && Ears2.appLang(context) != null) {
            val current = if (Ears2.selected(context) == ModelPacks.Id.WHISPER) "whisper" else "parakeet"
            val recommended = if (p.asr == ModelPacks.Id.WHISPER) "whisper" else "parakeet"
            if (current != recommended) out += Row(Key.EARS, current, recommended)
        }
        return out
    }

    /** Applies one recommended row. PERF sets perfMode and motion together (as in Ajustes); EARS sets the engine and tier. */
    fun apply(context: Context, key: Key, p: Profile = forDevice(context)) {
        when (key) {
            Key.PERF -> {
                CapriSettings.set(context, "perfMode", p.perfMode)
                CapriSettings.set(context, "motion", if (p.perfMode == "ultra") "off" else "auto")
            }
            Key.EARS -> {
                Ears2.select(context, whisper = p.asr == ModelPacks.Id.WHISPER)
                CapriSettings.set(context, "ears2Tier", p.tier.name.lowercase())
            }
        }
    }

    /** The "major.minor" of this app's version, from versionName ("1.17.0-beta" gives "1.17"). */
    private fun currentVersion(context: Context): String {
        val name = context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""
        return name.substringBefore('-').split('.').take(2).joinToString(".")
    }

    private fun settings(context: Context) = context.getSharedPreferences("app", Context.MODE_PRIVATE)

    /** The popup is due once per major.minor version: never seen yet, or seen in an older one. */
    fun due(context: Context): Boolean = settings(context).getString(SEEN_KEY, null) != currentVersion(context)

    fun markSeen(context: Context) {
        settings(context).edit().putString(SEEN_KEY, currentVersion(context)).apply()
    }

    /** "recommendedSeen2": the first key was marked silently for phones with nothing to change, so it shows again once. */
    private const val SEEN_KEY = "recommendedSeen2"
}
