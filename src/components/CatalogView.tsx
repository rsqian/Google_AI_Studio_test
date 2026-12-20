import { Check, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeRecommendedQty } from '../agent/partyAgent';
import {
  CATEGORIES,
  CATEGORY_DESCRIPTIONS,
  formatCurrency,
  SAMPLE_CATALOG,
} from '../data/catalog';
import { CatalogItem, Category, DietaryTag, PartyBrief, PlannedLineItem } from '../types';
import { ProductArtwork } from './ProductArtwork';

interface CatalogViewProps {
  brief: PartyBrief;
  planItems: PlannedLineItem[];
  onAddToPlan: (item: CatalogItem, qty: number) => void;
  onAddToBag: (itemId: string, qty: number) => void;
  onInspectItem: (itemId: string) => void;
}

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'tier';

const DIETARY_FILTERS: DietaryTag[] = [
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Nut-Free',
  'Zero-Proof',
];

export function CatalogView({
  brief,
  planItems,
  onAddToPlan,
  onAddToBag,
  onInspectItem,
}: CatalogViewProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | Category>('All');
  const [dietaryFilter, setDietaryFilter] = useState<DietaryTag[]>([]);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = SAMPLE_CATALOG.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (dietaryFilter.length > 0 && !dietaryFilter.every((d) => item.dietary.includes(d))) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.brand} ${item.category} ${item.description} ${item.tier} ${item.styles.join(' ')} ${item.dietary.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'tier') {
      const rank = { Essential: 1, Curated: 2, Artisan: 3 };
      return [...list].sort((a, b) => rank[b.tier] - rank[a.tier]);
    }
    return [...list].sort((a, b) => Number(Boolean(b.featuredPhoto)) - Number(Boolean(a.featuredPhoto)));
  }, [query, activeCategory, dietaryFilter, sortBy]);

  const toggleDietary = (tag: DietaryTag) => {
    setDietaryFilter((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleQuickAdd = (item: CatalogItem) => {
    const qty = computeRecommendedQty(item, brief.guests);
    onAddToPlan(item, qty);
    onAddToBag(item.id, qty);
    setJustAddedId(item.id);
    setTimeout(() => setJustAddedId((curr) => (curr === item.id ? null : curr)), 1400);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-ink">
            Curated Sample Catalog
          </h1>
          <p className="text-sm sm:text-base text-ink-muted mt-2 max-w-[60ch]">
            {activeCategory === 'All'
              ? 'Built-in catalog of 36 entertaining essentials across tableware, lighting, provisions, drinks, and games.'
              : CATEGORY_DESCRIPTIONS[activeCategory]}
          </p>
        </div>

        <p className="text-xs text-ink-subtle tabular-nums shrink-0">
          Showing {filtered.length} of {SAMPLE_CATALOG.length} items · Scaled for {brief.guests} guests
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          {/* Category Segmented Controls */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-mist rounded-lg">
            <button
              type="button"
              onClick={() => setActiveCategory('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeCategory === 'All'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All
            </button>
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeCategory === category
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search plates, candles, wine..."
                className="w-full sm:w-64 pl-9 pr-8 py-2 text-sm bg-surface border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Sort catalog"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="tier">Tier: Artisan first</option>
            </select>
          </div>
        </div>

        {/* Dietary filter toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-subtle mr-1">Dietary:</span>
          {DIETARY_FILTERS.map((tag) => {
            const active = dietaryFilter.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleDietary(tag)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-forest text-white'
                    : 'bg-surface border border-line text-ink-muted hover:text-ink'
                }`}
              >
                {tag}
              </button>
            );
          })}
          {(dietaryFilter.length > 0 || activeCategory !== 'All' || query) && (
            <button
              type="button"
              onClick={() => {
                setDietaryFilter([]);
                setActiveCategory('All');
                setQuery('');
              }}
              className="ml-2 text-xs text-ink-muted hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="bg-surface border border-line rounded-lg p-12 text-center">
          <p className="font-display text-xl text-ink">No matching items found</p>
          <p className="text-sm text-ink-muted mt-2">
            Try clearing one of the dietary filters or searching with a broader term.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDietaryFilter([]);
              setActiveCategory('All');
            }}
            className="mt-5 px-4 py-2 text-sm font-medium bg-forest text-white rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
          >
            Show all items
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((item) => {
            const inPlan = planItems.some((line) => line.itemId === item.id);
            const recQty = computeRecommendedQty(item, brief.guests);

            return (
              <article
                key={item.id}
                className="group flex flex-col bg-surface border border-line rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => onInspectItem(item.id)}
                  className="block w-full text-left cursor-pointer border-b border-line/60 overflow-hidden"
                >
                  <ProductArtwork item={item} className="aspect-[4/3] w-full" />
                </button>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-subtle tracking-wide">
                    <span>{item.category}</span>
                    <span>{item.unitLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectItem(item.id)}
                    className="mt-1.5 font-sans text-base font-medium text-ink group-hover:text-forest transition-colors text-left cursor-pointer"
                  >
                    {item.name}
                  </button>

                  <p className="mt-1.5 text-sm text-ink-muted line-clamp-2 flex-1 leading-relaxed">
                    {item.description}
                  </p>

                  <div className="mt-4 pt-3.5 border-t border-line flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-medium text-ink tabular-nums">
                        {formatCurrency(item.price)}
                      </p>
                      <p className="text-[11px] text-ink-subtle tabular-nums">
                        {inPlan ? 'In current plan' : `Rec. qty: ${recQty}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleQuickAdd(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-mist hover:bg-forest hover:text-white text-ink rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {justAddedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add {recQty}</span>
                        </>
                      )}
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
