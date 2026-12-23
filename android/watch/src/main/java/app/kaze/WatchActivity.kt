package app.kaze

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.TextView
import android.graphics.drawable.GradientDrawable

class WatchActivity : Activity() {
    private lateinit var stage: StageView; private lateinit var pages: Pages; private lateinit var toast: TextView
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); Player.open(this)
        lateinit var p: Pages; stage = StageView(this, { p.menu() }, { p.costumes() }); p = Pages(this, stage); pages = p; val dp = resources.displayMetrics.density
        toast = TextView(this).apply { typeface = resources.getFont(R.font.zen_bold); textSize = 14f; gravity = Gravity.CENTER; setTextColor(0xff16323f.toInt()); background = GradientDrawable().apply { cornerRadius = 22 * dp; setColor(0xfff1f6fa.toInt()) }; setPadding((16 * dp).toInt(), (11 * dp).toInt(), (16 * dp).toInt(), (11 * dp).toInt()); alpha = 0f }
        setContentView(FrameLayout(this).apply { addView(stage, -1, -1); addView(pages, -1, -1); addView(toast, FrameLayout.LayoutParams((resources.displayMetrics.widthPixels * .76f).toInt(), -2, Gravity.CENTER)) }); stage.requestFocus()
    }
    override fun onStart() { super.onStart(); Player.watch = stage::refresh; Player.notice = ::say; stage.refresh(0) }
    override fun onStop() { super.onStop(); Player.watch = null; Player.notice = null }
    override fun onDestroy() { pages.leave(); super.onDestroy() }
    private fun say(words: String) { toast.text = words; toast.animate().cancel(); toast.animate().alpha(1f).setDuration(180).withEndAction { toast.animate().alpha(0f).setStartDelay(2600).setDuration(300).start() }.setStartDelay(0).start(); if (words.startsWith("Connect")) toast.postDelayed({ if (!isDestroyed && !Player.audible()) runCatching { startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) } }, 1600) }
    @Deprecated("Deprecated in Java") override fun onBackPressed() { if (!pages.back()) @Suppress("DEPRECATION") super.onBackPressed() }
    @Deprecated("Deprecated in Java") override fun onActivityResult(request: Int, result: Int, data: Intent?) { if (request == 3 && result == RESULT_OK) pages.said(data) }
}
