import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  ArrowDown,
  ArrowUp,
  Bell,
  Download,
  GripVertical,
  History,
  Layers,
  Leaf,
  Moon,
  Pause,
  Play,
  Power,
  RotateCcw,
  ShieldCheck,
  Signal,
  SlidersHorizontal,
  Sun,
  ToggleRight,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  buildRangeSamples,
  computeQuotaPercent,
  computeSeriesStats,
  formatSpeed,
  formatTotalBytes,
  getWifiSignalPercent,
  type AppUsageEntry,
  type ChartRange,
  type ConnectionType,
  type NetworkEventEntry,
  type PingMeasurement,
  type SmartAlertConfig,
  type SpeedSample,
  type SpeedUnitMode,
  type TrafficProfile,
  type WifiDetails,
} from '../utils/speedMath';
import { LiveSpeedChartSvg } from './LiveSpeedChartSvg';

interface PhonePreviewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  isMonitoring: boolean;
  onToggleMonitoring: () => void;
  onResetSession: () => void;
  unitMode: SpeedUnitMode;
  onToggleUnitMode: () => void;
  foregroundServiceOn: boolean;
  onToggleForegroundService: () => void;
  connectionType: ConnectionType;
  onChangeConnection: (type: ConnectionType) => void;
  trafficProfile: TrafficProfile;
  onChangeProfile: (profile: TrafficProfile) => void;
  chartRange: ChartRange;
  onChangeChartRange: (range: ChartRange) => void;
  overlayEnabled: boolean;
  onToggleOverlay: () => void;
  ecoModeEnabled: boolean;
  onToggleEcoMode: () => void;
  autoStartEnabled: boolean;
  onToggleAutoStart: () => void;
  wifiDetails: WifiDetails;
  smartAlerts: SmartAlertConfig;
  onChangeSmartAlerts: (next: SmartAlertConfig) => void;
  history: SpeedSample[];
  downloadSpeed: number;
  uploadSpeed: number;
  peakDownload: number;
  peakUpload: number;
  totalRxBytes: number;
  totalTxBytes: number;
  dailyWifiBytes: number;
  dailyMobileBytes: number;
  monthlyQuotaGb: number;
  onChangeQuotaGb: (gb: number) => void;
  pingResult: PingMeasurement | null;
  onRunPing: () => void;
  appUsage: AppUsageEntry[];
  events: NetworkEventEntry[];
  onExportCsv: () => void;
}

type PreviewTab = 'live' | 'apps' | 'history' | 'advanced';
type AppFilter = 'all' | 'wifi' | 'mobile';

const CONNECTION_OPTIONS: Array<{ id: ConnectionType; label: string }> = [
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'mobile', label: 'بيانات' },
  { id: 'captive', label: 'بلا نت' },
  { id: 'none', label: 'منقطع' },
];

const PROFILE_OPTIONS: Array<{ id: TrafficProfile; label: string }> = [
  { id: 'browsing', label: 'تصفح' },
  { id: 'streaming', label: 'بث فيديو' },
  { id: 'download', label: 'تحميل ملف' },
  { id: 'idle', label: 'خامل' },
];

const CHART_RANGES: ChartRange[] = ['30s', '5m', '1h'];

