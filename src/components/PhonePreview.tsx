import {
  ArrowDown,
  ArrowUp,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Signal,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  formatSpeed,
  formatTotalBytes,
  type ConnectionType,
  type SpeedSample,
  type TrafficProfile,
} from '../utils/speedMath';
import { LiveSpeedChartSvg } from './LiveSpeedChartSvg';

interface PhonePreviewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  isMonitoring: boolean;
  onToggleMonitoring: () => void;
  onResetSession: () => void;
  connectionType: ConnectionType;
  onChangeConnection: (type: ConnectionType) => void;
  trafficProfile: TrafficProfile;
  onChangeProfile: (profile: TrafficProfile) => void;
  history: SpeedSample[];
  downloadSpeed: number;
  uploadSpeed: number;
  peakDownload: number;
  peakUpload: number;
  totalRxBytes: number;
  totalTxBytes: number;
}

const CONNECTION_OPTIONS: Array<{ id: ConnectionType; label: string }> = [
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'mobile', label: 'بيانات الهاتف' },
  { id: 'none', label: 'غير متصل' },
];

const PROFILE_OPTIONS: Array<{ id: TrafficProfile; label: string }> = [
  { id: 'browsing', label: 'تصفح' },
  { id: 'streaming', label: 'بث فيديو' },
  { id: 'download', label: 'تحميل ملف' },
  { id: 'idle', label: 'خامل' },
];

