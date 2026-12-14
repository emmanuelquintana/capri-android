package io.github.emmanuelquintana.capri

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings

/**
 * (1.16) Banking apps (Nu, BBVA…) refuse to open while another app has an Accessibility service or
 * notification access switched on. Capri keeps all of that, but with a bank in front she steps aside:
 * her switches are turned off while the bank is open and back on the moment you leave it.
 *
 * Android only lets an app flip those switches with WRITE_SECURE_SETTINGS, which Capri gives herself once
 * from the phone (LocalAdb.kt, Wireless debugging; no computer, no other app). From a computer it also works:
 *   adb shell pm grant io.github.emmanuelquintana.capri android.permission.WRITE_SECURE_SETTINGS
 * Without it nothing here does anything and everything else works as before.
 * What was switched off is written down on disk first, so it's restored even if Capri closes meanwhile.
 */
object BankGuard {
    const val ADB = "adb shell pm grant io.github.emmanuelquintana.capri android.permission.WRITE_SECURE_SETTINGS"
    private const val PREF = "bankGuard"
    private const val KEY_ON = "on"
    private const val KEY_A11Y = "a11y"
    private const val KEY_LISTENER = "listener"
    private const val A11Y = "enabled_accessibility_services"
    private const val LISTENERS = "enabled_notification_listeners"

    /** No computer, no other app: Capri pairs with the phone's own Wireless debugging (LocalAdb.kt). */
    fun setup(a: android.app.Activity): String = LocalAdb.start(a)

    fun canToggle(c: Context) =
        c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == PackageManager.PERMISSION_GRANTED

    /** On by default once the permission is given; the app's switch can turn it off. */
    fun wanted(c: Context) = c.getSharedPreferences(PREF, 0).getBoolean(KEY_ON, true)
    fun setWanted(c: Context, on: Boolean) {
        c.getSharedPreferences(PREF, 0).edit().putBoolean(KEY_ON, on).apply()
        if (!on) leave(c)
    }

    fun active(c: Context) = canToggle(c) && wanted(c)

    /** True while her switches are off for a bank. */
    fun away(c: Context) = c.getSharedPreferences(PREF, 0).let { it.contains(KEY_A11Y) || it.contains(KEY_LISTENER) }

    private fun mine(c: Context, list: String) = list.split(':').filter { it.isNotBlank() }.filter {
        ComponentName.unflattenFromString(it)?.packageName == c.packageName
    }

    /** A bank came to the front: switch off her accessibility services and notification access. */
    fun enter(c: Context) {
        if (!active(c) || away(c)) return
        runCatching {
            val r = c.contentResolver
            val a11y = Settings.Secure.getString(r, A11Y).orEmpty()
            val lis = Settings.Secure.getString(r, LISTENERS).orEmpty()
            val myA = mine(c, a11y)
            val myL = mine(c, lis)
            if (myA.isEmpty() && myL.isEmpty()) return
            // written down first
            c.getSharedPreferences(PREF, 0).edit().apply {
                if (myA.isNotEmpty()) putString(KEY_A11Y, myA.joinToString(":"))
                if (myL.isNotEmpty()) putString(KEY_LISTENER, myL.joinToString(":"))
            }.commit()
            if (myA.isNotEmpty()) Settings.Secure.putString(r, A11Y, a11y.split(':').filter { it.isNotBlank() && it !in myA }.joinToString(":"))
            if (myL.isNotEmpty()) Settings.Secure.putString(r, LISTENERS, lis.split(':').filter { it.isNotBlank() && it !in myL }.joinToString(":"))
            Diag.add("I", "bank guard: accessibility/notification access off while the bank is open")
        }.onFailure { Diag.add("W", "bank guard: ${it.message}") }
    }

    /** The bank is gone (or Capri just started and found her switches still off): put them back. */
    fun leave(c: Context) {
        val p = c.getSharedPreferences(PREF, 0)
        if (!p.contains(KEY_A11Y) && !p.contains(KEY_LISTENER)) return
        runCatching {
            if (!canToggle(c)) return
            val r = c.contentResolver
            fun back(list: String, saved: String?) {
                if (saved.isNullOrEmpty()) return
                val now = Settings.Secure.getString(r, list).orEmpty().split(':').filter { it.isNotBlank() }
                Settings.Secure.putString(r, list, (now + saved.split(':').filter { it !in now }).joinToString(":"))
            }
            back(A11Y, p.getString(KEY_A11Y, null))
            back(LISTENERS, p.getString(KEY_LISTENER, null))
            p.edit().remove(KEY_A11Y).remove(KEY_LISTENER).commit()
            Diag.add("I", "bank guard: back on")
        }.onFailure { Diag.add("W", "bank guard back: ${it.message}") }
    }
}
