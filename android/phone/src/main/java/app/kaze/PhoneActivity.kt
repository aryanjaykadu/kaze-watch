package app.kaze

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.IOException

/** Shows the Kaze player that ships inside the app. Nothing is loaded from the internet to start it. */
class PhoneActivity : Activity() {
    private lateinit var web: WebView
    private var choosing: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        window.statusBarColor = Color.TRANSPARENT; window.navigationBarColor = Color.TRANSPARENT
        web = WebView(this).apply {
            setBackgroundColor(Color.BLACK); layoutParams = ViewGroup.LayoutParams(-1, -1); overScrollMode = View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true; settings.domStorageEnabled = true; settings.mediaPlaybackRequiresUserGesture = false; settings.allowFileAccess = false; settings.allowContentAccess = false; settings.textZoom = 100
            setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            webViewClient = Pages(); webChromeClient = Chooser(); addJavascriptInterface(Bridge(), "KazeNative")
        }
        setContentView(web)
        web.setOnApplyWindowInsetsListener { v, insets ->
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT >= 30) { val bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()); val typing = insets.getInsets(android.view.WindowInsets.Type.ime()).bottom; v.setPadding(0, 0, 0, typing); top = bars.top; low = if (typing > 0) 0 else bars.bottom } else { top = 0; low = 0 }
            room(); insets
        }
        PlayService.command = { what -> runOnUiThread { web.evaluateJavascript("window.kazeCommand && kazeCommand(${org.json.JSONObject.quote(what)})", null) } }
        web.loadUrl(HOME + (shared(intent)?.let { "?text=" + Uri.encode(it) } ?: ""))
    }
    /** A link shared from YouTube Music. */
    private fun shared(intent: Intent?) = intent?.takeIf { it.action == Intent.ACTION_SEND }?.getStringExtra(Intent.EXTRA_TEXT)?.take(2000)
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); shared(intent)?.let { web.evaluateJavascript("window.kazeShared && kazeShared(${org.json.JSONObject.quote(it)})", null) } }

    private var top = 0
    private var low = 0
    /** Tells the page how much of the screen the clock and the gesture bar take. */
    private fun room() { val d = resources.displayMetrics.density; web.evaluateJavascript("document.documentElement.style.setProperty('--in-top','${top / d}px');document.documentElement.style.setProperty('--in-low','${low / d}px')", null) }

    private inner class Pages : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String) = room()
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (request.url.host != HOST) return null
            val path = request.url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            val type = when (path.substringAfterLast('.')) { "js", "mjs" -> "text/javascript"; "wasm" -> "application/wasm"; "json", "webmanifest" -> "application/json"; "woff2" -> "font/woff2"; else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(path.substringAfterLast('.')) ?: "application/octet-stream" }
            return try { WebResourceResponse(type, if (type.startsWith("text")) "utf-8" else null, assets.open("web/$path")) }
            catch (_: IOException) { WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream()) }
        }
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (request.url.host == HOST) return false
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }; return true
        }
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { recreate(); return true }
    }

    private inner class Chooser : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, done: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            choosing?.onReceiveValue(null); choosing = done
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            return try { @Suppress("DEPRECATION") startActivityForResult(pick, 7); true } catch (_: Exception) { choosing = null; false }
        }
    }
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        if (request != 7) return
        val many = data?.clipData; choosing?.onReceiveValue(if (result != RESULT_OK) null else if (many != null) Array(many.itemCount) { many.getItemAt(it).uri } else data?.data?.let { arrayOf(it) }); choosing = null
    }

    /** What the player tells Android, so the lock screen and headphones can control it. */
    private inner class Bridge {
        @JavascriptInterface fun state(title: String, artist: String, playing: Boolean, position: Double, duration: Double, art: String) { PlayService.update(applicationContext, title.take(300), artist.take(300), playing, position, duration, art) }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { web.evaluateJavascript("window.kazeBack ? kazeBack() : false") { if (it != "true") moveTaskToBack(true) } }
    override fun onDestroy() { PlayService.command = null; stopService(Intent(this, PlayService::class.java)); web.destroy(); super.onDestroy() }

    companion object { const val HOST = "player.kaze.invalid"; const val HOME = "https://$HOST/index.html" }
}
