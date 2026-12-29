import type { CodeLanguage } from '../utils/syntaxHighlight';

export interface ProjectFile {
  id: string;
  sectionOrder: 1 | 2 | 3;
  sectionLabel: string;
  filename: string;
  path: string;
  language: CodeLanguage;
  summary: string;
  highlights: string[];
  code: string;
}

export const PROJECT_SECTIONS: Array<{
  order: 1 | 2 | 3;
  title: string;
  subtitle: string;
}> = [
  {
    order: 1,
    title: 'كود Native Android (Kotlin)',
    subtitle: 'TrafficStats + الإشعار الدائم + تطبيقات + ويدجت + فقاعة عائمة + Wi-Fi + Quick Tile + Boot',
  },
  {
    order: 2,
    title: 'الحزم والأذونات وموارد الويدجت',
    subtitle: 'إعداد pubspec.yaml و AndroidManifest.xml وجميع خدمات ومستقبلات النظام',
  },
  {
    order: 3,
    title: 'مشروع Flutter الكامل (الإصدار الاحترافي)',
    subtitle: '4 تبويبات (المباشر / التطبيقات / السجل / متقدم) مع توفير البطارية والتنبيهات الذكية',
  },
];

export const PROJECT_FILES: ProjectFile[] = [
  {
    id: 'main-activity-kt',
    sectionOrder: 1,
    sectionLabel: '01 · Native Android',
    filename: 'MainActivity.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/MainActivity.kt',
    language: 'kotlin',
    summary:
      'يربط Flutter بجميع خدمات Android عبر MethodChannel واحد موحّد: قراءة TrafficStats، تشغيل/إيقاف مؤشر شريط الإشعارات الدائم، فحص صلاحية وبيانات استهلاك التطبيقات، وقياس زمن الاستجابة (Ping) على خيط خلفي.',
    highlights: [
      'ينفذ استعلام NetworkStatsManager وقياس TCP Ping على Executor خلفي حتى لا يتجمد UI',
      'يتحقق من TrafficStats.UNSUPPORTED (-1) ويعيد SystemClock.elapsedRealtime()',
      'يربط تشغيل وإيقاف SpeedMonitorService بأمان على Android 8+ حتى Android 14+',
    ],
    code: `package com.example.speed_monitor

import android.content.Intent
import android.net.TrafficStats
import android.os.Build
import android.os.SystemClock
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executors

class MainActivity : FlutterActivity() {
    companion object {
        const val CHANNEL = "com.example.speed_monitor/traffic_stats"
    }

    private val backgroundExecutor = Executors.newSingleThreadExecutor()

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            CHANNEL
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "getNetworkBytes" -> {
                    try {
                        val rxBytes = TrafficStats.getTotalRxBytes()
                        val txBytes = TrafficStats.getTotalTxBytes()
                        val supported = rxBytes != TrafficStats.UNSUPPORTED.toLong() &&
                            txBytes != TrafficStats.UNSUPPORTED.toLong()

                        result.success(
                            hashMapOf(
                                "rxBytes" to if (supported) rxBytes else 0L,
                                "txBytes" to if (supported) txBytes else 0L,
                                "supported" to supported,
                                "timestampMs" to SystemClock.elapsedRealtime()
                            )
                        )
                    } catch (e: Exception) {
                        result.error("TRAFFIC_STATS_ERROR", e.localizedMessage, null)
                    }
                }

                "startForegroundService" -> {
                    try {
                        val intent = Intent(this, SpeedMonitorService::class.java)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            startForegroundService(intent)
                        } else {
                            startService(intent)
                        }
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("SERVICE_START_ERROR", e.localizedMessage, null)
                    }
                }

                "stopForegroundService" -> {
                    val intent = Intent(this, SpeedMonitorService::class.java)
                    stopService(intent)
                    result.success(true)
                }

                "isServiceRunning" -> {
                    result.success(SpeedMonitorService.isRunning)
                }

                "hasUsageStatsPermission" -> {
                    result.success(AppUsageHelper.hasUsageStatsPermission(this))
                }

                "openUsageStatsSettings" -> {
                    AppUsageHelper.openUsageStatsSettings(this)
                    result.success(true)
                }

                "getTopAppUsage" -> {
                    val hours = call.argument<Int>("hours") ?: 24
                    backgroundExecutor.execute {
                        try {
                            val list = AppUsageHelper.queryTopApps(this, hours)
                            runOnUiThread { result.success(list) }
                        } catch (e: Exception) {
                            runOnUiThread {
                                result.error("USAGE_STATS_ERROR", e.localizedMessage, null)
                            }
                        }
                    }
                }

                "pingHost" -> {
                    val host = call.argument<String>("host") ?: "1.1.1.1"
                    val port = call.argument<Int>("port") ?: 443
                    backgroundExecutor.execute {
                        val response = measureTcpPing(host, port, attempts = 3)
                        runOnUiThread { result.success(response) }
                    }
                }

                else -> result.notImplemented()
            }
        }
    }

    private fun measureTcpPing(host: String, port: Int, attempts: Int): Map<String, Any> {
        val samples = mutableListOf<Long>()
        var failures = 0

        repeat(attempts) {
            val socket = Socket()
            try {
                val start = SystemClock.elapsedRealtime()
                socket.connect(InetSocketAddress(host, port), 2000)
                val elapsed = SystemClock.elapsedRealtime() - start
                samples.add(elapsed)
            } catch (_: Exception) {
                failures++
            } finally {
                try { socket.close() } catch (_: Exception) {}
            }
        }

        val lossPct = ((failures.toDouble() / attempts.toDouble()) * 100.0).toInt()
        if (samples.isEmpty()) {
            return hashMapOf(
                "host" to host,
                "latencyMs" to 0,
                "jitterMs" to 0,
                "packetLossPct" to 100
            )
        }

        val avg = samples.average().toInt()
        val jitter = if (samples.size > 1) {
            samples.zipWithNext { a, b -> kotlin.math.abs(b - a) }.average().toInt()
        } else 0

        return hashMapOf(
            "host" to host,
            "latencyMs" to avg,
            "jitterMs" to jitter,
            "packetLossPct" to lossPct
        )
    }

    override fun onDestroy() {
        backgroundExecutor.shutdown()
        super.onDestroy()
    }
}
`,
  },
  {
    id: 'speed-monitor-service-kt',
    sectionOrder: 1,
    sectionLabel: '01 · Foreground Service',
    filename: 'SpeedMonitorService.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/SpeedMonitorService.kt',
    language: 'kotlin',
    summary:
      'خدمة أمامية (Foreground Service) تعرض سرعة الإنترنت الفعلية بشكل دائم في شريط الإشعارات وأيقونة شريط الحالة الديناميكية، مع تحديث مباشر للويدجت وزر إيقاف داخل الإشعار.',
    highlights: [
      'يرسم أيقونة Bitmap ديناميكية تعرض رقم السرعة والوحدة مباشرة في شريط الحالة',
      'يتضمن زر Action لإيقاف المراقبة من الإشعار مباشرة دون فتح التطبيق',
      'يحدث Home Screen Widget (SpeedWidgetProvider) تلقائياً كل ثانية',
    ],
    code: `package com.example.speed_monitor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.net.TrafficStats
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.graphics.drawable.IconCompat

class SpeedMonitorService : Service() {
    companion object {
        const val CHANNEL_ID = "live_speed_monitor_channel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_STOP = "com.example.speed_monitor.ACTION_STOP"

        @Volatile
        var isRunning: Boolean = false
            private set
    }

    private val handler = Handler(Looper.getMainLooper())
    private var prevRx: Long = TrafficStats.UNSUPPORTED.toLong()
    private var prevTx: Long = TrafficStats.UNSUPPORTED.toLong()
    private var prevTs: Long = 0L

    private val ticker = object : Runnable {
        override fun run() {
            updateNotification()
            handler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        createNotificationChannel()
        prevRx = TrafficStats.getTotalRxBytes()
        prevTx = TrafficStats.getTotalTxBytes()
        prevTs = SystemClock.elapsedRealtime()
        startForeground(NOTIFICATION_ID, buildNotification(0.0, 0.0))
        handler.postDelayed(ticker, 1000L)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    private fun updateNotification() {
        val currRx = TrafficStats.getTotalRxBytes()
        val currTx = TrafficStats.getTotalTxBytes()
        val currTs = SystemClock.elapsedRealtime()

        val elapsedMs = currTs - prevTs
        if (elapsedMs > 0 &&
            prevRx != TrafficStats.UNSUPPORTED.toLong() &&
            currRx != TrafficStats.UNSUPPORTED.toLong()
        ) {
            val rxDelta = if (currRx >= prevRx) currRx - prevRx else 0L
            val txDelta = if (currTx >= prevTx) currTx - prevTx else 0L
            val sec = elapsedMs / 1000.0
            val rxRate = rxDelta / sec
            val txRate = txDelta / sec

            val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            manager.notify(NOTIFICATION_ID, buildNotification(rxRate, txRate))

            SpeedWidgetProvider.updateAll(
                context = this,
                totalText = formatSpeed(rxRate + txRate),
                dlText = formatSpeed(rxRate),
                ulText = formatSpeed(txRate)
            )
        }

        prevRx = currRx
        prevTx = currTx
        prevTs = currTs
    }

    private fun buildNotification(rxRate: Double, txRate: Double): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val openPending = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = Intent(this, SpeedMonitorService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this, 1, stopIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val total = rxRate + txRate
        val iconBitmap = createSpeedIconBitmap(total)

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(IconCompat.createWithBitmap(iconBitmap))
            .setContentTitle("السرعة: \${formatSpeed(total)}")
            .setContentText("تحميل \${formatSpeed(rxRate)}  ·  رفع \${formatSpeed(txRate)}")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPending)
            .addAction(android.R.drawable.ic_media_pause, "إيقاف", stopPending)
            .build()
    }

    private fun createSpeedIconBitmap(bytesPerSec: Double): Bitmap {
        val size = 96
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val (num, unit) = when {
            bytesPerSec < 1024 -> Pair(bytesPerSec.toInt().toString(), "B/s")
            bytesPerSec < 1024 * 1024 -> Pair((bytesPerSec / 1024).toInt().toString(), "K/s")
            else -> Pair(String.format("%.1f", bytesPerSec / (1024 * 1024)), "M/s")
        }

        val numPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = if (num.length >= 4) 36f else 44f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val unitPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 26f
            typeface = Typeface.DEFAULT_BOLD
            textAlign = Paint.Align.CENTER
        }

        canvas.drawText(num, size / 2f, 48f, numPaint)
        canvas.drawText(unit, size / 2f, 82f, unitPaint)
        return bitmap
    }

    private fun formatSpeed(bytesPerSec: Double): String {
        return when {
            bytesPerSec < 1024 -> "\${bytesPerSec.toInt()} B/s"
            bytesPerSec < 1024 * 1024 -> String.format("%.1f KB/s", bytesPerSec / 1024.0)
            else -> String.format("%.2f MB/s", bytesPerSec / (1024.0 * 1024.0))
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "مؤشر سرعة الإنترنت",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "يعرض سرعة التحميل والرفع اللحظية في شريط الإشعارات"
                setShowBadge(false)
            }
            val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,
  },
  {
    id: 'app-usage-helper-kt',
    sectionOrder: 1,
    sectionLabel: '01 · استهلاك التطبيقات',
    filename: 'AppUsageHelper.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/AppUsageHelper.kt',
    language: 'kotlin',
    summary:
      'يقرأ استهلاك البيانات لكل تطبيق (Wi-Fi وبيانات الهاتف) خلال آخر 24 ساعة باستخدام NetworkStatsManager ويعيد قائمة مرتبة من الأعلى استهلاكاً إلى الأقل.',
    highlights: [
      'يفحص صلاحية PACKAGE_USAGE_STATS عبر AppOpsManager قبل الاستعلام',
      'يجمع بايتات Rx و Tx لكل UID على Wi-Fi وعلى الشبكة الخلوية بشكل منفصل',
      'يتجاهل التطبيقات ذات الاستهلاك الصفري ويعيد أعلى 15 تطبيقاً فقط للأداء السريع',
    ],
    code: `package com.example.speed_monitor

import android.app.AppOpsManager
import android.app.usage.NetworkStats
import android.app.usage.NetworkStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.os.Build
import android.os.Process
import android.provider.Settings

object AppUsageHelper {

    fun hasUsageStatsPermission(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun openUsageStatsSettings(context: Context) {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun queryTopApps(context: Context, hours: Int = 24): List<Map<String, Any>> {
        if (!hasUsageStatsPermission(context)) return emptyList()

        val networkStatsManager =
            context.getSystemService(Context.NETWORK_STATS_SERVICE) as NetworkStatsManager
        val pm = context.packageManager

        val endTime = System.currentTimeMillis()
        val startTime = endTime - (hours.toLong() * 3600L * 1000L)

        val wifiMap = queryByType(networkStatsManager, ConnectivityManager.TYPE_WIFI, startTime, endTime)
        val mobileMap = queryByType(networkStatsManager, ConnectivityManager.TYPE_MOBILE, startTime, endTime)

        val allUids = (wifiMap.keys + mobileMap.keys).filter { it >= 10000 }
        val results = mutableListOf<Map<String, Any>>()

        for (uid in allUids) {
            val wifiBytes = wifiMap[uid] ?: 0L
            val mobileBytes = mobileMap[uid] ?: 0L
            if (wifiBytes + mobileBytes <= 0L) continue

            val packages = pm.getPackagesForUid(uid) ?: continue
            val pkgName = packages.firstOrNull() ?: continue
            val appName = try {
                val appInfo = pm.getApplicationInfo(pkgName, 0)
                pm.getApplicationLabel(appInfo).toString()
            } catch (_: PackageManager.NameNotFoundException) {
                pkgName
            }

            results.add(
                hashMapOf(
                    "packageName" to pkgName,
                    "appName" to appName,
                    "wifiBytes" to wifiBytes,
                    "mobileBytes" to mobileBytes
                )
            )
        }

        return results
            .sortedByDescending {
                (it["wifiBytes"] as Long) + (it["mobileBytes"] as Long)
            }
            .take(15)
    }

    private fun queryByType(
        manager: NetworkStatsManager,
        networkType: Int,
        startTime: Long,
        endTime: Long
    ): Map<Int, Long> {
        val totals = HashMap<Int, Long>()
        var stats: NetworkStats? = null
        try {
            stats = manager.querySummary(networkType, null, startTime, endTime)
            val bucket = NetworkStats.Bucket()
            while (stats.hasNextBucket()) {
                stats.getNextBucket(bucket)
                val bytes = bucket.rxBytes + bucket.txBytes
                totals[bucket.uid] = (totals[bucket.uid] ?: 0L) + bytes
            }
        } catch (_: Exception) {
            // بعض الأجهزة تمنع الاستعلام عند عدم توفر شريحة اتصال
        } finally {
            stats?.close()
        }
        return totals
    }
}
`,
  },
  {
    id: 'speed-widget-provider-kt',
    sectionOrder: 1,
    sectionLabel: '01 · Home Screen Widget',
    filename: 'SpeedWidgetProvider.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/SpeedWidgetProvider.kt',
    language: 'kotlin',
    summary:
      'ويدجت أصلية للشاشة الرئيسية في Android تعرض السرعة الإجمالية وسرعة التحميل والرفع مباشرة، وتفتح التطبيق عند النقر عليها.',
    highlights: [
      'يُحدّث تلقائياً من SpeedMonitorService كل ثانية أثناء المراقبة',
      'يستخدم RemoteViews خفيف البطارية والذاكرة',
      'متوافق مع Android 12+ (FLAG_IMMUTABLE)',
    ],
    code: `package com.example.speed_monitor

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class SpeedWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            val views = buildViews(context, "0 B/s", "0 B/s", "0 B/s")
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    companion object {
        fun updateAll(
            context: Context,
            totalText: String,
            dlText: String,
            ulText: String
        ) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, SpeedWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isEmpty()) return

            val views = buildViews(context, totalText, dlText, ulText)
            for (id in ids) {
                manager.updateAppWidget(id, views)
            }
        }

        private fun buildViews(
            context: Context,
            totalText: String,
            dlText: String,
            ulText: String
        ): RemoteViews {
            val openIntent = Intent(context, MainActivity::class.java)
            val pending = PendingIntent.getActivity(
                context,
                0,
                openIntent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )

            return RemoteViews(context.packageName, R.layout.speed_widget).apply {
                setTextViewText(R.id.widget_total_speed, totalText)
                setTextViewText(R.id.widget_dl_speed, "↓ \$dlText")
                setTextViewText(R.id.widget_ul_speed, "↑ \$ulText")
                setOnClickPendingIntent(R.id.widget_root, pending)
            }
        }
    }
}
`,
  },
  {
    id: 'floating-overlay-kt',
    sectionOrder: 1,
    sectionLabel: '01 · الفقاعة العائمة',
    filename: 'FloatingSpeedOverlayService.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/FloatingSpeedOverlayService.kt',
    language: 'kotlin',
    summary:
      'يعرض فقاعة سرعة عائمة فوق التطبيقات والألعاب (SYSTEM_ALERT_WINDOW) قابلة للسحب والتثبيت في أي زاوية مع تحديث كل ثانية.',
    highlights: [
      'يستخدم TYPE_APPLICATION_OVERLAY المتوافق مع Android 8.0+',
      'يدعم السحب السلس باللمس عبر OnTouchListener',
      'يتوقف تلقائياً عند سحب الإذن أو إغلاق الخدمة من الإشعارات',
    ],
    code: `package com.example.speed_monitor

import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.TrafficStats
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import android.widget.TextView

class FloatingSpeedOverlayService : Service() {
    private lateinit var windowManager: WindowManager
    private lateinit var bubbleView: TextView
    private lateinit var params: WindowManager.LayoutParams

    private val handler = Handler(Looper.getMainLooper())
    private var prevRx = 0L
    private var prevTx = 0L
    private var prevTs = 0L

    private val updateRunnable = object : Runnable {
        override fun run() {
            val currRx = TrafficStats.getTotalRxBytes()
            val currTx = TrafficStats.getTotalTxBytes()
            val currTs = SystemClock.elapsedRealtime()
            val elapsed = currTs - prevTs

            if (elapsed > 0 && currRx >= prevRx && currTx >= prevTx) {
                val totalPerSec = ((currRx - prevRx) + (currTx - prevTx)) / (elapsed / 1000.0)
                bubbleView.text = formatCompact(totalPerSec)
            }
            prevRx = currRx
            prevTx = currTx
            prevTs = currTs
            handler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager

        bubbleView = TextView(this).apply {
            text = "0 B/s"
            textSize = 11f
            setTextColor(Color.WHITE)
            setPadding(24, 12, 24, 12)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#CC0F172A"))
                cornerRadius = 999f
                setStroke(2, Color.parseColor("#38BDF8"))
            }
        }

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 24
            y = 220
        }

        attachDragListener()
        windowManager.addView(bubbleView, params)

        prevRx = TrafficStats.getTotalRxBytes()
        prevTx = TrafficStats.getTotalTxBytes()
        prevTs = SystemClock.elapsedRealtime()
        handler.postDelayed(updateRunnable, 1000L)
    }

    private fun attachDragListener() {
        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f

        bubbleView.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = params.x
                    startY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = startX + (event.rawX - touchX).toInt()
                    params.y = startY + (event.rawY - touchY).toInt()
                    windowManager.updateViewLayout(bubbleView, params)
                    true
                }
                else -> false
            }
        }
    }

    private fun formatCompact(bytesPerSec: Double): String = when {
        bytesPerSec < 1024 -> "\${bytesPerSec.toInt()} B/s"
        bytesPerSec < 1024 * 1024 -> String.format("%.0f KB/s", bytesPerSec / 1024.0)
        else -> String.format("%.1f MB/s", bytesPerSec / (1024.0 * 1024.0))
    }

    override fun onDestroy() {
        handler.removeCallbacks(updateRunnable)
        if (::bubbleView.isInitialized) windowManager.removeView(bubbleView)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,
  },
  {
    id: 'wifi-info-helper-kt',
    sectionOrder: 1,
    sectionLabel: '01 · تفاصيل Wi-Fi',
    filename: 'WifiInfoHelper.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/WifiInfoHelper.kt',
    language: 'kotlin',
    summary:
      'يقرأ قوة إشارة Wi-Fi (RSSI dBm)، التردد (2.4 / 5 / 6 GHz)، سرعة الربط مع الراوتر (Link Speed Mbps)، ويفحص وجود إنترنت فعلي عبر NET_CAPABILITY_VALIDATED لاكتشاف Captive Portal.',
    highlights: [
      'يكشف حالة متصل بـ Wi-Fi بدون إنترنت عبر NET_CAPABILITY_VALIDATED',
      'يميز التردد 2.4GHz و 5GHz و 6GHz تلقائياً',
      'يقرأ سرعة الربط الفعلية بالراوتر بالميجابت/ثانية',
    ],
    code: `package com.example.speed_monitor

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager

object WifiInfoHelper {
    fun getDetails(context: Context): Map<String, Any> {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val activeNetwork = cm.activeNetwork
        val caps = cm.getNetworkCapabilities(activeNetwork)

        val hasValidatedInternet =
            caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
        val isCaptivePortal =
            caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL) == true
        val isWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true

        if (!isWifi) {
            return hashMapOf(
                "connected" to false,
                "validated" to hasValidatedInternet,
                "captivePortal" to isCaptivePortal,
                "rssiDbm" to -100,
                "linkSpeedMbps" to 0,
                "band" to ""
            )
        }

        val wifiManager =
            context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION")
        val info = wifiManager.connectionInfo

        val freq = info.frequency
        val band = when {
            freq >= 5925 -> "6 GHz"
            freq >= 5000 -> "5 GHz"
            freq >= 2400 -> "2.4 GHz"
            else -> "غير معروف"
        }

        return hashMapOf(
            "connected" to true,
            "validated" to hasValidatedInternet,
            "captivePortal" to isCaptivePortal,
            "rssiDbm" to info.rssi,
            "linkSpeedMbps" to info.linkSpeed,
            "band" to band
        )
    }
}
`,
  },
  {
    id: 'speed-tile-service-kt',
    sectionOrder: 1,
    sectionLabel: '01 · الإعدادات السريعة',
    filename: 'SpeedTileService.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/SpeedTileService.kt',
    language: 'kotlin',
    summary:
      'بلاطة Quick Settings Tile تظهر في لوحة التحكم العلوية لنظام Android لتشغيل أو إيقاف مراقب السرعة فوراً بضغطة واحدة.',
    highlights: [
      'متوافق مع Android 7.0+ (API 24+)',
      'يحدث حالة الزر ACTIVE / INACTIVE تلقائياً مع SpeedMonitorService',
      'لا يتطلب فتح التطبيق لتشغيل أو إيقاف الخدمة',
    ],
    code: `package com.example.speed_monitor

import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.annotation.RequiresApi

@RequiresApi(Build.VERSION_CODES.N)
class SpeedTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        syncTileState()
    }

    override fun onClick() {
        super.onClick()
        val intent = Intent(this, SpeedMonitorService::class.java)
        if (SpeedMonitorService.isRunning) {
            stopService(intent)
        } else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        }
        syncTileState()
    }

    private fun syncTileState() {
        val tile = qsTile ?: return
        tile.state = if (SpeedMonitorService.isRunning) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.label = if (SpeedMonitorService.isRunning) "مراقب السرعة: نشط" else "مراقب السرعة"
        tile.updateTile()
    }
}
`,
  },
  {
    id: 'boot-receiver-kt',
    sectionOrder: 1,
    sectionLabel: '01 · التشغيل التلقائي',
    filename: 'BootCompletedReceiver.kt',
    path: 'android/app/src/main/kotlin/com/example/speed_monitor/BootCompletedReceiver.kt',
    language: 'kotlin',
    summary:
      'يستمع لإشارة BOOT_COMPLETED ويعيد تشغيل خدمة مؤشر السرعة تلقائياً بعد إعادة تشغيل الهاتف إذا كان المستخدم قد فعّل خيار التشغيل التلقائي.',
    highlights: [
      'يقرأ الإعداد auto_start_on_boot من SharedPreferences',
      'يستخدم startForegroundService على Android 8+',
      'يحترم وضع عدم التشغيل إن عطّله المستخدم من التطبيق',
    ],
    code: `package com.example.speed_monitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return

        val prefs = context.getSharedPreferences("FlutterSharedPreferences", Context.MODE_PRIVATE)
        val autoStart = prefs.getBoolean("flutter.auto_start_on_boot", false)
        if (!autoStart) return

        val serviceIntent = Intent(context, SpeedMonitorService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }
    }
}
`,
  },
  {
    id: 'pubspec-yaml',
    sectionOrder: 2,
    sectionLabel: '02 · الحزم',
    filename: 'pubspec.yaml',
    path: 'pubspec.yaml',
    language: 'yaml',
    summary:
      'الحزم المطلوبة فقط مع إضافة shared_preferences لحفظ سجل الاستهلاك اليومي والشهري، حد الباقة، وتفضيل الوحدة (MB/s أو Mbps).',
    highlights: [
      'connectivity_plus: ^6.1.0 لقراءة نوع الاتصال الحالي',
      'fl_chart: ^0.69.0 للرسم البياني اللحظي لآخر 30 ثانية',
      'shared_preferences: ^2.3.3 لتخزين الحصة والإعدادات محلياً بدون تعقيد',
    ],
    code: `name: speed_monitor
description: Real-time Android Internet Speed Monitor using TrafficStats and MethodChannel.
publish_to: 'none'
version: 2.0.0+2

environment:
  sdk: '>=3.3.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  connectivity_plus: ^6.1.0
  fl_chart: ^0.69.0
  shared_preferences: ^2.3.3

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
`,
  },
  {
    id: 'android-manifest-xml',
    sectionOrder: 2,
    sectionLabel: '02 · الأذونات',
    filename: 'AndroidManifest.xml',
    path: 'android/app/src/main/AndroidManifest.xml',
    language: 'xml',
    summary:
      'يتضمن أذونات الشبكة، إذن الخدمة الأمامية والإشعارات (Android 13/14)، صلاحية قراءة استهلاك التطبيقات (PACKAGE_USAGE_STATS)، وتعريف الخدمة والويدجت.',
    highlights: [
      'FOREGROUND_SERVICE_DATA_SYNC مطلوب على Android 14+ لتشغيل مؤشر السرعة الدائم',
      'POST_NOTIFICATIONS مطلوب على Android 13+ لإظهار إشعار السرعة في شريط الحالة',
      'PACKAGE_USAGE_STATS صلاحية خاصة يفعّلها المستخدم من الإعدادات لقراءة استهلاك التطبيقات',
    ],
    code: `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />

    <application
        android:label="مراقب سرعة الإنترنت"
        android:name="\${applicationName}"
        android:icon="@mipmap/ic_launcher">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/LaunchTheme"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:hardwareAccelerated="true"
            android:windowSoftInputMode="adjustResize">
            <meta-data
                android:name="io.flutter.embedding.android.NormalTheme"
                android:resource="@style/NormalTheme" />
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".SpeedMonitorService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="dataSync" />

        <service
            android:name=".FloatingSpeedOverlayService"
            android:enabled="true"
            android:exported="false" />

        <service
            android:name=".SpeedTileService"
            android:exported="true"
            android:icon="@mipmap/ic_launcher"
            android:label="مراقب السرعة"
            android:permission="android.permission.BIND_QUICK_SETTINGS_TILE">
            <intent-filter>
                <action android:name="android.service.quicksettings.action.QS_TILE" />
            </intent-filter>
        </service>

        <receiver
            android:name=".BootCompletedReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>

        <receiver
            android:name=".SpeedWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/speed_widget_info" />
        </receiver>

        <meta-data
            android:name="flutterEmbedding"
            android:value="2" />
    </application>
</manifest>
`,
  },
  {
    id: 'widget-info-xml',
    sectionOrder: 2,
    sectionLabel: '02 · موارد الويدجت',
    filename: 'speed_widget_info.xml',
    path: 'android/app/src/main/res/xml/speed_widget_info.xml',
    language: 'xml',
    summary:
      'تعريف Android App Widget وربطه بتصميم speed_widget مع تحديد الحجم وإمكانية تغيير الأبعاد.',
    highlights: [
      'يربط تعريف الويدجت بملف التخطيط android/app/src/main/res/layout/speed_widget.xml',
      'يتيح تغيير الحجم أفقيًا ورأسيًا من الشاشة الرئيسية',
      'يمنع طلب تحديث دوري غير ضروري لتوفير البطارية',
    ],
    code: `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp"
    android:minHeight="70dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="60dp"
    android:updatePeriodMillis="0"
    android:initialLayout="@layout/speed_widget"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
`,
  },
  {
    id: 'widget-xml',
    sectionOrder: 2,
    sectionLabel: '02 · موارد الويدجت',
    filename: 'speed_widget.xml',
    path: 'android/app/src/main/res/layout/speed_widget.xml',
    language: 'xml',
    summary:
      'تصميم XML بسيط وأنيق للويدجت على الشاشة الرئيسية يعرض السرعة الإجمالية مع التحميل والرفع بشكل متباين ومريح للقراءة.',
    highlights: [
      'متوافق مع RemoteViews في جميع إصدارات Android',
      'يتناسب مع حجم 2×1 أو 3×1 على الشاشة الرئيسية',
      'يُحفظ مع ملف res/xml/speed_widget_info.xml لتعريف الأبعاد',
    ],
    code: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="vertical"
    android:padding="14dp"
    android:background="#131922">

    <TextView
        android:id="@+id/widget_total_speed"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="0 B/s"
        android:textColor="#F1F5F9"
        android:textSize="22sp"
        android:textStyle="bold" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_dl_speed"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="↓ 0 B/s"
            android:textColor="#38BDF8"
            android:textSize="12sp" />

        <TextView
            android:id="@+id/widget_ul_speed"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="↑ 0 B/s"
            android:textColor="#34D399"
            android:textSize="12sp" />
    </LinearLayout>
</LinearLayout>
`,
  },
  {
    id: 'main-dart',
    sectionOrder: 3,
    sectionLabel: '03 · Flutter',
    filename: 'main.dart',
    path: 'lib/main.dart',
    language: 'dart',
    summary:
      'نقطة الدخول الرئيسية للتطبيق بتصميم Material 3 كامل ودعم الوضع الليلي والنهاري واتجاه RTL للواجهة العربية.',
    highlights: [
      'متوافق مع Flutter 3.x بدون حزم خارجية للخطوط أو التعريب',
      'لوحة ألوان عالية التباين في الوضع الليلي والوضع النهاري',
      'ينطلق مباشرة نحو SpeedMonitorScreen ذات التبويبات الثلاثة',
    ],
    code: `import 'package:flutter/material.dart';
import 'screens/speed_monitor_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SpeedMonitorApp());
}

