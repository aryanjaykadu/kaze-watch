package app.kaze

import kotlin.math.*

/** Bends a song into a costume. The same design as web/src/sound/shaper.ts, one block at a time. */
class Shaper(sound: FloatArray, private val sr: Int) {
    private val bass = sound[1]; private val treble = sound[2]; private val muffle = sound[3]; private val drive = sound[4]; private val crush = sound[5]; private val space = sound[6]; private val echo = sound[7]; private val spin = sound[8]; private val wobble = sound[9]; private val ring = sound[10]; private val hollow = sound[11]
    val plain = sound.all { abs(it) < .02f }
    private var t = 0L; private var loudIn = 1e-4f; private var loudOut = 1e-4f; private var side = 0f; private var mid = 1e-6f
    private val held = FloatArray(3); private val low = FloatArray(BLOCK); private val damp = FloatArray(2); private val behind = FloatArray(2)
    private val scale = sr / 44100f
    private fun line(n: Float) = FloatArray(max(1, (n * scale).roundToInt()))
    private val eq = List(2) { buildList { add(Biquad('c', 24.0, sr)); if (bass > .02f) add(Biquad('l', 115.0, sr, 10.0 * bass)); if (abs(treble) > .02f) add(Biquad('h', 3600.0, sr, 8.0 * treble)); if (muffle > .02f) add(Biquad('p', 420 + 17500 * (1.0 - muffle).pow(2.6), sr)) } }
    private val keepLow = Biquad('p', 190.0, sr)
    private val waver = if (wobble > .02f) Array(2) { line(2048f) } else null; private var waverAt = 0
    private val repeats = if (echo > .02f) Array(2) { line(44100 * .34f) } else null; private var repeatAt = 0
    private val comb = if (space > .02f) Array(2) { c -> Array(8) { line(COMB[it] + c * 23f) } } else null; private val combAt = Array(2) { IntArray(8) }; private val combLow = Array(2) { FloatArray(8) }
    private val pass = if (space > .02f) Array(2) { c -> Array(4) { line(PASS[it] + c * 23f) } } else null; private val passAt = Array(2) { IntArray(4) }

