package app.bosun.launcher

import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageInstaller.SessionParams
import android.os.Build
import android.util.Log
import android.widget.Toast
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

private const val TAG = "BosunUpdate"
private const val MAX_APK_BYTES = 100L * 1024 * 1024

/**
 * Installs new versions of this app from the internet. A device owner may do
 * that without asking. Android itself refuses any file that isn't signed with
 * the same key as this app, or that is older, so the download needs no secrets.
 */
object Updater {
    /** Returns a sentence for the user. Does network work, so never on the main thread. */
    @Synchronized
    fun check(context: Context): String {
        if (!Lockdown(context).available) return "Plug this phone into your Mac to update Bosun"
        return try {
            val latest = open("version.json")?.let { http ->
                http.inputStream.bufferedReader().use { JSONObject(it.readText()) }
                    .getLong("versionCode")
            }
            val current = context.packageManager
                .getPackageInfo(context.packageName, 0).longVersionCode
            if (latest == null || latest <= current) return "Bosun is up to date"
            install(context)
            "Installing the update. Bosun will restart."
        } catch (e: Exception) {
            Log.w(TAG, "Update check failed", e)
            "Couldn't get the update. Try again later."
        }
    }

    /** Null when nothing has been published yet. */
    private fun open(file: String): HttpURLConnection? {
        val http = URL("${BuildConfig.UPDATE_URL}/$file").openConnection() as HttpURLConnection
        http.connectTimeout = 15_000
        http.readTimeout = 30_000
        return when (val status = http.responseCode) {
            200 -> http
            404 -> null
            else -> throw IOException("$file answered $status")
        }
    }

    private fun install(context: Context) {
        val http = open("Bosun.apk") ?: throw IOException("Bosun.apk is missing")
        val installer = context.packageManager.packageInstaller
        val params = SessionParams(SessionParams.MODE_FULL_INSTALL)
            .apply { setAppPackageName(context.packageName) }
        val id = installer.createSession(params)
        try {
            installer.openSession(id).use { session ->
                session.openWrite("Bosun.apk", 0, -1).use { out ->
                    http.inputStream.use { input ->
                        val buffer = ByteArray(64 * 1024)
                        var total = 0L
                        while (true) {
                            val n = input.read(buffer)
                            if (n < 0) break
                            total += n
                            if (total > MAX_APK_BYTES) throw IOException("Bosun.apk is too large")
                            out.write(buffer, 0, n)
                        }
                        val expected = http.contentLengthLong
                        if (expected >= 0 && total != expected) throw IOException("Cut off")
                    }
                    session.fsync(out)
                }
                // Android adds the result to this intent, so it has to be mutable.
                val mutable =
                    if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                val result = PendingIntent.getBroadcast(
                    context, 0, Intent(context, UpdateResult::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or mutable
                )
                session.commit(result.intentSender)
            }
        } catch (e: Exception) {
            runCatching { installer.abandonSession(id) }
            throw e
        }
    }
}

/** Only failures matter: a successful update restarts Bosun by itself. */
class UpdateResult : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -1)
        if (status == PackageInstaller.STATUS_SUCCESS) return
        Log.w(TAG, "Refused: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE))
        Toast.makeText(
            context, "The update didn't install. Bosun kept the version it has.",
            Toast.LENGTH_LONG
        ).show()
    }
}

/**
 * While Bosun is being replaced, Android falls back to its own home screen and
 * stays there. This brings Bosun back, which only a device owner may do.
 */
class Updated : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        if (!Apps(context).sealed) return
        context.startActivity(
            Intent(context, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }
}

/** Looks for an update about once a day, on Wi-Fi, while the phone isn't in use. */
class UpdateJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread {
            Updater.check(applicationContext)
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters) = true

    companion object {
        private const val ID = 1

        /** Called whenever the home screen starts, which covers every reboot. */
        fun schedule(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (jobs.getPendingJob(ID) != null) return
            jobs.schedule(
                JobInfo.Builder(ID, ComponentName(context, UpdateJob::class.java))
                    .setPeriodic(24 * 60 * 60_000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                    .setRequiresDeviceIdle(true)
                    .build()
            )
        }
    }
}