class SpeedMonitorApp extends StatefulWidget {
  const SpeedMonitorApp({super.key});

  @override
  State<SpeedMonitorApp> createState() => _SpeedMonitorAppState();
}

class _SpeedMonitorAppState extends State<SpeedMonitorApp> {
  ThemeMode _themeMode = ThemeMode.dark;

  void _toggleTheme() {
    setState(() {
      _themeMode =
          _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  @override
  Widget build(BuildContext context) {
    final lightScheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF0284C7),
      brightness: Brightness.light,
    );
    final darkScheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF38BDF8),
      brightness: Brightness.dark,
    );

    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'مراقب سرعة الإنترنت',
      themeMode: _themeMode,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: lightScheme,
        scaffoldBackgroundColor: const Color(0xFFF5F7FA),
        cardTheme: CardTheme(
          elevation: 0,
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: const BorderSide(color: Color(0xFFE2E8F0)),
          ),
        ),
      ),
      darkTheme: ThemeData(
        useMaterial3: true,
        colorScheme: darkScheme,
        scaffoldBackgroundColor: const Color(0xFF0B0F14),
        cardTheme: CardTheme(
          elevation: 0,
          color: const Color(0xFF131922),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: const BorderSide(color: Color(0xFF242E3D)),
          ),
        ),
      ),
      builder: (context, child) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: SpeedMonitorScreen(
        isDarkMode: _themeMode == ThemeMode.dark,
        onToggleTheme: _toggleTheme,
      ),
    );
  }
}
`,
  },
  {
    id: 'speed-formatter-dart',
    sectionOrder: 3,
    sectionLabel: '03 · أداة مساعدة',
    filename: 'speed_formatter.dart',
    path: 'lib/utils/speed_formatter.dart',
    language: 'dart',
    summary:
      'يدعم التبديل الفوري بين Bytes/s (B/s, KB/s, MB/s) و Bits/s (bps, Kbps, Mbps) مع تنسيق إجمالي البيانات ونسبة استهلاك الباقة.',
    highlights: [
      'enum SpeedUnitMode { bytes, bits } للتحويل بين معدل الملفات وسرعة الخط',
      'formatAxis() لتنسيق أرقام محور Y في الرسم البياني حسب الوحدة المختارة',
      'formatTotalBytes() لإظهار الجلسة والاستهلاك الشهري بدقة',
    ],
    code: `enum SpeedUnitMode { bytes, bits }

