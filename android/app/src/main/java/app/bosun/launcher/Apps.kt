package app.bosun.launcher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.LauncherApps
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Process
import android.provider.MediaStore
import android.provider.Telephony
import android.telecom.TelecomManager

/** A tile: an installed app, or (when [path] is set) a page inside Bosun. */
data class App(
    val id: String,
    val label: String,
    val icon: Drawable,
    val component: ComponentName? = null,
    val path: String? = null,
)

const val DOCK_SIZE = 4

/** Set by the Mac (manage-phone.sh) to ask for the lockdown controls. */
@Volatile
var manageRequested = false

/** While true, every app is back so the user can choose which ones to allow. */
@Volatile
var managing = false

/** Installed apps and the user's dock and hiding choices. Works offline. */
class Apps(private val context: Context) {
    private val launcherApps = context.getSystemService(LauncherApps::class.java)
    private val lockdown = Lockdown(context)
    private val prefs = context.getSharedPreferences("dock", Context.MODE_PRIVATE)

    /** What [isHidden] starts from. Filled in by [load]. */
    @Volatile
    private var hiddenByDefault = emptySet<String>()

    /** Loads labels and icons, so call it off the main thread. */
    fun load(): List<App> {
        val installed = launcherApps.getActivityList(null, Process.myUserHandle())
            .filter { it.componentName.packageName != context.packageName }
            .map {
                App(
                    it.componentName.flattenToString(),
                    it.label.toString(),
                    it.getBadgedIcon(0),
                    component = it.componentName,
                )
            }
        hiddenByDefault = defaultHidden(installed)
        enforce(installed)
        return (installed + bosunPages()).sortedBy { it.label.lowercase() }
    }

    private fun bosunPages() = listOf(
        Triple("Hub", R.drawable.ic_hub, HUB_PATH),
        Triple("Deals", R.drawable.ic_deals, "/outreach/deals"),
        Triple("Contacts", R.drawable.ic_contacts, "/outreach/subscribers"),
        Triple("Calendar", R.drawable.ic_calendar, "/outreach/calendar"),
        Triple("Cloud", R.drawable.ic_cloud, "/outreach/media"),
        Triple("Projects", R.drawable.ic_projects, "/outreach/projects"),
    ).map { (label, icon, path) ->
        App("bosun:$path", label, context.getDrawable(icon)!!, path = path)
    }

    fun open(component: ComponentName) =
        launcherApps.startMainActivity(component, Process.myUserHandle(), null, null)

    fun showInfo(component: ComponentName) =
        launcherApps.startAppDetailsActivity(component, Process.myUserHandle(), null, null)

    // Hiding only tidies the list. The app stays installed and keeps working.

    fun isHidden(app: App): Boolean = when {
        bosunOnly -> !alwaysAllowed(app) && app.id !in ids("extras")
        app.id in ids("hidden") -> true
        app.id in ids("shown") -> false
        else -> app.id in hiddenByDefault
    }

    fun setHidden(app: App, hidden: Boolean) {
        if (bosunOnly) {
            prefs.edit()
                .putStringSet(
                    "extras", if (hidden) ids("extras") - app.id else ids("extras") + app.id
                )
                .apply()
            return
        }
        val (add, remove) = if (hidden) "hidden" to "shown" else "shown" to "hidden"
        prefs.edit()
            .putStringSet(add, ids(add) + app.id)
            .putStringSet(remove, ids(remove) - app.id)
            .apply()
    }

    private fun ids(key: String): Set<String> = prefs.getStringSet(key, null).orEmpty()

    // Bosun-only mode: nothing but Bosun appears, so newly installed apps stay
    // out too. Where Bosun is the device owner they are blocked as well, and the
    // mode starts out on.

    val bosunOnly: Boolean get() = prefs.getBoolean("bosun_only", canLock)
    val canLock: Boolean get() = lockdown.available