export function PhonePreview({
  isDark,
  onToggleTheme,
  isMonitoring,
  onToggleMonitoring,
  onResetSession,
  unitMode,
  onToggleUnitMode,
  foregroundServiceOn,
  onToggleForegroundService,
  connectionType,
  onChangeConnection,
  trafficProfile,
  onChangeProfile,
  chartRange,
  onChangeChartRange,
  overlayEnabled,
  onToggleOverlay,
  ecoModeEnabled,
  onToggleEcoMode,
  autoStartEnabled,
  onToggleAutoStart,
  wifiDetails,
  smartAlerts,
  onChangeSmartAlerts,
  history,
  downloadSpeed,
  uploadSpeed,
  peakDownload,
  peakUpload,
  totalRxBytes,
  totalTxBytes,
  dailyWifiBytes,
  dailyMobileBytes,
  monthlyQuotaGb,
  onChangeQuotaGb,
  pingResult,
  onRunPing,
  appUsage,
  events,
  onExportCsv,
}: PhonePreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>('live');
  const [appFilter, setAppFilter] = useState<AppFilter>('all');

  // Draggable floating overlay bubble position inside the phone screen
  const screenRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>({ x: 22, y: 178 });
  const hasDraggedBubbleRef = useRef(false);
  const [isDraggingBubble, setIsDraggingBubble] = useState(false);

  const handleBubblePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const bubble = bubbleRef.current;
    const origX = hasDraggedBubbleRef.current
      ? bubblePos.x
      : (bubble?.offsetLeft ?? bubblePos.x);
    const origY = hasDraggedBubbleRef.current
      ? bubblePos.y
      : (bubble?.offsetTop ?? bubblePos.y);
    hasDraggedBubbleRef.current = true;
    setBubblePos({ x: origX, y: origY });
    setIsDraggingBubble(true);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
    };
  };

  const handleBubblePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const screen = screenRef.current;
    const bubble = bubbleRef.current;
    if (!state || !screen || !bubble) return;

    const maxX = Math.max(8, screen.clientWidth - bubble.offsetWidth - 8);
    const maxY = Math.max(30, screen.clientHeight - bubble.offsetHeight - 60);
    const nextX = Math.max(8, Math.min(maxX, state.origX + (e.clientX - state.startX)));
    const nextY = Math.max(28, Math.min(maxY, state.origY + (e.clientY - state.startY)));
    setBubblePos({ x: nextX, y: nextY });
  };

  const handleBubblePointerUp = () => {
    dragStateRef.current = null;
    setIsDraggingBubble(false);
  };

  const totalSpeed = downloadSpeed + uploadSpeed;
  const totalFmt = formatSpeed(totalSpeed, unitMode);
  const dlFmt = formatSpeed(downloadSpeed, unitMode);
  const ulFmt = formatSpeed(uploadSpeed, unitMode);
  const isOffline = connectionType === 'none';
  const isCaptive = connectionType === 'captive';
  const isWifiConnected = connectionType === 'wifi' || isCaptive;
  const quotaPct = computeQuotaPercent(dailyMobileBytes, monthlyQuotaGb);
  const signalPct = getWifiSignalPercent(wifiDetails.rssiDbm);

  const rangeSamples = buildRangeSamples(history, chartRange);
  const seriesStats = computeSeriesStats(rangeSamples);

  const connectionLabel =
    connectionType === 'wifi'
      ? 'Wi-Fi'
      : connectionType === 'mobile'
        ? 'بيانات الهاتف'
        : connectionType === 'captive'
          ? 'Wi-Fi (بدون إنترنت)'
          : 'غير متصل';

  const stabilityClass =
    seriesStats.stability === 'stable'
      ? 'text-[#059669] dark:text-[#34D399]'
      : seriesStats.stability === 'moderate'
        ? 'text-[#0284C7] dark:text-[#38BDF8]'
        : 'text-amber-600 dark:text-amber-400';

  const sortedApps = [...appUsage].sort((a, b) => {
    const valA =
      appFilter === 'wifi'
        ? a.wifiBytes
        : appFilter === 'mobile'
          ? a.mobileBytes
          : a.wifiBytes + a.mobileBytes;
    const valB =
      appFilter === 'wifi'
        ? b.wifiBytes
        : appFilter === 'mobile'
          ? b.mobileBytes
          : b.wifiBytes + b.mobileBytes;
    return valB - valA;
  });

  const maxAppValue = Math.max(
    1,
    ...sortedApps.map((a) =>
      appFilter === 'wifi'
        ? a.wifiBytes
        : appFilter === 'mobile'
          ? a.mobileBytes
          : a.wifiBytes + a.mobileBytes
    )
  );

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Device Frame */}
      <div
        className="w-full max-w-[376px] rounded-[34px] p-2.5 bg-[#1B222C] dark:bg-[#171E28] border border-slate-300/60 dark:border-slate-700/70 shadow-xl shadow-slate-900/10 dark:shadow-black/50"
        data-testid="phone-preview-frame"
      >
        <div
          ref={screenRef}
          className="relative rounded-[26px] bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#0F172A] dark:text-[#F1F5F9] overflow-hidden border border-slate-200/70 dark:border-slate-800/80 flex flex-col"
        >
          {/* Android Status Bar */}
          <div
            className="flex items-center justify-between px-5 pt-2.5 pb-1 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
            dir="ltr"
          >
            <div className="flex items-center gap-1.5">
              <span>09:45</span>
              {foregroundServiceOn && (
                <span
                  className="text-[9.5px] font-semibold text-[#0284C7] dark:text-[#38BDF8]"
                  data-testid="status-bar-speed"
                >
                  {totalFmt.formatted}
                </span>
              )}
            </div>
            <span className="w-11 h-3 rounded-full bg-slate-900/90 dark:bg-black/90" aria-hidden="true" />
            <div className="flex items-center gap-1.5">
              {ecoModeEnabled && (
                <Leaf
                  className="w-3 h-3 text-[#059669] dark:text-[#34D399]"
                  aria-label="وضع توفير البطارية نشط"
                />
              )}
              {connectionType === 'wifi' && <Wifi className="w-3.5 h-3.5" />}
              {connectionType === 'captive' && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
              {connectionType === 'mobile' && <Signal className="w-3.5 h-3.5" />}
              {connectionType === 'none' && <WifiOff className="w-3.5 h-3.5" />}
              <span>84%</span>
            </div>
          </div>

          {/* Optional Persistent Notification Banner */}
          {foregroundServiceOn && (
            <div
              className="mx-3 mt-1 px-2.5 py-1 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-between text-[10px]"
              data-testid="persistent-notification-banner"
            >
              <span className="flex items-center gap-1 font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                <Bell className="w-3 h-3" />
                إشعار السرعة نشط
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
                ↓ {dlFmt.formatted} · ↑ {ulFmt.formatted}
              </span>
            </div>
          )}

          {/* Flutter Material 3 AppBar */}
          <div className="flex items-center justify-between px-4 py-1.5">
            <h2 className="text-[14px] font-bold tracking-tight">مراقب سرعة الإنترنت</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleUnitMode}
                aria-label={unitMode === 'bytes' ? 'تحويل الوحدة إلى Mbps' : 'تحويل الوحدة إلى MB/s'}
                data-testid="unit-mode-toggle"
                className="min-h-[30px] px-2 rounded-lg text-[10.5px] font-mono font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {unitMode === 'bytes' ? 'MB/s' : 'Mbps'}
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'تبديل إلى الوضع النهاري' : 'تبديل إلى الوضع الليلي'}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Draggable Floating Speed Overlay Bubble */}
          {overlayEnabled && (
            <div
              ref={bubbleRef}
              onPointerDown={handleBubblePointerDown}
              onPointerMove={handleBubblePointerMove}
              onPointerUp={handleBubblePointerUp}
              onPointerCancel={handleBubblePointerUp}
              data-testid="floating-overlay-bubble"
              role="group"
              aria-label="فقاعة السرعة العائمة القابلة للسحب"
              title="اسحب لتحريك الفقاعة العائمة"
              dir="ltr"
              className={`absolute z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-900/92 dark:bg-[#1E293B]/95 text-slate-50 border border-sky-400/45 shadow-lg shadow-black/35 text-[9px] font-mono tabular-nums select-none touch-none ${
                isDraggingBubble ? 'cursor-grabbing scale-[1.04]' : 'cursor-grab'
              } transition-transform`}
              style={
                hasDraggedBubbleRef.current
                  ? { left: `${bubblePos.x}px`, top: `${bubblePos.y}px` }
                  : activeTab === 'advanced'
                    ? { left: '16px', bottom: '58px' }
                    : { left: '22px', top: isCaptive ? '194px' : '174px' }
              }
            >
              <GripVertical className="w-2.5 h-2.5 text-slate-400 shrink-0" />
              <span className="text-[#38BDF8] font-semibold">↓{dlFmt.value}</span>
              <span className="text-[#34D399] font-semibold">↑{ulFmt.value}</span>
              <span className="text-slate-300 text-[8.5px]">{totalFmt.unit}</span>
            </div>
          )}

          {/* Tab Body */}
          <div className="px-3.5 pb-2.5 min-h-[432px] flex flex-col">
            {activeTab === 'live' && (
              <div className="space-y-2">
                {/* Connection Type + Live Status + Ping trigger */}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={
                        isOffline || isCaptive
                          ? 'text-amber-600 dark:text-amber-400 flex items-center gap-1 font-semibold'
                          : 'text-[#0284C7] dark:text-[#38BDF8] flex items-center gap-1 font-semibold'
                      }
                    >
                      {connectionType === 'wifi' && <Wifi className="w-3.5 h-3.5 shrink-0" />}
                      {connectionType === 'captive' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                      {connectionType === 'mobile' && <Signal className="w-3.5 h-3.5 shrink-0" />}
                      {connectionType === 'none' && <WifiOff className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate" data-testid="preview-connection-label">
                        {connectionLabel}
                      </span>
                    </span>
                    <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
                    <span
                      className="text-slate-500 dark:text-slate-400 text-[10.5px] shrink-0"
                      data-testid="preview-monitor-status"
                    >
                      {isMonitoring ? 'نشطة' : 'متوقفة'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onRunPing}
                    data-testid="run-ping-button"
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#242E3D] bg-white dark:bg-[#131922] text-[10px] font-mono font-medium text-slate-700 dark:text-slate-200 hover:border-[#0284C7] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Activity className="w-3 h-3 text-[#0284C7] dark:text-[#38BDF8]" />
                    <span dir="ltr">
                      {pingResult
                        ? pingResult.packetLossPct === 100
                          ? 'Timeout'
                          : `${pingResult.latencyMs} ms`
                        : 'Ping'}
                    </span>
                  </button>
                </div>

                {/* Captive Portal Warning Banner */}
                {isCaptive && (
                  <div
                    className="rounded-xl px-2.5 py-1.5 bg-amber-500/12 border border-amber-500/30 flex items-center gap-1.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                    data-testid="captive-portal-banner"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>متصل بالراوتر لكن لا يوجد إنترنت فعلي (Captive Portal)</span>
                  </div>
                )}

                {/* Hero Total Speed Surface */}
                <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] px-4 py-2.5 text-center">
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mb-0.5">
                    السرعة الإجمالية الفعلية
                  </p>
                  <div
                    className="flex items-baseline justify-center gap-1.5 font-mono tabular-nums"
                    dir="ltr"
                    data-testid="preview-total-speed"
                  >
                    <span className="text-[32px] leading-none font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                      {totalFmt.value}
                    </span>
                    <span
                      className={
                        isOffline || isCaptive
                          ? 'text-xs font-semibold text-amber-600 dark:text-amber-400'
                          : 'text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]'
                      }
                    >
                      {totalFmt.unit}
                    </span>
                  </div>
                  {pingResult && (
                    <p
                      className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400 mt-1"
                      dir="ltr"
                      data-testid="ping-detail-line"
                    >
                      Ping {pingResult.latencyMs}ms · Jitter {pingResult.jitterMs}ms · Loss {pingResult.packetLossPct}%
                    </p>
                  )}
                </div>

                {/* Download & Upload Split Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="w-5 h-5 rounded-md bg-sky-500/12 text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                        <ArrowDown className="w-3 h-3" />
                      </span>
                      <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">التحميل</span>
                    </div>
                    <div
                      className="flex items-baseline gap-1 font-mono tabular-nums mb-1"
                      dir="ltr"
                      data-testid="preview-download-speed"
                    >
                      <span className="text-base font-semibold">{dlFmt.value}</span>
                      <span className="text-[9.5px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">{dlFmt.unit}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800/90 flex justify-between text-[9px] text-slate-500 dark:text-slate-400">
                      <span>الذروة</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                        {formatSpeed(peakDownload, unitMode).formatted}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="w-5 h-5 rounded-md bg-emerald-500/12 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                        <ArrowUp className="w-3 h-3" />
                      </span>
                      <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">الرفع</span>
                    </div>
                    <div
                      className="flex items-baseline gap-1 font-mono tabular-nums mb-1"
                      dir="ltr"
                      data-testid="preview-upload-speed"
                    >
                      <span className="text-base font-semibold">{ulFmt.value}</span>
                      <span className="text-[9.5px] font-semibold text-[#059669] dark:text-[#34D399]">{ulFmt.unit}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800/90 flex justify-between text-[9px] text-slate-500 dark:text-slate-400">
                      <span>الذروة</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                        {formatSpeed(peakUpload, unitMode).formatted}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Multi-range Line Chart Card */}
                <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B0F14] border border-slate-200/80 dark:border-slate-800"
                      dir="ltr"
                    >
                      {CHART_RANGES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onChangeChartRange(r)}
                          data-testid={`chart-range-${r}`}
                          className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-semibold cursor-pointer transition-colors ${
                            chartRange === r
                              ? 'bg-white dark:bg-[#1E2736] text-[#0284C7] dark:text-[#38BDF8] shadow-sm'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 text-[9.5px] text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" />
                        تحميل
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                        رفع
                      </span>
                    </div>
                  </div>

                  <LiveSpeedChartSvg
                    samples={rangeSamples}
                    isDark={isDark}
                    unitMode={unitMode}
                    range={chartRange}
                  />

                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[9.5px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      المتوسط:{' '}
                      <bdi className="font-mono tabular-nums text-slate-700 dark:text-slate-200" dir="ltr">
                        {formatSpeed(seriesStats.avgTotalPerSec, unitMode).formatted}
                      </bdi>
                    </span>
                    <span
                      className={`font-semibold ${stabilityClass}`}
                      data-testid="chart-stability-label"
                    >
                      {seriesStats.stabilityLabel}
                    </span>
                  </div>
                </div>

                {/* Primary Controls */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onToggleMonitoring}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#082F49] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isMonitoring ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>إيقاف المراقبة</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>تشغيل المراقبة</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onResetSession}
                    aria-label="تصفير العدادات والرسم البياني"
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>تصفير</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'apps' && (
              <div className="space-y-2.5 flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    أكثر التطبيقات استهلاكاً (24 ساعة)
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    NetworkStats
                  </span>
                </div>

                {/* Filter tabs */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D]">
                  {[
                    { id: 'all' as AppFilter, label: 'الكل' },
                    { id: 'wifi' as AppFilter, label: 'Wi-Fi' },
                    { id: 'mobile' as AppFilter, label: 'بيانات' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAppFilter(f.id)}
                      className={`py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                        appFilter === f.id
                          ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {sortedApps.map((app) => {
                    const value =
                      appFilter === 'wifi'
                        ? app.wifiBytes
                        : appFilter === 'mobile'
                          ? app.mobileBytes
                          : app.wifiBytes + app.mobileBytes;
                    const pct = Math.max(4, Math.round((value / maxAppValue) * 100));
                    return (
                      <div
                        key={app.packageName}
                        className="rounded-xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {app.appName}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-200" dir="ltr">
                            {formatTotalBytes(value)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              appFilter === 'mobile'
                                ? 'bg-[#059669] dark:bg-[#34D399]'
                                : 'bg-[#0284C7] dark:bg-[#38BDF8]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                          <span dir="ltr">Wi-Fi: {formatTotalBytes(app.wifiBytes)}</span>
                          <span dir="ltr">Mobile: {formatTotalBytes(app.mobileBytes)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-2.5 flex-1">
                {/* Daily Wi-Fi vs Mobile Quota Card */}
                <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>الاستهلاك اليومي وحد الباقة</span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {quotaPct}%
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Wi-Fi</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0284C7] dark:text-[#38BDF8]" dir="ltr">
                      {formatTotalBytes(dailyWifiBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">بيانات الهاتف</span>
                    <span className="font-mono tabular-nums font-semibold text-[#059669] dark:text-[#34D399]" dir="ltr">
                      {formatTotalBytes(dailyMobileBytes)} / {monthlyQuotaGb} GB
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        quotaPct >= 90 ? 'bg-rose-500' : 'bg-[#059669] dark:bg-[#34D399]'
                      }`}
                      style={{ width: `${Math.max(3, quotaPct)}%` }}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span>حد الباقة:</span>
                    <input
                      type="range"
                      min={1}
                      max={50}
                      value={monthlyQuotaGb}
                      onChange={(e) => onChangeQuotaGb(Number(e.target.value))}
                      className="flex-1 accent-[#0284C7] dark:accent-[#38BDF8] cursor-pointer"
                      aria-label="تعديل حد باقة بيانات الهاتف بالجيجابايت"
                    />
                    <span className="font-mono tabular-nums" dir="ltr">{monthlyQuotaGb} GB</span>
                  </label>
                </div>

                {/* Miniature Home Screen Widget Preview */}
                <div className="rounded-2xl bg-[#131922] dark:bg-[#0F151D] border border-slate-300/30 dark:border-[#242E3D] p-2.5 text-slate-100 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>معاينة ويدجت الشاشة الرئيسية</span>
                    <span className="font-mono">{connectionLabel}</span>
                  </div>
                  <div className="flex items-baseline justify-between" dir="ltr">
                    <span className="font-mono text-base font-bold tabular-nums">{totalFmt.formatted}</span>
                    <div className="flex gap-2.5 text-[10px] font-mono tabular-nums">
                      <span className="text-[#38BDF8]">↓ {dlFmt.formatted}</span>
                      <span className="text-[#34D399]">↑ {ulFmt.formatted}</span>
                    </div>
                  </div>
                </div>

                {/* Export CSV Button */}
                <button
                  type="button"
                  onClick={onExportCsv}
                  data-testid="export-csv-button"
                  className="w-full min-h-[36px] rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-[#38BDF8] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير السجل بصيغة CSV</span>
                </button>

                {/* Outage & Events Log */}
                <div className="space-y-1.5 pt-0.5">
                  <h3 className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    سجل أحداث الاتصال ({events.length})
                  </h3>
                  <div className="space-y-1 max-h-[138px] overflow-auto code-scroll">
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]"
                      >
                        <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 min-w-0 truncate">
                          {ev.kind === 'disconnect' ? (
                            <WifiOff className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : ev.kind === 'low_speed' ||
                            ev.kind === 'quota_warning' ||
                            ev.kind === 'captive' ? (
                            <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                          ) : ev.kind === 'session_limit' ? (
                            <Bell className="w-3 h-3 text-rose-500 shrink-0" />
                          ) : (
                            <Wifi className="w-3 h-3 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                          )}
                          <span className="truncate">{ev.message}</span>
                        </span>
                        <span className="font-mono text-[9px] text-slate-400 shrink-0" dir="ltr">
                          {ev.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'advanced' && (
              <div className="space-y-2 flex-1">
                {/* Wi-Fi Detailed Diagnostics */}
                <div
                  className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2.5 space-y-1.5"
                  data-testid="wifi-details-card"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                      تفاصيل Wi-Fi
                    </span>
                    <span
                      className={`text-[9.5px] font-semibold flex items-center gap-1 ${
                        isWifiConnected && wifiDetails.validated
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : isCaptive
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {isWifiConnected && wifiDetails.validated ? (
                        <>
                          <ShieldCheck className="w-3 h-3" />
                          إنترنت فعلي
                        </>
                      ) : isCaptive ? (
                        <>
                          <AlertTriangle className="w-3 h-3" />
                          بدون إنترنت
                        </>
                      ) : (
                        'غير متصل بـ Wi-Fi'
                      )}
                    </span>
                  </div>

                  {isWifiConnected ? (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center pt-0.5" dir="ltr">
                        <div className="rounded-lg bg-slate-100/90 dark:bg-[#0B0F14] py-1 px-1">
                          <div className="text-[8.5px] text-slate-500 dark:text-slate-400">RSSI</div>
                          <div className="font-mono text-[10.5px] font-semibold tabular-nums">
                            {wifiDetails.rssiDbm} dBm
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-100/90 dark:bg-[#0B0F14] py-1 px-1">
                          <div className="text-[8.5px] text-slate-500 dark:text-slate-400">Band</div>
                          <div className="font-mono text-[10.5px] font-semibold">{wifiDetails.band}</div>
                        </div>
                        <div className="rounded-lg bg-slate-100/90 dark:bg-[#0B0F14] py-1 px-1">
                          <div className="text-[8.5px] text-slate-500 dark:text-slate-400">Link</div>
                          <div className="font-mono text-[10.5px] font-semibold tabular-nums">
                            {wifiDetails.linkSpeedMbps} Mbps
                          </div>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[9.5px] text-slate-500 dark:text-slate-400">
                          <span dir="ltr">{wifiDetails.ssid}</span>
                          <span className="font-mono tabular-nums">{signalPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              signalPct >= 60
                                ? 'bg-[#059669] dark:bg-[#34D399]'
                                : signalPct >= 35
                                  ? 'bg-[#0284C7] dark:bg-[#38BDF8]'
                                  : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.max(5, signalPct)}%` }}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      حوّل نوع الاتصال إلى Wi-Fi بالأسفل لعرض شدة الإشارة والتردد وسرعة الربط.
                    </p>
                  )}
                </div>

                {/* Quick Settings Tile Interactive Preview */}
                <button
                  type="button"
                  onClick={onToggleMonitoring}
                  data-testid="qs-tile-preview"
                  className={`w-full rounded-2xl px-3 py-2 border flex items-center justify-between text-right transition-colors cursor-pointer ${
                    isMonitoring
                      ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#082F49] border-transparent'
                      : 'bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#242E3D]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <ToggleRight className="w-4 h-4 shrink-0" />
                    <span className="flex flex-col leading-tight">
                      <span className="text-[11px] font-bold">بلاطة الإعدادات السريعة</span>
                      <span
                        className={`text-[9.5px] ${
                          isMonitoring ? 'text-sky-100 dark:text-sky-900' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isMonitoring ? 'اضغط لإيقاف المراقبة مؤقتاً' : 'اضغط لتشغيل المراقبة'}
                      </span>
                    </span>
                  </span>
                  <span className="font-mono text-[10.5px] font-bold tabular-nums" dir="ltr">
                    {isMonitoring ? totalFmt.formatted : 'OFF'}
                  </span>
                </button>

                {/* System Feature Toggles */}
                <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {[
                    {
                      id: 'toggle-overlay-button',
                      label: 'الفقاعة العائمة (Overlay)',
                      icon: Layers,
                      enabled: overlayEnabled,
                      onToggle: onToggleOverlay,
                    },
                    {
                      id: 'toggle-notification-button',
                      label: 'إشعار السرعة الدائم',
                      icon: Bell,
                      enabled: foregroundServiceOn,
                      onToggle: onToggleForegroundService,
                    },
                    {
                      id: 'toggle-eco-button',
                      label: 'توفير البطارية (Eco Mode)',
                      icon: Leaf,
                      enabled: ecoModeEnabled,
                      onToggle: onToggleEcoMode,
                    },
                    {
                      id: 'toggle-autostart-button',
                      label: 'التشغيل عند الإقلاع',
                      icon: Power,
                      enabled: autoStartEnabled,
                      onToggle: onToggleAutoStart,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onToggle}
                        data-testid={item.id}
                        aria-pressed={item.enabled}
                        className="w-full px-2.5 py-2 flex items-center justify-between text-[10.5px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                          <Icon className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        <span
                          className={`w-7 h-4 rounded-full p-0.5 transition-colors flex shrink-0 ${
                            item.enabled
                              ? 'bg-[#0284C7] dark:bg-[#38BDF8] justify-start'
                              : 'bg-slate-300 dark:bg-slate-700 justify-end'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Smart Alerts Card */}
                <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] p-2.5 space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeSmartAlerts({ ...smartAlerts, enabled: !smartAlerts.enabled })
                    }
                    data-testid="toggle-smart-alerts"
                    aria-pressed={smartAlerts.enabled}
                    className="w-full flex items-center justify-between text-[11px] font-bold cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      التنبيهات الذكية
                    </span>
                    <span
                      className={`text-[9.5px] font-semibold ${
                        smartAlerts.enabled
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-slate-400'
                      }`}
                    >
                      {smartAlerts.enabled ? 'مفعّلة' : 'معطّلة'}
                    </span>
                  </button>

                  <label className="flex items-center gap-2.5 text-[9.5px] text-slate-500 dark:text-slate-400">
                    <span className="w-[68px] shrink-0">هبوط السرعة</span>
                    <input
                      type="range"
                      min={50}
                      max={1000}
                      step={50}
                      disabled={!smartAlerts.enabled}
                      value={smartAlerts.lowSpeedThresholdKbps}
                      onChange={(e) =>
                        onChangeSmartAlerts({
                          ...smartAlerts,
                          lowSpeedThresholdKbps: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#0284C7] dark:accent-[#38BDF8] cursor-pointer disabled:opacity-40"
                    />
                    <span className="font-mono tabular-nums w-14 text-left shrink-0" dir="ltr">
                      {smartAlerts.lowSpeedThresholdKbps} KB/s
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-[9.5px] text-slate-500 dark:text-slate-400">
                    <span className="w-[68px] shrink-0">حد الجلسة</span>
                    <input
                      type="range"
                      min={50}
                      max={1000}
                      step={50}
                      disabled={!smartAlerts.enabled}
                      value={smartAlerts.sessionLimitMb}
                      onChange={(e) =>
                        onChangeSmartAlerts({
                          ...smartAlerts,
                          sessionLimitMb: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#0284C7] dark:accent-[#38BDF8] cursor-pointer disabled:opacity-40"
                    />
                    <span className="font-mono tabular-nums w-14 text-left shrink-0" dir="ltr">
                      {smartAlerts.sessionLimitMb} MB
                    </span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Material 3 Bottom NavigationBar (4 Tabs) */}
          <nav
            className="grid grid-cols-4 border-t border-slate-200 dark:border-[#242E3D] bg-white/95 dark:bg-[#11161F]"
            aria-label="تبويبات معاينة التطبيق"
          >
            {[
              { id: 'live' as PreviewTab, label: 'المباشر', icon: Activity },
              { id: 'apps' as PreviewTab, label: 'التطبيقات', icon: AppWindow },
              { id: 'history' as PreviewTab, label: 'السجل', icon: History },
              { id: 'advanced' as PreviewTab, label: 'متقدم', icon: SlidersHorizontal },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[50px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                    active
                      ? 'text-[#0284C7] dark:text-[#38BDF8]'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Simulator Controls */}
      <div className="w-full max-w-[376px] space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>محاكاة تفاعلية للواجهة</span>
          <span className="font-mono tabular-nums" dir="ltr">
            Rx: {formatTotalBytes(totalRxBytes)} · Tx: {formatTotalBytes(totalTxBytes)}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D]">
          {CONNECTION_OPTIONS.map((opt) => {
            const active = connectionType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeConnection(opt.id)}
                data-testid={`conn-btn-${opt.id}`}
                className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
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

        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D]">
          {PROFILE_OPTIONS.map((opt) => {
            const active = trafficProfile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeProfile(opt.id)}
                className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
