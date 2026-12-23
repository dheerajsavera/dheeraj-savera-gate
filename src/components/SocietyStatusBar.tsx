import React from 'react';
import { AlertTriangle, CheckCircle2, Wrench } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../lib/utils';

export const SocietyStatusBar: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { state } = useAppStore();
  const statuses = state.utilityStatuses || [];
  if (!statuses.length) return null;

  const issues = statuses.filter((s) => s.state !== 'normal');

  return (
    <div className={cn('space-y-2', compact ? 'mb-3' : '')}>
      {/* Horizontal scrollable pill bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {statuses.map((u) => (
          <div
            key={u.id}
            title={u.note || `${u.label}: ${u.state}`}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1',
              u.state === 'normal'
                ? 'bg-white text-slate-700 ring-slate-200'
                : u.state === 'maintenance'
                ? 'bg-amber-50 text-amber-800 ring-amber-300'
                : 'bg-rose-50 text-rose-800 ring-rose-300'
            )}
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                u.state === 'normal'
                  ? 'bg-emerald-500'
                  : u.state === 'maintenance'
                  ? 'animate-pulse bg-amber-500'
                  : 'animate-ping bg-rose-600'
              )}
            />
            {u.label}
          </div>
        ))}
      </div>

      {/* Expand ETA / issue note banner only if something needs attention */}
      {issues.length > 0 && (
        <div className="space-y-1.5">
          {issues.map((item) => (
            <div
              key={item.id}
              className={cn(
                'flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold',
                item.state === 'down'
                  ? 'border border-rose-200 bg-rose-50 text-rose-800'
                  : 'border border-amber-200 bg-amber-50 text-amber-900'
              )}
            >
              {item.state === 'down' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <Wrench className="h-4 w-4 shrink-0" />
              )}
              <span>
                <strong>{item.label}:</strong>{' '}
                {item.state === 'down' ? 'Currently Down' : 'Under Maintenance'}
                {item.note ? ` — ${item.note}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {!compact && issues.length === 0 && (
        <p className="flex items-center gap-1 px-1 text-[10px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3" /> All utilities &amp; lifts A–E running normally
        </p>
      )}
    </div>
  );
};
