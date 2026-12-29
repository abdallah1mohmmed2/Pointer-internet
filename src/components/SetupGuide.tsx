const SETUP_STEPS = [
  {
    num: '01',
    title: 'إنشاء المشروع',
    desc: 'نفّذ الأمر flutter create --org com.example speed_monitor حتى يتطابق اسم الحزمة تلقائياً مع ملفات Kotlin واسم القناة.',
  },
  {
    num: '02',
    title: 'إضافة ملفات Kotlin والموارد',
    desc: 'انسخ MainActivity.kt و SpeedMonitorService.kt و AppUsageHelper.kt و SpeedWidgetProvider.kt إضافةً إلى FloatingSpeedOverlayService.kt و WifiInfoHelper.kt و SpeedTileService.kt و BootCompletedReceiver.kt مع تحديث AndroidManifest.xml.',
  },
  {
    num: '03',
    title: 'تثبيت الحزم ومنح الصلاحيات',
    desc: 'نفّذ flutter pub get، ثم فعّل إذن الإشعارات (Android 13+)، Usage Access، وإذن العرض فوق التطبيقات (SYSTEM_ALERT_WINDOW) لتشغيل الفقاعة العائمة والخدمات المتقدمة.',
  },
];

const TECHNICAL_NOTES = [
  {
    title: 'الفقاعة العائمة والتشغيل عند الإقلاع',
    body: 'يتطلب FloatingSpeedOverlayService إذن SYSTEM_ALERT_WINDOW، بينما يستخدم BootCompletedReceiver إذن RECEIVE_BOOT_COMPLETED لإعادة تشغيل المراقبة بعد إعادة تشغيل الهاتف.',
  },
  {
    title: 'تفاصيل Wi-Fi واكتشاف Captive Portal',
    body: 'يعتمد WifiInfoHelper على ACCESS_WIFI_STATE و NetworkCapabilities.NET_CAPABILITY_VALIDATED لتمييز شبكات Wi-Fi المتصلة بالراوتر دون إنترنت فعلي.',
  },
  {
    title: 'بلاطة الإعدادات السريعة وتوفير البطارية',
    body: 'أضف بلاطة السرعة من شريط Android السريع بعد تثبيت SpeedTileService، ويفعّل وضع Eco الاستماع لحدثي ACTION_SCREEN_OFF و ACTION_SCREEN_ON لخفض استهلاك الطاقة.',
  },
];

export function SetupGuide() {
  return (
    <section
      id="setup-guide"
      className="pt-8 border-t border-slate-200 dark:border-[#242E3D] space-y-6"
      aria-label="خطوات التشغيل والملاحظات التقنية"
    >
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          خطوات التشغيل على جهازك
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          كل الملفات جاهزة للتشغيل الفوري مع Flutter 3 و Dart 3 بدون خطوات إعداد معقدة.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {SETUP_STEPS.map((step) => (
          <div key={step.num} className="space-y-1.5">
            <span className="font-mono text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
              {step.num}
            </span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {step.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {step.desc}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-slate-200/80 dark:border-[#242E3D]/80">
        {TECHNICAL_NOTES.map((note) => (
          <div key={note.title} className="space-y-1">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {note.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {note.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