    fun process(l: FloatArray, r: FloatArray, n: Int) {
        if (plain) return
        var power = 0f; for (i in 0 until n) power += l[i] * l[i] + r[i] * r[i]
        loudIn += (power / n - loudIn) * .012f
        if (hollow > .02f) {
            for (i in 0 until n) { val m = (l[i] + r[i]) / 2; val d = (l[i] - r[i]) / 2; mid += (m * m - mid) * 2e-5f; side += (d * d - side) * 2e-5f; low[i] = m }
            keepLow.run(low, n); val cut = hollow * (.35f + .55f * min(1f, side / mid * 14)); val wide = 1 + .5f * hollow
            for (i in 0 until n) { val m = (l[i] + r[i]) / 2; val d = (l[i] - r[i]) / 2 * wide; val k = low[i] + (m - low[i]) * (1 - cut); l[i] = k + d; r[i] = k - d }
        }
        if (drive > .02f) { val g = 1 + 16 * drive * drive + 2 * drive; val wet = min(1f, drive * 1.5f); val trim = 1.5f / g.pow(.62f); for (i in 0 until n) { l[i] += (tanh(l[i] * g + .06f) * trim - l[i]) * wet; r[i] += (tanh(r[i] * g + .06f) * trim - r[i]) * wet } }
        if (crush > .02f) { val every = 1 + 9 * crush * sr / 48000; val steps = 2f.pow(9 - 5 * crush); val wet = min(1f, crush * 1.6f); for (i in 0 until n) { if (++held[2] >= every) { held[2] -= every; held[0] = round(l[i] * steps) / steps; held[1] = round(r[i] * steps) / steps }; l[i] += (held[0] - l[i]) * wet; r[i] += (held[1] - r[i]) * wet } }
        if (ring > .02f) { val w = TAU * 62 / sr; val wet = .85f * ring; for (i in 0 until n) { val c = sin((t + i) * w).toFloat() * 1.5f; l[i] += (l[i] * c - l[i]) * wet; r[i] += (r[i] * c - r[i]) * wet } }
        for (f in eq[0]) f.run(l, n); for (f in eq[1]) f.run(r, n)
        waver?.let { (a, b) ->
            val size = a.size; val depth = .0042f * sr * wobble; val w = TAU * .75 / sr; val base = depth + 60; val wet = .45f + .4f * wobble
            fun read(d: Float, buf: FloatArray): Float { var p = waverAt - d; if (p < 0) p += size; val k = p.toInt(); val f = p - k; return buf[k % size] + (buf[(k + 1) % size] - buf[k % size]) * f }
            for (i in 0 until n) { a[waverAt] = l[i]; b[waverAt] = r[i]; l[i] += (read(base + depth * sin((t + i) * w).toFloat(), a) - l[i]) * wet; r[i] += (read(base + depth * sin((t + i) * w + 1.3).toFloat(), b) - r[i]) * wet; if (++waverAt == size) waverAt = 0 }
        }
        repeats?.let { (a, b) -> val back = .28f + .34f * echo; val wet = .5f * echo; for (i in 0 until n) { val x = a[repeatAt]; val y = b[repeatAt]; damp[0] += (y - damp[0]) * .35f; damp[1] += (x - damp[1]) * .35f; a[repeatAt] = l[i] + damp[0] * back; b[repeatAt] = r[i] + damp[1] * back; l[i] += x * wet; r[i] += y * wet; if (++repeatAt == a.size) repeatAt = 0 } }
        if (comb != null && pass != null) {
            val back = .74f + .23f * space; val wet = .5f * space; val dry = 1 - .32f * space
            for (c in 0..1) { val x = if (c == 1) r else l; val cb = comb[c]; val ca = combAt[c]; val cl = combLow[c]; val pb = pass[c]; val pa = passAt[c]
                for (i in 0 until n) { val input = x[i] * .09f; var sum = 0f
                    for (k in 0 until 8) { val buf = cb[k]; var p = ca[k]; val v = buf[p]; sum += v; cl[k] = v * .72f + cl[k] * .28f; buf[p] = input + cl[k] * back; if (++p == buf.size) p = 0; ca[k] = p }
                    for (k in 0 until 4) { val buf = pb[k]; var p = pa[k]; val v = buf[p]; buf[p] = sum + v * .5f; sum = v - sum; if (++p == buf.size) p = 0; pa[k] = p }
                    x[i] = x[i] * dry + sum * wet } }
        }
        if (spin > .02f) { val w = TAU / (sr * 8.2); for (i in 0 until n) { val a = (t + i) * w; val m = (l[i] + r[i]) * .5f; val p = sin(a).toFloat(); val back = max(0f, -cos(a).toFloat()) * .6f * spin; val u = l[i] + (m * sqrt(1 - .92f * p) - l[i]) * spin; val v = r[i] + (m * sqrt(1 + .92f * p) - r[i]) * spin; behind[0] += (u - behind[0]) * .16f; behind[1] += (v - behind[1]) * .16f; l[i] = u + (behind[0] - u) * back; r[i] = v + (behind[1] - v) * back } }
        power = 0f; for (i in 0 until n) power += l[i] * l[i] + r[i] * r[i]
        loudOut += (power / n - loudOut) * .012f; val gain = sqrt((loudIn + 1e-7f) / (loudOut + 1e-7f)).coerceIn(.12f, 3f)
        for (i in 0 until n) { l[i] = soft(l[i] * gain); r[i] = soft(r[i] * gain) }
        t += n
    }
    private fun soft(v: Float) = if (abs(v) > .8f) sign(v) * (.8f + .2f * tanh((abs(v) - .8f) * 5)) else v

    private class Biquad(kind: Char, freq: Double, rate: Int, gain: Double = 0.0) {
        private val k = FloatArray(5); private var x1 = 0f; private var x2 = 0f; private var y1 = 0f; private var y2 = 0f
        init {
            val w = TAU * min(freq, rate * .45) / rate; val c = cos(w); val al = sin(w) / 2 * sqrt(2.0); val a = 10.0.pow(gain / 40); val q = 2 * sqrt(a) * al
            val (b, d) = when (kind) {
                'p' -> doubleArrayOf((1 - c) / 2, 1 - c, (1 - c) / 2) to doubleArrayOf(1 + al, -2 * c, 1 - al)
                'c' -> doubleArrayOf((1 + c) / 2, -1 - c, (1 + c) / 2) to doubleArrayOf(1 + al, -2 * c, 1 - al)
                'l' -> doubleArrayOf(a * (a + 1 - (a - 1) * c + q), 2 * a * (a - 1 - (a + 1) * c), a * (a + 1 - (a - 1) * c - q)) to doubleArrayOf(a + 1 + (a - 1) * c + q, -2 * (a - 1 + (a + 1) * c), a + 1 + (a - 1) * c - q)
                else -> doubleArrayOf(a * (a + 1 + (a - 1) * c + q), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - q)) to doubleArrayOf(a + 1 - (a - 1) * c + q, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - q)
            }
            for (i in 0..2) k[i] = (b[i] / d[0]).toFloat(); k[3] = (d[1] / d[0]).toFloat(); k[4] = (d[2] / d[0]).toFloat()
        }
        fun run(x: FloatArray, n: Int) { val (b0, b1, b2, a1, a2) = k; for (i in 0 until n) { val v = x[i]; val y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = if (abs(y) < 1e-15f) 0f else y; x[i] = y } }
    }
    companion object { const val BLOCK = 512; private const val TAU = PI * 2; private val COMB = intArrayOf(1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617); private val PASS = intArrayOf(556, 441, 341, 225); fun speed(sound: FloatArray) = 2f.pow(sound[0] * .42f) }
}
