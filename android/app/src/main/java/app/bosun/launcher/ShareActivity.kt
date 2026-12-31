package app.bosun.launcher

import android.app.Activity
import android.app.AlertDialog
import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.CookieManager
import android.widget.Toast
import androidx.core.content.IntentCompat
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import kotlin.concurrent.thread

private const val MAX_FILE_BYTES = 8 * 1024 * 1024 // Same limit as lib/media.ts.

/** "Save to Bosun" in other apps' share menus: uploads to the Media library. */
class ShareActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val files = sharedFiles()
        if (files.isEmpty()) {
            finishWith("Bosun couldn't read that file")
            return
        }
        val what = if (files.size == 1) nameOf(files[0]) else "${files.size} files"
        AlertDialog.Builder(this)
            .setTitle("Save to Bosun")
            .setMessage("Add $what to your Media library?")
            .setPositiveButton("Save") { _, _ -> upload(files) }
            .setNegativeButton("Cancel") { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    /**
     * Any app can start this screen, so only content:// links from other apps are
     * accepted. A file:// link could otherwise point at Bosun's own private data.
     */
    private fun sharedFiles(): List<Uri> {
        val uris = if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
            IntentCompat.getParcelableArrayListExtra(
                intent, Intent.EXTRA_STREAM, Uri::class.java
            ).orEmpty()
        } else {
            listOfNotNull(
                IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            )
        }
        return uris.filter {
            it.scheme == ContentResolver.SCHEME_CONTENT &&
                it.authority?.substringAfterLast('@') != "$packageName.files"
        }
    }

    private fun upload(files: List<Uri>) {
        val app = applicationContext
        val saving = AlertDialog.Builder(this)
            .setMessage("Saving to Bosun…")
            .setCancelable(false)
            .show()
        thread {
            var saved = 0
            var problem: String? = null
            for (file in files) {
                try {
                    uploadOne(file)
                    saved++
                } catch (e: UploadException) {
                    problem = e.message
                    break
                } catch (e: Exception) {
                    problem = "Couldn't reach Bosun"
                    break
                }
            }
            CookieManager.getInstance().flush()
            if (saved > 0) filesAdded = true
            val message = when {
                problem == null -> if (saved == 1) "Saved to Bosun" else "Saved $saved files to Bosun"
                files.size > 1 -> "Saved $saved of ${files.size}. $problem"
                else -> problem
            }
            runOnUiThread {
                Toast.makeText(app, message, Toast.LENGTH_LONG).show()
                if (!isDestroyed) saving.dismiss()
                finish()
            }
        }
    }

    private fun uploadOne(file: Uri) {
        val name = nameOf(file)
        val type = contentResolver.getType(file) ?: "application/octet-stream"
        val bytes = try {
            read(file)
        } catch (e: Exception) {
            null // No permission, or the file is gone.
        } ?: throw UploadException("Couldn't read $name")
        if (bytes.size > MAX_FILE_BYTES) throw UploadException("$name is over 8 MB")

        val endpoint = "${BuildConfig.BOSUN_URL}/api/outreach/media"
        val cookies = CookieManager.getInstance()
        val cookie = cookies.getCookie(endpoint)
            ?: throw UploadException("This phone isn't connected to Bosun")
        val boundary = "bosun-${UUID.randomUUID()}"
        val safeName = name.replace(Regex("[\"\\\\\\p{Cntrl}]"), "_")
        val head = ("--$boundary\r\n" +
            "Content-Disposition: form-data; name=\"file\"; filename=\"$safeName\"\r\n" +
            "Content-Type: $type\r\n\r\n").toByteArray()
        val tail = "\r\n--$boundary--\r\n".toByteArray()

        val http = URL(endpoint).openConnection() as HttpURLConnection
        try {
            http.requestMethod = "POST"
            http.doOutput = true
            http.instanceFollowRedirects = false
            http.connectTimeout = 15_000
            http.readTimeout = 60_000
            http.setRequestProperty("Cookie", cookie)
            http.setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            http.setFixedLengthStreamingMode(head.size + bytes.size + tail.size)
            http.outputStream.use { it.write(head); it.write(bytes); it.write(tail) }

            val status = http.responseCode
            // The server may renew the session here. Dropping the new cookies would
            // sign the hub out, because the old ones stop working.
            http.headerFields
                .filterKeys { it.equals("Set-Cookie", ignoreCase = true) }
                .values.flatten()
                .forEach { cookies.setCookie(BuildConfig.BOSUN_URL, it) }

            when (status) {
                in 200..299 -> Unit
                401 -> throw UploadException("This phone isn't connected to Bosun")
                413 -> throw UploadException("$name is too large to upload")
                else -> throw UploadException(serverMessage(http) ?: "Couldn't save $name")
            }
        } finally {
            http.disconnect()
        }
    }

    /** Stops just past the limit instead of loading a huge file into memory. */
    private fun read(file: Uri): ByteArray? = contentResolver.openInputStream(file)?.use { input ->
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(64 * 1024)
        while (out.size() <= MAX_FILE_BYTES) {
            val n = input.read(buffer)
            if (n < 0) break
            out.write(buffer, 0, n)
        }
        out.toByteArray()
    }

    private fun serverMessage(http: HttpURLConnection): String? = try {
        http.errorStream?.bufferedReader()?.use { JSONObject(it.readText()).getString("error") }
    } catch (e: Exception) {
        null
    }

    private fun nameOf(file: Uri): String = try {
        contentResolver.query(file, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (e: Exception) {
        null
    } ?: "file"

    private fun finishWith(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
        finish()
    }

    private class UploadException(message: String) : IOException(message)
}
