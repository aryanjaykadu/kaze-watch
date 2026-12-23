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
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64

/** Keeps the music going with the screen off, and gives it lock screen and headphone buttons. */
class PlayService : Service() {
    private lateinit var session: MediaSession
    private val unplugged = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { command?.invoke("pause") } }

    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate(); live = this
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("play", "Now playing", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        session = MediaSession(this, "Kaze").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { command?.invoke("play") }
                override fun onPause() { command?.invoke("pause") }
                override fun onSkipToNext() { command?.invoke("next") }
                override fun onSkipToPrevious() { command?.invoke("previous") }
                override fun onSeekTo(position: Long) { command?.invoke("seek:${position / 1000.0}") }
            }); isActive = true
        }
        registerReceiver(unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
    }
    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
        intent?.getStringExtra("do")?.let { command?.invoke(it) }; show(); return START_NOT_STICKY
    }

    private fun show() {
        val s = now
        session.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, s.title).putString(MediaMetadata.METADATA_KEY_ARTIST, s.artist).putLong(MediaMetadata.METADATA_KEY_DURATION, (s.duration * 1000).toLong()).putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, s.art).build())
        session.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO).setState(if (s.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, (s.position * 1000).toLong(), if (s.playing) 1f else 0f).build())
        fun button(icon: Int, name: String, what: String) = Notification.Action.Builder(Icon.createWithResource(this, icon), name, PendingIntent.getService(this, what.hashCode(), Intent(this, PlayService::class.java).putExtra("do", what), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()
        val note = Notification.Builder(this, "play").setSmallIcon(R.drawable.wind).setLargeIcon(s.art).setContentTitle(s.title).setContentText(s.artist).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(s.playing)
            .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, PhoneActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
            .addAction(button(android.R.drawable.ic_media_previous, "Previous", "previous")).addAction(if (s.playing) button(android.R.drawable.ic_media_pause, "Pause", "pause") else button(android.R.drawable.ic_media_play, "Play", "play")).addAction(button(android.R.drawable.ic_media_next, "Next", "next"))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2)).build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(1, note)
    }
    override fun onDestroy() { live = null; unregisterReceiver(unplugged); session.release(); super.onDestroy() }

    class Now(val title: String = "Kaze", val artist: String = "", val playing: Boolean = false, val position: Double = 0.0, val duration: Double = 0.0, val art: Bitmap? = null)
    companion object {
        @Volatile var command: ((String) -> Unit)? = null
        private var live: PlayService? = null
        private var now = Now()
        private val main = Handler(Looper.getMainLooper())
        fun update(context: Context, title: String, artist: String, playing: Boolean, position: Double, duration: Double, art: String) {
            val same = title == now.title && artist == now.artist
            val picture = if (same && now.art != null) now.art else runCatching { Base64.decode(art.substringAfter(','), Base64.DEFAULT).let { BitmapFactory.decodeByteArray(it, 0, it.size) } }.getOrNull()
            main.post { now = Now(title, artist, playing, position, duration, picture); val s = live; if (s != null) s.show() else if (playing) runCatching { context.startForegroundService(Intent(context, PlayService::class.java)) } }
        }
    }
}