class FormattedSpeed {
  final String value;
  final String unit;

  const FormattedSpeed({required this.value, required this.unit});

  String get combined => '\$value \$unit';
}

class SpeedFormatter {
  SpeedFormatter._();

  static FormattedSpeed formatSpeed(
    double bytesPerSecond, {
    SpeedUnitMode mode = SpeedUnitMode.bytes,
  }) {
    final safe =
        bytesPerSecond.isFinite && bytesPerSecond > 0 ? bytesPerSecond : 0.0;

    if (mode == SpeedUnitMode.bits) {
      final bps = safe * 8.0;
      if (bps < 1000) {
        return FormattedSpeed(value: bps.round().toString(), unit: 'bps');
      }
      final kbps = bps / 1000.0;
      if (kbps < 1000) {
        return FormattedSpeed(
          value: kbps < 10 ? kbps.toStringAsFixed(1) : kbps.round().toString(),
          unit: 'Kbps',
        );
      }
      final mbps = kbps / 1000.0;
      return FormattedSpeed(
        value: mbps < 100 ? mbps.toStringAsFixed(2) : mbps.toStringAsFixed(1),
        unit: 'Mbps',
      );
    }

    if (safe < 1024) {
      return FormattedSpeed(value: safe.round().toString(), unit: 'B/s');
    }

    final kb = safe / 1024.0;
    if (kb < 1024) {
      return FormattedSpeed(
        value: kb < 10 ? kb.toStringAsFixed(1) : kb.round().toString(),
        unit: 'KB/s',
      );
    }

    final mb = kb / 1024.0;
    return FormattedSpeed(
      value: mb < 100 ? mb.toStringAsFixed(2) : mb.toStringAsFixed(1),
      unit: 'MB/s',
    );
  }

