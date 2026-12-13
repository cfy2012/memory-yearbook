package com.memory.yearbook

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout

/**
 * 纪念册 App 外壳：一个认真对待的 WebView 容器。
 * - 首次打开填网址，之后记住
 * - 支持照片上传、下载、外链跳浏览器
 * - 下拉刷新、返回键逐层后退、再按一次退出
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private lateinit var refresh: SwipeRefreshLayout
    private lateinit var overlay: FrameLayout
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var lastBackAt = 0L

    private val prefs by lazy { getSharedPreferences("memory_app", MODE_PRIVATE) }

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val cb = filePathCallback
        filePathCallback = null
        if (cb == null) return@registerForActivityResult
        var uris: Array<Uri>? = null
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            uris = when {
                clip != null && clip.itemCount > 0 -> Array(clip.itemCount) { clip.getItemAt(it).uri }
                data.data != null -> arrayOf(data.data!!)
                else -> null
            }
        }
        cb.onReceiveValue(uris)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#0A0A1A")
        window.navigationBarColor = Color.parseColor("#0A0A1A")

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#0A0A1A"))

        web = WebView(this)
        configureWeb()

        refresh = SwipeRefreshLayout(this)
        refresh.setColorSchemeColors(Color.parseColor("#6C5CFF"), Color.parseColor("#E28A5C"))
        refresh.setProgressBackgroundColorSchemeColor(Color.parseColor("#14122A"))
        refresh.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        refresh.setOnRefreshListener { web.reload() }
        root.addView(refresh, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        overlay = FrameLayout(this)
        overlay.visibility = View.GONE
        root.addView(overlay, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        // 右上角小菜单：刷新 / 改网址 / 浏览器打开
        val menuBtn = TextView(this).apply {
            text = "⋮"
            textSize = 20f
            setTextColor(Color.parseColor("#B9B4D6"))
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#400A0A1A"))
            setOnClickListener { showMenu(it) }
        }
        val mlp = FrameLayout.LayoutParams(dp(38), dp(38), Gravity.TOP or Gravity.END)
        mlp.topMargin = dp(6)
        mlp.rightMargin = dp(6)
        root.addView(menuBtn, mlp)

        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (overlay.visibility == View.VISIBLE) {
                    if (web.url == null) finish() else overlay.visibility = View.GONE
                    return
                }
                if (web.canGoBack()) {
                    web.goBack()
                    return
                }
                val now = System.currentTimeMillis()
                if (now - lastBackAt < 2000) {
                    finish()
                } else {
                    lastBackAt = now
                    toast("再按一次退出")
                }
            }
        })

        val saved = prefs.getString("url", "").orEmpty()
        val startUrl = if (saved.isNotBlank()) saved else BuildConfig.DEFAULT_URL
        if (startUrl.isBlank()) showSetup("") else web.loadUrl(startUrl)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWeb() {
        val s = web.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.loadWithOverviewMode = true
        s.useWideViewPort = true
        s.setSupportZoom(false)
        s.builtInZoomControls = false
        s.displayZoomControls = false
        s.mediaPlaybackRequiresUserGesture = false
        s.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.userAgentString = s.userAgentString + " MemoryYearbook/1.0"
        s.allowFileAccess = false
        s.allowContentAccess = true

        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = true
        web.setBackgroundColor(Color.parseColor("#0A0A1A"))

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url ?: return false
                return openExternalIfNeeded(u)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                refresh.isRefreshing = false
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    refresh.isRefreshing = false
                    showError(error?.description?.toString()?.takeIf { it.isNotBlank() } ?: "打不开这个页面")
                }
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                return try {
                    pickFile.launch(params!!.createIntent())
                    true
                } catch (e: Exception) {
                    filePathCallback = null
                    false
                }
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress >= 90) refresh.isRefreshing = false
            }
        }

        web.setDownloadListener { url, _, _, _, _ ->
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
        }
    }

    private fun siteHost(): String? {
        val raw = prefs.getString("url", "").orEmpty().ifBlank { BuildConfig.DEFAULT_URL }
        if (raw.isBlank()) return null
        return runCatching { Uri.parse(raw).host }.getOrNull()
    }

    private fun openExternalIfNeeded(u: Uri): Boolean {
        val host = u.host ?: return false
        val mine = siteHost() ?: return false
        if (host == mine) return false
        // 站外的链接（不管 http 还是别的 scheme）都交给系统处理
        return runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, u))
            true
        }.getOrDefault(false)
    }

    /* ---------------- 首次配置 ---------------- */

    private fun showSetup(prefill: String) {
        overlay.removeAllViews()
        overlay.setBackgroundColor(Color.parseColor("#0A0A1A"))

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(26), dp(30), dp(26), dp(30))
        }

        box.addView(TextView(this).apply {
            text = "我们的四年"
            textSize = 30f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("serif", Typeface.BOLD)
        })

        box.addView(TextView(this).apply {
            text = "班级纪念册 · 第一次打开要填个网址"
            textSize = 13f
            setTextColor(Color.parseColor("#8B87A8"))
            setPadding(0, dp(8), 0, dp(24))
        })

        val input = EditText(this).apply {
            hint = "https://你的域名/memory/index.php"
            setHintTextColor(Color.parseColor("#5C5878"))
            setTextColor(Color.WHITE)
            textSize = 15f
            setText(prefill)
            setSingleLine(true)
            setPadding(dp(14), dp(14), dp(14), dp(14))
            setBackgroundColor(Color.parseColor("#171530"))
        }
        box.addView(input, LinearLayout.LayoutParams(MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        val go = Button(this).apply {
            text = "打开纪念册"
            textSize = 15f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#6C5CFF"))
        }
        val glp = LinearLayout.LayoutParams(MATCH_PARENT, dp(50))
        glp.topMargin = dp(16)
        box.addView(go, glp)

        box.addView(TextView(this).apply {
            text = "填完会记住，下次直接进。\n想换地址：点右上角 ⋮ → 改网址。"
            textSize = 12f
            setTextColor(Color.parseColor("#6E6A8C"))
            setPadding(0, dp(18), 0, 0)
        })

        go.setOnClickListener {
            var u = input.text.toString().trim()
            if (u.isBlank()) {
                toast("先把网址填上")
                return@setOnClickListener
            }
            if (!u.startsWith("http://") && !u.startsWith("https://")) u = "https://$u"
            prefs.edit().putString("url", u).apply()
            overlay.visibility = View.GONE
            web.loadUrl(u)
        }

        val lp = FrameLayout.LayoutParams(MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER)
        overlay.addView(box, lp)
        overlay.visibility = View.VISIBLE
    }

    /* ---------------- 错误页 ---------------- */

    private fun showError(msg: String) {
        overlay.removeAllViews()
        overlay.setBackgroundColor(Color.parseColor("#0A0A1A"))

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(28), dp(28), dp(28))
        }

        box.addView(TextView(this).apply {
            text = "🥲"
            textSize = 42f
            gravity = Gravity.CENTER
        })

        box.addView(TextView(this).apply {
            text = "没连上"
            textSize = 20f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setPadding(0, dp(10), 0, dp(8))
        })

        box.addView(TextView(this).apply {
            text = msg
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#8B87A8"))
        })

        val retry = Button(this).apply {
            text = "重试"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#6C5CFF"))
            setOnClickListener {
                overlay.visibility = View.GONE
                refresh.isRefreshing = true
                web.reload()
            }
        }
        val rlp = LinearLayout.LayoutParams(dp(160), dp(46))
        rlp.topMargin = dp(22)
        box.addView(retry, rlp)

        val edit = Button(this).apply {
            text = "改网址"
            setTextColor(Color.parseColor("#B9B4D6"))
            setBackgroundColor(Color.parseColor("#1E1B38"))
            setOnClickListener { showSetup(prefs.getString("url", "").orEmpty()) }
        }
        val elp = LinearLayout.LayoutParams(dp(160), dp(46))
        elp.topMargin = dp(10)
        box.addView(edit, elp)

        overlay.addView(box, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER))
        overlay.visibility = View.VISIBLE
    }

    /* ---------------- 菜单 ---------------- */

    private fun showMenu(anchor: View) {
        val pm = PopupMenu(this, anchor)
        pm.menu.add(0, 1, 0, "刷新")
        pm.menu.add(0, 2, 1, "改网址")
        pm.menu.add(0, 3, 2, "用浏览器打开")
        pm.menu.add(0, 4, 3, "关于")
        pm.setOnMenuItemClickListener { item ->
            when (item.itemId) {
                1 -> {
                    overlay.visibility = View.GONE
                    web.reload()
                }
                2 -> showSetup(prefs.getString("url", "").orEmpty())
                3 -> web.url?.let { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(it))) } }
                4 -> toast("纪念册 1.0 · 网页装进手机")
            }
            true
        }
        pm.show()
    }

    /* ---------------- 杂项 ---------------- */

    private fun toast(msg: String) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        runCatching {
            web.loadUrl("about:blank")
            web.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private val MATCH_PARENT = ViewGroup.LayoutParams.MATCH_PARENT
        private val WRAP_CONTENT = ViewGroup.LayoutParams.WRAP_CONTENT
    }
}
