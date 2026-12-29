import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderDown, Moon, Sun } from 'lucide-react';
import { CodeExplorer } from './components/CodeExplorer';
import { PhonePreview } from './components/PhonePreview';
import { SetupGuide } from './components/SetupGuide';
import { buildFullProjectBundle } from './data/flutterProject';
import {
  buildSpeedCsvReport,
  computeSpeedDelta,
  createSeedHistory,
  evaluateSmartAlert,
  pushHistorySample,
  SEED_APP_USAGE,
  SEED_NETWORK_EVENTS,
  simulateNextByteDelta,
  simulatePingCheck,
  type ChartRange,
  type ConnectionType,
  type NetworkEventEntry,
  type PingMeasurement,
  type SmartAlertConfig,
  type SpeedSample,
  type SpeedUnitMode,
  type TrafficProfile,
  type WifiDetails,
} from './utils/speedMath';

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function nowTimeString(): string {
  return new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [selectedFileId, setSelectedFileId] = useState('main-activity-kt');

  const [connectionType, setConnectionType] = useState<ConnectionType>('wifi');
  const [trafficProfile, setTrafficProfile] = useState<TrafficProfile>('streaming');
  const [unitMode, setUnitMode] = useState<SpeedUnitMode>('bytes');
  const [chartRange, setChartRange] = useState<ChartRange>('30s');
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [foregroundServiceOn, setForegroundServiceOn] = useState(true);

  // Advanced features state (v3)
  const [overlayEnabled, setOverlayEnabled] = useState(true);
  const [ecoModeEnabled, setEcoModeEnabled] = useState(true);
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  const [smartAlerts, setSmartAlerts] = useState<SmartAlertConfig>({
    enabled: true,
    lowSpeedThresholdKbps: 150,
    sessionLimitMb: 250,
  });
  const [rssiDbm, setRssiDbm] = useState<number>(-54);

  const initialSeed = useRef(createSeedHistory('wifi', 'streaming'));
  const [history, setHistory] = useState<SpeedSample[]>(initialSeed.current.history);
  const [downloadSpeed, setDownloadSpeed] = useState<number>(
    initialSeed.current.history[initialSeed.current.history.length - 1]?.rxPerSec ?? 0
  );
  const [uploadSpeed, setUploadSpeed] = useState<number>(
    initialSeed.current.history[initialSeed.current.history.length - 1]?.txPerSec ?? 0
  );
  const [peakDownload, setPeakDownload] = useState<number>(() =>
    initialSeed.current.history.reduce((m, s) => Math.max(m, s.rxPerSec), 0)
  );
  const [peakUpload, setPeakUpload] = useState<number>(() =>
    initialSeed.current.history.reduce((m, s) => Math.max(m, s.txPerSec), 0)
  );
  const [totalRxBytes, setTotalRxBytes] = useState<number>(initialSeed.current.totalRx);
  const [totalTxBytes, setTotalTxBytes] = useState<number>(initialSeed.current.totalTx);

  // Extended feature state
  const [dailyWifiBytes, setDailyWifiBytes] = useState<number>(3_295_000_000);
  const [dailyMobileBytes, setDailyMobileBytes] = useState<number>(1_071_000_000);
  const [monthlyQuotaGb, setMonthlyQuotaGb] = useState<number>(10);
  const [pingResult, setPingResult] = useState<PingMeasurement | null>(null);
  const [events, setEvents] = useState<NetworkEventEntry[]>(SEED_NETWORK_EVENTS);

  const tickRef = useRef(initialSeed.current.tick);
  const osRxRef = useRef(initialSeed.current.totalRx);
  const osTxRef = useRef(initialSeed.current.totalTx);
  const sessionTotalRef = useRef(initialSeed.current.totalRx + initialSeed.current.totalTx);
  const pingCountRef = useRef(0);
  const lastAlertRef = useRef<{ kind: string; tick: number } | null>(null);
  const connectionRef = useRef(connectionType);
  const profileRef = useRef(trafficProfile);
  const smartAlertsRef = useRef(smartAlerts);

  connectionRef.current = connectionType;
  profileRef.current = trafficProfile;
  smartAlertsRef.current = smartAlerts;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // 1-second TrafficStats polling loop mirrored in the interactive simulator
  useEffect(() => {
    if (!isMonitoring) return;

    const timer = window.setInterval(() => {
      const nextTick = tickRef.current + 1;
      tickRef.current = nextTick;

      const prevRx = osRxRef.current;
      const prevTx = osTxRef.current;
      const { rxDelta, txDelta } = simulateNextByteDelta(
        connectionRef.current,
        profileRef.current,
        nextTick
      );
      const currRx = prevRx + rxDelta;
      const currTx = prevTx + txDelta;
      osRxRef.current = currRx;
      osTxRef.current = currTx;

      const delta = computeSpeedDelta(prevRx, prevTx, currRx, currTx, 1000);
      if (!delta.valid) return;

      const stepBytes = delta.rxDelta + delta.txDelta;
      sessionTotalRef.current += stepBytes;

      setDownloadSpeed(delta.rxPerSec);
      setUploadSpeed(delta.txPerSec);
      setPeakDownload((prev) => Math.max(prev, delta.rxPerSec));
      setPeakUpload((prev) => Math.max(prev, delta.txPerSec));
      setTotalRxBytes((prev) => prev + delta.rxDelta);
      setTotalTxBytes((prev) => prev + delta.txDelta);

      if (connectionRef.current === 'wifi') {
        setDailyWifiBytes((prev) => prev + stepBytes);
        setRssiDbm(-54 + Math.round(Math.sin(nextTick * 0.4) * 5));
      } else if (connectionRef.current === 'captive') {
        setRssiDbm(-66 + Math.round(Math.cos(nextTick * 0.35) * 4));
      } else if (connectionRef.current === 'mobile') {
        setDailyMobileBytes((prev) => prev + stepBytes);
      }

      // Evaluate smart alerts with a 15-second cooldown per alert kind
      const alert = evaluateSmartAlert(
        smartAlertsRef.current,
        delta.totalPerSec,
        sessionTotalRef.current,
        connectionRef.current
      );
      if (alert) {
        const last = lastAlertRef.current;
        if (!last || last.kind !== alert.kind || nextTick - last.tick >= 15) {
          lastAlertRef.current = { kind: alert.kind, tick: nextTick };
          setEvents((prev) => [
            {
              id: `ev-${Date.now()}-${nextTick}`,
              timestamp: nowTimeString(),
              kind: alert.kind,
              message: alert.message,
            },
            ...prev.slice(0, 19),
          ]);
        }
      } else if (lastAlertRef.current) {
        lastAlertRef.current = null;
      }

      setHistory((prev) =>
        pushHistorySample(prev, {
          t: nextTick,
          rxPerSec: delta.rxPerSec,
          txPerSec: delta.txPerSec,
          totalPerSec: delta.totalPerSec,
        })
      );
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isMonitoring]);

  const wifiDetails: WifiDetails = {
    ssid: connectionType === 'captive' ? 'Cafe_Guest_WiFi' : 'FiberHome_5G',
    rssiDbm,
    band: connectionType === 'captive' ? '2.4 GHz' : '5 GHz',
    linkSpeedMbps: connectionType === 'captive' ? 72 : 866,
    validated: connectionType === 'wifi',
  };

  const handleToggleTheme = useCallback(() => setIsDark((prev) => !prev), []);
  const handleToggleMonitoring = useCallback(() => setIsMonitoring((prev) => !prev), []);
  const handleToggleUnitMode = useCallback(
    () => setUnitMode((prev) => (prev === 'bytes' ? 'bits' : 'bytes')),
    []
  );
  const handleToggleForegroundService = useCallback(
    () => setForegroundServiceOn((prev) => !prev),
    []
  );
  const handleToggleOverlay = useCallback(() => setOverlayEnabled((prev) => !prev), []);
  const handleToggleEcoMode = useCallback(() => setEcoModeEnabled((prev) => !prev), []);
  const handleToggleAutoStart = useCallback(() => setAutoStartEnabled((prev) => !prev), []);

  const handleChangeConnection = useCallback((nextType: ConnectionType) => {
    const prevType = connectionRef.current;
    setConnectionType(nextType);

    if (nextType === 'none' && prevType !== 'none') {
      setDownloadSpeed(0);
      setUploadSpeed(0);
      const nextTick = tickRef.current + 1;
      tickRef.current = nextTick;
      setHistory((prev) =>
        pushHistorySample(prev, { t: nextTick, rxPerSec: 0, txPerSec: 0, totalPerSec: 0 })
      );
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          timestamp: nowTimeString(),
          kind: 'disconnect',
          message: 'انقطع الاتصال بالإنترنت',
        },
        ...prev.slice(0, 19),
      ]);
    } else if (nextType === 'captive' && prevType !== 'captive') {
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          timestamp: nowTimeString(),
          kind: 'captive',
          message: 'متصل بـ Wi-Fi لكن بدون إنترنت فعلي (Captive Portal)',
        },
        ...prev.slice(0, 19),
      ]);
    } else if (
      (nextType === 'wifi' || nextType === 'mobile') &&
      (prevType === 'none' || prevType === 'captive')
    ) {
      const label = nextType === 'wifi' ? 'Wi-Fi' : 'بيانات الهاتف';
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          timestamp: nowTimeString(),
          kind: 'reconnect',
          message: `تم استعادة الاتصال عبر ${label}`,
        },
        ...prev.slice(0, 19),
      ]);
    }
  }, []);

  const handleRunPing = useCallback(() => {
    pingCountRef.current += 1;
    setPingResult(simulatePingCheck(connectionRef.current, pingCountRef.current));
  }, []);

  const handleExportCsv = useCallback(() => {
    const csv = buildSpeedCsvReport(history, events, unitMode);
    downloadFile(csv, 'internet-speed-report.csv', 'text/csv;charset=utf-8');
  }, [history, events, unitMode]);

  const handleResetSession = useCallback(() => {
    setHistory([]);
    setDownloadSpeed(0);
    setUploadSpeed(0);
    setPeakDownload(0);
    setPeakUpload(0);
    setTotalRxBytes(0);
    setTotalTxBytes(0);
    setPingResult(null);
    sessionTotalRef.current = 0;
    lastAlertRef.current = null;
    tickRef.current = 0;
  }, []);

  const handleJumpToSection = (fileId: string) => {
    setSelectedFileId(fileId);
    const el = document.getElementById('code-explorer');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#0F172A] dark:text-[#F1F5F9] transition-colors">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#F5F7FA]/90 dark:bg-[#0B0F14]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#242E3D]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            مراقب سرعة الإنترنت
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400"
            aria-label="التنقل السريع بين ملفات المشروع"
          >
            <button
              type="button"
              onClick={() => handleJumpToSection('main-activity-kt')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Kotlin
            </button>
            <button
              type="button"
              onClick={() => handleJumpToSection('floating-overlay-kt')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              الفقاعة العائمة
            </button>
            <button
              type="button"
              onClick={() => handleJumpToSection('wifi-info-helper-kt')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Wi-Fi
            </button>
            <button
              type="button"
              onClick={() => handleJumpToSection('advanced-features-dart')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Flutter
            </button>
            <a
              href="#setup-guide"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              التشغيل
            </a>
          </nav>

          <button
            type="button"
            onClick={() =>
              downloadFile(
                buildFullProjectBundle(),
                'flutter-speed-monitor-project-v3.md',
                'text/markdown;charset=utf-8'
              )
            }
            className="min-h-[40px] px-4 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#082F49] text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderDown className="w-4 h-4" />
            <span>تحميل المشروع</span>
          </button>
        </div>
      </header>

      <main id="top" className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-[#242E3D]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
              Flutter 3 · Android Kotlin · الإصدار الاحترافي (15 ميزة)
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight [text-wrap:balance]">
              مراقب سرعة الإنترنت الفعلية لحظياً
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              يتضمن <bdi className="font-mono" dir="ltr">TrafficStats</bdi>، الفقاعة العائمة، تفاصيل{' '}
              <bdi className="font-mono" dir="ltr">Wi-Fi</bdi> واكتشاف{' '}
              <bdi className="font-mono" dir="ltr">Captive Portal</bdi>، بلاطة الإعدادات السريعة،
              التشغيل التلقائي عند الإقلاع، توفير البطارية، رسم بياني{' '}
              <bdi className="font-mono" dir="ltr">30s / 5m / 1h</bdi>، والتنبيهات الذكية.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="self-start md:self-auto min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#242E3D] bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_396px] gap-8 xl:gap-10 pt-6 items-start">
          <div className="order-2 lg:order-1 min-w-0 space-y-10">
            <CodeExplorer
              selectedFileId={selectedFileId}
              onSelectFile={setSelectedFileId}
            />
            <SetupGuide />
          </div>

          <aside className="order-1 lg:order-2 lg:sticky lg:top-20 w-full" aria-label="معاينة تفاعلية لتطبيق Flutter">
            <PhonePreview
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              isMonitoring={isMonitoring}
              onToggleMonitoring={handleToggleMonitoring}
              onResetSession={handleResetSession}
              unitMode={unitMode}
              onToggleUnitMode={handleToggleUnitMode}
              foregroundServiceOn={foregroundServiceOn}
              onToggleForegroundService={handleToggleForegroundService}
              connectionType={connectionType}
              onChangeConnection={handleChangeConnection}
              trafficProfile={trafficProfile}
              onChangeProfile={setTrafficProfile}
              chartRange={chartRange}
              onChangeChartRange={setChartRange}
              overlayEnabled={overlayEnabled}
              onToggleOverlay={handleToggleOverlay}
              ecoModeEnabled={ecoModeEnabled}
              onToggleEcoMode={handleToggleEcoMode}
              autoStartEnabled={autoStartEnabled}
              onToggleAutoStart={handleToggleAutoStart}
              wifiDetails={wifiDetails}
              smartAlerts={smartAlerts}
              onChangeSmartAlerts={setSmartAlerts}
              history={history}
              downloadSpeed={downloadSpeed}
              uploadSpeed={uploadSpeed}
              peakDownload={peakDownload}
              peakUpload={peakUpload}
              totalRxBytes={totalRxBytes}
              totalTxBytes={totalTxBytes}
              dailyWifiBytes={dailyWifiBytes}
              dailyMobileBytes={dailyMobileBytes}
              monthlyQuotaGb={monthlyQuotaGb}
              onChangeQuotaGb={setMonthlyQuotaGb}
              pingResult={pingResult}
              onRunPing={handleRunPing}
              appUsage={SEED_APP_USAGE}
              events={events}
              onExportCsv={handleExportCsv}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}
