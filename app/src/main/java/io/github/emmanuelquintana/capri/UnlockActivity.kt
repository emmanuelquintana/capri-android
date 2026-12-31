package io.github.emmanuelquintana.capri

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * (1.17) The lock screen (AppLock.kt): the system's own prompt for your fingerprint, face or PIN, over a blank screen that shows nothing of Capri.
 * It only closes once the prompt is passed; back goes to the home screen (or, when asked from settings, just cancels). Android 9+ uses the
 * system's biometric prompt (with the phone's PIN as the way out on 10+); 8.x asks for the phone's PIN/pattern through the system's confirm screen.
 */
class UnlockActivity : Activity() {
    private var confirm = false
    private var asked = false
    private var signal: CancellationSignal? = null

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        confirm = intent.getBooleanExtra(EXTRA_CONFIRM, false)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        window.statusBarColor = Hud.INK
        window.navigationBarColor = Hud.INK
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Hud.INK)
            setPadding(48, 48, 48, 48)
        }
        box.addView(TextView(this).apply {
            text = getString(R.string.lock_screen_title)
            setTextColor(Hud.YELLOW); textSize = 22f; gravity = Gravity.CENTER
        })
        box.addView(TextView(this).apply {
            text = getString(R.string.lock_screen_how)
            setTextColor(Hud.PAPER_2); textSize = 14f; gravity = Gravity.CENTER
            setPadding(0, 24, 0, 32)
        })
        box.addView(android.widget.Button(this).apply {
            text = getString(R.string.lock_unlock)
            setOnClickListener { prompt() }
        })
        setContentView(FrameLayout(this).apply { addView(box, FrameLayout.LayoutParams(-1, -1)) })
    }

    override fun onResume() {
        super.onResume()
        // the prompt comes up by itself, once per time this screen is shown (a second one would stack over the first)
        if (!asked) { asked = true; window.decorView.post { if (!isFinishing) prompt() } }
    }

    override fun onPause() {
        super.onPause()
        runCatching { signal?.cancel() } // (1.18.1, Play vitals: SecurityException here closed the app)
        signal = null
        asked = false
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (confirm) { setResult(RESULT_CANCELED); finish() } else moveTaskToBack(true)
    }

    private fun passed() {
        if (confirm) {
            setResult(RESULT_OK)
        } else {
            AppLock.unlockNow()
        }
        finish()
    }

    @Suppress("DEPRECATION")
    private fun prompt() {
        if (!AppLock.canLock(this)) { // the phone lost its own lock: there is nothing to ask with, the lock turns itself off
            AppLock.setEnabled(this, false)
            Toast.makeText(this, R.string.lock_lost, Toast.LENGTH_LONG).show()
            passed(); return
        }
        signal?.cancel()
        if (Build.VERSION.SDK_INT >= 29) {
            val b = BiometricPrompt.Builder(this).setTitle(getString(R.string.lock_prompt_title)).setSubtitle(getString(R.string.lock_prompt_sub))
            if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            else b.setDeviceCredentialAllowed(true)
            val cs = CancellationSignal().also { signal = it }
            runCatching {
                b.build().authenticate(cs, mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) { passed() }
                    // an error or a cancel leaves the lock screen as it is: the button asks again
                })
            }.onFailure { Diag.add("W", "lock: prompt ${it.javaClass.simpleName}"); fallback() }
        } else fallback()
    }

    /** The system's PIN/pattern screen (Android 8.x, or when the prompt itself can't open). */
    private fun fallback() {
        val km = getSystemService(KeyguardManager::class.java)
        @Suppress("DEPRECATION")
        val i = km?.createConfirmDeviceCredentialIntent(getString(R.string.lock_prompt_title), getString(R.string.lock_prompt_sub)) ?: return
        @Suppress("DEPRECATION")
        startActivityForResult(i, 1)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 1 && resultCode == RESULT_OK) passed()
    }

    companion object { const val EXTRA_CONFIRM = "confirm" }
}
