package app.kaze

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper
import java.io.BufferedInputStream
import java.io.File
import java.net.Inet4Address
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.security.SecureRandom
import java.util.concurrent.Executors

/** While its screen is open, the watch shows a small page that any phone or computer on the same Wi-Fi can drop songs into. */
class Drop(context: Context, private val onReady: (String) -> Unit, private val onSong: (String) -> Unit) {
    private val main = Handler(Looper.getMainLooper()); private val nets = context.getSystemService(ConnectivityManager::class.java); private val code = "%04d".format(SecureRandom().nextInt(10000)); private val pool = Executors.newFixedThreadPool(3); private var server: ServerSocket? = null; private var wrong = 0; @Volatile private var open = true
    private val wifi = object : ConnectivityManager.NetworkCallback() { override fun onLinkPropertiesChanged(n: Network, p: LinkProperties) { val ip = p.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress ?: return; main.post { if (open) begin(ip) } } }
    init { nets.requestNetwork(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(), wifi, main) }
    fun close() { open = false; runCatching { nets.unregisterNetworkCallback(wifi) }; runCatching { server?.close() }; pool.shutdownNow() }
    private fun begin(ip: String) {
        if (server != null) return
        val s = runCatching { ServerSocket(8080) }.getOrElse { ServerSocket(0) }; server = s; onReady("$ip:${s.localPort}/$code")
        Thread { while (open) { val c = runCatching { s.accept() }.getOrNull() ?: break; runCatching { pool.execute { runCatching { serve(c) }; runCatching { c.close() } } } } }.start()
    }
    private fun serve(c: Socket) {
        c.soTimeout = 30000; val from = BufferedInputStream(c.getInputStream(), 65536)
        fun line(): String { val b = StringBuilder(); while (b.length < 4000) { val k = from.read(); if (k < 0 || k == '\n'.code) break; if (k != '\r'.code) b.append(k.toChar()) }; return b.toString() }
        val ask = line().split(' '); if (ask.size < 2) return; var size = 0L; while (true) { val h = line(); if (h.isEmpty()) break; if (h.startsWith("content-length:", true)) size = h.substringAfter(':').trim().toLongOrNull() ?: 0 }
        fun say(status: String, type: String, body: String) { val b = body.toByteArray(); c.getOutputStream().apply { write("HTTP/1.1 $status\r\nContent-Type: $type; charset=utf-8\r\nContent-Length: ${b.size}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n".toByteArray()); write(b); flush() } }
        val path = ask[1].substringBefore('?')
        if (wrong > 20 || !path.startsWith("/$code")) { wrong++; say("404 Not Found", "text/plain", "Check the address on your watch."); return }
        if (ask[0] == "GET") { say("200 OK", "text/html", PAGE); return }
        if (ask[0] != "POST" || size <= 0 || size > 150L * 1024 * 1024) { say("400 Bad Request", "text/plain", "Songs can be up to 150 MB."); return }
        val name = URLDecoder.decode(ask[1].substringAfter("name=", "song.mp3").substringBefore('&'), "UTF-8").replace(Regex("[\\\\/\\p{Cntrl}]"), "_").take(180); val part = File.createTempFile("drop", ".part", Kaze.folder)
        if (Kaze.folder.usableSpace < size + 40L * 1024 * 1024) { part.delete(); say("507 Insufficient Storage", "text/plain", "The watch is full."); return }
        try { part.outputStream().use { to -> val b = ByteArray(65536); var left = size; while (left > 0) { val n = from.read(b, 0, minOf(b.size.toLong(), left).toInt()); if (n < 0) throw java.io.EOFException(); to.write(b, 0, n); left -= n } } } catch (e: Exception) { part.delete(); throw e }
        val song = Kaze.keep(part, name); if (song == null) say("415 Unsupported Media Type", "text/plain", "The watch can’t play that file.") else { say("200 OK", "text/plain", song.title); main.post { if (open) onSong(song.title) } }
    }
    companion object { private val PAGE = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Kaze</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;font:500 17px/1.5 system-ui;color:#16323f;background:linear-gradient(#3f8fc9,#8ccbe3 45%,#f6e7c8 72%,#86b660 72%)}main{width:min(92vw,440px);padding:30px 24px;border-radius:32px;background:#f1f6fa}h1{margin:0 0 6px;font-size:28px}label{display:grid;place-items:center;height:60px;margin-top:20px;border-radius:30px;background:#24638c;color:#fff;font-weight:700;cursor:pointer}input{position:absolute;opacity:0}ul{list-style:none;margin:16px 0 0;padding:0}li{position:relative;overflow:hidden;margin-top:4px;padding:12px 16px;border-radius:14px;background:#dfe9f1}li i{position:absolute;inset:0;background:#a9d3ee;transform-origin:left;transform:scaleX(0)}li span{position:relative}</style><main><h1>Songs for your watch</h1>Keep this page and the watch screen open until they arrive.<label>Choose songs<input type=file multiple accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav"></label><ul></ul></main><script>const u=document.querySelector('ul'),q=[];let busy=0;document.querySelector('input').onchange=e=>{for(const f of e.target.files){const l=document.createElement('li'),b=document.createElement('i'),s=document.createElement('span');s.textContent=f.name;l.append(b,s);u.append(l);q.push([f,b,s])}e.target.value='';go()};function go(){if(busy||!q.length)return;busy=1;const [f,b,s]=q.shift(),x=new XMLHttpRequest();x.open('POST',location.pathname+'?name='+encodeURIComponent(f.name));x.upload.onprogress=e=>b.style.transform='scaleX('+e.loaded/e.total+')';x.onloadend=()=>{s.textContent=x.status==200?'✓ '+x.responseText:f.name+': '+(x.responseText||'connection lost');busy=0;go()};x.send(f)}</script>""" }
}
