import { AlertTriangle, CheckCircle2, Info, Lock } from 'lucide-react';
import type { DeviceSpec, DiagnosticAnalysis } from '../types/device';
import { CopyButton } from './CopyButton';

interface BootloaderViewProps {
  device: DeviceSpec;
  analysis: DiagnosticAnalysis;
}

export function BootloaderView({ device, analysis }: BootloaderViewProps) {
  const { bootloader, partitionCommands } = analysis;

  const badgeTone =
    bootloader.verdict === 'official'
      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
      : bootloader.verdict === 'locked'
        ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 text-red-900 dark:text-red-200'
        : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200';

  const Icon =
    bootloader.verdict === 'official'
      ? CheckCircle2
      : bootloader.verdict === 'locked'
        ? Lock
        : AlertTriangle;

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {device.label} · Bootloader Eligibility
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Bootloader Unlock Analysis
        </h1>
      </div>

      {/* Verdict Summary Box */}
      <div className={`p-5 rounded-lg border space-y-3 ${badgeTone}`}>
        <div className="flex items-center gap-2 font-semibold text-base">
          <Icon className="w-5 h-5 shrink-0" />
          <span>{bootloader.verdictLabel}</span>
        </div>
        <p className="text-sm leading-relaxed">{bootloader.summary}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-current/15 text-xs">
          <div>
            <div className="opacity-75 mb-0.5">Unlock Method</div>
            <div className="font-semibold">{bootloader.unlockMethod}</div>
          </div>
          <div>
            <div className="opacity-75 mb-0.5">Waiting Period</div>
            <div className="font-semibold">{bootloader.waitingPeriod}</div>
          </div>
          <div>
            <div className="opacity-75 mb-0.5">Factory Data Wipe</div>
            <div className="font-semibold">{bootloader.wipesData ? 'Yes — full erasure on unlock' : 'No'}</div>
          </div>
        </div>
      </div>

      {/* Requirements & Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Exact Requirements
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            {bootloader.requirements.map((req) => (
              <li key={req} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{req}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Hardware Warnings & Gotchas
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            {bootloader.hardwareRisks.map((risk) => (
              <li key={risk} className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{risk}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Step-by-step Workflow */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Step-by-Step Procedure
        </h2>
        <div className="space-y-4">
          {bootloader.steps.map((step, idx) => (
            <div
              key={step.title}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
            >
              <div className="flex items-baseline gap-3">
                <span className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed sm:pl-7">
                {step.detail}
              </p>
              {step.command && (
                <div className="sm:pl-7 space-y-1.5">
                  <div className="flex justify-end">
                    <CopyButton text={step.command} label="Copy command" />
                  </div>
                  <pre className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-900 dark:text-slate-100 overflow-x-auto">
                    {step.command}
                  </pre>
                </div>
              )}
              {step.warning && (
                <div className="sm:pl-7">
                  <div className="flex items-start gap-2 p-3 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{step.warning}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Recovery & Verification Commands */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-1" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recovery Note & Read-Only Inspection Commands
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {bootloader.recoveryNote}
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
          {partitionCommands.map((cmd) => (
            <div key={cmd.label} className="py-4 first:pt-2 last:pb-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{cmd.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{cmd.description}</div>
                </div>
                <CopyButton text={cmd.command} label="Copy" />
              </div>
              <pre className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                {cmd.command}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
