package app.kaze

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class Gift(val title: String, val artist: String, val length: Int, val url: String, val licence: String)

/** Creative Commons albums that small labels gave to the Internet Archive, saved straight to the watch. */
object Free {
    private const val MOST = 60L * 1024 * 1024
    private fun open(url: String): HttpURLConnection { var at = url; repeat(6) { val c = (URL(at).openConnection() as HttpURLConnection).apply { connectTimeout = 12000; readTimeout = 25000; instanceFollowRedirects = false; setRequestProperty("User-Agent", "Kaze") }; when (c.responseCode) { in 200..299 -> return c; in 300..399 -> { at = URL(URL(at), c.getHeaderField("Location") ?: throw IOException("lost")).toString(); c.disconnect(); if (!at.startsWith("https://")) throw IOException("unsafe") }; else -> { c.disconnect(); throw IOException("HTTP ${c.responseCode}") } } }; throw IOException("too many redirects") }
    private fun read(url: String) = open(url).run { try { inputStream.bufferedReader().readText() } finally { disconnect() } }
    private fun JSONObject.first(key: String): String? = when (val v = opt(key)) { is String -> v; is JSONArray -> v.optString(0); else -> null }?.takeIf { it.isNotBlank() }
    private fun seconds(v: String?) = v?.let { if (':' in it) it.split(':').fold(0) { s, p -> s * 60 + (p.toFloatOrNull()?.toInt() ?: 0) } else it.toFloatOrNull()?.toInt() } ?: 0
    private fun tidy(v: String) = v.substringAfterLast('/').replace(Regex("\\.mp3$", RegexOption.IGNORE_CASE), "").replace('_', ' ').replace(Regex("^\\s*\\d{1,3}\\s*[.)-]+\\s*"), "").replace(Regex("\\s+"), " ").trim().ifEmpty { "Untitled" }
    private fun licence(url: String?) = when { url == null -> "Free licence"; Regex("publicdomain|zero").containsMatchIn(url) -> "Public domain"; else -> Regex("licenses/([a-z-]+)").find(url)?.let { "CC ${it.groupValues[1].uppercase()}" } ?: "Free licence" }

    fun find(words: String): List<Gift> {
        val clean = words.replace(Regex("[^\\p{L}\\p{N} ]"), " ").trim().ifEmpty { "ambient" }; val q = URLEncoder.encode("mediatype:audio AND collection:netlabels AND licenseurl:* AND ($clean)", "UTF-8")
        val albums = JSONObject(read("https://archive.org/advancedsearch.php?q=$q&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&rows=6&sort[]=downloads+desc&output=json")).getJSONObject("response").getJSONArray("docs")
        val pool = Executors.newFixedThreadPool(3)
        try {
            val lists = pool.invokeAll(List(albums.length()) { albums.getJSONObject(it) }.map { a -> Callable {
                val id = a.getString("identifier"); val files = JSONObject(read("https://archive.org/metadata/$id/files")).optJSONArray("result") ?: JSONArray()
                (0 until files.length()).map { files.getJSONObject(it) }.filter { val n = it.optString("name"); n.endsWith(".mp3", true) && !n.contains("_64kb") && !n.contains("_vbr") && seconds(it.optString("length")) in 45..720 && it.optString("size").toLongOrNull().let { s -> s == null || s < MOST } }.take(3)
                    .map { f -> Gift(tidy(f.first("title") ?: f.getString("name")), f.first("artist") ?: f.first("creator") ?: a.first("creator") ?: "Unknown artist", seconds(f.optString("length")), "https://archive.org/download/$id/" + f.getString("name").split('/').joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") }, licence(a.first("licenseurl"))) }
            } }, 25, TimeUnit.SECONDS).map { runCatching { it.get() }.getOrDefault(emptyList()) }
            return (0..2).flatMap { i -> lists.mapNotNull { it.getOrNull(i) } }
        } finally { pool.shutdownNow() }
    }
    fun save(gift: Gift, onPart: (Int) -> Unit): Song {
        val part = File.createTempFile("get", ".part", Kaze.folder); val c = open(gift.url)
        try { val size = c.contentLengthLong; if (size > MOST) throw IOException("too big"); c.inputStream.use { from -> part.outputStream().use { to -> val b = ByteArray(32768); var got = 0L; var said = -1; while (true) { val n = from.read(b); if (n < 0) break; got += n; if (got > MOST) throw IOException("too big"); to.write(b, 0, n); val p = if (size > 0) (got * 100 / size).toInt() else 0; if (p != said) { said = p; onPart(p) } } } } }
        catch (e: Exception) { part.delete(); throw e } finally { c.disconnect() }
        return Kaze.keep(part, gift.url.substringAfterLast('/'), gift.title, gift.artist, "${gift.licence} · Internet Archive") ?: throw IOException("not music")
    }
}