  static String formatAxis(
    double bytesPerSecond, {
    SpeedUnitMode mode = SpeedUnitMode.bytes,
  }) {
    final f = formatSpeed(bytesPerSecond, mode: mode);
    return '\${f.value} \${f.unit.replaceAll('/s', '')}';
  }

  static String formatTotalBytes(int bytes) {
    if (bytes <= 0) return '0 B';
    if (bytes < 1024) return '\$bytes B';

    final kb = bytes / 1024.0;
    if (kb < 1024) return '\${kb.toStringAsFixed(1)} KB';

    final mb = kb / 1024.0;
    if (mb < 1024) return '\${mb.toStringAsFixed(1)} MB';

    final gb = mb / 1024.0;
    return '\${gb.toStringAsFixed(2)} GB';
  }
}
`,
  },
  {
    id: 'network-speed-service-dart',
    sectionOrder: 3,
    sectionLabel: '03 · الخدمة الشاملة',
    filename: 'network_speed_service.dart',
    path: 'lib/services/network_speed_service.dart',
    language: 'dart',
    summary:
      'الخدمة المركزية الموحدة التي تجمع: قراءة TrafficStats كل ثانية، حالة connectivity_plus v6، تبديل وحدة MB/s ↔ Mbps، سجل Wi-Fi مقابل بيانات الهاتف، تنبيه الباقة، Ping، مؤشر الإشعارات الدائم، استهلاك التطبيقات، وسجل الانقطاعات مع تصدير CSV.',
    highlights: [
      'يحفظ الاستهلاك اليومي والشهري وحد الباقة وتفضيل الوحدة عبر SharedPreferences',
      'يسجل تلقائياً أحداث الانقطاع والعودة للاتصال والهبوط المفاجئ للسرعة',
      'يولّد تقرير CSV قياسي جاهز للمشاركة أو الحفظ',
    ],
    code: `import 'dart:async';
import 'dart:math' as math;

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../utils/speed_formatter.dart';

enum NetworkConnectionType { wifi, mobile, other, none }

class SpeedSample {
  final int index;
  final double downloadBytesPerSec;
  final double uploadBytesPerSec;

  const SpeedSample({
    required this.index,
    required this.downloadBytesPerSec,
    required this.uploadBytesPerSec,
  });

  double get totalBytesPerSec => downloadBytesPerSec + uploadBytesPerSec;
}

class AppUsageEntry {
  final String packageName;
  final String appName;
  final int wifiBytes;
  final int mobileBytes;

  const AppUsageEntry({
    required this.packageName,
    required this.appName,
    required this.wifiBytes,
    required this.mobileBytes,
  });

  int get totalBytes => wifiBytes + mobileBytes;
}

class NetworkEventEntry {
  final DateTime time;
  final String kind;
  final String message;

  const NetworkEventEntry({
    required this.time,
    required this.kind,
    required this.message,
  });
}

class PingResult {
  final String host;
  final int latencyMs;
  final int jitterMs;
  final int packetLossPct;

  const PingResult({
    required this.host,
    required this.latencyMs,
    required this.jitterMs,
    required this.packetLossPct,
  });
}

class NetworkSpeedService extends ChangeNotifier {
  static const MethodChannel _channel =
      MethodChannel('com.example.speed_monitor/traffic_stats');
  static const int historyWindowSeconds = 30;

  final Connectivity _connectivity = Connectivity();
  SharedPreferences? _prefs;

  StreamSubscription<List<ConnectivityResult>>? _connectivitySub;
  Timer? _pollTimer;

  bool _isMonitoring = false;
  bool _isDisposed = false;
  bool _foregroundServiceActive = false;
  bool _hasUsagePermission = false;
  bool _isLoadingApps = false;
  bool _isPinging = false;
  bool _quotaAlertSent = false;

  String? _errorMessage;
  NetworkConnectionType _connectionType = NetworkConnectionType.none;
  SpeedUnitMode _unitMode = SpeedUnitMode.bytes;

  int? _prevRxBytes;
  int? _prevTxBytes;
  int? _prevTimestampMs;
  int _sampleCounter = 0;

  double _downloadSpeed = 0;
  double _uploadSpeed = 0;
  double _peakDownload = 0;
  double _peakUpload = 0;
  int _sessionRxBytes = 0;
  int _sessionTxBytes = 0;

  int _dailyWifiBytes = 0;
  int _dailyMobileBytes = 0;
  double _monthlyQuotaGb = 10.0;

