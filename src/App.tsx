/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  calculatePlanTotal,
  createMessageId,
  generatePartyPlan,
  handleAgentCommand,
  optimizePlanForBudget,
  parseBriefText,
  upgradePlanItems,
} from './agent/partyAgent';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { ChecklistView } from './components/ChecklistView';
import { CymbalMartAssistant } from './components/CymbalMartAssistant';
import { Header } from './components/Header';
import { PlannerWorkspace } from './components/PlannerWorkspace';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SavedPlansView } from './components/SavedPlansView';
import {
  BRIEF_PRESETS,
  DEFAULT_BRIEF,
  formatCurrency,
  getCatalogItem,
} from './data/catalog';
import {
  ActiveTab,
  AgentMessage,
  CartItem,
  CatalogItem,
  CustomItemData,
  OrderReceipt,
  PartyBrief,
  PlannedLineItem,
  PlannerStep,
  SavedPlan,
} from './types';

const STORAGE_KEY_PLANS = 'cymbalmart_saved_plans_v1';
const STORAGE_KEY_CART = 'cymbalmart_cart_v1';
const STORAGE_KEY_CURRENT = 'cymbalmart_current_plan_v1';

function makeInitialState(): {
  brief: PartyBrief;
  items: PlannedLineItem[];
  messages: AgentMessage[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CURRENT);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.brief && Array.isArray(parsed?.items) && Array.isArray(parsed?.messages)) {
        return {
          ...parsed,
          brief: {
            ...DEFAULT_BRIEF,
            ...parsed.brief,
            specialRequests: parsed.brief.specialRequests ?? '',
            constraints: Array.isArray(parsed.brief.constraints) ? parsed.brief.constraints : [],
          },
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const initial = generatePartyPlan(DEFAULT_BRIEF);
  return {
    brief: DEFAULT_BRIEF,
    items: initial.items,
    messages: [
      {
        id: createMessageId(),
        role: 'agent',
        text: `Built a starter plan for your ${DEFAULT_BRIEF.title} (${DEFAULT_BRIEF.guests} guests) totaling ${formatCurrency(
          initial.total
        )} across ${initial.items.length} curated items from the local sample catalog.`,
        highlights: initial.explanation,
        timestamp: 'Just now',
        suggestedActions: [
          { label: 'Optimize under $360', command: 'Optimize under $360' },
          { label: 'Scale to 20 guests', command: 'Increase guests to 20' },
          { label: 'Make zero-proof', command: 'Make drinks zero-proof only' },
        ],
      },
    ],
  };
}

function makeSeedSavedPlans(): SavedPlan[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PLANS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }

  const rooftopBrief = parseBriefText(BRIEF_PRESETS[1].prompt, DEFAULT_BRIEF);
  const rooftopPlan = generatePartyPlan(rooftopBrief);
  const birthdayBrief = parseBriefText(BRIEF_PRESETS[2].prompt, DEFAULT_BRIEF);
  const birthdayPlan = generatePartyPlan(birthdayBrief);

  return [
    {
      id: 'seed-rooftop',
      savedAt: 'Sample',
      brief: rooftopBrief,
      items: rooftopPlan.items,
      messages: [
        {
          id: 'seed-msg-1',
          role: 'agent',
          text: `Prepared zero-proof rooftop cocktail soirée for ${rooftopBrief.guests} guests (${formatCurrency(
            rooftopPlan.total
          )}).`,
          timestamp: 'Sample',
        },
      ],
    },
    {
      id: 'seed-birthday',
      savedAt: 'Sample',
      brief: birthdayBrief,
      items: birthdayPlan.items,
      messages: [
        {
          id: 'seed-msg-2',
          role: 'agent',
          text: `Prepared gluten-free backyard taco birthday night for ${birthdayBrief.guests} guests (${formatCurrency(
            birthdayPlan.total
          )}).`,
          timestamp: 'Sample',
        },
      ],
    },
  ];
}