    /** Nothing on the phone itself can loosen this. Only the Mac can. */
    val sealed: Boolean get() = canLock && bosunOnly && !managing

    /** Settings stays, or a phone that lost Wi-Fi could never get it back. */
    fun alwaysAllowed(app: App): Boolean =
        app.path != null || app.component?.packageName == "com.android.settings"

    fun setBosunOnly(on: Boolean, all: List<App>) {
        prefs.edit().putBoolean("bosun_only", on).apply()
        enforce(all)
    }

    fun allowExtras(chosen: List<App>, all: List<App>) {
        prefs.edit().putStringSet("extras", chosen.map { it.id }.toSet()).apply()
        enforce(all)
    }

    fun removeLockdown(all: List<App>) {
        prefs.edit().putBoolean("bosun_only", false).apply()
        lockdown.remove(packagesOf(all))
    }

    fun enforce(all: List<App>) {
        if (bosunOnly && !managing) lockdown.lock(packagesOf(all), packagesOf(all.filterNot(::isHidden)))
        else lockdown.unlock(packagesOf(all))
    }

    private fun packagesOf(apps: List<App>) =
        apps.mapNotNull { it.component?.packageName }.toSet()

    /** Music, maps and calculators, plus the apps Bosun's own pages replace. */
    private fun defaultHidden(installed: List<App>): Set<String> {
        val byCategory = listOf(
            Intent.CATEGORY_APP_MUSIC,
            Intent.CATEGORY_APP_MAPS,
            Intent.CATEGORY_APP_CALCULATOR,
            Intent.CATEGORY_APP_CONTACTS,
            Intent.CATEGORY_APP_CALENDAR,
            Intent.CATEGORY_APP_FILES,
        ).flatMap { category ->
            context.packageManager
                .queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category), 0)
                .map { ComponentName(it.activityInfo.packageName, it.activityInfo.name) }
        }.map { it.flattenToString() }
        // Apps that don't declare a category.
        val byPackage = installed
            .filter { it.component?.packageName in HIDDEN_PACKAGES }
            .map { it.id }
        return (byCategory + byPackage).toSet()
    }

    // Dock

    fun dock(all: List<App>): List<App> {
        val saved = prefs.getString("apps", null)
            ?: return if (bosunOnly) BOSUN_DOCK.mapNotNull { path ->
                all.firstOrNull { it.path == path }
            } else defaultPackages().mapNotNull { pkg ->
                all.firstOrNull { it.component?.packageName == pkg && !isHidden(it) }
            }.distinct().take(DOCK_SIZE)
        return saved.split("\n").mapNotNull { id -> all.firstOrNull { it.id == id } }
            .filterNot { bosunOnly && isHidden(it) }
    }

    fun saveDock(apps: List<App>) {
        prefs.edit().putString("apps", apps.joinToString("\n") { it.id }).apply()
    }

    private fun defaultPackages(): List<String> = listOfNotNull(
        context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage,
        Telephony.Sms.getDefaultSmsPackage(context),
        handlerOf(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)),
        handlerOf(
            Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
                .addCategory(Intent.CATEGORY_BROWSABLE)
        ),
    )

    private fun handlerOf(intent: Intent): String? =
        intent.resolveActivity(context.packageManager)?.packageName

    private companion object {
        val BOSUN_DOCK =
            listOf(HUB_PATH, "/outreach/deals", "/outreach/calendar", "/outreach/subscribers")
        val HIDDEN_PACKAGES = setOf(
            "com.google.android.apps.youtube.music",
            "com.spotify.music",
            "com.google.android.apps.maps",
            "com.google.android.calculator",
            "com.oneplus.calculator",
            "com.coloros.calculator",
            "com.google.android.contacts",
            "com.google.android.calendar",
            "com.google.android.apps.nbu.files",
            "com.google.android.documentsui",
            "com.oneplus.filemanager",
            "com.coloros.filemanager",
        )
    }
}
