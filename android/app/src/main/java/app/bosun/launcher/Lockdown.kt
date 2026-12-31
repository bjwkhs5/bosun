package app.bosun.launcher

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.UserManager
import android.provider.Telephony
import android.telecom.TelecomManager
import android.webkit.WebView

class OwnerReceiver : DeviceAdminReceiver()

/**
 * True lockdown. Only works when Bosun is the device owner, which
 * android/lock-phone.sh sets up on a freshly reset phone. On any other phone
 * every call here does nothing and Bosun-only mode just hides apps.
 *
 * Other apps are hidden as if uninstalled, but keep their data. The few Android
 * won't hide are suspended: they can't be opened or show notifications. Factory
 * reset is deliberately left available, as the way out if Bosun ever breaks.
 */
class Lockdown(private val context: Context) {
    private val policy = context.getSystemService(DevicePolicyManager::class.java)
    private val admin = ComponentName(context, OwnerReceiver::class.java)

    private val prefs = context.getSharedPreferences("lockdown", Context.MODE_PRIVATE)

    /** Hidden apps vanish from every list Android gives us, so remember them. */
    private var hidden: Set<String>
        get() = prefs.getStringSet("hidden", null).orEmpty()
        set(value) = prefs.edit().putStringSet("hidden", value).apply()

    val available: Boolean get() = policy.isDeviceOwnerApp(context.packageName)

    /** Makes every package in [installed] except [allowed] vanish, and keeps Bosun as home. */
    @Synchronized
    fun lock(installed: Set<String>, allowed: Set<String>) {
        if (!available) return
        val keep = allowed + essentials()
        show(hidden.filter { it in keep })
        // Hiding the text message app would lose incoming texts for good.
        // Blocking it instead keeps them for later.
        val texts = Telephony.Sms.getDefaultSmsPackage(context)
        val stubborn = (installed - keep).filter { it == texts || !hide(it) }
        suspend(installed.filter { it in keep }, false)
        suspend(stubborn, true)

        val home = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addCategory(Intent.CATEGORY_DEFAULT)
        }
        policy.clearPackagePersistentPreferredActivities(admin, context.packageName)
        policy.addPersistentPreferredActivity(
            admin, home, ComponentName(context, HomeActivity::class.java)
        )
        // Safe mode would start the phone without Bosun.
        policy.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
    }

    @Synchronized
    fun unlock(installed: Set<String>) {
        if (!available) return
        show(hidden)
        suspend(installed.toList(), false)
        policy.clearPackagePersistentPreferredActivities(admin, context.packageName)
        policy.clearUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
    }

    private fun hide(name: String): Boolean {
        if (!policy.setApplicationHidden(admin, name, true)) return false
        hidden = hidden + name
        return true
    }

    private fun show(names: Collection<String>) {
        names.forEach { policy.setApplicationHidden(admin, it, false) }
        hidden = hidden - names.toSet()
    }

    /** Gives up device ownership for good, so Bosun can be uninstalled. */
    @Suppress("DEPRECATION")
    fun remove(installed: Set<String>) {
        if (!available) return
        unlock(installed)
        policy.clearDeviceOwnerApp(context.packageName)
    }

    /** Android refuses to suspend some system apps. It skips those by itself. */
    private fun suspend(packages: List<String>, suspended: Boolean) {
        if (packages.isNotEmpty()) {
            policy.setPackagesSuspended(admin, packages.toTypedArray(), suspended)
        }
    }

    /**
     * Never blocked, only left out of the app list: calling (including emergency
     * calls), the file picker, the browser that Bosun's links open in, and the
     * Play Store, which delivers security fixes for the web engine Bosun runs on.
     */
    private fun essentials(): Set<String> {
        val pickers = context.packageManager.queryIntentActivities(
            Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 0
        ).map { it.activityInfo.packageName }
        val browser = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .resolveActivity(context.packageManager)?.packageName
        return (pickers + listOfNotNull(
            context.packageName,
            browser,
            "com.android.vending",
            context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage,
            WebView.getCurrentWebViewPackage()?.packageName,
        )).toSet()
    }
}