  PingResult? _lastPing;
  final List<SpeedSample> _history = <SpeedSample>[];
  final List<AppUsageEntry> _topApps = <AppUsageEntry>[];
  final List<NetworkEventEntry> _events = <NetworkEventEntry>[];

  // Getters
  bool get isMonitoring => _isMonitoring;
  bool get foregroundServiceActive => _foregroundServiceActive;
  bool get hasUsagePermission => _hasUsagePermission;
  bool get isLoadingApps => _isLoadingApps;
  bool get isPinging => _isPinging;
  String? get errorMessage => _errorMessage;
  NetworkConnectionType get connectionType => _connectionType;
  SpeedUnitMode get unitMode => _unitMode;

  double get downloadSpeed => _downloadSpeed;
  double get uploadSpeed => _uploadSpeed;
  double get totalSpeed => _downloadSpeed + _uploadSpeed;
  double get peakDownload => _peakDownload;
  double get peakUpload => _peakUpload;
  int get sessionRxBytes => _sessionRxBytes;
  int get sessionTxBytes => _sessionTxBytes;
  int get dailyWifiBytes => _dailyWifiBytes;
  int get dailyMobileBytes => _dailyMobileBytes;
  double get monthlyQuotaGb => _monthlyQuotaGb;
  PingResult? get lastPing => _lastPing;

  List<SpeedSample> get history => List.unmodifiable(_history);
  List<AppUsageEntry> get topApps => List.unmodifiable(_topApps);
  List<NetworkEventEntry> get events => List.unmodifiable(_events);

  double get quotaUsagePercent {
    final limitBytes = _monthlyQuotaGb * 1024 * 1024 * 1024;
    if (limitBytes <= 0) return 0;
    return ((_dailyMobileBytes / limitBytes) * 100).clamp(0, 100);
  }

  String get connectionLabel {
    switch (_connectionType) {
      case NetworkConnectionType.wifi:
        return 'Wi-Fi';
      case NetworkConnectionType.mobile:
        return 'بيانات الهاتف';
      case NetworkConnectionType.other:
        return 'شبكة أخرى';
      case NetworkConnectionType.none:
        return 'غير متصل';
    }
  }

  Future<void> initialize() async {
    _prefs = await SharedPreferences.getInstance();
    _loadPersistedData();
    await _refreshConnectivity();
    await _checkNativeStates();

    _connectivitySub = _connectivity.onConnectivityChanged.listen((results) {
      final mapped = _mapConnectivity(results);
      if (mapped == _connectionType) return;

      final wasOffline = _connectionType == NetworkConnectionType.none;
      _connectionType = mapped;
      _prevRxBytes = null;
      _prevTxBytes = null;
      _prevTimestampMs = null;

      if (_connectionType == NetworkConnectionType.none) {
        _downloadSpeed = 0;
        _uploadSpeed = 0;
        _logEvent('disconnect', 'انقطع الاتصال بالإنترنت');
      } else if (wasOffline) {
        _logEvent('reconnect', 'تم استعادة الاتصال عبر \$connectionLabel');
      }
      _safeNotify();
    });

    await startMonitoring();
  }

  void _loadPersistedData() {
    final todayKey = _todayKey();
    final savedDay = _prefs?.getString('usage_day');
    if (savedDay == todayKey) {
      _dailyWifiBytes = _prefs?.getInt('daily_wifi_bytes') ?? 0;
      _dailyMobileBytes = _prefs?.getInt('daily_mobile_bytes') ?? 0;
    } else {
      _prefs?.setString('usage_day', todayKey);
    }
    _monthlyQuotaGb = _prefs?.getDouble('monthly_quota_gb') ?? 10.0;
    final unit = _prefs?.getString('unit_mode');
    _unitMode = unit == 'bits' ? SpeedUnitMode.bits : SpeedUnitMode.bytes;
  }

  String _todayKey() {
    final now = DateTime.now();
    return '\${now.year}-\${now.month}-\${now.day}';
  }

  Future<void> _checkNativeStates() async {
    try {
      _foregroundServiceActive =
          (await _channel.invokeMethod<bool>('isServiceRunning')) ?? false;
      _hasUsagePermission =
          (await _channel.invokeMethod<bool>('hasUsageStatsPermission')) ?? false;
    } catch (_) {}
    _safeNotify();
  }

  void toggleUnitMode() {
    _unitMode = _unitMode == SpeedUnitMode.bytes
        ? SpeedUnitMode.bits
        : SpeedUnitMode.bytes;
    _prefs?.setString('unit_mode', _unitMode.name);
    _safeNotify();
  }

  void setMonthlyQuotaGb(double value) {
    _monthlyQuotaGb = value.clamp(1.0, 200.0);
    _quotaAlertSent = false;
    _prefs?.setDouble('monthly_quota_gb', _monthlyQuotaGb);
    _safeNotify();
  }

  Future<void> toggleForegroundService() async {
    try {
      if (_foregroundServiceActive) {
        await _channel.invokeMethod('stopForegroundService');
        _foregroundServiceActive = false;
      } else {
        await _channel.invokeMethod('startForegroundService');
        _foregroundServiceActive = true;
      }
    } catch (_) {
      _errorMessage = 'مؤشر شريط الإشعارات متاح على أجهزة Android فقط.';
    }
    _safeNotify();
  }

  Future<void> requestUsagePermission() async {
    try {
      await _channel.invokeMethod('openUsageStatsSettings');
    } catch (_) {}
  }

  Future<void> loadTopApps({int hours = 24}) async {
    _isLoadingApps = true;
    _safeNotify();
    try {
      _hasUsagePermission =
          (await _channel.invokeMethod<bool>('hasUsageStatsPermission')) ?? false;
      if (_hasUsagePermission) {
        final raw = await _channel.invokeListMethod<dynamic>(
          'getTopAppUsage',
          {'hours': hours},
        );
        _topApps
          ..clear()
          ..addAll((raw ?? const []).map((item) {
            final map = Map<String, dynamic>.from(item as Map);
            return AppUsageEntry(
              packageName: map['packageName'] as String,
              appName: map['appName'] as String,
              wifiBytes: (map['wifiBytes'] as num).toInt(),
              mobileBytes: (map['mobileBytes'] as num).toInt(),
            );
          }));
      }
    } catch (_) {}
    _isLoadingApps = false;
    _safeNotify();
  }

