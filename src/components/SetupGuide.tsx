const SETUP_STEPS = [
  {
    num: '01',
    title: 'إنشاء المشروع',
    desc: 'نفّذ الأمر flutter create --org com.example speed_monitor حتى يتطابق اسم الحزمة تلقائياً مع MainActivity.kt واسم القناة.',
  },
  {
    num: '02',
    title: 'إضافة كود Kotlin والأذونات',
    desc: 'استبدل MainActivity.kt و AndroidManifest.xml في مجلد android/app/src/main/ ثم تأكد من وجود ACCESS_NETWORK_STATE.',
  },
  {
    num: '03',
    title: 'تثبيت الحزم والتشغيل',
    desc: 'حدّث pubspec.yaml ونفّذ flutter pub get، ثم ضع ملفات lib/ وشغّل التطبيق على هاتف Android حقيقي لرؤية الاستهلاك الفعلي.',
  },
];

const TECHNICAL_NOTES = [
  {
    title: 'تطابق اسم الـ Channel',
    body: 'تم توحيد اسم القناة بين Kotlin و Dart: com.example.speed_monitor/traffic_stats. عند تغيير اسم الحزمة لاحقاً حافظ على نفس الاسم في الملفين.',
  },
  {
    title: 'حساب دقيق للبايتات',
    body: 'يعتمد الحساب على SystemClock.elapsedRealtime() بدلاً من افتراض ثانية مثالية، مما يمنع تضخم السرعة عند أي تأخير طفيف في الجدولة.',
  },
  {
    title: 'تبديل الشبكة و Background',
    body: 'عند التحويل بين Wi-Fi وبيانات الهاتف أو عودة التطبيق من الخلفية يتم تصفير القراءة المرجعية الأولى حتى لا تظهر قفزة وهمية على الرسم البياني.',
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