function timeNow(): string {
  return new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export default function App() {
  const initial = useMemo(() => makeInitialState(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('planner');
  const [activeStep, setActiveStep] = useState<PlannerStep>('define');
  const [brief, setBrief] = useState<PartyBrief>(initial.brief);
  const [planItems, setPlanItems] = useState<PlannedLineItem[]>(initial.items);
  const [messages, setMessages] = useState<AgentMessage[]>(initial.messages);

  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>(() => makeSeedSavedPlans());
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CART);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_CURRENT,
        JSON.stringify({ brief, items: planItems, messages })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [brief, planItems, messages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(savedPlans));
    } catch {
      // ignore
    }
  }, [savedPlans]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CART, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const showNotice = (text: string) => {
    setBannerNotice(text);
    setTimeout(() => {
      setBannerNotice((prev) => (prev === text ? null : prev));
    }, 2600);
  };

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const currentTotal = useMemo(() => calculatePlanTotal(planItems), [planItems]);

  const handleSubmitPrompt = (prompt: string) => {
    const userMsg: AgentMessage = {
      id: createMessageId(),
      role: 'user',
      text: prompt,
      timestamp: timeNow(),
    };

    const result = handleAgentCommand(prompt, brief, planItems);
    setBrief(result.brief);
    setPlanItems(result.items);
    setMessages((prev) => [...prev.slice(-14), userMsg, result.reply]);
  };

  const handleUpdateBrief = (nextBrief: PartyBrief, rebuild: boolean) => {
    setBrief(nextBrief);
    if (rebuild) {
      const rebuilt = generatePartyPlan(nextBrief);
      setPlanItems(rebuilt.items);
      setMessages((prev) => [
        ...prev.slice(-14),
        {
          id: createMessageId(),
          role: 'agent',
          text: `Updated plan parameters (${nextBrief.guests} guests · ${formatCurrency(
            nextBrief.budget
          )} target · ${nextBrief.style}). New total: ${formatCurrency(rebuilt.total)}.`,
          highlights: rebuilt.explanation,
          timestamp: timeNow(),
        },
      ]);
    }
  };

  const handleUpdatePlanQty = (itemId: string, delta: number) => {
    setPlanItems((prev) =>
      prev
        .map((line) =>
          line.itemId === itemId ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const handleSetPlanQty = (itemId: string, qty: number) => {
    const safeQty = Math.max(1, Math.min(999, Math.round(qty)));
    setPlanItems((prev) =>
      prev.map((line) => (line.itemId === itemId ? { ...line, quantity: safeQty } : line))
    );
  };

  const handleUpdateLinePrice = (itemId: string, price: number | undefined) => {
    setPlanItems((prev) =>
      prev.map((line) => {
        if (line.itemId !== itemId) return line;
        if (line.customItem && price !== undefined) {
          return {
            ...line,
            unitPriceOverride: undefined,
            customItem: { ...line.customItem, price },
          };
        }
        return { ...line, unitPriceOverride: price };
      })
    );
    showNotice(price === undefined ? 'Reset unit price to catalog rate' : 'Updated unit price & recalculated totals');
  };

  const handleAddCustomItem = (customItem: CustomItemData, qty: number) => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newLine: PlannedLineItem = {
      itemId: id,
      quantity: Math.max(1, qty),
      rationale: `Custom entry added to ${customItem.category.toLowerCase()}.`,
      checked: false,
      customItem,
    };
    setPlanItems((prev) => [...prev, newLine]);
    showNotice(`Added ${customItem.name} to list`);
  };

  const handleAddCatalogItemToPlan = (itemId: string, qty: number) => {
    const item = getCatalogItem(itemId);
    if (!item) return;
    setPlanItems((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) =>
          l.itemId === item.id ? { ...l, quantity: l.quantity + qty } : l
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          quantity: qty,
          rationale: `Quick-added from catalog (${qty}× ${item.unitLabel.toLowerCase()}).`,
          checked: false,
        },
      ];
    });
    showNotice(`Added ${qty}× ${item.name} to list`);
  };

  const handleSwapPlanItem = (oldItemId: string, newItemId: string, newQty: number) => {
    const oldItem = getCatalogItem(oldItemId);
    const newItem = getCatalogItem(newItemId);
    if (!newItem) return;

    setPlanItems((prev) =>
      prev.map((line) =>
        line.itemId === oldItemId
          ? {
              itemId: newItemId,
              quantity: newQty,
              rationale: `Manually swapped from ${oldItem?.name ?? 'previous item'} (${newItem.tier.toLowerCase()} tier).`,
              checked: line.checked,
            }
          : line
      )
    );

    setMessages((prev) => [
      ...prev.slice(-14),
      {
        id: createMessageId(),
        role: 'agent',
        text: `Swapped ${oldItem?.name ?? 'item'} for ${newItem.name} (${newQty}× ${formatCurrency(
          newItem.price
        )}).`,
        timestamp: timeNow(),
      },
    ]);
  };

  const handleRemovePlanItem = (itemId: string) => {
    setPlanItems((prev) => prev.filter((line) => line.itemId !== itemId));
  };

  const handleOptimizeBudget = () => {
    const opt = optimizePlanForBudget(planItems, brief, brief.budget);
    setPlanItems(opt.items);
    const nextTotal = calculatePlanTotal(opt.items);
    setMessages((prev) => [
      ...prev.slice(-14),
      {
        id: createMessageId(),
        role: 'agent',
        text:
          opt.swapsCount > 0
            ? `Optimized plan: swapped ${opt.swapsCount} items to save ${formatCurrency(
                opt.savedAmount
              )}. New total is ${formatCurrency(nextTotal)}.`
            : `Your plan (${formatCurrency(nextTotal)}) already fits comfortably under your ${formatCurrency(
                brief.budget
              )} budget.`,
        highlights: opt.changes.slice(0, 4),
        timestamp: timeNow(),
      },
    ]);
    showNotice(
      opt.swapsCount > 0
        ? `Saved ${formatCurrency(opt.savedAmount)} across ${opt.swapsCount} swaps`
        : 'Already under target budget'
    );
  };

  const handleUpgradePlan = () => {
    const up = upgradePlanItems(planItems, brief);
    setPlanItems(up.items);
    setMessages((prev) => [
      ...prev.slice(-14),
      {
        id: createMessageId(),
        role: 'agent',
        text:
          up.changes.length > 0
            ? `Upgraded ${up.changes.length} items (+${formatCurrency(up.addedCost)}) for elevated presentation.`
            : 'All core items are already at the top matching tier.',
        highlights: up.changes,
        timestamp: timeNow(),
      },
    ]);
    showNotice(
      up.changes.length > 0
        ? `Upgraded ${up.changes.length} focal items`
        : 'Already at top tier'
    );
  };

  const handleAddToPlanFromCatalog = (item: CatalogItem, qty: number) => {
    setPlanItems((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) =>
          l.itemId === item.id ? { ...l, quantity: qty } : l
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          quantity: qty,
          rationale: `Added from catalog (${qty}× ${item.unitLabel.toLowerCase()}).`,
          checked: false,
        },
      ];
    });
  };

  const handleAddSingleToCart = (itemId: string, qty: number) => {
    const planLine = planItems.find((l) => l.itemId === itemId);
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === itemId);
      if (existing) {
        return prev.map((c) =>
          c.itemId === itemId
            ? {
                ...c,
                quantity: c.quantity + qty,
                customItem: planLine?.customItem ?? c.customItem,
                unitPriceOverride: planLine?.unitPriceOverride ?? c.unitPriceOverride,
              }
            : c
        );
      }
      return [
        ...prev,
        {
          itemId,
          quantity: qty,
          customItem: planLine?.customItem,
          unitPriceOverride: planLine?.unitPriceOverride,
        },
      ];
    });
    const label = planLine?.customItem?.name ?? getCatalogItem(itemId)?.name;
    if (label) showNotice(`Added ${qty}× ${label} to bag`);
  };

  const handleAddAllToCart = () => {
    setCart(
      planItems.map((line) => ({
        itemId: line.itemId,
        quantity: line.quantity,
        customItem: line.customItem,
        unitPriceOverride: line.unitPriceOverride,
      }))
    );
    setCartOpen(true);
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.itemId === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const handleRemoveCartItem = (itemId: string) => {
    setCart((prev) => prev.filter((c) => c.itemId !== itemId));
  };

  const handleToggleChecklist = (itemId: string) => {
    setPlanItems((prev) =>
      prev.map((l) => (l.itemId === itemId ? { ...l, checked: !l.checked } : l))
    );
  };

  const handleResetChecklist = () => {
    setPlanItems((prev) => prev.map((l) => ({ ...l, checked: false })));
  };

  const handleSaveCurrentPlan = () => {
    const newPlan: SavedPlan = {
      id: `plan-${Date.now()}`,
      savedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      brief: { ...brief },
      items: planItems.map((l) => ({ ...l })),
      messages: messages.slice(-6),
    };
    setSavedPlans((prev) => [newPlan, ...prev]);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
    showNotice(`Saved "${brief.title}" to Saved Plans`);
  };

  const handleLoadPlan = (plan: SavedPlan) => {
    setBrief({
      ...DEFAULT_BRIEF,
      ...plan.brief,
      specialRequests: plan.brief.specialRequests ?? '',
      constraints: Array.isArray(plan.brief.constraints) ? plan.brief.constraints : [],
    });
    setPlanItems(plan.items);
    setMessages(plan.messages.length > 0 ? plan.messages : messages);
    setActiveTab('planner');
    setActiveStep('review');
    showNotice(`Loaded "${plan.brief.title}"`);
  };

  const handleFinalizeOrder = (receipt: OrderReceipt) => {
    setCart([]);
    const snapshot: SavedPlan = {
      id: `plan-${Date.now()}`,
      savedAt: receipt.placedAt,
      brief: { ...brief },
      items: planItems.map((l) => ({ ...l, checked: true })),
      messages: [
        ...messages.slice(-5),
        {
          id: createMessageId(),
          role: 'agent',
          text: `Order ${receipt.orderNumber} confirmed locally (${formatCurrency(receipt.total)}).`,
          timestamp: timeNow(),
        },
      ],
    };
    setSavedPlans((prev) => [snapshot, ...prev]);
    showNotice(`Finalized CymbalMart order ${receipt.orderNumber}`);
  };

  const handleDuplicatePlan = (plan: SavedPlan) => {
    const copy: SavedPlan = {
      ...plan,
      id: `plan-${Date.now()}`,
      savedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      brief: { ...plan.brief, title: `${plan.brief.title} (Copy)` },
    };
    setSavedPlans((prev) => [copy, ...prev]);
    showNotice(`Duplicated "${plan.brief.title}"`);
  };

  const handleDeletePlan = (id: string) => {
    setSavedPlans((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        savedCount={savedPlans.length}
      />

      <main className="flex-1">
        {activeTab === 'planner' && (
          <PlannerWorkspace
            activeStep={activeStep}
            onSelectStep={setActiveStep}
            brief={brief}
            items={planItems}
            messages={messages}
            onSubmitPrompt={handleSubmitPrompt}
            onUpdateBrief={handleUpdateBrief}
            onUpdateQty={handleUpdatePlanQty}
            onSetQty={handleSetPlanQty}
            onUpdateLinePrice={handleUpdateLinePrice}
            onAddCustomItem={handleAddCustomItem}
            onAddCatalogItemToPlan={handleAddCatalogItemToPlan}
            onSwapItem={handleSwapPlanItem}
            onRemoveItem={handleRemovePlanItem}
            onOptimizeBudget={handleOptimizeBudget}
            onUpgradePlan={handleUpgradePlan}
            onAddAllToCart={handleAddAllToCart}
            onAddSingleToCart={handleAddSingleToCart}
            onSavePlan={handleSaveCurrentPlan}
            onInspectItem={setInspectedItemId}
            onGoToCatalog={() => setActiveTab('catalog')}
            onFinalizeOrder={handleFinalizeOrder}
            savedToast={savedToast}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogView
            brief={brief}
            planItems={planItems}
            onAddToPlan={handleAddToPlanFromCatalog}
            onAddToBag={handleAddSingleToCart}
            onInspectItem={setInspectedItemId}
          />
        )}

        {activeTab === 'checklist' && (
          <ChecklistView
            brief={brief}
            items={planItems}
            onToggleChecked={handleToggleChecklist}
            onUpdateQty={handleUpdatePlanQty}
            onRemoveItem={handleRemovePlanItem}
            onResetChecks={handleResetChecklist}
            onGoToPlanner={() => setActiveTab('planner')}
          />
        )}

        {activeTab === 'saved' && (
          <SavedPlansView
            savedPlans={savedPlans}
            currentBrief={brief}
            currentItemCount={planItems.length}
            currentTotal={currentTotal}
            onSaveCurrent={handleSaveCurrentPlan}
            onLoadPlan={handleLoadPlan}
            onDuplicatePlan={handleDuplicatePlan}
            onDeletePlan={handleDeletePlan}
          />
        )}
      </main>

      <footer className="border-t border-line bg-surface no-print">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ink-muted">
          <p>
            <span className="font-display text-sm text-ink mr-2">CymbalMart</span>
            Party Planner Shopping Agent powered by a built-in sample catalog. No external API calls required.
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('planner')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Planner
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('checklist')}
              className="hover:text-ink transition-colors cursor-pointer"
            >
              Checklist
            </button>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        itemId={inspectedItemId}
        brief={brief}
        inPlan={Boolean(inspectedItemId && planItems.some((l) => l.itemId === inspectedItemId))}
        onClose={() => setInspectedItemId(null)}
        onAddToPlan={handleAddToPlanFromCatalog}
        onAddToBag={handleAddSingleToCart}
        onSelectItem={setInspectedItemId}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        eventTitle={brief.title}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
      />

      <CymbalMartAssistant
        brief={brief}
        planItems={planItems}
        cart={cart}
        onApplyPlanUpdate={(nextBrief, nextItems, note) => {
          setBrief(nextBrief);
          setPlanItems(nextItems);
          if (note) showNotice('Updated plan via CymbalMart Assistant');
        }}
        onNavigateTab={setActiveTab}
        onNavigateStep={setActiveStep}
        onOpenBag={() => setCartOpen(true)}
        onInspectItem={setInspectedItemId}
      />

      {/* Subtle transient feedback toast */}
      {bannerNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-ink text-white text-xs font-medium rounded-md shadow-lg whitespace-nowrap no-print"
        >
          {bannerNotice}
        </div>
      )}
    </div>
  );
}