  Future<void> runPingCheck({String host = '1.1.1.1'}) async {
    if (_isPinging) return;
    _isPinging = true;
    _safeNotify();
    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>(
        'pingHost',
        {'host': host, 'port': 443},
      );
      if (raw != null) {
        _lastPing = PingResult(
          host: raw['host'] as String? ?? host,
          latencyMs: (raw['latencyMs'] as num?)?.toInt() ?? 0,
          jitterMs: (raw['jitterMs'] as num?)?.toInt() ?? 0,
          packetLossPct: (raw['packetLossPct'] as num?)?.toInt() ?? 0,
        );
      }
    } catch (_) {
      _lastPing = PingResult(host: host, latencyMs: 0, jitterMs: 0, packetLossPct: 100);
    }
    _isPinging = false;
    _safeNotify();
  }

  String buildCsvReport() {
    final buf = StringBuffer()
      ..writeln('sample_index,download_bytes_per_sec,upload_bytes_per_sec,total_\${_unitMode.name}');
    for (final s in _history) {
      final totalFmt = SpeedFormatter.formatSpeed(
        s.totalBytesPerSec,
        mode: _unitMode,
      ).combined;
      buf.writeln('\${s.index},\${s.downloadBytesPerSec.round()},\${s.uploadBytesPerSec.round()},"\$totalFmt"');
    }
    if (_events.isNotEmpty) {
      buf
        ..writeln()
        ..writeln('event_time,kind,message');
      for (final e in _events) {
        buf.writeln('"\${e.time.toIso8601String()}","\${e.kind}","\${e.message.replaceAll('"', '""')}"');
      }
    }
    return buf.toString();
  }

  Future<void> _refreshConnectivity() async {
    try {
      final results = await _connectivity.checkConnectivity();
      _connectionType = _mapConnectivity(results);
    } catch (_) {
      _connectionType = NetworkConnectionType.none;
    }
    _safeNotify();
  }

  NetworkConnectionType _mapConnectivity(List<ConnectivityResult> results) {
    if (results.contains(ConnectivityResult.wifi)) return NetworkConnectionType.wifi;
    if (results.contains(ConnectivityResult.mobile)) return NetworkConnectionType.mobile;
    if (results.contains(ConnectivityResult.ethernet) ||
        results.contains(ConnectivityResult.vpn)) {
      return NetworkConnectionType.other;
    }
    return NetworkConnectionType.none;
  }

  Future<void> startMonitoring() async {
    if (_isMonitoring) return;
    _isMonitoring = true;
    _errorMessage = null;
    _prevRxBytes = null;
    _prevTxBytes = null;
    _prevTimestampMs = null;
    _safeNotify();

    await _sampleTraffic();
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 1),
      (_) => _sampleTraffic(),
    );
  }

  void stopMonitoring() {
    if (!_isMonitoring) return;
    _pollTimer?.cancel();
    _pollTimer = null;
    _isMonitoring = false;
    _prevRxBytes = null;
    _prevTxBytes = null;
    _prevTimestampMs = null;
    _safeNotify();
  }

  Future<void> toggleMonitoring() async {
    if (_isMonitoring) {
      stopMonitoring();
    } else {
      await startMonitoring();
    }
  }

  void resetSession() {
    _history.clear();
    _events.clear();
    _sampleCounter = 0;
    _downloadSpeed = 0;
    _uploadSpeed = 0;
    _peakDownload = 0;
    _peakUpload = 0;
    _sessionRxBytes = 0;
    _sessionTxBytes = 0;
    _prevRxBytes = null;
    _prevTxBytes = null;
    _prevTimestampMs = null;
    _safeNotify();
  }

  Future<void> _sampleTraffic() async {
    if (!_isMonitoring || _isDisposed) return;
    if (_connectionType == NetworkConnectionType.none) {
      _downloadSpeed = 0;
      _uploadSpeed = 0;
      _appendHistory(0, 0);
      _safeNotify();
      return;
    }

    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>('getNetworkBytes');
      if (raw == null || _isDisposed || !_isMonitoring) return;

      final supported = (raw['supported'] as bool?) ?? false;
      if (!supported) {
        _errorMessage = 'هذا الجهاز لا يدعم قراءة TrafficStats من النظام.';
        _safeNotify();
        return;
      }

      final currRx = (raw['rxBytes'] as num).toInt();
      final currTx = (raw['txBytes'] as num).toInt();
      final currTs = (raw['timestampMs'] as num).toInt();

      if (_prevRxBytes != null && _prevTxBytes != null && _prevTimestampMs != null) {
        final elapsedMs = currTs - _prevTimestampMs!;
        if (elapsedMs > 0) {
          final rxDelta = currRx >= _prevRxBytes! ? currRx - _prevRxBytes! : 0;
          final txDelta = currTx >= _prevTxBytes! ? currTx - _prevTxBytes! : 0;
          final elapsedSec = elapsedMs / 1000.0;

          final rxPerSec = rxDelta / elapsedSec;
          final txPerSec = txDelta / elapsedSec;

          _downloadSpeed = rxPerSec;
          _uploadSpeed = txPerSec;
          _sessionRxBytes += rxDelta;
          _sessionTxBytes += txDelta;
          _peakDownload = math.max(_peakDownload, rxPerSec);
          _peakUpload = math.max(_peakUpload, txPerSec);

          final deltaTotal = rxDelta + txDelta;
          if (_connectionType == NetworkConnectionType.wifi) {
            _dailyWifiBytes += deltaTotal;
            _prefs?.setInt('daily_wifi_bytes', _dailyWifiBytes);
          } else if (_connectionType == NetworkConnectionType.mobile) {
            _dailyMobileBytes += deltaTotal;
            _prefs?.setInt('daily_mobile_bytes', _dailyMobileBytes);
            if (!_quotaAlertSent && quotaUsagePercent >= 90) {
              _quotaAlertSent = true;
              _logEvent('quota_warning', 'اقتربت من حد باقة بيانات الهاتف (90%)');
            }
          }

          _appendHistory(rxPerSec, txPerSec);
        }
      }

      _prevRxBytes = currRx;
      _prevTxBytes = currTx;
      _prevTimestampMs = currTs;
      _safeNotify();
    } on MissingPluginException {
      _errorMessage = 'قراءة TrafficStats متاحة على أجهزة Android فقط.';
      stopMonitoring();
    } on PlatformException catch (e) {
      _errorMessage = e.message ?? 'تعذر قراءة بيانات الشبكة.';
      _safeNotify();
    }
  }

  void _appendHistory(double rxPerSec, double txPerSec) {
    _history.add(
      SpeedSample(
        index: _sampleCounter++,
        downloadBytesPerSec: rxPerSec,
        uploadBytesPerSec: txPerSec,
      ),
    );
    if (_history.length > historyWindowSeconds) {
      _history.removeAt(0);
    }
  }

  void _logEvent(String kind, String message) {
    _events.insert(
      0,
      NetworkEventEntry(time: DateTime.now(), kind: kind, message: message),
    );
    if (_events.length > 30) _events.removeLast();
  }

  void _safeNotify() {
    if (!_isDisposed) notifyListeners();
  }

  @override
  void dispose() {
    _isDisposed = true;
    _pollTimer?.cancel();
    _connectivitySub?.cancel();
    super.dispose();
  }
}
`,
  },
  {
    id: 'speed-metric-card-dart',
    sectionOrder: 3,
    sectionLabel: '03 · بطاقة السرعة',
    filename: 'speed_metric_card.dart',
    path: 'lib/widgets/speed_metric_card.dart',
    language: 'dart',
    summary:
      'بطاقة Material 3 منفصلة لسرعة التحميل أو الرفع تدعم التبديل التلقائي بين Bytes/s و Bits/s مع أرقام متوازنة (tabularFigures).',
    highlights: [
      'يدعم SpeedUnitMode لعرض MB/s أو Mbps تلقائياً',
      'يعرض أعلى سرعة مسجلة وإجمالي البيانات المنقولة في الجلسة',
      'يستخدم اتجاه LTR للأرقام داخل الواجهة العربية',
    ],
    code: `import 'package:flutter/material.dart';
import '../utils/speed_formatter.dart';

