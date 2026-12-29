import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderDown, Moon, Sun } from 'lucide-react';
import { CodeExplorer } from './components/CodeExplorer';
import { PhonePreview } from './components/PhonePreview';
import { SetupGuide } from './components/SetupGuide';
import { buildFullProjectBundle } from './data/flutterProject';
import {
  computeSpeedDelta,
  createSeedHistory,
  pushHistorySample,
  simulateNextByteDelta,
  type ConnectionType,
  type SpeedSample,
  type TrafficProfile,
} from './utils/speedMath';

function downloadBundle() {
  const blob = new Blob([buildFullProjectBundle()], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'flutter-speed-monitor-project.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [selectedFileId, setSelectedFileId] = useState('main-activity-kt');

  const [connectionType, setConnectionType] = useState<ConnectionType>('wifi');
  const [trafficProfile, setTrafficProfile] = useState<TrafficProfile>('streaming');
  const [isMonitoring, setIsMonitoring] = useState(true);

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

  // Refs simulating cumulative OS TrafficStats counters (getTotalRxBytes / getTotalTxBytes)
  const tickRef = useRef(initialSeed.current.tick);
  const osRxRef = useRef(initialSeed.current.totalRx);
  const osTxRef = useRef(initialSeed.current.totalTx);
  const connectionRef = useRef(connectionType);
  const profileRef = useRef(trafficProfile);

  connectionRef.current = connectionType;
  profileRef.current = trafficProfile;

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

      setDownloadSpeed(delta.rxPerSec);
      setUploadSpeed(delta.txPerSec);
      setPeakDownload((prev) => Math.max(prev, delta.rxPerSec));
      setPeakUpload((prev) => Math.max(prev, delta.txPerSec));
      setTotalRxBytes((prev) => prev + delta.rxDelta);
      setTotalTxBytes((prev) => prev + delta.txDelta);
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

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  const handleToggleMonitoring = useCallback(() => {
    setIsMonitoring((prev) => !prev);
  }, []);

  const handleChangeConnection = useCallback((type: ConnectionType) => {
    setConnectionType(type);
    if (type === 'none') {
      setDownloadSpeed(0);
      setUploadSpeed(0);
      const nextTick = tickRef.current + 1;
      tickRef.current = nextTick;
      setHistory((prev) =>
        pushHistorySample(prev, {
          t: nextTick,
          rxPerSec: 0,
          txPerSec: 0,
          totalPerSec: 0,
        })
      );
    }
  }, []);

  const handleResetSession = useCallback(() => {
    setHistory([]);
    setDownloadSpeed(0);
    setUploadSpeed(0);
    setPeakDownload(0);
    setPeakUpload(0);
    setTotalRxBytes(0);
    setTotalTxBytes(0);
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
          {/* Zone 1: Single-line Brand Title */}
          <a
            href="#top"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            مراقب سرعة الإنترنت
          </a>

          {/* Zone 2: Clean single-line navigation links */}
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
              onClick={() => handleJumpToSection('pubspec-yaml')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              pubspec
            </button>
            <button
              type="button"
              onClick={() => handleJumpToSection('android-manifest-xml')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              الأذونات
            </button>
            <button
              type="button"
              onClick={() => handleJumpToSection('main-dart')}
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

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={downloadBundle}
            className="min-h-[40px] px-4 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#082F49] text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderDown className="w-4 h-4" />
            <span>تحميل المشروع</span>
          </button>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main id="top" className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
        {/* Intro Heading Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-[#242E3D]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
              Flutter 3 · Android Kotlin · Material 3
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight [text-wrap:balance]">
              مراقب سرعة الإنترنت الفعلية لحظياً
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              يقرأ فرق البايتات الفعلي كل ثانية من نظام Android عبر{' '}
              <bdi className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                TrafficStats
              </bdi>{' '}
              و{' '}
              <bdi className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                MethodChannel
              </bdi>{' '}
              مع معاينة تفاعلية مباشرة وكود مرتب جاهز للتشغيل.
            </p>
          </div>

          {/* Workspace Toolbar: Theme Toggle (below header to keep header minimal) */}
          <button
            type="button"
            onClick={handleToggleTheme}
            className="self-start md:self-auto min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#242E3D] bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
          </button>
        </div>

        {/* Dual-Column Workbench: Ordered Code Explorer + Sticky Phone Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_396px] gap-8 xl:gap-10 pt-6 items-start">
          {/* Primary Column (Right in RTL): Ordered Deliverables */}
          <div className="order-2 lg:order-1 min-w-0 space-y-10">
            <CodeExplorer
              selectedFileId={selectedFileId}
              onSelectFile={setSelectedFileId}
            />
            <SetupGuide />
          </div>

          {/* Secondary Column (Left in RTL): Interactive Material 3 Phone Preview */}
          <aside className="order-1 lg:order-2 lg:sticky lg:top-20 w-full" aria-label="معاينة تفاعلية لتطبيق Flutter">
            <PhonePreview
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              isMonitoring={isMonitoring}
              onToggleMonitoring={handleToggleMonitoring}
              onResetSession={handleResetSession}
              connectionType={connectionType}
              onChangeConnection={handleChangeConnection}
              trafficProfile={trafficProfile}
              onChangeProfile={setTrafficProfile}
              history={history}
              downloadSpeed={downloadSpeed}
              uploadSpeed={uploadSpeed}
              peakDownload={peakDownload}
              peakUpload={peakUpload}
              totalRxBytes={totalRxBytes}
              totalTxBytes={totalTxBytes}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}
