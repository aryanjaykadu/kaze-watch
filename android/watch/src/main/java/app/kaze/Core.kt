package app.kaze

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.util.LruCache
import org.json.JSONObject
import java.io.File
import java.io.InputStream

class Form(val id: String, val name: String, val line: String, val sound: FloatArray)
class Place(val id: String, val name: String, val air: String, private val c: JSONObject) { fun colour(role: String) = Color.parseColor(c.getString(role)) }
data class Song(val id: String, val title: String, val artist: String, val length: Long, val file: File?, val asset: String?, val place: String, val note: String = "")

/** Songs, costumes and places. The same files the web player uses. */
object Kaze {
    lateinit var forms: List<Form>; private set
    lateinit var places: Map<String, Place>; private set
    @Volatile var songs: List<Song> = emptyList(); private set
    private lateinit var app: Context
    private val pictures = object : LruCache<String, Bitmap>(14 * 1024) { override fun sizeOf(key: String, value: Bitmap) = value.byteCount / 1024 }
    private val homes = mapOf("waterline" to "seaside", "brick" to "sunset", "overclock" to "meadow", "nave" to "misty", "coin" to "spring", "benthic" to "deep", "perigee" to "night", "dust" to "autumn", "kerosene" to "sunset", "podium" to "golden", "windowsill" to "winter")
    val folder: File get() = File(app.filesDir, "music").apply { mkdirs() }

    fun open(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext
        val spec = JSONObject(text("forms.json")); val art = JSONObject(text("art/art.json"))
        val plain = Form("you", "Just me", "The song as it was made", FloatArray(12))
        forms = listOf(plain) + spec.getJSONArray("forms").let { a -> List(a.length()) { i -> a.getJSONObject(i).let { f -> val s = f.getJSONArray("sound"); Form(f.getString("id"), f.getString("name"), f.getString("line"), FloatArray(s.length()) { s.getDouble(it).toFloat() }) } } }
        places = art.getJSONObject("scenes").let { all -> all.keys().asSequence().associateWith { all.getJSONObject(it).let { p -> Place(it, p.getString("name"), p.getString("air"), p) } } }
        val built = spec.getJSONArray("songs").let { a -> List(a.length()) { i -> a.getJSONObject(i).let { s -> val id = s.getString("id"); Song(id, s.getString("title"), "Kaze", (s.getDouble("duration") * 1000).toLong(), null, "songs/$id.mp3", homes.entries.first { id.contains(it.key) }.value) } } }
        songs = saved() + built
    }
    private fun text(name: String) = app.assets.open(name).use(InputStream::readBytes).decodeToString()
    fun picture(name: String): Bitmap = pictures[name] ?: app.assets.open("art/$name.webp").use { BitmapFactory.decodeStream(it)!! }.also { pictures.put(name, it) }

    private fun placeFor(text: String): String { val names = places.keys.toList(); return names[(text.hashCode().toUInt() % names.size.toUInt()).toInt()] }
    private fun saved() = folder.listFiles { f -> f.extension == "json" }.orEmpty().sortedByDescending { it.lastModified() }.mapNotNull { note ->
        runCatching { val o = JSONObject(note.readText()); val file = File(folder, note.nameWithoutExtension); if (!file.exists()) null else Song(note.nameWithoutExtension, o.getString("title"), o.getString("artist"), o.getLong("length"), file, null, placeFor(o.getString("title")), o.optString("note")) }.getOrNull()
    }
    /** Files a finished download into the library. Returns null if it isn't music this watch can play. */
    @Synchronized fun keep(part: File, name: String, title: String? = null, artist: String? = null, note: String = ""): Song? {
        val tags = MediaMetadataRetriever()
        try {
            tags.setDataSource(part.path); fun tag(k: Int) = tags.extractMetadata(k)?.trim()?.takeIf { it.isNotEmpty() }
            if (tag(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == null) { part.delete(); return null }
            val length = tag(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0; if (length < 500) { part.delete(); return null }
            val plain = name.substringAfterLast('/').substringBeforeLast('.').ifBlank { "Untitled" }; val id = "${plain.hashCode().toUInt().toString(36)}-${part.length()}.${name.substringAfterLast('.', "mp3").take(5).filter(Char::isLetterOrDigit)}"
            val song = JSONObject().put("title", (title ?: tag(MediaMetadataRetriever.METADATA_KEY_TITLE) ?: plain.substringAfter(" - ")).take(200)).put("artist", (artist ?: tag(MediaMetadataRetriever.METADATA_KEY_ARTIST) ?: plain.substringBefore(" - ", "Unknown artist")).take(200)).put("length", length).put("note", note)
            val file = File(folder, id); if (!part.renameTo(file)) { part.copyTo(file, true); part.delete() }
            File(folder, "$id.json").writeText(song.toString()); songs = saved() + songs.filter { it.asset != null }; return songs.firstOrNull { it.id == id }
        } catch (_: Exception) { part.delete(); return null } finally { runCatching { tags.release() } }
    }
    fun remove(song: Song) { val f = song.file ?: return; f.delete(); File(folder, "${song.id}.json").delete(); songs = songs.filter { it.id != song.id } }
}

fun clock(ms: Long) = "%d:%02d".format(ms / 60000, ms / 1000 % 60)
