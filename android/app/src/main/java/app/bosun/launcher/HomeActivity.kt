package app.bosun.launcher

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.LauncherApps
import android.os.Bundle
import android.os.UserHandle
import android.os.SystemClock
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.widget.BaseAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.concurrent.thread

private const val REFRESH_AFTER_MS = 5 * 60_000L

/** The home screen: the live hub, a dock, and a searchable list of every app. */
class HomeActivity : Activity() {
    private lateinit var apps: Apps
    private lateinit var hub: HubWebView
    private lateinit var home: View
    private lateinit var offline: View
    private lateinit var notConnected: View
    private lateinit var dock: LinearLayout
    private lateinit var drawer: LinearLayout
    private lateinit var search: EditText
    private lateinit var drawerButtons: LinearLayout
    private val adapter = AppAdapter()
    private var allApps = emptyList<App>()
    private var showHidden = false
    private var shownBosunOnly = false
    private var leftAt = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        apps = Apps(this)
        hub = HubWebView(this) { state ->
            // Hidden, not just covered, so a sign-in page can't be used or read aloud.
            hub.visibility = if (state == HubState.READY) View.VISIBLE else View.INVISIBLE
            offline.visibility = if (state == HubState.OFFLINE) View.VISIBLE else View.GONE
            notConnected.visibility =
                if (state == HubState.NOT_CONNECTED) View.VISIBLE else View.GONE
        }
        offline = buildMessage("Can't reach Bosun. Check your Wi-Fi, then try again.")
        notConnected = buildMessage(
            "This phone isn't connected to Bosun.\n\nPlug it into your Mac and tell " +
                "Claude: connect my phone."
        )
        dock = LinearLayout(this).apply {
            setBackgroundColor(getColor(R.color.card))
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        drawer = buildDrawer()

        home = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(FrameLayout(context).apply {
                addView(hub, MATCH_PARENT, MATCH_PARENT)
                addView(offline, MATCH_PARENT, MATCH_PARENT)
                addView(notConnected, MATCH_PARENT, MATCH_PARENT)
            }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(dock, MATCH_PARENT, WRAP_CONTENT)
        }
        setContentView(FrameLayout(this).apply {
            addView(home, MATCH_PARENT, MATCH_PARENT)
            addView(drawer, MATCH_PARENT, MATCH_PARENT)
        })
        showDock()
        getSystemService(LauncherApps::class.java).registerCallback(packageChanges)
        UpdateJob.schedule(this)

        if (connectCode != null) return // onResume opens the hub with it.
        if (savedInstanceState == null || hub.restoreState(savedInstanceState) == null) {
            hub.open(HUB_PATH)
        }
    }

    /** Keeps the list right, and in lockdown blocks a new app as it arrives. */
    private val packageChanges = object : LauncherApps.Callback() {
        override fun onPackageAdded(name: String, user: UserHandle) = loadApps()
        override fun onPackageRemoved(name: String, user: UserHandle) = loadApps()
        override fun onPackageChanged(name: String, user: UserHandle) = loadApps()
        override fun onPackagesAvailable(n: Array<String>, u: UserHandle, r: Boolean) = Unit
        override fun onPackagesUnavailable(n: Array<String>, u: UserHandle, r: Boolean) = Unit
    }

    private fun loadApps() {
        thread {
            val loaded = apps.load()
            runOnUiThread {
                // Usually nothing changed, and redrawing every icon would stutter.
                val same = loaded.map { it.id to it.label } == allApps.map { it.id to it.label } &&
                    apps.bosunOnly == shownBosunOnly
                if (same) return@runOnUiThread
                allApps = loaded
                shownBosunOnly = apps.bosunOnly
                showDock()
                filterApps()
                showDrawerButtons()
            }
        }
    }

    override fun onStart() {
        super.onStart()
        loadApps()
        val away = SystemClock.elapsedRealtime() - leftAt
        val stale = leftAt > 0 && away > REFRESH_AFTER_MS && hub.isOnHub()
        if (stale || (filesAdded && hub.showsFiles())) hub.reload()
        filesAdded = false
    }

    // Not onStart: if Bosun is already open, a new code only pauses it.
    override fun onResume() {
        super.onResume()
        connectCode?.let {
            connectCode = null
            hub.connect(it)
        }
        if (manageRequested) {
            manageRequested = false
            managing = true
            loadApps()
            refresh()
            openDrawer()
        }
    }

    private fun stopManaging() {
        if (!managing) return
        managing = false
        refresh()
        val all = allApps
        thread { apps.enforce(all) }
    }

