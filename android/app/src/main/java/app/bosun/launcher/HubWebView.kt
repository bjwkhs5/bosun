package app.bosun.launcher

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.util.UUID

const val HUB_PATH = "/outreach/hub"
const val REQUEST_PICK_FILES = 1

/** Set when "Save to Bosun" adds a file, so the hub knows its page is out of date. */
@Volatile
var filesAdded = false

/** The one-time code from the Mac, waiting for the home screen to use it. */
@Volatile
var connectCode: String? = null

enum class HubState { READY, OFFLINE, NOT_CONNECTED }

private const val CONNECT_PATH = "/auth/phone"

private val hubOrigin: Uri = Uri.parse(BuildConfig.BOSUN_URL)

private fun isBosun(uri: Uri) =
    uri.scheme == hubOrigin.scheme && uri.authority == hubOrigin.authority

/** The live Bosun site, plus the few things a WebView can't do on its own. */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class HubWebView(
    private val activity: Activity,
    private val onState: (HubState) -> Unit,
) : WebView(activity) {

    private var pickedFiles: ValueCallback<Array<Uri>>? = null
    private var failed = false

    init {
        setBackgroundColor(activity.getColor(R.color.background)) // No white flash.
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false

        webViewClient = Client()
        webChromeClient = Chrome()
        setDownloadListener { url, _, disposition, mime, _ -> download(url, disposition, mime) }

        // Only pages from Bosun's own address can reach this object.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                this, "BosunAndroid", setOf(BuildConfig.BOSUN_URL)
            ) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) message.data?.let(::sendToCloud)
            }
        }
    }

    /**
     * Taps the page's own menu link when there is one, which swaps only the
     * content and makes tabs seen in the last few seconds open instantly.
     */
    fun open(path: String) {
        val tap = "(function(){var a=document.querySelector('nav a[href=\"$path\"]');" +
            "if(a)a.click();return !!a})()"
        evaluateJavascript(tap) { tapped ->
            if (tapped != "true") loadUrl(BuildConfig.BOSUN_URL + path)
        }
    }

    /** Signs in with the Mac's one-time code. The site then opens the hub. */
    fun connect(code: String) =
        loadUrl(BuildConfig.BOSUN_URL + CONNECT_PATH, mapOf("X-Bosun-Code" to code))

    /** Every Bosun page outside /outreach is for people who aren't signed in. */
    private fun checkConnected(url: String) {
        val path = Uri.parse(url).path.orEmpty()
        if (path.startsWith("/outreach")) onState(HubState.READY)
        else if (path != CONNECT_PATH) onState(HubState.NOT_CONNECTED)
    }

    fun isOnHub() = path() == HUB_PATH

    /** Pages that list files and hold no half-typed text, so are safe to reload. */
    fun showsFiles() = isOnHub() || path() == "/outreach/media"

    private fun path() = url?.let { Uri.parse(it).path }

    fun onFilesPicked(resultCode: Int, data: Intent?) {
        pickedFiles?.onReceiveValue(
            if (resultCode != Activity.RESULT_OK) null
            else data?.clipData?.let { clip ->
                Array(clip.itemCount) { clip.getItemAt(it).uri }
            } ?: data?.data?.let { arrayOf(it) }
        )
        pickedFiles = null
    }

    /** Opens the share sheet for {"name", "type", "base64"} sent by the web app. */
    private fun sendToCloud(message: String) {
        try {
            val json = JSONObject(message)
            val name = json.getString("name").replace(Regex("[/\\\\\\p{Cntrl}]"), "_")
                .takeLast(120).trimStart('.').ifEmpty { "file" }
            val type = json.getString("type").ifEmpty { "application/octet-stream" }

            val outgoing = File(context.cacheDir, "outgoing")
            // Other apps may still be reading a recent file, so only clear old ones.
            val dayAgo = System.currentTimeMillis() - 86_400_000L
            outgoing.listFiles()?.filter { it.lastModified() < dayAgo }
                ?.forEach { it.deleteRecursively() }
            val dir = File(outgoing, UUID.randomUUID().toString()).apply { mkdirs() }
            val file = File(dir, name)
            file.writeBytes(Base64.decode(json.getString("base64"), Base64.DEFAULT))

            val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
            val send = Intent(Intent.ACTION_SEND)
                .setType(type)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            send.clipData = ClipData.newRawUri(name, uri)
            // The file came from Bosun, so don't offer to save it back.
            val self = arrayOf(ComponentName(context, ShareActivity::class.java))
            activity.startActivity(
                Intent.createChooser(send, null)
                    .putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, self)
            )
        } catch (e: Exception) {
            toast("Couldn't send that file")
        }
    }

    private fun download(url: String, disposition: String?, mime: String?) {
        val uri = Uri.parse(url)
        if (!isBosun(uri)) {
            toast("Couldn't download that file")
            return
        }
        val name = URLUtil.guessFileName(url, disposition, mime)
        val request = DownloadManager.Request(uri)
            .setMimeType(mime)
            .setTitle(name)
            .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url).orEmpty())
            .setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
            )
            .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
        context.getSystemService(DownloadManager::class.java).enqueue(request)
        toast("Downloading $name")
    }

    private fun toast(text: String) = Toast.makeText(context, text, Toast.LENGTH_LONG).show()

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(
            view: WebView, request: WebResourceRequest
        ): Boolean {
            if (!request.isForMainFrame || isBosun(request.url)) return false
            // Everything else belongs in the browser, mail or phone app.
            if (request.url.scheme in setOf("https", "http", "mailto", "tel")) {
                try {
                    activity.startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (e: ActivityNotFoundException) {
                    toast("No app can open that link")
                }
            }
            return true
        }

        override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
            failed = false
        }

        override fun onReceivedError(
            view: WebView, request: WebResourceRequest, error: WebResourceError
        ) {
            if (request.isForMainFrame) {
                failed = true
                onState(HubState.OFFLINE)
            }
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (failed) return
            checkConnected(url)
            CookieManager.getInstance().flush() // Survives a sudden power-off.
        }

        // Also catches moves inside the page, which never "finish" loading.
        override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
            if (!failed) checkConnected(url)
        }

        // Without this, a crashed page would take the whole home screen down.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            activity.recreate()
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            pickedFiles?.onReceiveValue(null)
            pickedFiles = callback
            val pick = Intent(Intent.ACTION_GET_CONTENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*")
                .putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    params.acceptTypes.filter { "/" in it }.toTypedArray()
                )
                .putExtra(
                    Intent.EXTRA_ALLOW_MULTIPLE,
                    params.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                )
            return try {
                @Suppress("DEPRECATION")
                activity.startActivityForResult(pick, REQUEST_PICK_FILES)
                true
            } catch (e: ActivityNotFoundException) {
                pickedFiles = null
                false
            }
        }
    }
}
