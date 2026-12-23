package app.kaze

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.Process
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Decodes a song, dresses it up and plays it. Works from files on the watch, so it needs no phone and no network. */
class Engine(private val context: Context, private val onEnd: (Song) -> Unit, private val onFail: (Song) -> Unit) {
    private class Job(val song: Song, val from: Long)
    private val lock = Object()
    @Volatile private var job: Job? = null
    @Volatile private var running = false
    @Volatile private var jump = -1L
    @Volatile private var sound = FloatArray(12)
    @Volatile private var fresh = false
    @Volatile private var track: AudioTrack? = null
    @Volatile private var writtenMs = 0f; @Volatile private var written = 0L; @Volatile private var rate = 1f; @Volatile private var hz = 44100
    private val beats = FloatArray(256)
    init { Thread({ Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO); while (true) { val j = synchronized(lock) { while (job == null) lock.wait(); job!! }; try { render(j) } catch (_: Exception) { val mine = synchronized(lock) { (job === j).also { if (it) { job = null; running = false } } }; if (mine) onFail(j.song) } } }, "Kaze sound").apply { isDaemon = true; start() } }

    fun open(song: Song, from: Long, start: Boolean) = synchronized(lock) { jump = -1; writtenMs = from.toFloat(); written = 0; running = start; job = Job(song, from); lock.notifyAll() }
    fun play() = synchronized(lock) { running = true; lock.notifyAll() }
    fun pause() = synchronized(lock) { running = false; lock.notifyAll() }
    fun seek(ms: Long) = synchronized(lock) { jump = max(0, ms); lock.notifyAll() }
    fun dress(s: FloatArray) { sound = s; fresh = true }
    fun stop() = synchronized(lock) { job = null; running = false; lock.notifyAll() }
    private fun head() = track?.let { runCatching { it.playbackHeadPosition.toLong() and 0xffffffffL }.getOrDefault(0) } ?: 0
    val position: Long get() { if (jump >= 0) return jump; return max(0f, writtenMs - max(0, written - head()) * 1000f / hz * rate).toLong() }
    val beat: Float get() = if (!running) 0f else beats[(head() / Shaper.BLOCK % beats.size).toInt()]

    private fun render(j: Job) {
        val source = MediaExtractor(); var codec: MediaCodec? = null; var out: AudioTrack? = null
        try {
            if (j.song.asset != null) context.assets.openFd(j.song.asset).use { source.setDataSource(it.fileDescriptor, it.startOffset, it.length) } else source.setDataSource(j.song.file!!.path)
            val n = (0 until source.trackCount).first { source.getTrackFormat(it).getString(MediaFormat.KEY_MIME)!!.startsWith("audio/") }; source.selectTrack(n); val format = source.getTrackFormat(n)
            codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!).apply { configure(format, null, null, 0); start() }
            var sr = format.getInteger(MediaFormat.KEY_SAMPLE_RATE); var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT); var floats = false
            if (j.from > 0) source.seekTo(j.from * 1000, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
            var shaper = Shaper(sound, sr); fresh = false; rate = Shaper.speed(sound); val info = MediaCodec.BufferInfo(); var fed = false; var drained = false; var tail = 0
            val l = FloatArray(Shaper.BLOCK); val r = FloatArray(Shaper.BLOCK); val pcm = ShortArray(Shaper.BLOCK * 2); var fill = 0; var step = 0.0; var pl = 0f; var pr = 0f; var low = 0f; var calm = 1e-4f
            fun open(): AudioTrack { hz = sr; return AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()).setAudioFormat(AudioFormat.Builder().setSampleRate(sr).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build()).setBufferSizeInBytes(max(AudioTrack.getMinBufferSize(sr, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT) * 2, sr)).build().also { it.play(); track = it } }
            fun flush() {
                if (fill == 0) return; for (i in fill until Shaper.BLOCK) { l[i] = 0f; r[i] = 0f }
                shaper.process(l, r, Shaper.BLOCK); var bump = 0f
                for (i in 0 until Shaper.BLOCK) { val v = (l[i] + r[i]) / 2; low += (v - low) * .02f; bump += low * low; pcm[i * 2] = (l[i].coerceIn(-1f, 1f) * 32700).toInt().toShort(); pcm[i * 2 + 1] = (r[i].coerceIn(-1f, 1f) * 32700).toInt().toShort() }
                bump = sqrt(bump / Shaper.BLOCK); calm += (bump - calm) * .02f; val was = beats[((written / Shaper.BLOCK + beats.size - 1) % beats.size).toInt()]; beats[(written / Shaper.BLOCK % beats.size).toInt()] = max(was * .82f, min(1f, max(0f, (bump / (calm + .002f) - 1.15f) * 1.1f)))
                var at = 0; while (at < pcm.size && job === j && jump < 0) { val w = out!!.write(pcm, at, pcm.size - at); if (w <= 0) break; at += w }
                written += Shaper.BLOCK; writtenMs += Shaper.BLOCK * 1000f / sr * rate; fill = 0
            }
            fun push(a: Float, b: Float) { while (step < 1.0) { val f = step.toFloat(); l[fill] = pl + (a - pl) * f; r[fill] = pr + (b - pr) * f; if (++fill == Shaper.BLOCK) flush(); step += rate }; step -= 1.0; pl = a; pr = b }
            while (job === j) {
                if (!running) { out?.pause(); synchronized(lock) { while (!running && job === j && jump < 0) lock.wait() }; if (running) out?.play() }
                if (jump >= 0) { val to = jump; source.seekTo(to * 1000, MediaExtractor.SEEK_TO_CLOSEST_SYNC); codec.flush(); out?.apply { pause(); flush(); if (running) play() }; fed = false; drained = false; tail = 0; fill = 0; step = 0.0; written = 0; writtenMs = to.toFloat(); jump = -1; if (!running) continue }
                if (fresh) { fresh = false; shaper = Shaper(sound, sr); rate = Shaper.speed(sound) }
                if (!fed) { val i = codec.dequeueInputBuffer(4000); if (i >= 0) { val size = source.readSampleData(codec.getInputBuffer(i)!!, 0); if (size < 0) { codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); fed = true } else { codec.queueInputBuffer(i, 0, size, source.sampleTime, 0); source.advance() } } }
                if (!drained) {
                    val i = codec.dequeueOutputBuffer(info, 8000)
                    if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { val f = codec.outputFormat; val was = sr; sr = f.getInteger(MediaFormat.KEY_SAMPLE_RATE); channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT); floats = f.containsKey(MediaFormat.KEY_PCM_ENCODING) && f.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT; if (out != null && was != sr) { out.release(); out = null; written = 0 }; shaper = Shaper(sound, sr) }
                    else if (i >= 0) {
                        if (info.size > 0) {
                            if (out == null) out = open(); val data = codec.getOutputBuffer(i)!!.order(ByteOrder.nativeOrder()); data.position(info.offset); data.limit(info.offset + info.size)
                            if (floats) { val s = data.asFloatBuffer(); val a = FloatArray(s.remaining()); s.get(a); codec.releaseOutputBuffer(i, false); var k = 0; while (k + channels <= a.size && job === j && jump < 0) { push(a[k], a[k + min(1, channels - 1)]); k += channels } }
                            else { val s = data.asShortBuffer(); val a = ShortArray(s.remaining()); s.get(a); codec.releaseOutputBuffer(i, false); var k = 0; while (k + channels <= a.size && job === j && jump < 0) { push(a[k] / 32768f, a[k + min(1, channels - 1)] / 32768f); k += channels } }
                        } else codec.releaseOutputBuffer(i, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) { drained = true; tail = (sr * 1.6f * max(sound[6], sound[7])).toInt() }
                    }
                } else if (tail > 0) { push(0f, 0f); tail-- }
                else { flush(); val end = written; while (job === j && jump < 0 && running && head() < end - Shaper.BLOCK) Thread.sleep(20); if (jump < 0 && running) { val mine = synchronized(lock) { (job === j).also { if (it) { job = null } } }; if (mine) onEnd(j.song); return } }
            }
        } finally { track = null; runCatching { out?.pause(); out?.flush(); out?.release() }; runCatching { codec?.stop() }; runCatching { codec?.release() }; source.release() }
    }
}
