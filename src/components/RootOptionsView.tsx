import { useState } from 'react';
import { AlertTriangle, CheckCircle2, MinusCircle, ShieldCheck } from 'lucide-react';
import type { DeviceSpec, DiagnosticAnalysis } from '../types/device';
import { CopyButton } from './CopyButton';

interface RootOptionsViewProps {
  device: DeviceSpec;
  analysis: DiagnosticAnalysis;
}

type RootFilter = 'all' | 'root' | 'rootless';

export function RootOptionsView({ device, analysis }: RootOptionsViewProps) {
  const [filter, setFilter] = useState<RootFilter>('all');

  const options = analysis.rootOptions.filter((opt) => {
    if (filter === 'root') return opt.requiresUnlock;
    if (filter === 'rootless') return !opt.requiresUnlock;
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {device.label} · Target Partition: <span className="font-mono">{analysis.bootloader.targetPartition}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Rooting & Elevated Access Options
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Comparison tailored to your kernel ({device.kernelVersion}), launch API ({device.launchSdkLevel ?? 'check firmware'}), and bootloader status.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          {[
            { id: 'all' as const, label: 'All Options' },
            { id: 'root' as const, label: 'Requires Unlock' },
            { id: 'rootless' as const, label: 'Zero-Wipe Safe' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Comparison Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Device Eligibility</th>
                <th className="py-3 px-4 font-medium">Needs Unlock</th>
                <th className="py-3 px-4 font-medium">Data Wipe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {options.map((opt) => (
                <tr key={opt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{opt.name}</td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">{opt.category}</td>
                  <td className="py-3 px-4 font-medium whitespace-nowrap">
                    <span
                      className={
                        opt.status === 'recommended'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : opt.status === 'unavailable'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {opt.statusLabel}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{opt.requiresUnlock ? 'Yes' : 'No'}</td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{opt.wipesData ? 'On first unlock' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Option Cards */}
      <div className="space-y-5">
        {options.map((opt) => {
          const StatusIcon =
            opt.status === 'recommended'
              ? opt.requiresUnlock
                ? CheckCircle2
                : ShieldCheck
              : opt.status === 'unavailable'
                ? MinusCircle
                : AlertTriangle;

          const statusTone =
            opt.status === 'recommended'
              ? 'text-emerald-700 dark:text-emerald-400'
              : opt.status === 'unavailable'
                ? 'text-red-700 dark:text-red-400'
                : 'text-amber-700 dark:text-amber-400';

          return (
            <article
              key={opt.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">{opt.category}</div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{opt.name}</h2>
                </div>
                <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${statusTone}`}>
                  <StatusIcon className="w-4 h-4 shrink-0" />
                  <span>{opt.statusLabel}</span>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{opt.summary}</p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong className="text-slate-800 dark:text-slate-200 font-medium">Why for this phone: </strong>
                  {opt.eligibilityReason}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm pt-1">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Advantages</h3>
                  <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    {opt.pros.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">+</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Trade-offs</h3>
                  <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    {opt.cons.map((c) => (
                      <li key={c} className="flex items-start gap-2">
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">−</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {opt.commands.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {opt.commands.map((cmd) => (
                    <div key={cmd.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{cmd.label}</span>
                        <CopyButton text={cmd.command} />
                      </div>
                      <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                        {cmd.command}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
