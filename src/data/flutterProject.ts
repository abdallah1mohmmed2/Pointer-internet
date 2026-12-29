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
    subtitle: 'ربط TrafficStats عبر MethodChannel لقراءة البايتات الفعلية من النظام',
  },
  {
    order: 2,
    title: 'الحزم والأذونات',
    subtitle: 'إعداد pubspec.yaml وأذونات الشبكة في AndroidManifest.xml',
  },
  {
    order: 3,
    title: 'مشروع Flutter الكامل',
    subtitle: 'ملف main.dart مع الخدمات والواجهات المنفصلة الجاهزة للتشغيل الفوري',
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
      'ينفذ MethodChannel باسم com.example.speed_monitor/traffic_stats ويعيد مجموع بايتات التحميل والرفع الفعلية من TrafficStats مع طابع زمني رتيب (elapsedRealtime) لحساب دقيق كل ثانية.',
    highlights: [
      'يستخدم TrafficStats.getTotalRxBytes() و getTotalTxBytes() مباشرة من النظام',
      'يتحقق من TrafficStats.UNSUPPORTED (-1) لتفادي القيم السالبة أو الانهيار',
      'يعيد SystemClock.elapsedRealtime() لضمان دقة الفرق الزمني حتى لو تغيرت ساعة الهاتف',
    ],
    code: `package com.example.speed_monitor

import android.net.TrafficStats
import android.os.SystemClock
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    companion object {
        private const val CHANNEL = "com.example.speed_monitor/traffic_stats"
    }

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

                        val payload = hashMapOf<String, Any>(
                            "rxBytes" to if (supported) rxBytes else 0L,
                            "txBytes" to if (supported) txBytes else 0L,
                            "supported" to supported,
                            "timestampMs" to SystemClock.elapsedRealtime()
                        )
                        result.success(payload)
                    } catch (e: Exception) {
                        result.error(
                            "TRAFFIC_STATS_ERROR",
                            "Failed to read TrafficStats counters: \${e.localizedMessage}",
                            null
                        )
                    }
                }
                else -> result.notImplemented()
            }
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
      'الحزم المطلوبة فقط بدون إضافات زائدة: connectivity_plus v6 لمعرفة نوع الاتصال، و fl_chart لرسم المنحنى البياني اللحظي لآخر 30 ثانية.',
    highlights: [
      'connectivity_plus: ^6.1.0 متوافقة مع Dart 3 و Flutter Material 3',
      'fl_chart: ^0.69.0 خفيفة وسلسة لعرض منحنى التحميل والرفع اللحظي',
      'لا يحتاج المشروع إلى حزم خارجية إضافية للخطوط أو إدارة الحالة',
    ],
    code: `name: speed_monitor
description: Real-time Android Internet Speed Monitor using TrafficStats and MethodChannel.
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.3.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  connectivity_plus: ^6.1.0
  fl_chart: ^0.69.0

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
      'أذونات الشبكة الأساسية اللازمة للتحقق من حالة الاتصال (Wi-Fi / بيانات الهاتف). ملاحظة: TrafficStats لا يتطلب أي صلاحية تشغيل وقت التشغيل (Runtime Permission).',
    highlights: [
      'ACCESS_NETWORK_STATE مطلوب لحزمة connectivity_plus لقراءة نوع الشبكة',
      'INTERNET إذن قياسي لتطبيقات الشبكة ولا يطلب موافقة منبثقة من المستخدم',
      'يدعم Android 5.0 (API 21) وحتى أحدث إصدارات Android',
    ],
    code: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- مطلوب لقراءة نوع الاتصال عبر connectivity_plus -->
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <!-- إذن الشبكة القياسي (لا يحتاج Runtime Permission) -->
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:label="مراقب سرعة الإنترنت"
        android:name="\${applicationName}"
        android:icon="@mipmap/ic_launcher">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:taskAffinity=""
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
        <meta-data
            android:name="flutterEmbedding"
            android:value="2" />
    </application>
</manifest>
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
      'نقطة الدخول الرئيسية للتطبيق بتصميم Material 3 كامل ودعم الوضع الليلي والنهاري مع اتجاه RTL للواجهة العربية دون الحاجة لحزم تعريب إضافية.',
    highlights: [
      'يدعم التبديل الفوري بين الوضع الليلي (Dark Mode) والوضع النهاري',
      'لوحة ألوان متوازنة مستخرجة من ColorScheme.fromSeed(useMaterial3: true)',
      'يغلف التطبيق بـ Directionality(RTL) مع بقاء الأرقام باتجاه LTR لوضوح القراءة',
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
      'يحوّل القيم من Bytes/sec تلقائياً إلى أنسب وحدة (B/s أو KB/s أو MB/s) مع تنسيق إجمالي البيانات المستهلكة خلال الجلسة.',
    highlights: [
      'يفصل القيمة الرقمية عن الوحدة لإظهار الرقم بخط كبير والوحدة بجانبه',
      'يوفر formatTotalBytes() لحساب الاستهلاك الكلي (B, KB, MB, GB)',
      'يضمن عدم ظهور NaN أو قيم سالبة نهائياً',
    ],
    code: `class FormattedSpeed {
  final String value;
  final String unit;

  const FormattedSpeed({required this.value, required this.unit});

  String get combined => '\$value \$unit';
}

class SpeedFormatter {
  SpeedFormatter._();

  /// يحول السرعة بالبايت/ثانية إلى B/s أو KB/s أو MB/s تلقائياً.
  static FormattedSpeed formatSpeed(double bytesPerSecond) {
    final safe =
        bytesPerSecond.isFinite && bytesPerSecond > 0 ? bytesPerSecond : 0.0;

    if (safe < 1024) {
      return FormattedSpeed(
        value: safe.round().toString(),
        unit: 'B/s',
      );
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

  /// تنسيق مختصر لمحور Y في الرسم البياني.
  static String formatAxis(double bytesPerSecond) {
    final formatted = formatSpeed(bytesPerSecond);
    return '\${formatted.value} \${formatted.unit.replaceAll('/s', '')}';
  }

  /// تنسيق إجمالي حجم البيانات المنقولة في الجلسة.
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
    sectionLabel: '03 · الخدمة',
    filename: 'network_speed_service.dart',
    path: 'lib/services/network_speed_service.dart',
    language: 'dart',
    summary:
      'القلب التقني للتطبيق: يقرأ عدادات TrafficStats كل ثانية عبر MethodChannel، يحسب فرق البايتات الفعلي، يراقب حالة الاتصال عبر connectivity_plus v6، ويحتفظ بآخر 30 ثانية للرسم البياني.',
    highlights: [
      'متوافق مع connectivity_plus v6 (يستقبل List<ConnectivityResult>)',
      'يمنع الأخطاء عند إعادة ضبط العدادات (rxBytes < prevRx) أو عدم دعم الجهاز',
      'يتعامل بأمان مع MissingPluginException عند التشغيل خارج Android',
    ],
    code: `import 'dart:async';
import 'dart:math' as math;

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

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

class NetworkSpeedService extends ChangeNotifier {
  static const MethodChannel _channel =
      MethodChannel('com.example.speed_monitor/traffic_stats');
  static const int historyWindowSeconds = 30;

  final Connectivity _connectivity = Connectivity();

  StreamSubscription<List<ConnectivityResult>>? _connectivitySub;
  Timer? _pollTimer;

  bool _isMonitoring = false;
  bool _isDisposed = false;
  bool _isSupported = true;
  String? _errorMessage;

  NetworkConnectionType _connectionType = NetworkConnectionType.none;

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

  final List<SpeedSample> _history = <SpeedSample>[];

  bool get isMonitoring => _isMonitoring;
  bool get isSupported => _isSupported;
  String? get errorMessage => _errorMessage;
  NetworkConnectionType get connectionType => _connectionType;

  double get downloadSpeed => _downloadSpeed;
  double get uploadSpeed => _uploadSpeed;
  double get totalSpeed => _downloadSpeed + _uploadSpeed;
  double get peakDownload => _peakDownload;
  double get peakUpload => _peakUpload;
  int get sessionRxBytes => _sessionRxBytes;
  int get sessionTxBytes => _sessionTxBytes;
  List<SpeedSample> get history => List<SpeedSample>.unmodifiable(_history);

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
    await _refreshConnectivity();
    _connectivitySub =
        _connectivity.onConnectivityChanged.listen((results) {
      final mapped = _mapConnectivity(results);
      if (mapped == _connectionType) return;
      _connectionType = mapped;
      // تصفير المرجع عند تبديل الشبكة لتجنب قفزة غير حقيقية
      _prevRxBytes = null;
      _prevTxBytes = null;
      _prevTimestampMs = null;
      if (_connectionType == NetworkConnectionType.none) {
        _downloadSpeed = 0;
        _uploadSpeed = 0;
      }
      _safeNotify();
    });

    await startMonitoring();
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
    if (results.contains(ConnectivityResult.wifi)) {
      return NetworkConnectionType.wifi;
    }
    if (results.contains(ConnectivityResult.mobile)) {
      return NetworkConnectionType.mobile;
    }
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

    // أخذ العينة المرجعية الأولى فوراً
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
      final raw =
          await _channel.invokeMapMethod<String, dynamic>('getNetworkBytes');
      if (raw == null || _isDisposed || !_isMonitoring) return;

      final supported = (raw['supported'] as bool?) ?? false;
      if (!supported) {
        _isSupported = false;
        _errorMessage = 'هذا الجهاز لا يدعم قراءة TrafficStats من النظام.';
        _safeNotify();
        return;
      }

      final currRx = (raw['rxBytes'] as num).toInt();
      final currTx = (raw['txBytes'] as num).toInt();
      final currTs = (raw['timestampMs'] as num).toInt();

      _isSupported = true;
      _errorMessage = null;

      if (_prevRxBytes != null &&
          _prevTxBytes != null &&
          _prevTimestampMs != null) {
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

          _appendHistory(rxPerSec, txPerSec);
        }
      }

      _prevRxBytes = currRx;
      _prevTxBytes = currTx;
      _prevTimestampMs = currTs;
      _safeNotify();
    } on MissingPluginException {
      _isSupported = false;
      _errorMessage = 'قراءة TrafficStats متاحة على أجهزة Android فقط.';
      stopMonitoring();
    } on PlatformException catch (e) {
      _errorMessage = e.message ?? 'تعذر قراءة بيانات الشبكة من النظام.';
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

  void _safeNotify() {
    if (!_isDisposed) {
      notifyListeners();
    }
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
    sectionLabel: '03 · واجهة',
    filename: 'speed_metric_card.dart',
    path: 'lib/widgets/speed_metric_card.dart',
    language: 'dart',
    summary:
      'بطاقة Material 3 منفصلة لعرض سرعة التحميل أو الرفع مع أرقام متوازنة (tabularFigures)، وأعلى سرعة مسجلة، وإجمالي البيانات المستهلكة.',
    highlights: [
      'يستخدم FontFeature.tabularFigures() لمنع اهتزاز الأرقام أثناء التحديث',
      'عرض الأرقام والوحدة باتجاه LTR داخل الواجهة العربية',
      'يدعم التباين المريح في الوضع الليلي والنهاري',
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

  const SpeedMetricCard({
    super.key,
    required this.label,
    required this.icon,
    required this.accentColor,
    required this.bytesPerSecond,
    required this.peakBytesPerSecond,
    required this.totalBytes,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final formatted = SpeedFormatter.formatSpeed(bytesPerSecond);
    final peak = SpeedFormatter.formatSpeed(peakBytesPerSecond);
    final total = SpeedFormatter.formatTotalBytes(totalBytes);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: accentColor.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(icon, size: 18, color: accentColor),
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
            const SizedBox(height: 14),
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
            const SizedBox(height: 12),
            Divider(
              height: 1,
              color: theme.colorScheme.outlineVariant.withValues(alpha: 0.5),
            ),
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'الذروة',
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(
                    peak.combined,
                    style: theme.textTheme.labelSmall?.copyWith(
                      fontWeight: FontWeight.w600,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'الإجمالي',
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(
                    total,
                    style: theme.textTheme.labelSmall?.copyWith(
                      fontWeight: FontWeight.w600,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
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
    sectionLabel: '03 · رسم بياني',
    filename: 'live_speed_chart.dart',
    path: 'lib/widgets/live_speed_chart.dart',
    language: 'dart',
    summary:
      'رسم بياني لحظي (Live Line Chart) مبني بـ fl_chart يعرض تغير سرعة التحميل والرفع خلال آخر 30 ثانية مع ضبط تلقائي للمقياس العمودي.',
    highlights: [
      'يضبط سقف المحور العمودي (maxY) تلقائياً ليناسب KB/s أو MB/s',
      'يعرض منحنى التحميل والرفع معاً مع تعبئة شفافة هادئة',
      'خفيف على المعالج ويحدث بسلاسة كل ثانية بدون وميض',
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

  const LiveSpeedChart({
    super.key,
    required this.samples,
    required this.downloadColor,
    required this.uploadColor,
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
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const Spacer(),
                _LegendItem(color: downloadColor, label: 'تحميل'),
                const SizedBox(width: 12),
                _LegendItem(color: uploadColor, label: 'رفع'),
              ],
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 190,
              child: Directionality(
                textDirection: TextDirection.ltr,
                child: samples.isEmpty
                    ? Center(
                        child: Text(
                          'بانتظار قراءة البيانات الفعلية...',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      )
                    : LineChart(
                        LineChartData(
                          minX: 0,
                          maxX: (maxPoints - 1).toDouble(),
                          minY: 0,
                          maxY: ceiling,
                          clipData: const FlClipData.all(),
                          gridData: FlGridData(
                            show: true,
                            drawVerticalLine: false,
                            horizontalInterval: ceiling / 4,
                            getDrawingHorizontalLine: (_) => FlLine(
                              color: theme.colorScheme.outlineVariant
                                  .withValues(alpha: 0.45),
                              strokeWidth: 1,
                              dashArray: const [4, 4],
                            ),
                          ),
                          borderData: FlBorderData(show: false),
                          lineTouchData: const LineTouchData(enabled: false),
                          titlesData: FlTitlesData(
                            topTitles: const AxisTitles(
                              sideTitles: SideTitles(showTitles: false),
                            ),
                            rightTitles: const AxisTitles(
                              sideTitles: SideTitles(showTitles: false),
                            ),
                            leftTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 54,
                                interval: ceiling / 2,
                                getTitlesWidget: (value, meta) {
                                  if (value < 0) {
                                    return const SizedBox.shrink();
                                  }
                                  return Text(
                                    SpeedFormatter.formatAxis(value),
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      fontSize: 10,
                                      color: theme.colorScheme.onSurfaceVariant,
                                      fontFeatures: const [
                                        FontFeature.tabularFigures(),
                                      ],
                                    ),
                                  );
                                },
                              ),
                            ),
                            bottomTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 22,
                                interval: 10,
                                getTitlesWidget: (value, meta) {
                                  final secondsAgo =
                                      (maxPoints - 1 - value).round();
                                  if (secondsAgo != 0 &&
                                      secondsAgo != 15 &&
                                      secondsAgo != 29) {
                                    return const SizedBox.shrink();
                                  }
                                  final label =
                                      secondsAgo == 0 ? 'الآن' : '-\${secondsAgo}s';
                                  return Padding(
                                    padding: const EdgeInsets.only(top: 6),
                                    child: Text(
                                      label,
                                      style:
                                          theme.textTheme.labelSmall?.copyWith(
                                        fontSize: 10,
                                        color:
                                            theme.colorScheme.onSurfaceVariant,
                                      ),
                                    ),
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
                              isStrokeCapRound: true,
                              dotData: const FlDotData(show: false),
                              belowBarData: BarAreaData(
                                show: true,
                                gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [
                                    downloadColor.withValues(alpha: 0.24),
                                    downloadColor.withValues(alpha: 0.01),
                                  ],
                                ),
                              ),
                            ),
                            LineChartBarData(
                              spots: uploadSpots,
                              isCurved: true,
                              preventCurveOverShooting: true,
                              color: uploadColor,
                              barWidth: 2,
                              isStrokeCapRound: true,
                              dotData: const FlDotData(show: false),
                              belowBarData: BarAreaData(
                                show: true,
                                color: uploadColor.withValues(alpha: 0.08),
                              ),
                            ),
                          ],
                        ),
                        duration: const Duration(milliseconds: 220),
                        curve: Curves.easeOut,
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LegendItem extends StatelessWidget {
  final Color color;
  final String label;

  const _LegendItem({required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 5),
        Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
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
      'الشاشة الرئيسية الكاملة: تعرض نوع الاتصال الحالي، السرعة الإجمالية بخط واضح كبير، بطاقتي التحميل والرفع، الرسم البياني اللحظي لآخر 30 ثانية، وزر إيقاف/تشغيل المراقبة.',
    highlights: [
      'يوقف/يستأنف المراقبة بأمان تلقائياً عند خروج التطبيق للخلفية',
      'يعرض حالة الاتصال بأيقونة ونص واضح (Wi-Fi / بيانات الهاتف / غير متصل)',
      'يحتوي زر تصفير لإعادة بدء عدادات الجلسة والرسم البياني',
    ],
    code: `import 'package:flutter/material.dart';

import '../services/network_speed_service.dart';
import '../utils/speed_formatter.dart';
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

class _SpeedMonitorScreenState extends State<SpeedMonitorScreen>
    with WidgetsBindingObserver {
  final NetworkSpeedService _service = NetworkSpeedService();
  bool _resumeOnForeground = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _service.initialize();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive) {
      _resumeOnForeground = _service.isMonitoring;
      _service.stopMonitoring();
    } else if (state == AppLifecycleState.resumed && _resumeOnForeground) {
      _resumeOnForeground = false;
      _service.startMonitoring();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _service.dispose();
    super.dispose();
  }

  IconData _connectionIcon(NetworkConnectionType type) {
    switch (type) {
      case NetworkConnectionType.wifi:
        return Icons.wifi_rounded;
      case NetworkConnectionType.mobile:
        return Icons.signal_cellular_alt_rounded;
      case NetworkConnectionType.other:
        return Icons.lan_rounded;
      case NetworkConnectionType.none:
        return Icons.wifi_off_rounded;
    }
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
        final totalFormatted = SpeedFormatter.formatSpeed(_service.totalSpeed);
        final isOffline = _service.connectionType == NetworkConnectionType.none;

        return Scaffold(
          appBar: AppBar(
            backgroundColor: Colors.transparent,
            surfaceTintColor: Colors.transparent,
            title: const Text(
              'مراقب سرعة الإنترنت',
              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
            ),
            actions: [
              IconButton(
                tooltip: widget.isDarkMode ? 'الوضع النهاري' : 'الوضع الليلي',
                onPressed: widget.onToggleTheme,
                icon: Icon(
                  widget.isDarkMode
                      ? Icons.light_mode_rounded
                      : Icons.dark_mode_rounded,
                ),
              ),
              const SizedBox(width: 4),
            ],
          ),
          body: SafeArea(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                // شريط نوع الاتصال وحالة المراقبة
                Row(
                  children: [
                    Icon(
                      _connectionIcon(_service.connectionType),
                      size: 18,
                      color: isOffline
                          ? theme.colorScheme.error
                          : downloadColor,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      _service.connectionLabel,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '·',
                      style: TextStyle(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      _service.isMonitoring ? 'مراقبة نشطة' : 'متوقف مؤقتاً',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                if (_service.errorMessage != null) ...[
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.errorContainer,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          Icons.info_outline_rounded,
                          color: theme.colorScheme.onErrorContainer,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            _service.errorMessage!,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onErrorContainer,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                ],

                // البطاقة الرئيسية للسرعة الإجمالية
                Card(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 28,
                    ),
                    child: Column(
                      children: [
                        Text(
                          'السرعة الإجمالية الفعلية',
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Text(
                                totalFormatted.value,
                                style: theme.textTheme.displayLarge?.copyWith(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 56,
                                  height: 1,
                                  fontFeatures: const [
                                    FontFeature.tabularFigures(),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                totalFormatted.unit,
                                style: theme.textTheme.titleLarge?.copyWith(
                                  color: isOffline
                                      ? theme.colorScheme.onSurfaceVariant
                                      : downloadColor,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          isOffline
                              ? 'لا يوجد اتصال بالإنترنت حالياً'
                              : 'قراءة مباشرة كل ثانية من نظام Android',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),

                // بطاقتا التحميل والرفع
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
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // الرسم البياني اللحظي لآخر 30 ثانية
                LiveSpeedChart(
                  samples: _service.history,
                  downloadColor: downloadColor,
                  uploadColor: uploadColor,
                ),
                const SizedBox(height: 20),

                // أزرار التحكم بالمراقبة وتصفير الجلسة
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          minimumSize: const Size.fromHeight(52),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        onPressed: _service.toggleMonitoring,
                        icon: Icon(
                          _service.isMonitoring
                              ? Icons.pause_rounded
                              : Icons.play_arrow_rounded,
                        ),
                        label: Text(
                          _service.isMonitoring
                              ? 'إيقاف المراقبة'
                              : 'تشغيل المراقبة',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(112, 52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      onPressed: _service.resetSession,
                      icon: const Icon(Icons.refresh_rounded, size: 20),
                      label: const Text('تصفير'),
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
`,
  },
];

/**
 * Generates a single downloadable Markdown guide containing every project file
 * in the exact requested order.
 */
export function buildFullProjectBundle(): string {
  const header = [
    '# مشروع Flutter: مراقب سرعة الإنترنت اللحظي (TrafficStats + MethodChannel)',
    '',
    'تم إعداد هذا المشروع ليكون جاهزاً للتشغيل الفوري على أجهزة Android باستخدام Material 3 ويدعم الوضع الليلي.',
    '',
    '## خطوات التشغيل السريع',
    '1. أنشئ مشروع Flutter جديد: `flutter create speed_monitor`',
    '2. استبدل الملفات التالية في المسارات الموضحة بالترتيب.',
    '3. نفذ `flutter pub get` ثم شغّل التطبيق على هاتف Android حقيقي أو محاكي.',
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
