package app.bosun.launcher

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.telecom.TelecomManager
import android.webkit.WebView

class OwnerReceiver : DeviceAdminReceiver()

/**
 * True lockdown. Only works when Bosun is the device owner, which
 * android/lock-phone.sh sets up on a freshly reset phone. On any other phone
 * every call here does nothing and work-only mode just hides apps.
 *
 * Blocked apps are suspended: they stay installed with their data, but can't be
 * opened or show notifications. Factory reset is deliberately left available.
 */
class Lockdown(private val context: Context) {
    private val policy = context.getSystemService(DevicePolicyManager::class.java)
    private val admin = ComponentName(context, OwnerReceiver::class.java)

    /** What was last applied, so returning home doesn't redo it every time. */
    private var applied: Pair<Set<String>, Set<String>>? = null

    val available: Boolean get() = policy.isDeviceOwnerApp(context.packageName)

    /** Blocks every package in [installed] except [allowed], and keeps Bosun as home. */
    fun lock(installed: Set<String>, allowed: Set<String>) {
        if (!available) return
        val keep = allowed + essentials()
        if (applied == installed to keep) return
        suspend(installed.filter { it in keep }, false)
        suspend(installed.filter { it !in keep }, true)
        val home = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addCategory(Intent.CATEGORY_DEFAULT)
        }
        policy.clearPackagePersistentPreferredActivities(admin, context.packageName)
        policy.addPersistentPreferredActivity(
            admin, home, ComponentName(context, HomeActivity::class.java)
        )
        applied = installed to keep
    }

    fun unlock(installed: Set<String>) {
        if (!available || applied == installed to emptySet<String>()) return
        suspend(installed.toList(), false)
        policy.clearPackagePersistentPreferredActivities(admin, context.packageName)
        applied = installed to emptySet()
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

    /** Calling, the file picker and the web engine, which Bosun itself relies on. */
    private fun essentials(): Set<String> {
        val pickers = context.packageManager.queryIntentActivities(
            Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 0
        ).map { it.activityInfo.packageName }
        return (pickers + listOfNotNull(
            context.packageName,
            context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage,
            WebView.getCurrentWebViewPackage()?.packageName,
        )).toSet()
    }
}
