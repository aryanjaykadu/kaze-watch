package app.kaze

import android.content.Context
import android.graphics.BlendMode
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.media.AudioManager
import android.provider.Settings
import android.text.TextPaint
import android.text.TextUtils
import android.view.GestureDetector
import android.view.HapticFeedbackConstants
import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import kotlin.math.*

/** The player: a painted place, a listener, and the song running round the edge of the watch. */
class StageView(context: Context, private val onMenu: () -> Unit, private val onCostumes: () -> Unit) : View(context) {
    private val art = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG); private val ink = Paint(Paint.ANTI_ALIAS_FLAG); private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val black = resources.getFont(R.font.zen_black); private val bold = resources.getFont(R.font.zen_bold); private val words = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textAlign = Paint.Align.CENTER }
    private val shape = Path(); private val from = Rect(); private val to = RectF(); private val calm = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    private var shown = Player.song; private var old: Song? = null; private var walk = 1f; private var way = 1; private var form = Player.form; private var puff = 1f
    private var last = 0L; private var time = 0f; private var nod = 0f; private var awake = if (Player.playing) 1f else 0f; private var bump = 0f; private var speed = 0f; private var turn = 0f; private var wave = 0f; private var phase = 0f; private var volume = 0f; private var level = 0f; private var level2 = 0f; private var pressed = 0; private var wheel = 0f; private var slide = 0f
    private val audio = context.getSystemService(AudioManager::class.java); private val step = ViewConfiguration.get(context).scaledVerticalScrollFactor
    private val motes = Array(16) { FloatArray(5) { Math.random().toFloat() } }; private val hour = DateTimeFormatter.ofPattern(if (android.text.format.DateFormat.is24HourFormat(context)) "H:mm" else "h:mm")
    init { isFocusable = true; isFocusableInTouchMode = true; contentDescription = "Kaze player" }

    fun refresh(change: Int) { if (Player.song.id != shown.id) { old = shown; shown = Player.song; walk = if (calm) 1f else 0f; way = if (change < 0) -1 else 1 }; if (Player.form !== form) { form = Player.form; puff = if (calm) 1f else 0f }; contentDescription = "${shown.title}, ${shown.artist}, ${if (Player.playing) "playing" else "paused"}"; invalidate() }

    private fun spring(dt: Float) { val goal = if (Player.playing) .072f else 0f; speed += ((goal - bump) * 190 - speed * 15) * dt; bump += speed * dt }
    override fun onDraw(c: Canvas) {
        val now = System.nanoTime(); val dt = if (last == 0L) .016f else ((now - last) / 1e9f).coerceIn(.001f, .05f); last = now; if (!calm) time += dt
        val w = width.toFloat(); val h = height.toFloat(); val u = min(w, h); val place = Kaze.places.getValue(shown.place); val live = Player.playing
        walk = min(1f, walk + dt * 1.15f); puff = min(1f, puff + dt * 1.7f); nod = max(nod * exp(-6 * dt), if (calm) 0f else Player.beat); awake += ((if (live) 1f else 0f) - awake) * (1 - exp(-7 * dt)); spring(dt); if (live && !calm) { turn += dt * .34f; phase += dt * 4 }; wave += ((if (live && !calm) 1f else 0f) - wave) * (1 - exp(-6 * dt)); volume = max(0f, volume - dt); level2 += (level - level2) * (1 - exp(-16 * dt)); if (pressed == 0) slide *= exp(-9 * dt)
        val k = 1 - (1 - walk).pow(3)

        // The painting, and the walk from the last one.
        old?.let { if (walk < 1f) scene(c, it.place, -way * k * .42f, 1f) else old = null }
        scene(c, shown.place, if (old == null) 0f else way * (1 - k) * .42f, if (old == null) 1f else k)
        ink.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0x700b1a30, 0x000b1a30, 0x000b1a30, 0xb00b1a30.toInt()), floatArrayOf(0f, .36f, .6f, 1f), Shader.TileMode.CLAMP); c.drawRect(0f, 0f, w, h, ink); ink.shader = null
        if (!calm) air(c, place, dt, w, h)
        listener(c, u, w, h)
        for (i in 0..5) if (puff < 1f) { val a = i * 1.05f; val d = u * .19f * (1 - (1 - puff).pow(3)); ink.color = Color.WHITE; ink.alpha = (255 * (1 - puff)).toInt(); c.drawCircle(w / 2 + cos(a) * d, h * .56f + sin(a) * d, u * .075f * (1 - puff * .7f), ink) }

        // Words.
        words.setShadowLayer(u * .02f, 0f, u * .004f, 0x800b1a30.toInt()); words.typeface = bold; words.textSize = u * .058f; c.drawText(LocalTime.now().format(hour), w / 2, h * .095f, words)
        words.typeface = black; words.textSize = u * .083f; c.drawText(TextUtils.ellipsize(shown.title, words, u * .68f, TextUtils.TruncateAt.END).toString(), w / 2, h * .195f, words)
        words.typeface = bold; words.textSize = u * .056f; words.alpha = 225; val under = if (form.id == "you") shown.artist else "as ${form.name.replaceFirstChar(Char::lowercase)}"; c.drawText(TextUtils.ellipsize(under, words, u * .7f, TextUtils.TruncateAt.END).toString(), w / 2, h * .26f, words); words.alpha = 255; words.clearShadowLayer()

        edge(c, place, u, w, h)
        // Buttons: two soft pills and a cookie.
        val y = h * .835f; ink.color = place.colour("secondaryContainer"); val on = place.colour("onSecondaryContainer")
        for (s in intArrayOf(-1, 1)) { val x = w / 2 + s * u * .235f; val held = pressed == s; val rx = u * (if (held) .092f else .08f); val ry = u * .074f; to.set(x - rx, y - ry, x + rx, y + ry); ink.color = place.colour("secondaryContainer"); val round = u * (if (held) .035f else .074f); c.drawRoundRect(to, round, round, ink); ink.color = on; skip(c, x, y, u * .034f, s) }
        val r = u * .115f * (if (pressed == 2) .9f else 1f) * (1 + nod * .05f); shape.rewind(); for (i in 0 until 90) { val a = i / 90f * 2 * PI.toFloat(); val q = r * (1 - abs(bump) * .5f + bump * cos(9 * a)); val px = w / 2 + q * cos(a + turn); val py = h * .85f + q * sin(a + turn); if (i == 0) shape.moveTo(px, py) else shape.lineTo(px, py) }; shape.close(); ink.color = place.colour("primary"); c.drawPath(shape, ink)
        ink.color = place.colour("onPrimary"); val b = u * .043f; val cy = h * .85f; if (live) { for (s in intArrayOf(-1, 1)) { to.set(w / 2 + s * b * .62f - b * .3f, cy - b, w / 2 + s * b * .62f + b * .3f, cy + b); c.drawRoundRect(to, b * .25f, b * .25f, ink) } } else play(c, w / 2 + b * .12f, cy, b * 1.1f)
        if (isAttachedToWindow && windowVisibility == VISIBLE && (live || moving())) postInvalidateOnAnimation() else if (windowVisibility == VISIBLE) postInvalidateDelayed(66)
    }
    private fun moving() = walk < 1f || puff < 1f || volume > 0 || awake > .01f || abs(bump) > .001f || abs(slide) > .5f
    private fun scene(c: Canvas, place: String, shift: Float, alpha: Float) { val b = Kaze.picture("scene-$place"); val w = width.toFloat(); val h = height.toFloat(); val span = b.height * w / h; val x = 300f + 26 * sin(time * .09f) + shift * b.height - slide / w * 120; val left = x.coerceIn(0f, b.width - span); from.set(left.toInt(), 0, (left + span).toInt(), b.height); to.set(0f, 0f, w, h); art.alpha = (255 * alpha).toInt(); c.drawBitmap(b, from, to, art); art.alpha = 255 }

    private fun listener(c: Canvas, u: Float, w: Float, h: Float) {
        val pw = u * .455f; val ph = pw * 408 / 336; val foot = h * .755f; val hop = if (walk < 1f && old != null) sin(min(1f, walk * 1.25f) * PI.toFloat()) else 0f; val grow = if (puff < 1f) .72f + .28f * (1 + sin(puff * 9f) * exp(-puff * 4) - exp(-puff * 9)) else 1f; val breathe = 1 + .014f * sin(time * 2)
        c.save(); c.translate(w / 2 + slide * .12f, foot - hop * u * .1f); c.scale(grow * (1 + hop * -.03f), grow * (1 + hop * .05f)); c.translate(-pw * .5f, -ph * .965f)
        to.set(0f, 0f, pw, ph); c.save(); c.scale(1f, breathe, 0f, ph); c.drawBitmap(Kaze.picture("body-${form.id}"), null, to, art); c.restore()
        val blink = awake > .5f && (time % 4.3f) > 4.14f; val head = if (awake < .5f) "nap" else if (blink) "blink" else "head"; val lean = (1 - awake) * (-5 + 2 * sin(time * 1.2f)) + awake * (2.4f * sin(time * 1.75f) + nod * 2.5f)
        c.translate(0f, (1 - awake) * ph * .016f + nod * ph * .022f); c.rotate(lean, pw * .5f, ph * .688f); c.drawBitmap(Kaze.picture("$head-${form.id}"), null, to, art); c.restore()
        if (awake < .4f && !calm) for (i in 0..2) { val t = (time / 3.6f + i / 3f) % 1f; words.typeface = black; words.textSize = u * (.05f + .035f * t); words.alpha = (sin(t * PI.toFloat()) * 235).toInt(); c.drawText("z", w * .665f + t * u * .09f, h * .42f - t * u * .13f, words) }; words.alpha = 255
    }
    private fun air(c: Canvas, place: Place, dt: Float, w: Float, h: Float) {
        val n = when (place.air) { "snow", "rain" -> 16; "fireflies" -> 11; else -> 7 }
        for (i in 0 until n) { val m = motes[i]; val z = .4f + m[2] * .6f; val fall = when (place.air) { "rain" -> .95f; "snow" -> .07f; "petals", "leaves" -> .06f; "fireflies" -> .008f * sin(time * .5f + m[3] * 6); else -> .014f }; m[0] -= (if (place.air == "snow") .02f else .055f) * z * dt; m[1] += fall * z * dt; if (m[0] < -.05f) m[0] = 1.05f; if (m[1] > 1.05f) { m[1] = -.05f; m[0] = Math.random().toFloat() }; if (m[1] < -.05f) m[1] = 1f
            val x = m[0] * w; val y = m[1] * h; val q = w * .011f * z
            when (place.air) { "rain" -> { line.color = 0x66f4fbfb; line.strokeWidth = w * .004f; c.drawLine(x, y, x - q * .6f, y + q * 4, line) }; "fireflies" -> { val g = max(0f, sin(time * 1.4f * (.6f + m[4]) + m[3] * 6)); ink.color = 0xffffe98a.toInt(); ink.alpha = (70 * g).toInt(); c.drawCircle(x, y, q * 2.6f, ink); ink.color = 0xfffffbd0.toInt(); ink.alpha = (255 * g).toInt(); c.drawCircle(x, y, q * .8f, ink) }; "snow" -> { ink.color = 0xe6ffffff.toInt(); c.drawCircle(x, y, q * .7f, ink) }
                "petals", "leaves" -> { c.save(); c.translate(x, y); c.rotate(time * 80 * (.5f + m[4]) + m[3] * 360); ink.color = if (place.air == "petals") 0xffffd9e2.toInt() else 0xffee9550.toInt(); to.set(-q, -q * .55f * abs(cos(time * 1.7f + i)), q, q * .55f * abs(cos(time * 1.7f + i))); c.drawOval(to, ink); c.restore() }; else -> { ink.color = 0xb3ffffff.toInt(); c.drawCircle(x, y, q * .42f, ink) } } }
        ink.alpha = 255
    }
    /** Material's wavy progress, bent round the rim. Turning the crown swaps it for the volume. */
    private fun edge(c: Canvas, place: Place, u: Float, w: Float, h: Float) {
        val r = u / 2 - u * .026f; val loud = volume > 0; val part = if (loud) level2 else if (shown.length > 0) (Player.position / shown.length.toFloat()).coerceIn(0f, 1f) else 0f; line.strokeWidth = u * (if (loud) .03f else .02f); val gap = 5f; val sweep = 360 * part
        to.set(w / 2 - r, h / 2 - r, w / 2 + r, h / 2 + r); line.color = 0x59ffffff; if (sweep < 360 - gap * 2) c.drawArc(to, -90 + sweep + gap, 360 - sweep - gap * 2, false, line)
        line.color = place.colour("primary"); shape.rewind(); var a = 0f; while (a <= sweep) { val calmEnds = min(1f, min(a, sweep - a) / 9f); val q = r - u * .011f * (if (loud) 0f else wave) * calmEnds * (1 + sin(a * .30f - phase)); val t = Math.toRadians(a - 90.0); val x = w / 2 + q * cos(t).toFloat(); val y = h / 2 + q * sin(t).toFloat(); if (a == 0f) shape.moveTo(x, y) else shape.lineTo(x, y); a += 1.5f }; if (sweep > .5f) c.drawPath(shape, line)
    }
    private fun play(c: Canvas, x: Float, y: Float, s: Float) { shape.rewind(); shape.moveTo(x - s * .6f, y - s * .8f); shape.lineTo(x + s * .75f, y); shape.lineTo(x - s * .6f, y + s * .8f); shape.close(); ink.style = Paint.Style.FILL_AND_STROKE; ink.strokeJoin = Paint.Join.ROUND; ink.strokeWidth = s * .32f; c.drawPath(shape, ink); ink.style = Paint.Style.FILL }
    private fun skip(c: Canvas, x: Float, y: Float, s: Float, way: Int) { c.save(); c.scale(way.toFloat(), 1f, x, y); play(c, x - s * .2f, y, s * .9f); to.set(x + s * .72f, y - s * .95f, x + s * 1.06f, y + s * .95f); c.drawRoundRect(to, s * .15f, s * .15f, ink); c.restore() }

    private fun hit(e: MotionEvent): Int { val u = min(width, height); val x = e.x - width / 2f; if (hypot(x, e.y - height * .85f) < u * .135f) return 2; if (e.y > height * .72f && abs(x) > u * .1f) return if (x < 0) -1 else 1; if (hypot(x, e.y - height * .55f) < u * .27f) return 3; return 0 }
    private val gestures = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDown(e: MotionEvent): Boolean { pressed = hit(e); invalidate(); return true }
        override fun onSingleTapUp(e: MotionEvent): Boolean { val what = hit(e); if (what != 0) performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK); when (what) { 2, 3 -> Player.toggle(); 1 -> Player.skip(1); -1 -> Player.skip(-1) }; return true }
        override fun onLongPress(e: MotionEvent) { performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); onCostumes() }
        override fun onScroll(a: MotionEvent?, b: MotionEvent, dx: Float, dy: Float): Boolean { if (abs(dx) > abs(dy)) slide -= dx; return true }
        override fun onFling(a: MotionEvent?, b: MotionEvent, vx: Float, vy: Float): Boolean { if (abs(vx) > abs(vy) * 1.2f && abs(vx) > 500) { performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK); if (vx < 0) Player.skip(1) else { if (Player.position > 4000) Player.seek(0); Player.skip(-1) } } else if (vy < -500) onMenu(); return true }
    }).apply { setIsLongpressEnabled(true) }
    override fun onTouchEvent(e: MotionEvent): Boolean { gestures.onTouchEvent(e); if (e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL) { pressed = 0; performClick() }; invalidate(); return true }
    override fun performClick() = super.performClick()
    override fun onGenericMotionEvent(e: MotionEvent): Boolean {
        if (e.action != MotionEvent.ACTION_SCROLL || !e.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) return super.onGenericMotionEvent(e)
        val top = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC); wheel += -e.getAxisValue(MotionEvent.AXIS_SCROLL) * step / (height * .11f)
        while (abs(wheel) >= 1) { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (wheel > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, 0); wheel -= sign(wheel); performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) }
        level = audio.getStreamVolume(AudioManager.STREAM_MUSIC) / top.toFloat(); if (volume <= 0) level2 = level; volume = 1.6f; invalidate(); return true
    }
}
