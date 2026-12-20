import { Check, Copy, Download, Minus, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculatePlanTotal, resolveLineInfo } from '../agent/partyAgent';
import { CATEGORIES, formatCurrency } from '../data/catalog';
import { PartyBrief, PlannedLineItem } from '../types';

interface ChecklistViewProps {
  brief: PartyBrief;
  items: PlannedLineItem[];
  onToggleChecked: (itemId: string) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onResetChecks: () => void;
  onGoToPlanner: () => void;
}

export function ChecklistView({
  brief,
  items,
  onToggleChecked,
  onUpdateQty,
  onRemoveItem,
  onResetChecks,
  onGoToPlanner,
}: ChecklistViewProps) {
  const [copied, setCopied] = useState(false);

  const total = useMemo(() => calculatePlanTotal(items), [items]);
  const remaining = brief.budget - total;
  const isOverBudget = remaining < 0;
  const checkedCount = items.filter((l) => l.checked).length;
  const progress = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0;

  const grouped = useMemo(() => {
    return CATEGORIES.map((category) => ({
      category,
      lines: items
        .map((line) => ({ line, info: resolveLineInfo(line) }))
        .filter((x): x is { line: PlannedLineItem; info: NonNullable<typeof x.info> } =>
          Boolean(x.info && x.info.category === category)
        ),
    })).filter((g) => g.lines.length > 0);
  }, [items]);

  const buildPlainText = () => {
    const lines: string[] = [
      `${brief.title} — Shopping Checklist`,
      `${brief.eventType} · ${brief.guests} guests · Budget ${formatCurrency(brief.budget)}`,
      `Estimated total: ${formatCurrency(total)} (${
        isOverBudget
          ? `${formatCurrency(Math.abs(remaining))} over budget`
          : `${formatCurrency(remaining)} remaining`
      })`,
      '',
    ];
    for (const group of grouped) {
      lines.push(group.category.toUpperCase());
      for (const { line, info } of group.lines) {
        lines.push(
          `[${line.checked ? 'x' : ' '}] ${line.quantity}× ${info.name} (${info.unitLabel}) — ${formatCurrency(
            info.lineTotal
          )}`
        );
      }
      lines.push('');
    }
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted sandbox
    }
  };

  const handleDownloadCsv = () => {
    const rows = [
      ['Checked', 'Category', 'SKU', 'Item', 'Unit', 'Quantity', 'Unit Price', 'Line Total'],
    ];
    for (const l of items) {
      const info = resolveLineInfo(l);
      if (!info) continue;
      rows.push([
        l.checked ? 'Yes' : 'No',
        info.category,
        info.sku,
        `"${info.name.replace(/"/g, '""')}"`,
        `"${info.unitLabel.replace(/"/g, '""')}"`,
        String(l.quantity),
        info.unitPrice.toFixed(2),
        info.lineTotal.toFixed(2),
      ]);
    }
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${brief.title.toLowerCase().replace(/\s+/g, '-')}-checklist.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (items.length === 0) {
    return (
      <div className="max-w-[960px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-medium text-ink">
          Shopping Checklist
        </h1>
        <p className="text-sm text-ink-muted mt-3 max-w-md mx-auto">
          Your checklist populates automatically from your current shopping plan. Build a plan first to start checking items off.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-6 px-5 py-2.5 bg-forest text-white text-sm font-medium rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
        >
          Go to Planner
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[960px] mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-8 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-xs text-ink-subtle mb-1.5">
            {brief.eventType} · {brief.guests} guests · {brief.venue}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-ink">
            {brief.title} Checklist
          </h1>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-surface border border-line hover:bg-mist text-ink rounded-md transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-forest" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy List'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-surface border border-line hover:bg-mist text-ink rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-forest hover:bg-forest-hover text-white rounded-md transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Live Progress & Budget strip */}
      <div className="bg-surface border border-line rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-ink tabular-nums">
            {checkedCount} of {items.length} items packed or purchased ({progress}%)
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-ink-muted tabular-nums">
              Total: <strong className="text-ink">{formatCurrency(total)}</strong>{' '}
              <span className={isOverBudget ? 'text-red-700 font-medium' : 'text-forest font-medium'}>
                ({isOverBudget
                  ? `${formatCurrency(Math.abs(remaining))} over`
                  : `${formatCurrency(remaining)} left`})
              </span>
            </span>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onResetChecks}
                className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink transition-colors no-print cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
        <div className="w-full h-1.5 bg-mist rounded-full overflow-hidden">
          <div
            className="h-full bg-forest transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Grouped editable checklist rows */}
      <div className="space-y-8">
        {grouped.map(({ category, lines }) => {
          const catTotal = lines.reduce((sum, x) => sum + x.info.lineTotal, 0);
          return (
            <section key={category} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-line pb-2">
                <h2 className="font-display text-lg font-medium text-ink">{category}</h2>
                <span className="text-xs text-ink-subtle tabular-nums">
                  {lines.filter((l) => l.line.checked).length}/{lines.length} done · {formatCurrency(catTotal)}
                </span>
              </div>

              <div className="bg-surface border border-line rounded-lg divide-y divide-line overflow-hidden">
                {lines.map(({ line, info }) => (
                  <div
                    key={info.id}
                    className={`flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4 transition-colors hover:bg-canvas ${
                      line.checked ? 'opacity-65' : ''
                    }`}
                  >
                    <label className="flex items-center gap-3.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={line.checked}
                        onChange={() => onToggleChecked(info.id)}
                        className="w-4 h-4 accent-[#1e3f35] rounded cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium text-ink ${
                            line.checked ? 'line-through text-ink-muted' : ''
                          }`}
                        >
                          {info.name}
                        </p>
                        <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                          {info.sku} · {formatCurrency(info.unitPrice)} / {info.unitLabel} · {info.leadTime}
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pl-7 sm:pl-0 shrink-0">
                      <div className="inline-flex items-center border border-line rounded-md bg-canvas no-print">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(info.id, -1)}
                          className="w-7 h-7 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                          aria-label={`Decrease quantity of ${info.name}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-medium tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(info.id, 1)}
                          className="w-7 h-7 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                          aria-label={`Increase quantity of ${info.name}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-sm font-medium text-ink tabular-nums w-16 text-right">
                        {formatCurrency(info.lineTotal)}
                      </span>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(info.id)}
                        className="w-7 h-7 inline-flex items-center justify-center text-ink-subtle hover:text-red-700 hover:bg-mist rounded-md transition-colors no-print cursor-pointer"
                        aria-label={`Remove ${info.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