    override fun onStop() {
        super.onStop()
        leftAt = SystemClock.elapsedRealtime()
        CookieManager.getInstance().flush()
        closeDrawer()
        stopManaging()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        hub.saveState(outState)
    }

    override fun onDestroy() {
        getSystemService(LauncherApps::class.java).unregisterCallback(packageChanges)
        (hub.parent as? ViewGroup)?.removeView(hub)
        hub.destroy()
        super.onDestroy()
    }

    // The Home button. The page is left alone so a half-written deal survives.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        closeDrawer()
        stopManaging()
    }

    @Deprecated("Still the simplest correct hook for a home screen")
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        // Never falls through to super: a home screen has nothing behind it.
        if (drawer.visibility == View.VISIBLE) closeDrawer()
        else if (hub.canGoBack()) hub.goBack()
    }

    @Deprecated("Used by the file picker")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQUEST_PICK_FILES) hub.onFilesPicked(resultCode, data)
    }

    // Dock

    private fun showDock() {
        dock.removeAllViews()
        val slot = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)
        apps.dock(allApps).forEach { app ->
            dock.addView(tile().apply { bind(app) }, slot)
        }
        dock.addView(tile().apply {
            icon.setImageResource(R.drawable.ic_apps)
            label.text = if (apps.sealed) "More" else "Apps"
            contentDescription = if (apps.sealed) "More" else "All apps"
            setOnClickListener { openDrawer() }
        }, slot)
    }

    private fun appMenu(app: App): Boolean {
        val docked = apps.dock(allApps)
        val inDock = app in docked
        val hidden = apps.isHidden(app)
        val actions = buildList<Pair<String, () -> Unit>> {
            add((if (inDock) "Remove from dock" else "Add to dock") to {
                when {
                    inDock -> apps.saveDock(docked - app)
                    docked.size < DOCK_SIZE -> apps.saveDock(docked + app)
                    else -> toast("The dock is full. Press and hold a dock app to remove it.")
                }
            })
            if (!apps.bosunOnly || !apps.alwaysAllowed(app)) {
                add((if (hidden) "Show in app list" else "Hide from app list") to {
                    apps.setHidden(app, !hidden)
                    apps.enforce(allApps)
                })
            }
            if (!apps.sealed) app.component?.let { add("App info" to { apps.showInfo(it) }) }
        }
        AlertDialog.Builder(this)
            .setTitle(app.label)
            .setItems(actions.map { it.first }.toTypedArray()) { _, choice ->
                actions[choice].second()
                showDock()
                filterApps()
            }
            .show()
        return true
    }

    // App list

    private fun buildDrawer() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        visibility = View.GONE
        isClickable = true // Keeps taps from reaching the hub underneath.
        setBackgroundColor(getColor(R.color.background))
        setPadding(dp(16), dp(16), dp(16), 0)

        search = EditText(context).apply {
            hint = "Search apps"
            isSingleLine = true
            minHeight = dp(48)
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun afterTextChanged(s: Editable?) = filterApps()
            })
            setOnEditorActionListener { _, _, _ ->
                adapter.shown.firstOrNull()?.let(::openApp)
                true
            }
        }
        addView(search, MATCH_PARENT, WRAP_CONTENT)
        addView(GridView(context).apply {
            numColumns = 4
            verticalSpacing = dp(12)
            clipToPadding = false
            setPadding(0, dp(16), 0, dp(16))
            adapter = this@HomeActivity.adapter
        }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        drawerButtons = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        addView(drawerButtons, MATCH_PARENT, WRAP_CONTENT)
    }

    private fun showDrawerButtons() {
        drawerButtons.removeAllViews()
        fun button(label: String, onClick: () -> Unit) =
            drawerButtons.addView(Button(this).apply {
                text = label
                isAllCaps = false
                setOnClickListener { onClick() }
            }, MATCH_PARENT, WRAP_CONTENT)

        // With only a handful of tiles there is nothing to search for.
        search.visibility = if (apps.sealed) View.GONE else View.VISIBLE
        if (apps.sealed) {
            button("Check for updates") {
                toast("Checking…")
                thread {
                    val result = Updater.check(applicationContext)
                    runOnUiThread { toast(result) }
                }
            }
        } else if (apps.bosunOnly) {
            button("Allow another app") { chooseExtras() }
            button("Turn off Bosun-only mode") { confirmTurnOff() }
            if (managing) button("Done") { closeDrawer(); stopManaging() }
        } else {
            button("Turn on Bosun-only mode") {
                showHidden = false
                apps.setBosunOnly(true, allApps)
                refresh()
            }
            button(if (showHidden) "Back to all apps" else "Show hidden apps") {
                showHidden = !showHidden
                refresh()
            }
            if (apps.canLock) button("Remove lockdown from this phone") { confirmRemove() }
            else button("Change home app") {
                startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
            }
        }
    }

    private fun refresh() {
        shownBosunOnly = apps.bosunOnly
        showDock()
        filterApps()
        showDrawerButtons()
    }

    private fun chooseExtras() {
        val choices = allApps.filterNot(apps::alwaysAllowed)
        val chosen = BooleanArray(choices.size) { !apps.isHidden(choices[it]) }
        AlertDialog.Builder(this)
            .setTitle("Allow besides Bosun")
            .setMultiChoiceItems(
                choices.map { it.label }.toTypedArray(),
                chosen,
            ) { _, i, on -> chosen[i] = on }
            .setPositiveButton("Save") { _, _ ->
                apps.allowExtras(choices.filterIndexed { i, _ -> chosen[i] }, allApps)
                refresh()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmTurnOff() {
        AlertDialog.Builder(this)
            .setTitle("Turn off Bosun-only mode?")
            .setMessage("All your other apps will be available again.")
            .setPositiveButton("Turn off") { _, _ ->
                apps.setBosunOnly(false, allApps)
                refresh()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmRemove() {
        AlertDialog.Builder(this)
            .setTitle("Remove lockdown?")
            .setMessage(
                "Bosun becomes an ordinary app you can uninstall. Setting lockdown " +
                    "up again usually means erasing the phone."
            )
            .setPositiveButton("Remove") { _, _ ->
                apps.removeLockdown(allApps)
                refresh()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun openDrawer() {
        // Otherwise screen readers can still reach the hub behind the list.
        home.visibility = View.INVISIBLE
        drawer.visibility = View.VISIBLE
    }

    private fun closeDrawer() {
        getSystemService(InputMethodManager::class.java)
            .hideSoftInputFromWindow(search.windowToken, 0)
        search.text.clear()
        search.clearFocus()
        home.visibility = View.VISIBLE
        drawer.visibility = View.GONE
    }

    private fun filterApps() {
        val query = search.text.toString().trim()
        adapter.shown = allApps.filter {
            apps.isHidden(it) == showHidden && it.label.contains(query, ignoreCase = true)
        }
        adapter.notifyDataSetChanged()
    }

    private fun openApp(app: App) {
        app.path?.let {
            closeDrawer()
            hub.open(it)
            return
        }
        try {
            app.component?.let(apps::open)
        } catch (e: Exception) {
            toast("Couldn't open ${app.label}")
        }
    }

    private inner class AppAdapter : BaseAdapter() {
        var shown = emptyList<App>()
        override fun getCount() = shown.size
        override fun getItem(position: Int) = shown[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun getView(position: Int, reused: View?, parent: ViewGroup): View =
            (reused as? Tile ?: tile()).apply { bind(shown[position]) }
    }

    // Shared pieces

    private fun tile() = Tile()

    private inner class Tile : LinearLayout(this@HomeActivity) {
        val icon = ImageView(context)
        val label = TextView(context)

        init {
            orientation = VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(4), dp(4), dp(4), dp(4))
            label.apply {
                textSize = 12f
                gravity = Gravity.CENTER
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setTextColor(getColor(R.color.foreground))
                setPadding(0, dp(4), 0, 0)
            }
            addView(icon, dp(44), dp(44))
            addView(label, MATCH_PARENT, WRAP_CONTENT)
        }

        fun bind(app: App) {
            icon.setImageDrawable(app.icon)
            label.text = app.label
            contentDescription = app.label
            setOnClickListener { openApp(app) }
            setOnLongClickListener { appMenu(app) }
        }
    }

    private fun buildMessage(message: String) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        visibility = View.GONE
        isClickable = true
        setBackgroundColor(getColor(R.color.background))
        addView(TextView(context).apply {
            text = message
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.foreground))
            setPadding(dp(24), 0, dp(24), dp(16))
        })
        addView(Button(context).apply {
            text = "Try again"
            isAllCaps = false
            setOnClickListener { hub.open(HUB_PATH) }
        }, WRAP_CONTENT, WRAP_CONTENT)
        addView(Button(context).apply {
            text = "Wi-Fi settings"
            isAllCaps = false
            setOnClickListener { startActivity(Intent(Settings.ACTION_WIFI_SETTINGS)) }
        }, WRAP_CONTENT, WRAP_CONTENT)
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()
}
