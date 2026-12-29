# Pointer Internet — مراقب سرعة الإنترنت

واجهة الويب الحالية هي **معاينة تفاعلية محاكاة** وليست قياساً حقيقياً لحركة الجهاز. تم توفير مُصدّر مشروع Flutter مستقل لتجهيز تطبيق أصلي على Android وWindows.

## بناء تطبيق Flutter

المتطلبات:
- Flutter stable وDart المتوافق معه.
- Node.js 22 أو أحدث.
- Android SDK لبناء Android.
- Visual Studio 2022 مع workload ‏Desktop development with C++ لبناء Windows.

من جذر المستودع:

```bash
npm install
flutter create --project-name=speed_monitor --org=com.example --platforms=android,windows flutter_app
npx tsx scripts/export-flutter-project.ts flutter_app
cd flutter_app
flutter pub get
flutter analyze
flutter test
```

## Android

```bash
flutter build apk --release
flutter build appbundle --release
```

يقرأ التطبيق عدادات حركة الشبكة من Android عبر `TrafficStats` و`MethodChannel`.

## Windows

```powershell
flutter build windows --release
```

يقرأ إصدار Windows عدادات محولات الشبكة باستخدام `Get-NetAdapterStatistics` عبر PowerShell، ثم يحسب فرق البايتات بين العينات. يجب أن تكون أداة PowerShell وأمر `Get-NetAdapterStatistics` متاحين في النظام.

## البناء التلقائي

عند الدفع إلى `main` أو تشغيل workflow يدوياً من تبويب Actions، يجري:
- تحليل Dart وتشغيل اختبارات التنسيق.
- بناء APK وAAB لنظام Android.
- بناء تطبيق Windows وتجميع ملفات Release في ZIP.

ملفات البناء متاحة في Artifacts الخاصة بتشغيل GitHub Actions لمدة 30 يوماً.

## ملاحظات مهمة

- لا يحتاج قياس TrafficStats على Android إلى صلاحية وقت تشغيل إضافية.
- ملف APK الناتج من workflow يستخدم إعداد توقيع Flutter الافتراضي للتجربة؛ لا يُعد بديلاً عن إعداد مفتاح توقيع إنتاجي خاص بك قبل النشر على Google Play.
- واجهة الويب تحتفظ بوضع المعاينة المحاكية؛ القياس الحقيقي موجود في تطبيق Flutter.
