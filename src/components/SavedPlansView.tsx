import { ArrowUpRight, Bookmark, Copy, Trash2 } from 'lucide-react';
import { calculatePlanTotal } from '../agent/partyAgent';
import { formatCurrency } from '../data/catalog';
import { PartyBrief, SavedPlan } from '../types';

interface SavedPlansViewProps {
  savedPlans: SavedPlan[];
  currentBrief: PartyBrief;
  currentItemCount: number;
  currentTotal: number;
  onSaveCurrent: () => void;
  onLoadPlan: (plan: SavedPlan) => void;
  onDuplicatePlan: (plan: SavedPlan) => void;
  onDeletePlan: (id: string) => void;
}

export function SavedPlansView({
  savedPlans,
  currentBrief,
  currentItemCount,
  currentTotal,
  onSaveCurrent,
  onLoadPlan,
  onDuplicatePlan,
  onDeletePlan,
}: SavedPlansViewProps) {
  return (
    <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-ink">
            Saved Plans
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-2 max-w-[56ch]">
            Plans are stored locally in your browser so you can compare budgets, guest counts, and seasonal menus anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={onSaveCurrent}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Bookmark className="w-4 h-4" />
          <span>Save Current Plan</span>
        </button>
      </div>

      {/* Active snapshot */}
      <div className="bg-mist/70 border border-line rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-ink-subtle">Currently open in Planner</p>
          <p className="font-display text-xl font-medium text-ink mt-0.5">
            {currentBrief.title}
          </p>
          <p className="text-xs text-ink-muted mt-1 tabular-nums">
            {currentBrief.guests} guests · {currentItemCount} items · {formatCurrency(currentTotal)} /{' '}
            {formatCurrency(currentBrief.budget)} target
          </p>
        </div>
        <button
          type="button"
          onClick={onSaveCurrent}
          className="px-3.5 py-2 text-xs font-medium bg-surface border border-line hover:bg-canvas text-ink rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Snapshot to library
        </button>
      </div>

      {savedPlans.length === 0 ? (
        <div className="bg-surface border border-line rounded-lg p-12 text-center">
          <p className="font-display text-xl text-ink">No saved plans yet</p>
          <p className="text-sm text-ink-muted mt-2 max-w-md mx-auto">
            Click &ldquo;Save Current Plan&rdquo; to keep a snapshot of your shopping list, quantities, and budget notes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {savedPlans.map((plan) => {
            const total = calculatePlanTotal(plan.items);
            const underBudget = total <= plan.brief.budget;
            return (
              <article
                key={plan.id}
                className="bg-surface border border-line rounded-lg p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-ink-subtle">
                        {plan.brief.eventType} · Saved {plan.savedAt}
                      </p>
                      <h2 className="mt-1 font-display text-xl font-medium text-ink">
                        {plan.brief.title}
                      </h2>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-medium text-ink tabular-nums">
                        {formatCurrency(total)}
                      </p>
                      <p
                        className={`text-xs font-medium tabular-nums ${
                          underBudget ? 'text-forest' : 'text-red-700'
                        }`}
                      >
                        {underBudget ? 'Within budget' : 'Over budget'}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-ink-muted line-clamp-2 leading-relaxed">
                    &ldquo;{plan.brief.rawPrompt}&rdquo;
                  </p>

                  <p className="mt-3 text-xs text-ink-subtle tabular-nums">
                    {plan.brief.guests} guests · {plan.items.length} items · {plan.brief.style} ·{' '}
                    {plan.brief.venue}
                  </p>
                </div>

                <div className="pt-4 border-t border-line flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadPlan(plan)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-forest hover:bg-forest-hover text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
                  >
                    <span>Load Plan</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onDuplicatePlan(plan)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-ink-muted hover:text-ink hover:bg-mist rounded-md transition-colors cursor-pointer"
                      title="Duplicate plan"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlan(plan.id)}
                      className="inline-flex items-center justify-center w-8 h-8 text-ink-subtle hover:text-red-700 hover:bg-mist rounded-md transition-colors cursor-pointer"
                      aria-label={`Delete ${plan.brief.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