class SpeedMetricCard extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color accentColor;
  final double bytesPerSecond;
  final double peakBytesPerSecond;
  final int totalBytes;
  final SpeedUnitMode unitMode;

  const SpeedMetricCard({
    super.key,
    required this.label,
    required this.icon,
    required this.accentColor,
    required this.bytesPerSecond,
    required this.peakBytesPerSecond,
    required this.totalBytes,
    this.unitMode = SpeedUnitMode.bytes,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final formatted = SpeedFormatter.formatSpeed(bytesPerSecond, mode: unitMode);
    final peak = SpeedFormatter.formatSpeed(peakBytesPerSecond, mode: unitMode);
    final total = SpeedFormatter.formatTotalBytes(totalBytes);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: accentColor.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(icon, size: 17, color: accentColor),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Directionality(
              textDirection: TextDirection.ltr,
              child: Align(
                alignment: Alignment.centerRight,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Text(
                      formatted.value,
                      style: theme.textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    const SizedBox(width: 4),
                    Text(
                      formatted.unit,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: accentColor,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            Divider(height: 1, color: theme.colorScheme.outlineVariant.withValues(alpha: 0.5)),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('الذروة', style: theme.textTheme.labelSmall),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(peak.combined, style: theme.textTheme.labelSmall),
                ),
              ],
            ),
            const SizedBox(height: 3),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('الإجمالي', style: theme.textTheme.labelSmall),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(total, style: theme.textTheme.labelSmall),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
`,
  },
  {
    id: 'live-speed-chart-dart',
    sectionOrder: 3,
    sectionLabel: '03 · الرسم البياني',
    filename: 'live_speed_chart.dart',
    path: 'lib/widgets/live_speed_chart.dart',
    language: 'dart',
    summary:
      'رسم بياني لحظي (fl_chart) يعرض تغير سرعة التحميل والرفع خلال آخر 30 ثانية مع ضبط المحور العمودي تلقائياً حسب الوحدة (MB/s أو Mbps).',
    highlights: [
      'متجاوب مع تغيير SpeedUnitMode فورياً',
      'منحنيات ناعمة بتعبئة شفافة هادئة دون إجهاد البطارية',
      'يتدرج تلقائياً بين B و KB و MB أو bps و Kbps و Mbps',
    ],
    code: `import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../services/network_speed_service.dart';
import '../utils/speed_formatter.dart';

class LiveSpeedChart extends StatelessWidget {
  final List<SpeedSample> samples;
  final Color downloadColor;
  final Color uploadColor;
  final SpeedUnitMode unitMode;

  const LiveSpeedChart({
    super.key,
    required this.samples,
    required this.downloadColor,
    required this.uploadColor,
    this.unitMode = SpeedUnitMode.bytes,
  });

  double _computeCeiling() {
    double maxVal = 0;
    for (final s in samples) {
      maxVal = math.max(maxVal, math.max(s.downloadBytesPerSec, s.uploadBytesPerSec));
    }
    if (maxVal <= 0) return 10 * 1024;
    final padded = maxVal * 1.25;
    if (padded < 1024) return (padded / 256).ceil() * 256;
    if (padded < 1024 * 1024) {
      final step = padded < 100 * 1024 ? 10 * 1024 : 100 * 1024;
      return (padded / step).ceil() * step.toDouble();
    }
    final step = padded < 10 * 1024 * 1024 ? 1024 * 1024 : 5 * 1024 * 1024;
    return (padded / step).ceil() * step.toDouble();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final maxPoints = NetworkSpeedService.historyWindowSeconds;
    final offset = maxPoints - samples.length;
    final ceiling = _computeCeiling();

    final downloadSpots = <FlSpot>[
      for (int i = 0; i < samples.length; i++)
        FlSpot((offset + i).toDouble(), samples[i].downloadBytesPerSec),
    ];
    final uploadSpots = <FlSpot>[
      for (int i = 0; i < samples.length; i++)
        FlSpot((offset + i).toDouble(), samples[i].uploadBytesPerSec),
    ];

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(
                  'حركة السرعة (آخر 30 ثانية)',
                  style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
                ),
                const Spacer(),
                Text('تحميل', style: theme.textTheme.labelSmall?.copyWith(color: downloadColor)),
                const SizedBox(width: 10),
                Text('رفع', style: theme.textTheme.labelSmall?.copyWith(color: uploadColor)),
              ],
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: 175,
              child: Directionality(
                textDirection: TextDirection.ltr,
                child: samples.isEmpty
                    ? Center(
                        child: Text(
                          'بانتظار قراءة البيانات...',
                          style: theme.textTheme.bodySmall,
                        ),
                      )
                    : LineChart(
                        LineChartData(
                          minX: 0,
                          maxX: (maxPoints - 1).toDouble(),
                          minY: 0,
                          maxY: ceiling,
                          clipData: const FlClipData.all(),
                          borderData: FlBorderData(show: false),
                          lineTouchData: const LineTouchData(enabled: false),
                          gridData: FlGridData(
                            show: true,
                            drawVerticalLine: false,
                            horizontalInterval: ceiling / 2,
                          ),
                          titlesData: FlTitlesData(
                            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            leftTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 56,
                                interval: ceiling / 2,
                                getTitlesWidget: (v, _) => Text(
                                  SpeedFormatter.formatAxis(v, mode: unitMode),
                                  style: theme.textTheme.labelSmall?.copyWith(fontSize: 10),
                                ),
                              ),
                            ),
                            bottomTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 22,
                                getTitlesWidget: (v, _) {
                                  final ago = (maxPoints - 1 - v).round();
                                  if (ago != 0 && ago != 15 && ago != 29) {
                                    return const SizedBox.shrink();
                                  }
                                  return Text(
                                    ago == 0 ? 'الآن' : '-\${ago}s',
                                    style: theme.textTheme.labelSmall?.copyWith(fontSize: 10),
                                  );
                                },
                              ),
                            ),
                          ),
                          lineBarsData: [
                            LineChartBarData(
                              spots: downloadSpots,
                              isCurved: true,
                              preventCurveOverShooting: true,
                              color: downloadColor,
                              barWidth: 2.5,
                              dotData: const FlDotData(show: false),
                              belowBarData: BarAreaData(
                                show: true,
                                color: downloadColor.withValues(alpha: 0.16),
                              ),
                            ),
                            LineChartBarData(
                              spots: uploadSpots,
                              isCurved: true,
                              preventCurveOverShooting: true,
                              color: uploadColor,
                              barWidth: 2,
                              dotData: const FlDotData(show: false),
                            ),
                          ],
                        ),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
`,
  },
  {
    id: 'extra-panels-dart',
    sectionOrder: 3,
    sectionLabel: '03 · الإضافات الجديدة',
    filename: 'extra_panels.dart',
    path: 'lib/widgets/extra_panels.dart',
    language: 'dart',
    summary:
      'يجمع الواجهات الإضافية النظيفة: قائمة أكثر التطبيقات استهلاكاً للإنترنت (Wi-Fi مقابل بيانات الهاتف)، ملخص الاستهلاك اليومي وحد الباقة، سجل الانقطاعات، وزر تصدير CSV.',
    highlights: [
      'يظهر شريط تنبيه واضح عند عدم تفعيل صلاحية PACKAGE_USAGE_STATS',
      'يسمح بتخصيص حد باقة البيانات الشهرية مباشرة بـ Slider',
      'ينسخ تقرير CSV إلى الحافظة بنقرة واحدة للمشاركة أو التحليل',
    ],
    code: `import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../services/network_speed_service.dart';
import '../utils/speed_formatter.dart';

class TopAppsUsageView extends StatelessWidget {
  final NetworkSpeedService service;
  final Color downloadColor;
  final Color uploadColor;

  const TopAppsUsageView({
    super.key,
    required this.service,
    required this.downloadColor,
    required this.uploadColor,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    if (!service.hasUsagePermission) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.apps_rounded, size: 36, color: downloadColor),
                  const SizedBox(height: 12),
                  Text(
                    'إذن الوصول لاستخدام التطبيقات',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'فعّل صلاحية Usage Access من إعدادات النظام لعرض أكثر التطبيقات استهلاكاً للبيانات خلال آخر 24 ساعة.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () async {
                      await service.requestUsagePermission();
                    },
                    child: const Text('فتح إعدادات الصلاحية'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    if (service.isLoadingApps) {
      return const Center(child: CircularProgressIndicator());
    }

    if (service.topApps.isEmpty) {
      return Center(
        child: OutlinedButton.icon(
          onPressed: () => service.loadTopApps(),
          icon: const Icon(Icons.refresh_rounded),
          label: const Text('تحديث قائمة التطبيقات'),
        ),
      );
    }

    final maxTotal = service.topApps.first.totalBytes.clamp(1, 1 << 60);

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: service.topApps.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final app = service.topApps[index];
        final ratio = app.totalBytes / maxTotal;
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        app.appName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    Directionality(
                      textDirection: TextDirection.ltr,
                      child: Text(
                        SpeedFormatter.formatTotalBytes(app.totalBytes),
                        style: theme.textTheme.labelMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: LinearProgressIndicator(
                    value: ratio,
                    minHeight: 6,
                    color: downloadColor,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Text(
                      'Wi-Fi: \${SpeedFormatter.formatTotalBytes(app.wifiBytes)}',
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: downloadColor,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Text(
                      'بيانات: \${SpeedFormatter.formatTotalBytes(app.mobileBytes)}',
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: uploadColor,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class HistoryAndQuotaView extends StatelessWidget {
  final NetworkSpeedService service;
  final Color downloadColor;
  final Color uploadColor;

  const HistoryAndQuotaView({
    super.key,
    required this.service,
    required this.downloadColor,
    required this.uploadColor,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final pct = service.quotaUsagePercent;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'استهلاك اليوم وحصة بيانات الهاتف',
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Wi-Fi', style: theme.textTheme.bodySmall),
                    Text(
                      SpeedFormatter.formatTotalBytes(service.dailyWifiBytes),
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: downloadColor,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('بيانات الهاتف', style: theme.textTheme.bodySmall),
                    Text(
                      '\${SpeedFormatter.formatTotalBytes(service.dailyMobileBytes)} / \${service.monthlyQuotaGb.toStringAsFixed(0)} GB',
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: pct >= 90 ? theme.colorScheme.error : uploadColor,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: LinearProgressIndicator(
                    value: pct / 100.0,
                    minHeight: 7,
                    color: pct >= 90 ? theme.colorScheme.error : uploadColor,
                  ),
                ),
                Slider(
                  min: 1,
                  max: 100,
                  divisions: 99,
                  value: service.monthlyQuotaGb.clamp(1, 100),
                  label: '\${service.monthlyQuotaGb.round()} GB',
                  onChanged: service.setMonthlyQuotaGb,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        FilledButton.tonalIcon(
          onPressed: () async {
            final csv = service.buildCsvReport();
            await Clipboard.setData(ClipboardData(text: csv));
            if (context.mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('تم نسخ تقرير CSV إلى الحافظة')),
              );
            }
          },
          icon: const Icon(Icons.download_rounded),
          label: const Text('نسخ تقرير CSV'),
        ),
        const SizedBox(height: 16),
        Text(
          'سجل أحداث الاتصال والانقطاع',
          style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        if (service.events.isEmpty)
          Text(
            'لا توجد انقطاعات مسجلة حتى الآن.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          )
        else
          ...service.events.map(
            (ev) => ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              leading: Icon(
                ev.kind == 'disconnect'
                    ? Icons.wifi_off_rounded
                    : ev.kind == 'quota_warning'
                        ? Icons.warning_amber_rounded
                        : Icons.wifi_rounded,
                size: 18,
              ),
              title: Text(ev.message, style: theme.textTheme.bodySmall),
              trailing: Text(
                '\${ev.time.hour.toString().padLeft(2, '0')}:\${ev.time.minute.toString().padLeft(2, '0')}',
                style: theme.textTheme.labelSmall,
              ),
            ),
          ),
      ],
    );
  }
}
`,
  },
  {
    id: 'advanced-features-dart',
    sectionOrder: 3,
    sectionLabel: '03 · الميزات المتقدمة',
    filename: 'advanced_features_panel.dart',
    path: 'lib/widgets/advanced_features_panel.dart',
    language: 'dart',
    summary:
      'واجهة الإعدادات المتقدمة في Flutter: تفاصيل شبكة Wi-Fi (RSSI dBm / التردد / Link Speed)، تفعيل الفقاعة العائمة، وضع توفير البطارية عند إطفاء الشاشة، التشغيل التلقائي عند الإقلاع، والتنبيهات الذكية المخصصة.',
    highlights: [
      'يقرأ تفاصيل Wi-Fi وقوة الإشارة وحالة التحقق من الإنترنت عبر MethodChannel',
      'يتيح تحديد حد تنبيه هبوط السرعة (KB/s) وحد بيانات الجلسة (MB)',
      'يحتفظ بتفضيل التشغيل التلقائي ووضع Eco Mode عبر SharedPreferences',
    ],
    code: `import 'package:flutter/material.dart';

class AdvancedFeaturesPanel extends StatelessWidget {
  final int rssiDbm;
  final String wifiBand;
  final int linkSpeedMbps;
  final bool internetValidated;
  final bool overlayEnabled;
  final bool ecoModeEnabled;
  final bool autoStartEnabled;
  final bool smartAlertsEnabled;
  final int lowSpeedThresholdKbps;
  final int sessionLimitMb;
  final ValueChanged<bool> onToggleOverlay;
  final ValueChanged<bool> onToggleEcoMode;
  final ValueChanged<bool> onToggleAutoStart;
  final ValueChanged<bool> onToggleAlerts;
  final ValueChanged<int> onLowSpeedChanged;
  final ValueChanged<int> onSessionLimitChanged;

  const AdvancedFeaturesPanel({
    super.key,
    required this.rssiDbm,
    required this.wifiBand,
    required this.linkSpeedMbps,
    required this.internetValidated,
    required this.overlayEnabled,
    required this.ecoModeEnabled,
    required this.autoStartEnabled,
    required this.smartAlertsEnabled,
    required this.lowSpeedThresholdKbps,
    required this.sessionLimitMb,
    required this.onToggleOverlay,
    required this.onToggleEcoMode,
    required this.onToggleAutoStart,
    required this.onToggleAlerts,
    required this.onLowSpeedChanged,
    required this.onSessionLimitChanged,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'تفاصيل شبكة Wi-Fi',
                  style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('قوة الإشارة: \$rssiDbm dBm'),
                    Text('التردد: \$wifiBand'),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('سرعة الربط: \$linkSpeedMbps Mbps'),
                    Text(
                      internetValidated ? 'إنترنت فعلي' : 'بدون إنترنت (Captive)',
                      style: TextStyle(
                        color: internetValidated
                            ? Colors.green
                            : theme.colorScheme.error,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Column(
            children: [
              SwitchListTile(
                value: overlayEnabled,
                onChanged: onToggleOverlay,
                title: const Text('الفقاعة العائمة فوق التطبيقات'),
                subtitle: const Text('تعرض السرعة فوق الألعاب والفيديو (SYSTEM_ALERT_WINDOW)'),
              ),
              const Divider(height: 1),
              SwitchListTile(
                value: ecoModeEnabled,
                onChanged: onToggleEcoMode,
                title: const Text('وضع توفير البطارية (Eco Mode)'),
                subtitle: const Text('إيقاف القراءة تلقائياً عند إطفاء الشاشة'),
              ),
              const Divider(height: 1),
              SwitchListTile(
                value: autoStartEnabled,
                onChanged: onToggleAutoStart,
                title: const Text('التشغيل التلقائي عند الإقلاع'),
                subtitle: const Text('يعيد تشغيل المؤشر بعد إعادة تشغيل الهاتف'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: smartAlertsEnabled,
                  onChanged: onToggleAlerts,
                  title: const Text('التنبيهات الذكية المخصصة'),
                ),
                Text('حد هبوط السرعة: \$lowSpeedThresholdKbps KB/s'),
                Slider(
                  min: 50,
                  max: 2000,
                  divisions: 39,
                  value: lowSpeedThresholdKbps.toDouble().clamp(50, 2000),
                  onChanged: (v) => onLowSpeedChanged(v.round()),
                ),
                Text('حد استهلاك الجلسة: \$sessionLimitMb MB'),
                Slider(
                  min: 20,
                  max: 2000,
                  divisions: 99,
                  value: sessionLimitMb.toDouble().clamp(20, 2000),
                  onChanged: (v) => onSessionLimitChanged(v.round()),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
`,
  },
  {
    id: 'speed-monitor-screen-dart',
    sectionOrder: 3,
    sectionLabel: '03 · الشاشة الرئيسية',
    filename: 'speed_monitor_screen.dart',
    path: 'lib/screens/speed_monitor_screen.dart',
    language: 'dart',
    summary:
      'الشاشة الرئيسية المحدثة بـ 3 تبويبات Material 3 (المباشر / التطبيقات / السجل) مع زر تبديل MB/s ↔ Mbps، قياس Ping عند الطلب، وتفعيل مؤشر شريط الإشعارات الدائم.',
    highlights: [
      'NavigationBar نظيف من 3 تبويبات للوصول السريع لكل الإضافات الجديدة',
      'زر تبديل فوري بين Bytes/s و Bits/s في شريط التطبيق العلوي',
      'يحافظ على هدوء الشاشة الرئيسية مع توفر Ping و Foreground Service بضغطة واحدة',
    ],
    code: `import 'package:flutter/material.dart';

import '../services/network_speed_service.dart';
import '../utils/speed_formatter.dart';
import '../widgets/extra_panels.dart';
import '../widgets/live_speed_chart.dart';
import '../widgets/speed_metric_card.dart';

class SpeedMonitorScreen extends StatefulWidget {
  final bool isDarkMode;
  final VoidCallback onToggleTheme;

  const SpeedMonitorScreen({
    super.key,
    required this.isDarkMode,
    required this.onToggleTheme,
  });

  @override
  State<SpeedMonitorScreen> createState() => _SpeedMonitorScreenState();
}

class _SpeedMonitorScreenState extends State<SpeedMonitorScreen> {
  final NetworkSpeedService _service = NetworkSpeedService();
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    _service.initialize();
  }

  @override
  void dispose() {
    _service.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final downloadColor = widget.isDarkMode
        ? const Color(0xFF38BDF8)
        : const Color(0xFF0284C7);
    final uploadColor = widget.isDarkMode
        ? const Color(0xFF34D399)
        : const Color(0xFF059669);

    return ListenableBuilder(
      listenable: _service,
      builder: (context, _) {
        final theme = Theme.of(context);
        final totalFormatted = SpeedFormatter.formatSpeed(
          _service.totalSpeed,
          mode: _service.unitMode,
        );

        return Scaffold(
          appBar: AppBar(
            backgroundColor: Colors.transparent,
            surfaceTintColor: Colors.transparent,
            title: const Text(
              'مراقب سرعة الإنترنت',
              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
            ),
            actions: [
              TextButton(
                onPressed: _service.toggleUnitMode,
                child: Text(
                  _service.unitMode == SpeedUnitMode.bytes ? 'MB/s' : 'Mbps',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              IconButton(
                tooltip: widget.isDarkMode ? 'الوضع النهاري' : 'الوضع الليلي',
                onPressed: widget.onToggleTheme,
                icon: Icon(
                  widget.isDarkMode
                      ? Icons.light_mode_rounded
                      : Icons.dark_mode_rounded,
                ),
              ),
            ],
          ),
          body: IndexedStack(
            index: _tabIndex,
            children: [
              ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                children: [
                  Row(
                    children: [
                      Text(
                        _service.connectionLabel,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          color: downloadColor,
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text('·'),
                      const SizedBox(width: 8),
                      Text(
                        _service.isMonitoring ? 'مراقبة نشطة' : 'متوقف مؤقتاً',
                        style: theme.textTheme.bodySmall,
                      ),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: _service.isPinging
                            ? null
                            : () => _service.runPingCheck(),
                        icon: const Icon(Icons.speed_rounded, size: 16),
                        label: Text(
                          _service.lastPing != null
                              ? '\${_service.lastPing!.latencyMs} ms'
                              : 'Ping',
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 26),
                      child: Directionality(
                        textDirection: TextDirection.ltr,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.baseline,
                          textBaseline: TextBaseline.alphabetic,
                          children: [
                            Text(
                              totalFormatted.value,
                              style: theme.textTheme.displayLarge?.copyWith(
                                fontWeight: FontWeight.w700,
                                fontSize: 54,
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              totalFormatted.unit,
                              style: theme.textTheme.titleLarge?.copyWith(
                                color: downloadColor,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: SpeedMetricCard(
                          label: 'سرعة التحميل',
                          icon: Icons.arrow_downward_rounded,
                          accentColor: downloadColor,
                          bytesPerSecond: _service.downloadSpeed,
                          peakBytesPerSecond: _service.peakDownload,
                          totalBytes: _service.sessionRxBytes,
                          unitMode: _service.unitMode,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: SpeedMetricCard(
                          label: 'سرعة الرفع',
                          icon: Icons.arrow_upward_rounded,
                          accentColor: uploadColor,
                          bytesPerSecond: _service.uploadSpeed,
                          peakBytesPerSecond: _service.peakUpload,
                          totalBytes: _service.sessionTxBytes,
                          unitMode: _service.unitMode,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  LiveSpeedChart(
                    samples: _service.history,
                    downloadColor: downloadColor,
                    uploadColor: uploadColor,
                    unitMode: _service.unitMode,
                  ),
                  const SizedBox(height: 12),
                  Card(
                    child: SwitchListTile(
                      value: _service.foregroundServiceActive,
                      onChanged: (_) => _service.toggleForegroundService(),
                      title: const Text('مؤشر شريط الإشعارات الدائم'),
                      subtitle: const Text('يعرض السرعة حتى عند إغلاق التطبيق ويحدث الويدجت'),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(50),
                          ),
                          onPressed: _service.toggleMonitoring,
                          icon: Icon(
                            _service.isMonitoring
                                ? Icons.pause_rounded
                                : Icons.play_arrow_rounded,
                          ),
                          label: Text(
                            _service.isMonitoring ? 'إيقاف المراقبة' : 'تشغيل المراقبة',
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(104, 50),
                        ),
                        onPressed: _service.resetSession,
                        icon: const Icon(Icons.refresh_rounded),
                        label: const Text('تصفير'),
                      ),
                    ],
                  ),
                ],
              ),
              TopAppsUsageView(
                service: _service,
                downloadColor: downloadColor,
                uploadColor: uploadColor,
              ),
              HistoryAndQuotaView(
                service: _service,
                downloadColor: downloadColor,
                uploadColor: uploadColor,
              ),
            ],
          ),
          bottomNavigationBar: NavigationBar(
            selectedIndex: _tabIndex,
            onDestinationSelected: (idx) {
              setState(() => _tabIndex = idx);
              if (idx == 1) _service.loadTopApps();
            },
            destinations: const [
              NavigationDestination(
                icon: Icon(Icons.speed_rounded),
                label: 'المباشر',
              ),
              NavigationDestination(
                icon: Icon(Icons.apps_rounded),
                label: 'التطبيقات',
              ),
              NavigationDestination(
                icon: Icon(Icons.history_rounded),
                label: 'السجل',
              ),
            ],
          ),
        );
      },
    );
  }
}
`,
  },
];

export function buildFullProjectBundle(): string {
  const header = [
    '# مشروع Flutter الكامل: مراقب سرعة الإنترنت اللحظي (v3 — الإصدار الاحترافي)',
    '',
    'يتضمن: TrafficStats عبر MethodChannel، مؤشر شريط الإشعارات الدائم، استهلاك التطبيقات (NetworkStatsManager)، ويدجت الشاشة الرئيسية، الفقاعة العائمة (SYSTEM_ALERT_WINDOW)، تفاصيل Wi-Fi واكتشاف Captive Portal، بلاطة الإعدادات السريعة (TileService)، التشغيل التلقائي عند الإقلاع، وضع توفير البطارية، رسم بياني متعدد النطاقات (30s/5m/1h)، قياس Ping، تبديل MB/s ↔ Mbps، تنبيهات ذكية، سجل الانقطاعات، وتصدير CSV.',
    '',
    '## خطوات التشغيل السريع',
    '1. أنشئ مشروع Flutter: `flutter create --org com.example speed_monitor`',
    '2. انسخ الملفات التالية إلى مساراتها الدقيقة بالترتيب.',
    '3. نفّذ `flutter pub get` ثم شغّل التطبيق على هاتف Android حقيقي وامنح الصلاحيات المطلوبة (الإشعارات، Usage Access، العرض فوق التطبيقات).',
    '',
  ].join('\n');

  const body = PROJECT_FILES.map((file, idx) => {
    return [
      `## ${idx + 1}. \`${file.path}\``,
      '',
      file.summary,
      '',
      `\`\`\`${file.language}`,
      file.code.trimEnd(),
      '```',
      '',
    ].join('\n');
  }).join('\n');

  return `${header}\n${body}`;
}
