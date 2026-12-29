import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import {
  PROJECT_FILES,
  PROJECT_SECTIONS,
  type ProjectFile,
} from '../data/flutterProject';
import { tokenizeLine, type TokenKind } from '../utils/syntaxHighlight';

interface CodeExplorerProps {
  selectedFileId: string;
  onSelectFile: (id: string) => void;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-800 dark:text-slate-200',
  keyword: 'text-sky-700 dark:text-sky-400 font-medium',
  type: 'text-teal-700 dark:text-emerald-300',
  string: 'text-emerald-700 dark:text-amber-200',
  comment: 'text-slate-400 dark:text-slate-500 italic',
  number: 'text-amber-700 dark:text-orange-300',
  annotation: 'text-indigo-700 dark:text-sky-300',
  tag: 'text-sky-700 dark:text-sky-400 font-medium',
  attr: 'text-teal-700 dark:text-emerald-300',
};

function triggerDownload(content: string, filename: string, mime: string) {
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

export function CodeExplorer({ selectedFileId, onSelectFile }: CodeExplorerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedFile: ProjectFile = useMemo(
    () => PROJECT_FILES.find((f) => f.id === selectedFileId) ?? PROJECT_FILES[0],
    [selectedFileId]
  );

  const tokenizedLines = useMemo(() => {
    return selectedFile.code
      .trimEnd()
      .split('\n')
      .map((line) => tokenizeLine(line, selectedFile.language));
  }, [selectedFile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.code.trimEnd());
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = selectedFile.code.trimEnd();
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopiedId(selectedFile.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === selectedFile.id ? null : prev)), 2000);
  };

  const handleDownloadFile = () => {
    triggerDownload(
      selectedFile.code.trimEnd() + '\n',
      selectedFile.filename,
      'text/plain;charset=utf-8'
    );
  };

  const isCopied = copiedId === selectedFile.id;

  return (
    <section
      id="code-explorer"
      className="space-y-5"
      aria-label="ملفات مشروع Flutter و Android Kotlin بالترتيب المطلوب"
    >
      {/* Ordered Deliverable Sections */}
      <div className="space-y-4">
        {PROJECT_SECTIONS.map((section) => {
          const files = PROJECT_FILES.filter((f) => f.sectionOrder === section.order);
          return (
            <div key={section.order} className="space-y-2">
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {section.order}. {section.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {section.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {files.map((file) => {
                  const active = file.id === selectedFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#082F49] border-[#0284C7] dark:border-[#38BDF8] font-semibold'
                          : 'bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#242E3D] hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span dir="ltr">{file.filename}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Code Viewer Surface */}
      <div className="rounded-2xl bg-white dark:bg-[#131922] border border-slate-200 dark:border-[#242E3D] overflow-hidden">
        {/* Viewer Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#242E3D]">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{selectedFile.sectionLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{tokenizedLines.length} سطر</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono uppercase">{selectedFile.language}</span>
            </div>
            <p
              className="text-xs sm:text-[13px] font-mono font-medium text-slate-900 dark:text-slate-100 break-all sm:break-normal sm:truncate text-right"
              dir="ltr"
              data-testid="active-file-path"
            >
              {selectedFile.path}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#082F49] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{isCopied ? 'تم النسخ' : 'نسخ الكود'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadFile}
              className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل الملف</span>
            </button>
          </div>
        </div>

        {/* File Summary & Notes */}
        <div className="px-4 py-3 bg-slate-50/70 dark:bg-[#0F151D] border-b border-slate-200 dark:border-[#242E3D] space-y-2.5">
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {selectedFile.summary}
          </p>
          <ul className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
            {selectedFile.highlights.map((note, idx) => (
              <li key={idx} className="leading-relaxed">
                • <span className="inline">{note}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Syntax Highlighted Code Block (LTR) */}
        <div
          className="overflow-auto max-h-[580px] code-scroll bg-[#FAFBFD] dark:bg-[#090D12]"
          dir="ltr"
        >
          <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.65]">
            <tbody>
              {tokenizedLines.map((tokens, lineIdx) => (
                <tr
                  key={lineIdx}
                  className="hover:bg-slate-200/40 dark:hover:bg-slate-800/35 transition-colors"
                >
                  <td className="select-none text-right pr-3 pl-3 py-0 w-11 text-slate-400 dark:text-slate-600 align-top tabular-nums">
                    {lineIdx + 1}
                  </td>
                  <td className="pr-5 py-0 whitespace-pre">
                    {tokens.length === 0 ? (
                      ' '
                    ) : (
                      tokens.map((tok, tokIdx) => (
                        <span key={tokIdx} className={TOKEN_CLASSES[tok.kind]}>
                          {tok.text}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
