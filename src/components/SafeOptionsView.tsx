import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { DeviceSpec, DiagnosticAnalysis } from '../types/device';
import { CopyButton } from './CopyButton';

interface SafeOptionsViewProps {
  device: DeviceSpec;
  analysis: DiagnosticAnalysis;
}

export function SafeOptionsView({ device, analysis }: SafeOptionsViewProps) {
  const { risks, safeAlternatives } = analysis;

  return (
    <div className="space-y-10">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {device.label} · Impact & Rootless Toolkit
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Safety Risks & Rootless Options
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
          Understand every irreversible or day-to-day consequence before unlocking, or keep full warranty and banking compatibility using elevated rootless alternatives.
        </p>
      </div>

      {/* Risk Impact Assessment */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Hardware & Software Risk Matrix
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {risks.map((risk) => {
            const isCritical = risk.severity === 'critical';
            const isHigh = risk.severity === 'high';
            const tone = isCritical
              ? 'text-red-700 dark:text-red-400'
              : isHigh
                ? 'text-amber-700 dark:text-amber-400'
                : risk.severity === 'medium'
                  ? 'text-slate-700 dark:text-slate-300'
                  : 'text-emerald-700 dark:text-emerald-400';

            const RiskIcon = isCritical ? ShieldAlert : isHigh ? AlertTriangle : ShieldCheck;

            return (
              <div
                key={risk.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{risk.title}</h3>
                  <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${tone}`}>
                    <RiskIcon className="w-3.5 h-3.5" />
                    {risk.severityLabel}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{risk.impact}</p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1">
                  <div className="text-slate-500 dark:text-slate-400">
                    Reversibility: <span className="font-medium text-slate-800 dark:text-slate-200">{risk.reversibleLabel}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Mitigation: <span className="text-slate-800 dark:text-slate-200">{risk.mitigation}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Safe Rootless Toolkit */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Safe Rootless Alternatives (Zero Unlock Required)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Get ad blocking, bloatware removal, per-app firewall control, and hardware diagnostics without wiping data or tripping Knox.
          </p>
        </div>

        <div className="space-y-4">
          {safeAlternatives.map((alt) => (
            <div
              key={alt.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {alt.category} · {alt.requiresComputerOnce ? 'Requires USB ADB once' : 'On-device setup'}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{alt.name}</h3>
                </div>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                  Keeps bootloader locked
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{alt.description}</p>
              <p className="text-sm text-slate-800 dark:text-slate-200">
                <strong className="font-medium">Benefit:</strong> {alt.benefit}
              </p>
              {alt.command && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{alt.commandNote || 'ADB Command'}</span>
                    <CopyButton text={alt.command} />
                  </div>
                  <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                    {alt.command}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
