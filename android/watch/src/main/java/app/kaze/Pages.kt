package app.kaze

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.speech.RecognizerIntent
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.max

/** Lists for the watch: songs, costumes, free music and adding your own. They rise over the player and slide away sideways. */
@SuppressLint("ViewConstructor", "SetTextI18n")
class Pages(private val activity: Activity, private val stage: View) : FrameLayout(activity) {
    private val stack = ArrayList<Page>(); private val black = resources.getFont(R.font.zen_black); private val bold = resources.getFont(R.font.zen_bold); private val dp = resources.displayMetrics.density; private val enter = PathInterpolator(.05f, .7f, .1f, 1f)
    private val place get() = Kaze.places.getValue(Player.song.place); private var heard: ((String) -> Unit)? = null; private var drop: Drop? = null
    val open get() = stack.isNotEmpty()
    private fun px(v: Float) = (v * dp).toInt()

    private inner class Page(title: String) : ScrollView(activity) {
        val list = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL; clipChildren = false }; var onLeave: (() -> Unit)? = null; private var sx = 0f; private var sy = 0f; private var side = false; private var pace: VelocityTracker? = null
        init {
            setBackgroundColor(blend(Color.BLACK, place.colour("primaryContainer"), .22f)); isVerticalScrollBarEnabled = false; overScrollMode = OVER_SCROLL_NEVER; isFocusableInTouchMode = true; val wide = resources.displayMetrics.widthPixels
            list.setPadding((wide * .07f).toInt(), (wide * .13f).toInt(), (wide * .07f).toInt(), (wide * .3f).toInt()); addView(list); list.addView(text(title, 19f, black, Color.WHITE).apply { gravity = Gravity.CENTER; setPadding(px(18f), 0, px(18f), px(9f)); isAccessibilityHeading = true })
            setOnScrollChangeListener { _, _, _, _, _ -> curve() }; list.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> curve() }
        }
        /** Rows tuck in slightly as they near the round edge. */
        private fun curve() { val h = height.toFloat().takeIf { it > 0 } ?: return; for (i in 0 until list.childCount) { val v = list.getChildAt(i); val y = (v.top + v.height / 2f - scrollY) / h; val k = max(0f, abs(y - .5f) - .27f) / .23f; v.scaleX = 1 - .16f * k.coerceAtMost(1.4f); v.scaleY = v.scaleX; v.alpha = 1 - .45f * k.coerceIn(0f, 1f) } }
        override fun onInterceptTouchEvent(e: MotionEvent): Boolean { when (e.actionMasked) { MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; side = false; pace?.recycle(); pace = VelocityTracker.obtain() }; MotionEvent.ACTION_MOVE -> if (!side && e.rawX - sx > px(14f) && e.rawX - sx > abs(e.rawY - sy) * 1.5f) side = true }; pace?.addMovement(e); return side || super.onInterceptTouchEvent(e) }
        override fun onTouchEvent(e: MotionEvent): Boolean { if (!side) return super.onTouchEvent(e); val shifted = MotionEvent.obtain(e).apply { setLocation(e.rawX, e.rawY) }; pace?.addMovement(shifted); shifted.recycle(); when (e.actionMasked) { MotionEvent.ACTION_MOVE -> translationX = max(0f, e.rawX - sx); MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { side = false; pace?.computeCurrentVelocity(1000); if (translationX > width * .33f || (pace?.xVelocity ?: 0f) > 900) back() else animate().translationX(0f).setDuration(250).setInterpolator(enter).start() } }; return true }
        fun row(name: String, under: String? = null, picture: Bitmap? = null, on: Boolean = false, long: (() -> Unit)? = null, tap: (View) -> Unit): LinearLayout {
            val tone = if (on) place.colour("primary") else place.colour("surfaceContainer"); val ink = if (on) place.colour("onPrimary") else place.colour("onSurface")
            val box = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL; minimumHeight = px(54f); setPadding(px(if (picture != null) 7f else 18f), px(6f), px(16f), px(6f)); background = RippleDrawable(ColorStateList.valueOf(0x33ffffff), GradientDrawable().apply { cornerRadius = px(27f).toFloat(); setColor(tone) }, null); isClickable = true; setOnClickListener(tap); long?.let { f -> setOnLongClickListener { f(); true } } }
            if (picture != null) box.addView(ImageView(activity).apply { setImageBitmap(picture) }, LinearLayout.LayoutParams(px(42f), px(42f)).apply { marginEnd = px(10f) })
            box.addView(LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL; addView(text(name, 15f, bold, ink)); if (under != null) addView(text(under, 12f, bold, ink).apply { alpha = .74f }) }, LinearLayout.LayoutParams(0, -2, 1f))
            list.addView(box, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = px(4f) }); return box
        }
        fun note(words: String) = text(words, 13f, bold, place.colour("onSurfaceVariant")).apply { gravity = Gravity.CENTER; maxLines = 9; setPadding(px(10f), px(6f), px(10f), px(8f)); list.addView(this) }
    }
    private fun text(words: String, size: Float, face: android.graphics.Typeface, colour: Int) = TextView(activity).apply { text = words; textSize = size; typeface = face; setTextColor(colour); maxLines = 2; ellipsize = TextUtils.TruncateAt.END; includeFontPadding = false; setLineSpacing(0f, 1.12f) }
    private fun blend(a: Int, b: Int, t: Float) = Color.rgb((Color.red(a) + (Color.red(b) - Color.red(a)) * t).toInt(), (Color.green(a) + (Color.green(b) - Color.green(a)) * t).toInt(), (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t).toInt())
    private fun show(title: String, fill: Page.() -> Unit): Page { val p = Page(title); p.fill(); val first = stack.isEmpty(); stack += p; addView(p, LayoutParams(-1, -1)); val far = resources.displayMetrics.heightPixels.toFloat(); if (first) p.translationY = far else p.translationX = far; p.animate().translationX(0f).translationY(0f).setDuration(420).setInterpolator(enter).withEndAction { stage.visibility = View.INVISIBLE }.start(); p.requestFocus(); return p }
    fun back(): Boolean { val p = stack.removeLastOrNull() ?: return false; p.onLeave?.invoke(); if (stack.isEmpty()) stage.visibility = View.VISIBLE; p.animate().translationX(resources.displayMetrics.widthPixels.toFloat()).setDuration(240).withEndAction { removeView(p) }.start(); (stack.lastOrNull() ?: stage).requestFocus(); return true }
    fun home() { while (stack.size > 1) { val p = stack.removeAt(0); p.onLeave?.invoke(); removeView(p) }; back() }
    fun leave() { drop?.close(); drop = null }

    private val faces = HashMap<String, Bitmap>()
    /** A round portrait: the listener in front of a place. */
    private fun face(form: Form, where: String) = faces.getOrPut("${form.id}|$where") { val s = px(42f); Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888).also { b -> val c = Canvas(b); val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG); val back = Bitmap.createScaledBitmap(Bitmap.createBitmap(Kaze.picture("scene-$where"), 330, 60, 330, 330), s, s, true); p.shader = BitmapShader(back, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP); c.drawCircle(s / 2f, s / 2f, s / 2f, p); p.shader = null; c.clipPath(android.graphics.Path().apply { addCircle(s / 2f, s / 2f, s / 2f, android.graphics.Path.Direction.CW) }); val to = RectF(s * .06f, s * .06f, s * .94f, s * 1.13f); c.drawBitmap(Kaze.picture("body-${form.id}"), null, to, p); c.drawBitmap(Kaze.picture("head-${form.id}"), null, to, p) } }

    fun menu() { show("Kaze") {
        row("Songs", "${Kaze.songs.size} on this watch") { songs() }
        row("Costumes", Player.form.name, face(Player.form, Player.song.place)) { costumes() }
        row("Find free music", "Save it to this watch") { find() }
        row("Add your own", "From any phone, over Wi-Fi") { add() }
        row(if (Player.song.id in Player.liked) "Liked" else "Like this song", on = Player.song.id in Player.liked) { Player.like(); home() }
        row(if (Player.shuffle) "Shuffle is on" else "Shuffle", on = Player.shuffle) { Player.shuffle(); home() }
    } }
    private fun songs() { show("Songs") { fillSongs(this) } }
    private fun fillSongs(p: Page) { while (p.list.childCount > 1) p.list.removeViewAt(1); val liked = Player.liked; for (s in Kaze.songs.sortedByDescending { it.id in liked }) p.row(s.title, (if (s.id in liked) "♥ " else "") + s.artist, face(Kaze.forms[0], s.place), s.id == Player.song.id, long = if (s.file == null) null else { { remove(s) { fillSongs(p) } } }) { Player.play(s, 0, 1); home() }; if (Kaze.songs.any { it.file != null }) p.note("Hold a song you added to remove it.") }
    private fun remove(s: Song, done: () -> Unit) { show("Remove this?") { note(s.title); row("Remove", "${(s.file?.length() ?: 0) / 1000000} MB", on = true) { Player.remove(s); done(); back() }; row("Keep it") { back() } } }
    fun costumes() { show("Costumes") { for (f in Kaze.forms) row(f.name, f.line, face(f, Player.song.place), f.id == Player.form.id) { Player.dress(f); if (!Player.playing) Player.play(); home() } } }

    private fun find() { show("Free to keep") {
        row("Say what you want", "A mood or a kind of music") { listen { results(it) } }
        for (w in listOf("lo-fi", "piano", "ambient", "acoustic", "jazz", "dreamy")) row(w.replaceFirstChar(Char::uppercase)) { results(w) }
        note("Creative Commons albums from the Internet Archive.")
    } }
    private fun listen(then: (String) -> Unit) { heard = then; try { @Suppress("DEPRECATION") activity.startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM), 3) } catch (_: Exception) { heard = null; show("Voice") { note("Voice typing isn’t available on this watch. Pick one of the moods instead.") } } }
    fun said(data: Intent?) { val words = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull(); val then = heard; heard = null; if (!words.isNullOrBlank()) then?.invoke(words) }
    private fun results(words: String) { val p = show(words.replaceFirstChar(Char::uppercase)) { note("Looking…") }; Thread {
        val got = runCatching { Free.find(words) }; post { if (p !in stack) return@post; p.list.removeViewAt(1); val gifts = got.getOrNull(); if (gifts.isNullOrEmpty()) { p.note(if (gifts == null) "No internet right now. Connect to Wi-Fi or your phone and try again." else "Nothing found. Try a mood or a kind of music."); return@post }
            for (g in gifts) { var busy = false; p.row(g.title, "${g.artist} · ${clock(g.length * 1000L)}\n${g.licence}") { v -> if (busy) return@row; busy = true; val say = ((v as LinearLayout).getChildAt(0) as LinearLayout).getChildAt(1) as TextView; say.text = "Saving…"; Thread { val r = runCatching { Free.save(g) { part -> post { if (part > 0) say.text = "Saving $part%" } } }; post { r.onSuccess { s -> say.text = "Saved. Tap to play"; v.setOnClickListener { Player.play(s, 0, 1); home() } }.onFailure { say.text = "Couldn’t save it. Tap to try again"; busy = false } } }.start() } }
            p.note("Tap a song to save it to this watch.") }
    }.start() }
    private fun add() { val p = show("Add your own") { note("Turning on Wi-Fi…") }; val say = p.list.getChildAt(1) as TextView; var n = 0
        val d = Drop(activity.applicationContext, { address -> say.text = "On a phone or computer on the same Wi-Fi, open"; p.list.addView(text(address, 17f, black, place.colour("primary")).apply { gravity = Gravity.CENTER; setPadding(0, px(4f), 0, px(8f)) }); p.note("and choose your songs. Keep this screen open.") }) { title -> n++; say.text = if (n == 1) "Got “$title”" else "Got $n songs. Last one: “$title”" }
        drop = d; activity.window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); p.onLeave = { d.close(); drop = null; activity.window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        postDelayed({ if (drop === d && p.list.childCount < 3) say.text = "Waiting for Wi-Fi. Check that this watch is connected in Settings." }, 15000) }
}
