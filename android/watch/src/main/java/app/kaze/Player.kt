package app.kaze

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper

/** What is playing, and what comes next. */
object Player {
    private lateinit var app: Context; private lateinit var notes: SharedPreferences; private lateinit var engine: Engine; private lateinit var audio: AudioManager
    private val main = Handler(Looper.getMainLooper()); private var loaded: String? = null; private var order = emptyList<String>()
    lateinit var song: Song; private set
    lateinit var form: Form; private set
    var playing = false; private set
    var shuffle = false; private set
    var liked = emptySet<String>(); private set
    var watch: ((change: Int) -> Unit)? = null; var notice: ((String) -> Unit)? = null; var service: (() -> Unit)? = null
    val position get() = if (loaded == song.id) engine.position else 0L
    val beat get() = if (playing) engine.beat else 0f

    fun open(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext; Kaze.open(app); audio = app.getSystemService(AudioManager::class.java); notes = app.getSharedPreferences("kaze", 0)
        song = Kaze.songs.firstOrNull { it.id == notes.getString("song", null) } ?: Kaze.songs.last { it.asset != null }.let { Kaze.songs.first { s -> s.asset != null } }; form = Kaze.forms[0]; shuffle = notes.getBoolean("shuffle", false); liked = notes.getStringSet("liked", emptySet())!!.toSet()
        engine = Engine(app, { main.post { if (playing && it.id == song.id) { loaded = null; skip(1) } } }, { main.post { playing = false; loaded = null; tell(0); notice?.invoke("This song can’t be played here.") } })
    }
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
    private var resume = false
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attributes).setOnAudioFocusChangeListener { when (it) { AudioManager.AUDIOFOCUS_LOSS -> { resume = false; pause() }; AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> { resume = playing; pause(false) }; AudioManager.AUDIOFOCUS_GAIN -> if (resume) { resume = false; play() } } }.build()
    /** Many watches have no speaker for music, so say so instead of playing into nothing. */
    fun audible() = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in setOf(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLE_SPEAKER, AudioDeviceInfo.TYPE_HEARING_AID, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_HEADSET) }

    private fun tell(change: Int) { watch?.invoke(change); service?.invoke() }
    fun play(next: Song = song, from: Long = -1, change: Int = 0) {
        if (!audible()) { notice?.invoke("Connect headphones first."); return }
        if (audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { notice?.invoke("Something else is using the sound."); return }
        if (loaded == next.id && next.id == song.id) { if (from >= 0) engine.seek(from); engine.play() } else { song = next; loaded = next.id; engine.dress(form.sound); engine.open(next, max(from), true) }
        playing = true; notes.edit().putString("song", next.id).apply(); tell(change); runCatching { app.startForegroundService(Intent(app, PlayService::class.java)) }
    }
    private fun max(v: Long) = if (v < 0) 0 else v
    fun pause(letGo: Boolean = true) { if (!playing) return; playing = false; engine.pause(); if (letGo) audio.abandonAudioFocusRequest(focus); tell(0) }
    fun toggle() { if (playing) pause() else play() }
    fun seek(ms: Long) { if (loaded == song.id) engine.seek(ms.coerceIn(0, song.length)); tell(0) }
    fun skip(way: Int) {
        if (way < 0 && position > 4000) { seek(0); return }
        val ids = Kaze.songs.map { it.id }; if (shuffle && (order.size != ids.size || !order.containsAll(ids))) order = listOf(song.id) + (ids - song.id).shuffled()
        val line = if (shuffle) order else ids; val next = line[(line.indexOf(song.id).coerceAtLeast(0) + way + line.size) % line.size]; play(Kaze.songs.first { it.id == next }, 0, way)
    }
    fun dress(next: Form) { form = next; engine.dress(next.sound); tell(0) }
    fun shuffle() { shuffle = !shuffle; order = emptyList(); notes.edit().putBoolean("shuffle", shuffle).apply() }
    fun like() { liked = if (song.id in liked) liked - song.id else liked + song.id; notes.edit().putStringSet("liked", liked).apply() }
    fun remove(gone: Song) { if (gone.id == song.id) { pause(); engine.stop(); loaded = null }; Kaze.remove(gone); if (gone.id == song.id) { song = Kaze.songs.first(); tell(1) } }
}

class PlayService : Service() {
    private lateinit var session: MediaSession
    private val unplugged = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = Player.pause() }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate(); Player.open(this); getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("play", "Now playing", NotificationManager.IMPORTANCE_LOW))
        session = MediaSession(this, "Kaze").apply { setCallback(object : MediaSession.Callback() { override fun onPlay() = Player.play(); override fun onPause() = Player.pause(); override fun onSkipToNext() = Player.skip(1); override fun onSkipToPrevious() = Player.skip(-1); override fun onSeekTo(position: Long) = Player.seek(position); override fun onStop() = Player.pause() }); isActive = true }
        registerReceiver(unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); Player.service = ::show
    }
    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int { show(); return START_NOT_STICKY }
    private fun show() {
        val s = Player.song; val art = Kaze.picture("scene-${s.place}")
        session.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, s.title).putString(MediaMetadata.METADATA_KEY_ARTIST, s.artist).putLong(MediaMetadata.METADATA_KEY_DURATION, s.length).putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art).build())
        session.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO).setState(if (Player.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, Player.position, if (Player.playing) Shaper.speed(Player.form.sound) else 0f).build())
        val note = Notification.Builder(this, "play").setSmallIcon(Icon.createWithResource(this, R.drawable.wind)).setContentTitle(s.title).setContentText(s.artist).setOngoing(Player.playing).setCategory(Notification.CATEGORY_TRANSPORT).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, WatchActivity::class.java), PendingIntent.FLAG_IMMUTABLE)).setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken)).build()
        startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); if (!Player.playing) stopForeground(STOP_FOREGROUND_DETACH)
    }
    override fun onDestroy() { Player.service = null; unregisterReceiver(unplugged); session.release(); super.onDestroy() }
}
