import { Check, Download, RotateCcw } from 'lucide-react';
import type { DeviceSpec, DiagnosticAnalysis } from '../types/device';
import { buildMarkdownReport } from '../utils/analyzer';
import { CopyButton } from './CopyButton';

interface ChecklistViewProps {
  device: DeviceSpec;
  analysis: DiagnosticAnalysis;
  checkedIds: Record<string, boolean>;
  onToggleItem: (itemId: string) => void;
  onResetChecklist: () => void;
  onDownloadReport: () => void;
}

const PHASES: Array<'Backup & Firmware' | 'Before Unlock' | 'Flashing & Recovery'> = [
  'Backup & Firmware',
  'Before Unlock',
  'Flashing & Recovery',
];

export function ChecklistView({
  device,
  analysis,
  checkedIds,
  onToggleItem,
  onResetChecklist,
  onDownloadReport,
}: ChecklistViewProps) {
  const total = analysis.checklist.length;
  const completed = analysis.checklist.filter((item) => checkedIds[item.id]).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const markdown = buildMarkdownReport(device, analysis, checkedIds);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {device.label} · Saved locally to this browser
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Pre-Flight Checklist & Report
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Complete every critical item before issuing an unlock or flash command, then export your full diagnostic report for offline reference.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetChecklist}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onDownloadReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Report (.md)</span>
          </button>
        </div>
      </div>

      {/* Progress Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            Readiness progress
          </span>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {completed} / {total} completed ({percent}%)
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-200"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Grouped Checklist Items */}
      <div className="space-y-6">
        {PHASES.map((phase) => {
          const items = analysis.checklist.filter((c) => c.phase === phase);
          if (items.length === 0) return null;
          return (
            <section key={phase} className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {phase}
              </h2>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const checked = Boolean(checkedIds[item.id]);
                  return (
                    <label
                      key={item.id}
                      className="flex items-start gap-3.5 p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleItem(item.id)}
                        className="sr-only"
                      />
                      <span
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-blue-700 border-blue-700 dark:bg-blue-600 dark:border-blue-600 text-white'
                            : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                        aria-hidden="true"
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span
                            className={`text-sm font-medium ${
                              checked
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.critical && !checked && (
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              · Required
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Markdown Report Preview */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Exportable Diagnostic Report
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Markdown summary ready for offline notes, XDA troubleshooting threads, or recovery folders.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <CopyButton text={markdown} label="Copy Markdown" />
          </div>
        </div>
        <pre className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto max-h-96 overflow-y-auto whitespace-pre-wrap">
          {markdown}
        </pre>
      </section>
    </div>
  );
}