export function PhonePreview({
  isDark,
  onToggleTheme,
  isMonitoring,
  onToggleMonitoring,
  onResetSession,
  connectionType,
  onChangeConnection,
  trafficProfile,
  onChangeProfile,
  history,
  downloadSpeed,
  uploadSpeed,
  peakDownload,
  peakUpload,
  totalRxBytes,
  totalTxBytes,
}: PhonePreviewProps) {
  const totalSpeed = downloadSpeed + uploadSpeed;
  const totalFmt = formatSpeed(totalSpeed);
  const dlFmt = formatSpeed(downloadSpeed);
  const ulFmt = formatSpeed(uploadSpeed);
  const isOffline = connectionType === 'none';

  const connectionLabel =
    connectionType === 'wifi'
      ? 'Wi-Fi'
      : connectionType === 'mobile'
        ? 'بيانات الهاتف'
        : 'غير متصل';

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Device Frame */}
      <div
        className="w-full max-w-[372px] rounded-[34px] p-2.5 bg-[#1B222C] dark:bg-[#171E28] border border-slate-300/60 dark:border-slate-700/70 shadow-xl shadow-slate-900/10 dark:shadow-black/50"
        data-testid="phone-preview-frame"
      >
        <div className="rounded-[26px] bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#0F172A] dark:text-[#F1F5F9] overflow-hidden border border-slate-200/70 dark:border-slate-800/80">
          {/* Android Status Bar */}
          <div
            className="flex items-center justify-between px-5 pt-2.5 pb-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
            dir="ltr"
          >
            <span>09:45</span>
            <span className="w-12 h-3 rounded-full bg-slate-900/90 dark:bg-black/90" aria-hidden="true" />
            <div className="flex items-center gap-1.5">
              {connectionType === 'wifi' && <Wifi className="w-3.5 h-3.5" />}
              {connectionType === 'mobile' && <Signal className="w-3.5 h-3.5" />}
              {connectionType === 'none' && <WifiOff className="w-3.5 h-3.5" />}
              <span>84%</span>
            </div>
          </div>

          {/* Flutter Material 3 AppBar */}
          <div className="flex items-center justify-between px-4 py-2.5">
            <h2 className="text-[15px] font-bold tracking-tight">مراقب سرعة الإنترنت</h2>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'تبديل إلى الوضع النهاري' : 'تبديل إلى الوضع الليلي'}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {/* Flutter Screen Body */}
          <div className="px-4 pb-4 space-y-2.5">
            {/* Connection Type + Live Status */}
            <div className="flex items-center gap-2 text-xs">
              <span
                className={
                  isOffline
                    ? 'text-amber-600 dark:text-amber-400 flex items-center gap-1.5 font-semibold'
                    : 'text-[#0284C7] dark:text-[#38BDF8] flex items-center gap-1.5 font-semibold'
                }
              >
                {connectionType === 'wifi' && <Wifi className="w-3.5 h-3.5" />}
                {connectionType === 'mobile' && <Signal className="w-3.5 h-3.5" />}
                {connectionType === 'none' && <WifiOff className="w-3.5 h-3.5" />}
                <span data-testid="preview-connection-label">{connectionLabel}</span>
              </span>
              <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span
                className="text-slate-500 dark:text-slate-400"
                data-testid="preview-monitor-status"
              >
                {isMonitoring ? 'مراقبة نشطة' : 'متوقف مؤقتاً'}
              </span>
            </div>

            {/* Hero Total Speed Surface */}
            <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] px-4 py-3.5 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                السرعة الإجمالية الفعلية
              </p>
              <div
                className="flex items-baseline justify-center gap-1.5 font-mono tabular-nums"
                dir="ltr"
                data-testid="preview-total-speed"
              >
                <span className="text-[40px] leading-none font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {totalFmt.value}
                </span>
                <span
                  className={
                    isOffline
                      ? 'text-base font-semibold text-slate-500 dark:text-slate-400'
                      : 'text-base font-semibold text-[#0284C7] dark:text-[#38BDF8]'
                  }
                >
                  {totalFmt.unit}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {isOffline
                  ? 'لا يوجد اتصال بالإنترنت حالياً'
                  : 'تحديث مباشر كل ثانية من TrafficStats'}
              </p>
            </div>

            {/* Download & Upload Split Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Download Card */}
              <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-3">
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="w-7 h-7 rounded-lg bg-sky-500/12 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                    التحميل
                  </span>
                </div>
                <div
                  className="flex items-baseline gap-1 font-mono tabular-nums mb-2.5"
                  dir="ltr"
                  data-testid="preview-download-speed"
                >
                  <span className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                    {dlFmt.value}
                  </span>
                  <span className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                    {dlFmt.unit}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/90 space-y-1 text-[10px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-500 dark:text-slate-400">الذروة</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                      {formatSpeed(peakDownload).formatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-500 dark:text-slate-400">الإجمالي</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                      {formatTotalBytes(totalRxBytes)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Upload Card */}
              <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-3">
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="w-7 h-7 rounded-lg bg-emerald-500/12 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                    الرفع
                  </span>
                </div>
                <div
                  className="flex items-baseline gap-1 font-mono tabular-nums mb-2.5"
                  dir="ltr"
                  data-testid="preview-upload-speed"
                >
                  <span className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                    {ulFmt.value}
                  </span>
                  <span className="text-[11px] font-semibold text-[#059669] dark:text-[#34D399]">
                    {ulFmt.unit}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/90 space-y-1 text-[10px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-500 dark:text-slate-400">الذروة</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                      {formatSpeed(peakUpload).formatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-500 dark:text-slate-400">الإجمالي</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                      {formatTotalBytes(totalTxBytes)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live 30s Line Chart Card */}
            <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  آخر 30 ثانية
                </span>
                <div className="flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" />
                    تحميل
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                    رفع
                  </span>
                </div>
              </div>
              <LiveSpeedChartSvg samples={history} isDark={isDark} />
            </div>

            {/* Primary Material 3 Actions */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onToggleMonitoring}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#082F49] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isMonitoring ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>إيقاف المراقبة</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>تشغيل المراقبة</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onResetSession}
                aria-label="تصفير العدادات والرسم البياني"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>تصفير</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Simulator Controls (outside device screen) */}
      <div className="w-full max-w-[372px] space-y-3 pt-1">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>محاكاة تفاعلية للواجهة</span>
          <span>بيانات تجريبية للمعاينة</span>
        </div>

        {/* Connection Type Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D]">
          {CONNECTION_OPTIONS.map((opt) => {
            const active = connectionType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeConnection(opt.id)}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Traffic Scenario Switcher */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D]">
          {PROFILE_OPTIONS.map((opt) => {
            const active = trafficProfile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeProfile(opt.id)}
                className={`min-h-[36px] px-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
