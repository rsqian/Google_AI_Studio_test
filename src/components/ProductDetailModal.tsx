import { Check, Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { computeRecommendedQty, getSwapAlternatives } from '../agent/partyAgent';
import { formatCurrency, getCatalogItem } from '../data/catalog';
import { CatalogItem, PartyBrief } from '../types';
import { ProductArtwork } from './ProductArtwork';

interface ProductDetailModalProps {
  itemId: string | null;
  brief: PartyBrief;
  inPlan: boolean;
  onClose: () => void;
  onAddToPlan: (item: CatalogItem, qty: number) => void;
  onAddToBag: (itemId: string, qty: number) => void;
  onSelectItem: (itemId: string) => void;
}

export function ProductDetailModal({
  itemId,
  brief,
  inPlan,
  onClose,
  onAddToPlan,
  onAddToBag,
  onSelectItem,
}: ProductDetailModalProps) {
  const item = itemId ? getCatalogItem(itemId) : undefined;
  const recommended = item ? computeRecommendedQty(item, brief.guests) : 1;
  const [qty, setQty] = useState(recommended);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setQty(recommended);
    setAdded(false);
  }, [itemId, recommended]);

  if (!item) return null;

  const alternatives = getSwapAlternatives(item.id, brief, qty).slice(0, 3);
  const totalCost = item.price * qty;
  const totalServings = item.servingsPerUnit * qty;

  const handleAdd = () => {
    onAddToPlan(item, qty);
    onAddToBag(item.id, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div
        className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-surface border border-line rounded-lg shadow-2xl grid grid-cols-1 md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 w-9 h-9 inline-flex items-center justify-center bg-surface/90 hover:bg-mist text-ink rounded-md border border-line/70 transition-colors cursor-pointer"
          aria-label="Close product details"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Visual Left */}
        <div className="md:col-span-5 bg-mist border-b md:border-b-0 md:border-r border-line">
          <ProductArtwork
            item={item}
            preferPhoto={item.featuredPhoto}
            className="w-full aspect-[4/3] md:aspect-auto md:h-full md:min-h-[360px]"
          />
        </div>

        {/* Purchase Module Right */}
        <div className="md:col-span-7 p-6 sm:p-7 flex flex-col gap-5">
          <div>
            <p className="text-xs text-ink-subtle">
              {item.category} · {item.brand} · {item.tier}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-medium text-ink pr-8">
              {item.name}
            </h2>
            <p className="mt-2 text-lg font-medium text-ink tabular-nums">
              {formatCurrency(item.price)}{' '}
              <span className="text-xs font-normal text-ink-muted">
                per {item.unitLabel.toLowerCase()}
              </span>
            </p>
          </div>

          <p className="text-sm leading-relaxed text-ink-muted">{item.description}</p>

          <div className="border-t border-b border-line py-3.5 space-y-2 text-xs text-ink-muted">
            <div className="flex justify-between">
              <span>Dietary</span>
              <span className="text-ink">
                {item.dietary.join(' · ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Availability</span>
              <span className="text-forest font-medium">
                {item.inStock ? `In stock · ${item.leadTime}` : 'Out of stock'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Scaling for {brief.guests} guests</span>
              <span className="text-ink tabular-nums">
                Recommended {recommended} ({totalServings} servings at {qty}×)
              </span>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-ink-muted">
            {item.details.map((d) => (
              <li key={d}>· {d}</li>
            ))}
          </ul>

          {/* Quantity + Add Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center border border-line rounded-md bg-canvas">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-10 h-10 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-sm font-medium tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="w-10 h-10 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              {added ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Added to Plan & Bag</span>
                </>
              ) : (
                <span>
                  {inPlan ? 'Update Plan & Bag' : 'Add to Plan & Bag'} · {formatCurrency(totalCost)}
                </span>
              )}
            </button>
          </div>

          {/* Alternatives */}
          {alternatives.length > 0 && (
            <div className="pt-3 border-t border-line">
              <p className="text-xs font-medium text-ink-muted mb-2.5">
                Compare alternatives
              </p>
              <div className="space-y-1.5">
                {alternatives.map(({ item: alt, note }) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onSelectItem(alt.id)}
                    className="w-full px-3 py-2 text-left rounded-md border border-line hover:border-forest/40 hover:bg-canvas flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-ink truncate">{alt.name}</span>
                    <span className="text-ink-muted tabular-nums shrink-0">
                      {formatCurrency(alt.price)} · {note}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
