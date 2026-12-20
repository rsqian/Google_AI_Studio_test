import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Mic,
  MicOff,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useVoiceControl } from '../hooks/useVoiceControl';
import {
  calculateCategoryBreakdown,
  calculatePlanTotal,
  computeRecommendedQty,
  getSwapAlternatives,
  resolveLineInfo,
} from '../agent/partyAgent';
import {
  BRIEF_PRESETS,
  CATEGORIES,
  EVENT_TYPES,
  formatCurrency,
  getCatalogItem,
  HERO_IMAGE,
  SAMPLE_CATALOG,
} from '../data/catalog';
import {
  AgentMessage,
  Category,
  ConstraintFlag,
  CustomItemData,
  DietaryTag,
  EventType,
  OrderReceipt,
  PartyBrief,
  PartyStyle,
  PlannedLineItem,
  PlannerStep,
  VenueType,
} from '../types';
import { ProductArtwork } from './ProductArtwork';

interface PlannerWorkspaceProps {
  activeStep: PlannerStep;
  onSelectStep: (step: PlannerStep) => void;
  brief: PartyBrief;
  items: PlannedLineItem[];
  messages: AgentMessage[];
  onSubmitPrompt: (prompt: string) => void;
  onUpdateBrief: (next: PartyBrief, rebuild: boolean) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onSetQty: (itemId: string, qty: number) => void;
  onUpdateLinePrice: (itemId: string, price: number | undefined) => void;
  onAddCustomItem: (item: CustomItemData, qty: number) => void;
  onAddCatalogItemToPlan: (itemId: string, qty: number) => void;
  onSwapItem: (oldItemId: string, newItemId: string, newQty: number) => void;
  onRemoveItem: (itemId: string) => void;
  onOptimizeBudget: () => void;
  onUpgradePlan: () => void;
  onAddAllToCart: () => void;
  onAddSingleToCart: (itemId: string, qty: number) => void;
  onSavePlan: () => void;
  onInspectItem: (itemId: string) => void;
  onGoToCatalog: () => void;
  onFinalizeOrder: (receipt: OrderReceipt) => void;
  savedToast: boolean;
}

const STYLES: PartyStyle[] = ['Botanical', 'Modern Minimal', 'Candlelit', 'Festive Retro'];
const VENUES: VenueType[] = ['Indoor', 'Backyard / Patio', 'Rooftop'];
const DIETARY_OPTIONS: DietaryTag[] = [
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Nut-Free',
  'Zero-Proof',
];

const CONSTRAINT_OPTIONS: { id: ConstraintFlag; label: string; hint: string }[] = [
  { id: 'eco-compostable', label: 'Eco / compostable', hint: 'Palm plates, birch cutlery, kraft runner' },
  { id: 'shatterproof', label: 'Shatterproof & outdoor safe', hint: 'Avoid fragile glassware and vases' },
  { id: 'minimal-prep', label: 'Minimal prep & cleanup', hint: 'Ready-to-plate boxes and fast cleanup' },
  { id: 'budget-strict', label: 'Strict budget cap', hint: 'Auto-trim optional extras to stay under cap' },
];

const BUDGET_PRESETS = [250, 400, 550, 800];
const GUEST_PRESETS = [8, 12, 20, 32];

const FREE_DELIVERY_THRESHOLD = 150;
const DELIVERY_FEE = 14;
const TAX_RATE = 0.0825;

export function PlannerWorkspace({
  activeStep,
  onSelectStep,
  brief,
  items,
  messages,
  onSubmitPrompt,
  onUpdateBrief,
  onUpdateQty,
  onSetQty,
  onUpdateLinePrice,
  onAddCustomItem,
  onAddCatalogItemToPlan,
  onSwapItem,
  onRemoveItem,
  onOptimizeBudget,
  onUpgradePlan,
  onAddAllToCart,
  onAddSingleToCart,
  onSavePlan,
  onInspectItem,
  onGoToCatalog,
  onFinalizeOrder,
  savedToast,
}: PlannerWorkspaceProps) {
  const [heroInput, setHeroInput] = useState(brief.rawPrompt);
  const [chatInput, setChatInput] = useState('');
  const [openSwapId, setOpenSwapId] = useState<string | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [addPanel, setAddPanel] = useState<'none' | 'custom' | 'catalog'>('none');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<Category>('Food & Provisions');
  const [customPrice, setCustomPrice] = useState('25');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('item');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  // Checkout state (Step 3)
  const [hostName, setHostName] = useState('');
  const [hostEmail, setHostEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState(brief.specialRequests);
  const [confirmedReceipt, setConfirmedReceipt] = useState<OrderReceipt | null>(null);
  const [pendingVoiceSpeak, setPendingVoiceSpeak] = useState(false);

  const heroVoiceRef = useRef<(transcript: string) => void>(() => {});
  const agentVoiceRef = useRef<(transcript: string) => void>(() => {});

  const heroVoice = useVoiceControl({
    onFinalTranscript: (transcript) => heroVoiceRef.current(transcript),
  });

  const agentVoice = useVoiceControl({
    onFinalTranscript: (transcript) => agentVoiceRef.current(transcript),
  });

  const total = useMemo(() => calculatePlanTotal(items), [items]);
  const breakdown = useMemo(() => calculateCategoryBreakdown(items), [items]);
  const perGuest = brief.guests > 0 ? total / brief.guests : 0;
  const remaining = brief.budget - total;
  const budgetRatio = brief.budget > 0 ? Math.min(100, Math.round((total / brief.budget) * 100)) : 0;
  const isOverBudget = remaining < 0;
  const totalPacks = items.reduce((sum, line) => sum + line.quantity, 0);

  // Order totals for Step 3
  const qualifiesFreeDelivery = total >= FREE_DELIVERY_THRESHOLD || total === 0;
  const deliveryFee = qualifiesFreeDelivery ? 0 : DELIVERY_FEE;
  const tax = Math.round(total * TAX_RATE * 100) / 100;
  const orderGrandTotal = total + deliveryFee + tax;

  const scrollToJourney = () => {
    document.getElementById('journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  const submitHeroIntent = (text: string, fromVoice: boolean) => {
    const clean = text.trim();
    if (!clean) return;
    setHeroInput(clean);
    onSubmitPrompt(clean);
    onSelectStep('review');
    setTimeout(scrollToJourney, 60);
    if (fromVoice && heroVoice.synthesisSupported) {
      heroVoice.speak(`Updated your shopping list for ${clean}. Opening Review List.`, 'hero-confirm');
    }
  };

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitHeroIntent(heroInput, false);
  };

  const handlePresetClick = (prompt: string) => {
    setHeroInput(prompt);
    onSubmitPrompt(prompt);
    onSelectStep('review');
    setTimeout(scrollToJourney, 60);
  };

  const handleGenerateFromForm = (e: FormEvent) => {
    e.preventDefault();
    onUpdateBrief({ ...brief, rawPrompt: heroInput.trim() || brief.rawPrompt }, true);
    setDeliveryNotes(brief.specialRequests);
    onSelectStep('review');
    setTimeout(scrollToJourney, 60);
  };

  const submitAgentIntent = (text: string, fromVoice: boolean) => {
    const clean = text.trim();
    if (!clean) return;
    onSubmitPrompt(clean);
    setChatInput('');
    if (fromVoice && agentVoice.synthesisSupported) {
      setPendingVoiceSpeak(true);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitAgentIntent(chatInput, false);
  };

  useEffect(() => {
    heroVoiceRef.current = (transcript) => submitHeroIntent(transcript, true);
    agentVoiceRef.current = (transcript) => submitAgentIntent(transcript, true);
  });

  useEffect(() => {
    if (!pendingVoiceSpeak) return;
    const latestAgent = [...messages].reverse().find((m) => m.role === 'agent');
    if (latestAgent) {
      agentVoice.speak(latestAgent.text, latestAgent.id);
      setPendingVoiceSpeak(false);
    }
  }, [messages, pendingVoiceSpeak]);

  const handleAddSingle = (itemId: string, qty: number) => {
    onAddSingleToCart(itemId, qty);
    setAddedFeedback(itemId);
    setTimeout(() => setAddedFeedback((prev) => (prev === itemId ? null : prev)), 1500);
  };

  const toggleDietary = (tag: DietaryTag, rebuildNow: boolean) => {
    const exists = brief.dietary.includes(tag);
    const nextDietary = exists
      ? brief.dietary.filter((t) => t !== tag)
      : [...brief.dietary, tag];
    onUpdateBrief(
      {
        ...brief,
        dietary: nextDietary,
        includeAlcohol: !nextDietary.includes('Zero-Proof'),
      },
      rebuildNow
    );
  };

  const toggleConstraint = (flag: ConstraintFlag, rebuildNow: boolean) => {
    const current = brief.constraints ?? [];
    const exists = current.includes(flag);
    const next = exists ? current.filter((c) => c !== flag) : [...current, flag];
    onUpdateBrief({ ...brief, constraints: next }, rebuildNow);
  };

  const handleCustomItemSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    const parsedPrice = Math.max(0, Number(customPrice) || 0);
    const parsedQty = Math.max(1, Math.round(Number(customQty) || 1));
    if (!trimmed) return;
    onAddCustomItem(
      {
        name: trimmed,
        category: customCategory,
        price: Math.round(parsedPrice * 100) / 100,
        unitLabel: customUnit.trim() || 'item',
      },
      parsedQty
    );
    setCustomName('');
    setCustomPrice('25');
    setCustomQty('1');
    setCustomUnit('item');
    setAddPanel('none');
  };

  const quickCatalogHits = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return SAMPLE_CATALOG.filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.brand} ${item.category} ${item.dietary.join(' ')}`
        .toLowerCase()
        .includes(q);
    }).slice(0, 6);
  }, [catalogSearch]);

  const handleCheckoutSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!hostName.trim() || !deliveryAddress.trim() || items.length === 0) return;

    const orderItems = items
      .map((line) => {
        const info = resolveLineInfo(line);
        return info
          ? {
              id: info.id,
              name: info.name,
              unitLabel: info.unitLabel,
              price: info.unitPrice,
              quantity: line.quantity,
              lineTotal: info.lineTotal,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const receipt: OrderReceipt = {
      orderNumber: `CM-${Math.floor(1000 + Math.random() * 9000)}`,
      placedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      eventTitle: brief.title,
      customerName: hostName.trim(),
      customerEmail: hostEmail.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryNotes: deliveryNotes.trim(),
      items: orderItems,
      subtotal: total,
      deliveryFee,
      tax,
      total: Math.round(orderGrandTotal * 100) / 100,
    };

    setConfirmedReceipt(receipt);
    onFinalizeOrder(receipt);
  };

  const groupedItems = useMemo(() => {
    return CATEGORIES.map((category) => ({
      category,
      lines: items
        .map((line) => ({ line, info: resolveLineInfo(line) }))
        .filter((x): x is { line: PlannedLineItem; info: NonNullable<typeof x.info> } =>
          Boolean(x.info && x.info.category === category)
        ),
    })).filter((group) => group.lines.length > 0);
  }, [items]);

  const journeySteps: { id: PlannerStep; num: string; title: string; subtitle: string }[] = [
    {
      id: 'define',
      num: '01',
      title: 'Define Event',
      subtitle: 'Type, theme, budget, guests & requests',
    },
    {
      id: 'review',
      num: '02',
      title: 'Review List',
      subtitle: `${items.length} items · ${formatCurrency(total)} of ${formatCurrency(brief.budget)}`,
    },
    {
      id: 'checkout',
      num: '03',
      title: 'Refine & Checkout',
      subtitle: 'Adjust constraints & finalize order',
    },
  ];

  return (
    <div className="space-y-10 pb-20">
      {/* Compact Editorial 2-Column Hero */}
      <section className="border-b border-line bg-surface">
        <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 px-5 sm:px-8 lg:pl-8 lg:pr-12 py-10 lg:py-14 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-forest mb-3">
              CymbalMart Shopping Agent · Built-in sample catalog
            </p>
            <h1 className="font-display text-[clamp(2.1rem,3.4vw,3.15rem)] leading-[1.08] tracking-[-0.02em] font-medium text-ink max-w-[16ch]">
              Turn event intent into a budget-ready cart.
            </h1>
            <p className="mt-3.5 text-base leading-relaxed text-ink-muted max-w-[48ch]">
              Designed for busy hosts: define your event, align every pack to your budget, refine for constraints, and finalize locally with zero API keys required.
            </p>

            {/* Quick natural-language brief bar */}
            <form onSubmit={handleHeroSubmit} className="mt-6 space-y-2.5">
              <label htmlFor="hero-brief" className="sr-only">
                Describe your party
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="hero-brief"
                  type="text"
                  value={heroInput}
                  onChange={(e) => setHeroInput(e.target.value)}
                  placeholder={
                    heroVoice.isListening
                      ? 'Listening… speak your party brief'
                      : 'e.g. Rooftop cocktail soirée for 24 under $550, vegan & zero-proof'
                  }
                  className="flex-1 min-w-0 px-4 py-3 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                />
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={heroVoice.toggleListening}
                    aria-pressed={heroVoice.isListening}
                    aria-label={
                      !heroVoice.recognitionSupported
                        ? 'Voice input unavailable — type manually'
                        : heroVoice.isListening
                          ? 'Stop voice input'
                          : 'Speak your party brief'
                    }
                    title={
                      !heroVoice.recognitionSupported
                        ? 'Voice input unavailable in this browser — type manually'
                        : heroVoice.isListening
                          ? 'Stop listening'
                          : 'Speak your party brief'
                    }
                    className={`w-[46px] h-[46px] inline-flex items-center justify-center rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 ${
                      heroVoice.isListening
                        ? 'bg-red-700 hover:bg-red-800 text-white'
                        : heroVoice.recognitionSupported
                          ? 'bg-mist hover:bg-mist-strong text-ink border border-line'
                          : 'bg-canvas text-ink-subtle border border-line'
                    }`}
                  >
                    {heroVoice.isListening ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : heroVoice.recognitionSupported ? (
                      <Mic className="w-4 h-4" />
                    ) : (
                      <MicOff className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 sm:flex-initial px-5 py-3 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Build List
                  </button>
                </div>
              </div>
              {(heroVoice.isListening || heroVoice.voiceError) && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`px-3 py-2 rounded-md text-xs flex items-center justify-between gap-2 ${
                    heroVoice.voiceError
                      ? 'bg-red-50 text-red-800 border border-red-200'
                      : 'bg-forest-tint text-ink border border-forest/20'
                  }`}
                >
                  <span>
                    {heroVoice.isListening
                      ? heroVoice.interimTranscript
                        ? `Listening: “${heroVoice.interimTranscript}”`
                        : 'Listening — describe your event, guest count, and budget'
                      : heroVoice.voiceError}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      heroVoice.isListening ? heroVoice.stopListening() : heroVoice.clearError()
                    }
                    className="font-medium underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {heroVoice.isListening ? 'Stop' : 'Dismiss'}
                  </button>
                </div>
              )}
            </form>

            <div className="mt-4 flex flex-wrap gap-2">
              {BRIEF_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePresetClick(preset.prompt)}
                  className="px-3 py-1.5 text-xs font-medium text-ink-muted bg-mist hover:bg-mist-strong hover:text-ink rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[390px] bg-mist overflow-hidden">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE}
                alt="Garden dinner party table styled with linen, stoneware plates, brass taper candles, and eucalyptus greenery"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-12 text-center bg-mist">
                <p className="font-display text-2xl text-ink-muted">CymbalMart Entertaining</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3-Step Critical User Journey Navigation Bar */}
      <section
        id="journey"
        className="max-w-[1280px] mx-auto px-5 sm:px-8 scroll-mt-20"
        aria-label="Planning steps"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 bg-surface border border-line rounded-lg divide-y md:divide-y-0 md:divide-x divide-line overflow-hidden">
          {journeySteps.map((step) => {
            const isActive = activeStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  setConfirmedReceipt(null);
                  onSelectStep(step.id);
                }}
                className={`p-4 sm:p-5 text-left transition-colors cursor-pointer flex items-start gap-3.5 ${
                  isActive
                    ? 'bg-forest text-white'
                    : 'bg-surface text-ink hover:bg-canvas'
                }`}
              >
                <span
                  className={`font-mono text-xs pt-0.5 tabular-nums shrink-0 ${
                    isActive ? 'text-white/75' : 'text-ink-subtle'
                  }`}
                >
                  {step.num}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-base font-medium leading-tight">
                    {step.title}
                  </p>
                  <p
                    className={`text-xs mt-1 truncate tabular-nums ${
                      isActive ? 'text-white/80' : 'text-ink-muted'
                    }`}
                  >
                    {step.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================= STEP 01: DEFINE EVENT ================= */}
      {activeStep === 'define' && (
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8">
          <form
            onSubmit={handleGenerateFromForm}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Structured Event Definition Form */}
            <div className="lg:col-span-8 bg-surface border border-line rounded-lg p-6 sm:p-8 space-y-7">
              <div className="border-b border-line pb-4">
                <h2 className="font-display text-2xl sm:text-3xl font-medium text-ink">
                  01. Define Your Event
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Tell CymbalMart your party type, theme, total budget, guest count, and any special requests.
                </p>
              </div>

              {/* Party Type & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="define-event-type" className="block text-xs font-medium text-ink mb-2">
                    Party type
                  </label>
                  <select
                    id="define-event-type"
                    value={brief.eventType}
                    onChange={(e) =>
                      onUpdateBrief({ ...brief, eventType: e.target.value as EventType }, false)
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  >
                    {EVENT_TYPES.map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="define-title" className="block text-xs font-medium text-ink mb-2">
                    Event title
                  </label>
                  <input
                    id="define-title"
                    type="text"
                    value={brief.title}
                    onChange={(e) => onUpdateBrief({ ...brief, title: e.target.value }, false)}
                    placeholder="e.g. Maya's Backyard Dinner"
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                </div>
              </div>

              {/* Budget & Guest Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="define-budget" className="text-xs font-medium text-ink">
                      Total budget (USD)
                    </label>
                    <span className="text-xs text-ink-subtle tabular-nums">
                      {formatCurrency(brief.budget / Math.max(1, brief.guests))} / guest
                    </span>
                  </div>
                  <input
                    id="define-budget"
                    type="number"
                    min={50}
                    max={25000}
                    step={10}
                    value={brief.budget}
                    onChange={(e) => {
                      const val = Math.max(50, Math.min(25000, Number(e.target.value) || 50));
                      onUpdateBrief({ ...brief, budget: val }, false);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BUDGET_PRESETS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => onUpdateBrief({ ...brief, budget: amt }, false)}
                        className={`px-2.5 py-1 text-xs font-medium tabular-nums rounded-md transition-colors cursor-pointer ${
                          brief.budget === amt
                            ? 'bg-forest text-white'
                            : 'bg-mist text-ink-muted hover:text-ink'
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="define-guests" className="text-xs font-medium text-ink">
                      Guest count
                    </label>
                    <span className="text-xs text-ink-subtle">Auto-scales pack quantities</span>
                  </div>
                  <input
                    id="define-guests"
                    type="number"
                    min={2}
                    max={200}
                    value={brief.guests}
                    onChange={(e) => {
                      const val = Math.max(2, Math.min(200, Number(e.target.value) || 2));
                      onUpdateBrief({ ...brief, guests: val }, false);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {GUEST_PRESETS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdateBrief({ ...brief, guests: count }, false)}
                        className={`px-2.5 py-1 text-xs font-medium tabular-nums rounded-md transition-colors cursor-pointer ${
                          brief.guests === count
                            ? 'bg-forest text-white'
                            : 'bg-mist text-ink-muted hover:text-ink'
                        }`}
                      >
                        {count} guests
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Theme & Venue */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <span className="block text-xs font-medium text-ink mb-2">Theme / aesthetic</span>
                  <div className="flex flex-wrap gap-2">
                    {STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => onUpdateBrief({ ...brief, style }, false)}
                        className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          brief.style === style
                            ? 'bg-forest text-white'
                            : 'bg-canvas border border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-ink mb-2">Venue setting</span>
                  <div className="flex flex-wrap gap-2">
                    {VENUES.map((venue) => (
                      <button
                        key={venue}
                        type="button"
                        onClick={() => onUpdateBrief({ ...brief, venue }, false)}
                        className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          brief.venue === venue
                            ? 'bg-forest text-white'
                            : 'bg-canvas border border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {venue}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dietary Preferences */}
              <div>
                <span className="block text-xs font-medium text-ink mb-2">
                  Dietary requirements
                </span>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((tag) => {
                    const active = brief.dietary.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDietary(tag, false)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-forest-tint text-forest border border-forest/35'
                            : 'bg-canvas border border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Special Requests */}
              <div>
                <label
                  htmlFor="define-special-requests"
                  className="block text-xs font-medium text-ink mb-2"
                >
                  Special requests & hosting notes
                </label>
                <textarea
                  id="define-special-requests"
                  rows={3}
                  value={brief.specialRequests}
                  onChange={(e) =>
                    onUpdateBrief({ ...brief, specialRequests: e.target.value }, false)
                  }
                  placeholder="Examples: No glass near the patio, extra taper candles, low-waste cleanup, taco bar focus, include chocolate dessert..."
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest resize-none"
                />
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CONSTRAINT_OPTIONS.map((opt) => {
                    const checked = (brief.constraints ?? []).includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleConstraint(opt.id, false)}
                        className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-forest-tint/70 border-forest/40'
                            : 'bg-canvas border-line hover:border-ink-subtle'
                        }`}
                      >
                        <p className="text-xs font-medium text-ink">{opt.label}</p>
                        <p className="text-[11px] text-ink-muted mt-0.5">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-ink-muted">
                  All selections match strictly against CymbalMart’s built-in 36-item sample catalog.
                </p>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Generate & Review List</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Preview Summary Card */}
            <aside className="lg:col-span-4 bg-surface border border-line rounded-lg p-6 space-y-5 lg:sticky lg:top-24">
              <div>
                <p className="text-xs text-ink-subtle">Live event brief</p>
                <h3 className="font-display text-xl font-medium text-ink mt-1">
                  {brief.title}
                </h3>
              </div>

              <dl className="border-t border-b border-line py-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Party type</dt>
                  <dd className="text-ink font-medium">{brief.eventType}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Theme</dt>
                  <dd className="text-ink font-medium">{brief.style}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Venue</dt>
                  <dd className="text-ink font-medium">{brief.venue}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Guests</dt>
                  <dd className="text-ink font-medium tabular-nums">{brief.guests}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Total budget</dt>
                  <dd className="text-ink font-medium tabular-nums">
                    {formatCurrency(brief.budget)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Per-guest allowance</dt>
                  <dd className="text-forest font-medium tabular-nums">
                    {formatCurrency(brief.budget / Math.max(1, brief.guests))}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 text-xs text-ink-muted">
                <p>
                  <strong className="text-ink font-medium">Dietary:</strong>{' '}
                  {brief.dietary.length > 0 ? brief.dietary.join(', ') : 'None specified'}
                </p>
                <p>
                  <strong className="text-ink font-medium">Constraints:</strong>{' '}
                  {(brief.constraints ?? []).length > 0
                    ? (brief.constraints ?? [])
                        .map((c) => CONSTRAINT_OPTIONS.find((o) => o.id === c)?.label ?? c)
                        .join(', ')
                    : 'Standard catalog mix'}
                </p>
                {brief.specialRequests.trim() && (
                  <p>
                    <strong className="text-ink font-medium">Notes:</strong>{' '}
                    {brief.specialRequests}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectStep('review')}
                className="w-full py-2.5 px-4 text-xs font-medium text-ink bg-mist hover:bg-mist-strong rounded-md transition-colors cursor-pointer"
              >
                Skip to current list ({items.length} items)
              </button>
            </aside>
          </form>
        </section>
      )}

      {/* ================= STEP 02: REVIEW LIST & ALIGN BUDGET ================= */}
      {activeStep === 'review' && (
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-8">
          {/* Full-width 4-Column Budget Alignment Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-line rounded-lg overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-line bg-surface">
            <div className="p-5 sm:p-6">
              <p className="text-xs text-ink-muted">Current list total</p>
              <p className="mt-1.5 font-display text-2xl sm:text-[28px] font-medium text-ink tabular-nums">
                {formatCurrency(total)}
              </p>
              <p
                className={`mt-1 text-xs font-medium ${
                  isOverBudget ? 'text-red-700' : 'text-forest'
                }`}
              >
                {isOverBudget
                  ? `${formatCurrency(Math.abs(remaining))} over budget`
                  : `${formatCurrency(remaining)} under budget`}
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <label htmlFor="review-target-budget" className="block text-xs text-ink-muted">
                Target budget (editable)
              </label>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="font-display text-xl text-ink-muted">$</span>
                <input
                  id="review-target-budget"
                  type="number"
                  min={50}
                  max={25000}
                  step={10}
                  value={brief.budget}
                  onChange={(e) => {
                    const nextBudget = Math.max(50, Math.min(25000, Number(e.target.value) || 50));
                    onUpdateBrief({ ...brief, budget: nextBudget }, false);
                  }}
                  className="w-28 font-display text-2xl sm:text-[28px] font-medium text-ink tabular-nums bg-transparent border-b border-line focus:border-forest focus:outline-none leading-none pb-0.5"
                />
              </div>
              <p className="mt-1.5 text-xs text-ink-subtle tabular-nums">
                {budgetRatio}% utilized
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs text-ink-muted">Cost per guest</p>
              <p className="mt-1.5 font-display text-2xl sm:text-[28px] font-medium text-ink tabular-nums">
                {formatCurrency(perGuest)}
              </p>
              <p className="mt-1 text-xs text-ink-subtle tabular-nums">
                {brief.guests} guests · {brief.style}
              </p>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-xs text-ink-muted">Total packs</p>
              <p className="mt-1.5 font-display text-2xl sm:text-[28px] font-medium text-ink tabular-nums">
                {totalPacks}
              </p>
              <p className="mt-1 text-xs text-ink-subtle tabular-nums">
                Across {items.length} catalog items
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Sidebar: Budget Alignment Breakdown */}
            <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
              <div className="bg-surface border border-line rounded-lg p-5 sm:p-6 space-y-5">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-lg font-medium text-ink">
                    Budget Alignment
                  </h2>
                  <span
                    className={`text-xs font-medium ${
                      isOverBudget ? 'text-red-700' : 'text-forest'
                    }`}
                  >
                    {isOverBudget ? 'Needs trim' : 'Aligned'}
                  </span>
                </div>

                <div className="w-full h-2.5 bg-mist rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isOverBudget ? 'bg-red-700' : 'bg-forest'
                    }`}
                    style={{ width: `${Math.min(100, budgetRatio)}%` }}
                  />
                </div>

                <div className="space-y-2.5">
                  {breakdown.map((entry) => (
                    <div key={entry.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted">
                          {entry.category} · <span className="tabular-nums">{entry.count}</span>
                        </span>
                        <span className="text-ink font-medium tabular-nums">
                          {formatCurrency(entry.total)} ({entry.share}%)
                        </span>
                      </div>
                      <div className="w-full h-1 bg-mist rounded-full overflow-hidden">
                        <div
                          className="h-full bg-forest/70 transition-all duration-300"
                          style={{ width: `${entry.share}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-line space-y-1.5 text-xs">
                  <div className="flex justify-between text-ink-muted">
                    <span>Estimated delivery</span>
                    <span className="tabular-nums text-ink">
                      {deliveryFee === 0 ? 'Complimentary' : formatCurrency(deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Estimated tax (8.25%)</span>
                    <span className="tabular-nums text-ink">{formatCurrency(tax)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 font-medium text-ink text-sm">
                    <span>Projected checkout</span>
                    <span className="tabular-nums">{formatCurrency(orderGrandTotal)}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-line flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onOptimizeBudget}
                    className={`w-full py-2.5 px-4 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      isOverBudget
                        ? 'bg-forest text-white hover:bg-forest-hover'
                        : 'bg-mist text-ink hover:bg-mist-strong'
                    }`}
                  >
                    {isOverBudget ? 'Auto-Align Under Budget' : 'Optimize for Lower Cost'}
                  </button>
                  <button
                    type="button"
                    onClick={onUpgradePlan}
                    className="w-full py-2.5 px-4 text-xs font-medium bg-surface border border-line hover:bg-mist text-ink rounded-md transition-colors cursor-pointer"
                  >
                    Upgrade Focal Picks
                  </button>
                  <button
                    type="button"
                    onClick={onGoToCatalog}
                    className="w-full py-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    + Browse full catalog
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onSelectStep('checkout')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
                >
                  <span>Continue to Refine & Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectStep('define')}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Edit event brief</span>
                </button>
              </div>
            </aside>

            {/* Right Column: Curated Shopping List */}
            <div className="lg:col-span-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-medium text-ink">
                    02. Review List — {brief.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-ink-muted">
                    {brief.eventType} · {brief.guests} guests · {brief.venue} ·{' '}
                    {brief.dietary.length > 0 ? brief.dietary.join(', ') : 'No dietary restrictions'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onSavePlan}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink bg-surface border border-line hover:bg-mist rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {savedToast ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-forest" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save Plan</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onAddAllToCart}
                    disabled={items.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink bg-surface border border-line hover:bg-mist disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Sync to Bag</span>
                  </button>
                </div>
              </div>

              {/* Add Custom Item / Quick Add from Catalog Bar */}
              <div className="bg-surface border border-line rounded-lg overflow-hidden">
                <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-canvas/70">
                  <p className="text-xs text-ink-muted">
                    Update quantities, override unit prices, or add items—all budget totals recalculate instantly.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setAddPanel((prev) => (prev === 'catalog' ? 'none' : 'catalog'))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        addPanel === 'catalog'
                          ? 'bg-forest text-white'
                          : 'bg-surface border border-line text-ink hover:bg-mist'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Quick Add from Catalog</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAddPanel((prev) => (prev === 'custom' ? 'none' : 'custom'))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        addPanel === 'custom'
                          ? 'bg-forest text-white'
                          : 'bg-surface border border-line text-ink hover:bg-mist'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Custom Item</span>
                    </button>
                  </div>
                </div>

                {addPanel === 'custom' && (
                  <form
                    onSubmit={handleCustomItemSubmit}
                    className="p-4 border-t border-line grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-4">
                      <label htmlFor="custom-item-name" className="block text-[11px] font-medium text-ink-muted mb-1">
                        Item name
                      </label>
                      <input
                        id="custom-item-name"
                        type="text"
                        required
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="e.g. Local Bakery Cake"
                        className="w-full px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="custom-item-cat" className="block text-[11px] font-medium text-ink-muted mb-1">
                        Category
                      </label>
                      <select
                        id="custom-item-cat"
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value as Category)}
                        className="w-full px-2.5 py-2 text-sm bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="custom-item-price" className="block text-[11px] font-medium text-ink-muted mb-1">
                        Unit price ($)
                      </label>
                      <input
                        id="custom-item-price"
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                        className="w-full px-3 py-2 text-sm tabular-nums bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label htmlFor="custom-item-qty" className="block text-[11px] font-medium text-ink-muted mb-1">
                        Qty
                      </label>
                      <input
                        id="custom-item-qty"
                        type="number"
                        min={1}
                        max={999}
                        required
                        value={customQty}
                        onChange={(e) => setCustomQty(e.target.value)}
                        className="w-full px-2 py-2 text-sm tabular-nums bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                    <div className="sm:col-span-2 flex gap-1.5">
                      <button
                        type="submit"
                        className="flex-1 py-2 px-3 bg-forest hover:bg-forest-hover text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddPanel('none')}
                        className="w-9 inline-flex items-center justify-center border border-line text-ink-muted hover:text-ink rounded-md cursor-pointer"
                        aria-label="Cancel custom item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </form>
                )}

                {addPanel === 'catalog' && (
                  <div className="p-4 border-t border-line space-y-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                        placeholder="Search CymbalMart catalog (e.g. napkins, candles, olives, soda)..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {quickCatalogHits.map((catItem) => {
                        const already = items.some((l) => l.itemId === catItem.id);
                        const recQty = computeRecommendedQty(catItem, brief.guests);
                        return (
                          <div
                            key={catItem.id}
                            className="p-3 bg-canvas border border-line rounded-md flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-ink truncate">
                                {catItem.name}
                              </p>
                              <p className="text-xs text-ink-muted tabular-nums">
                                {catItem.category} · {formatCurrency(catItem.price)} / {catItem.unitLabel.toLowerCase()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddCatalogItemToPlan(catItem.id, recQty)}
                              className="px-2.5 py-1.5 text-xs font-medium bg-surface border border-line hover:bg-forest hover:text-white hover:border-forest text-ink rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {already ? `+${recQty}` : `Add ${recQty}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {items.length === 0 ? (
                <div className="bg-surface border border-line rounded-lg p-12 text-center">
                  <h3 className="font-display text-xl text-ink">Your list is empty</h3>
                  <p className="text-sm text-ink-muted mt-2 max-w-md mx-auto">
                    Add a custom item above, quick-add from the catalog, or return to Define Event to auto-build a scaled list.
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectStep('define')}
                      className="px-4 py-2 text-sm font-medium bg-forest text-white rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
                    >
                      Define event
                    </button>
                    <button
                      type="button"
                      onClick={onGoToCatalog}
                      className="px-4 py-2 text-sm font-medium border border-line text-ink rounded-md hover:bg-mist transition-colors cursor-pointer"
                    >
                      Browse catalog
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-8">
                  {groupedItems.map(({ category, lines }) => {
                    const catTotal =
                      Math.round(lines.reduce((sum, x) => sum + x.info.lineTotal, 0) * 100) / 100;

                    return (
                      <div key={category} className="space-y-3">
                        <div className="flex items-baseline justify-between pb-2 border-b border-line">
                          <h3 className="font-display text-lg font-medium text-ink">
                            {category}
                          </h3>
                          <span className="text-sm text-ink-muted tabular-nums">
                            {formatCurrency(catTotal)}
                          </span>
                        </div>

                        <div className="divide-y divide-line bg-surface border border-line rounded-lg overflow-hidden">
                          {lines.map(({ line, info }) => {
                            const isSwapOpen = !info.isCustom && openSwapId === info.id;
                            const isEditingPrice = editingPriceId === info.id;
                            const alternatives = isSwapOpen
                              ? getSwapAlternatives(info.id, brief, line.quantity)
                              : [];

                            return (
                              <div key={info.id}>
                                <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                                  {info.catalogItem ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectItem(info.id)}
                                      className="group w-full sm:w-28 h-28 sm:h-24 rounded-md overflow-hidden shrink-0 border border-line/60 cursor-pointer text-left"
                                    >
                                      <ProductArtwork item={info.catalogItem} className="w-full h-full" />
                                    </button>
                                  ) : (
                                    <div className="w-full sm:w-28 h-20 sm:h-24 rounded-md shrink-0 border border-line bg-mist flex flex-col items-center justify-center p-2 text-center">
                                      <span className="font-mono text-[10px] text-ink-subtle">
                                        CUSTOM
                                      </span>
                                      <span className="text-[11px] text-ink-muted mt-1 line-clamp-1">
                                        {info.category}
                                      </span>
                                    </div>
                                  )}

                                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        {info.catalogItem ? (
                                          <button
                                            type="button"
                                            onClick={() => onInspectItem(info.id)}
                                            className="font-sans text-base font-medium text-ink hover:text-forest transition-colors text-left cursor-pointer"
                                          >
                                            {info.name}
                                          </button>
                                        ) : (
                                          <p className="font-sans text-base font-medium text-ink">
                                            {info.name}
                                          </p>
                                        )}
                                        <p className="text-xs text-ink-muted mt-0.5">
                                          {info.brand} · {info.unitLabel} · {info.tier}
                                        </p>
                                        <p className="text-xs text-ink-subtle mt-1.5 leading-relaxed">
                                          {line.rationale}
                                        </p>
                                      </div>

                                      <div className="sm:text-right shrink-0">
                                        <p className="text-base font-medium text-ink tabular-nums">
                                          {formatCurrency(info.lineTotal)}
                                        </p>

                                        {isEditingPrice ? (
                                          <form
                                            onSubmit={(e) => {
                                              e.preventDefault();
                                              const nextVal = Math.max(0, Number(priceDraft) || 0);
                                              onUpdateLinePrice(
                                                info.id,
                                                Math.round(nextVal * 100) / 100
                                              );
                                              setEditingPriceId(null);
                                            }}
                                            className="mt-1 inline-flex items-center gap-1"
                                          >
                                            <span className="text-xs text-ink-muted">$</span>
                                            <input
                                              type="number"
                                              min={0}
                                              step="0.01"
                                              autoFocus
                                              value={priceDraft}
                                              onChange={(e) => setPriceDraft(e.target.value)}
                                              className="w-16 px-1.5 py-0.5 text-xs tabular-nums bg-canvas border border-forest rounded text-ink focus:outline-none"
                                            />
                                            <button
                                              type="submit"
                                              className="px-1.5 py-0.5 text-[11px] font-medium bg-forest text-white rounded cursor-pointer"
                                            >
                                              Save
                                            </button>
                                          </form>
                                        ) : (
                                          <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-ink-subtle tabular-nums">
                                            <span>
                                              {formatCurrency(info.unitPrice)} / pack
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setPriceDraft(String(info.unitPrice));
                                                setEditingPriceId(info.id);
                                              }}
                                              className="text-ink-subtle hover:text-forest transition-colors cursor-pointer"
                                              title="Edit unit price"
                                              aria-label={`Edit unit price for ${info.name}`}
                                            >
                                              <Pencil className="w-3 h-3" />
                                            </button>
                                            {info.isPriceOverridden && !info.isCustom && (
                                              <button
                                                type="button"
                                                onClick={() => onUpdateLinePrice(info.id, undefined)}
                                                className="text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                                                title={`Reset to ${formatCurrency(info.basePrice)}`}
                                                aria-label={`Reset price for ${info.name}`}
                                              >
                                                <RotateCcw className="w-3 h-3" />
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                      <div className="inline-flex items-center border border-line rounded-md bg-canvas">
                                        <button
                                          type="button"
                                          onClick={() => onUpdateQty(info.id, -1)}
                                          className="w-8 h-8 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                                          aria-label={`Decrease quantity of ${info.name}`}
                                        >
                                          <Minus className="w-3.5 h-3.5" />
                                        </button>
                                        <input
                                          type="number"
                                          min={1}
                                          max={999}
                                          aria-label={`Quantity of ${info.name}`}
                                          value={line.quantity}
                                          onChange={(e) => {
                                            const parsed = parseInt(e.target.value, 10);
                                            if (!Number.isNaN(parsed) && parsed >= 1) {
                                              onSetQty(info.id, Math.min(999, parsed));
                                            }
                                          }}
                                          className="w-11 text-center text-xs font-medium tabular-nums bg-transparent focus:outline-none text-ink"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => onUpdateQty(info.id, 1)}
                                          className="w-8 h-8 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                                          aria-label={`Increase quantity of ${info.name}`}
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      <div className="flex items-center gap-3 text-xs">
                                        {!info.isCustom && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setOpenSwapId((prev) =>
                                                prev === info.id ? null : info.id
                                              )
                                            }
                                            className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                                              isSwapOpen
                                                ? 'text-forest'
                                                : 'text-ink-muted hover:text-ink'
                                            }`}
                                          >
                                            <ArrowLeftRight className="w-3.5 h-3.5" />
                                            <span>{isSwapOpen ? 'Close swaps' : 'Swap'}</span>
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => handleAddSingle(info.id, line.quantity)}
                                          className="inline-flex items-center gap-1 font-medium text-forest hover:text-forest-hover transition-colors cursor-pointer"
                                        >
                                          {addedFeedback === info.id ? (
                                            <>
                                              <Check className="w-3.5 h-3.5" />
                                              <span>Added</span>
                                            </>
                                          ) : (
                                            <span>Add to bag</span>
                                          )}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => onRemoveItem(info.id)}
                                          className="inline-flex items-center text-ink-subtle hover:text-red-700 transition-colors cursor-pointer"
                                          aria-label={`Remove ${info.name}`}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {isSwapOpen && (
                                  <div className="px-4 sm:px-5 pb-5 pt-2 bg-canvas border-t border-line">
                                    <p className="text-xs font-medium text-ink-muted mb-3">
                                      Comparable alternatives scaled for {brief.guests} guests
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {alternatives.map(
                                        ({ item: alt, recommendedQty, priceDelta, safe, note }) => {
                                          const alreadyInPlan = items.some(
                                            (l) => l.itemId === alt.id
                                          );
                                          return (
                                            <div
                                              key={alt.id}
                                              className={`p-3.5 bg-surface border rounded-md flex items-center justify-between gap-3 ${
                                                safe ? 'border-line' : 'border-line opacity-70'
                                              }`}
                                            >
                                              <div className="min-w-0">
                                                <p className="text-sm font-medium text-ink truncate">
                                                  {alt.name}
                                                </p>
                                                <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                                                  {recommendedQty}× {formatCurrency(alt.price)} ·{' '}
                                                  <span
                                                    className={
                                                      !safe
                                                        ? 'text-red-700'
                                                        : priceDelta < 0
                                                          ? 'text-forest font-medium'
                                                          : 'text-ink-subtle'
                                                    }
                                                  >
                                                    {note}
                                                  </span>
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                disabled={alreadyInPlan}
                                                onClick={() => {
                                                  onSwapItem(info.id, alt.id, recommendedQty);
                                                  setOpenSwapId(null);
                                                }}
                                                className="px-3 py-1.5 text-xs font-medium bg-mist hover:bg-forest hover:text-white disabled:opacity-45 text-ink rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                              >
                                                {alreadyInPlan ? 'In plan' : 'Use'}
                                              </button>
                                            </div>
                                          );
                                        }
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= STEP 03: REFINE CONSTRAINTS & CHECKOUT ================= */}
      {activeStep === 'checkout' && (
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Constraint Refinement & CymbalMart Agent */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-surface border border-line rounded-lg p-6 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-medium text-ink">
                  03. Refine Constraints
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Toggle last-minute constraints or instruct the CymbalMart Shopping Agent to adjust your finalized list.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CONSTRAINT_OPTIONS.map((opt) => {
                  const active = (brief.constraints ?? []).includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleConstraint(opt.id, true)}
                      className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-forest-tint border-forest/40'
                          : 'bg-canvas border-line hover:border-ink-subtle'
                      }`}
                    >
                      <p className="text-xs font-medium text-ink">{opt.label}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">{opt.hint}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onSubmitPrompt(`Optimize under $${Math.max(100, Math.round(brief.budget * 0.85))}`)
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-mist hover:bg-mist-strong text-ink rounded-md transition-colors cursor-pointer"
                >
                  Trim 15% cost
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitPrompt('Increase guests to ' + (brief.guests + 4))}
                  className="px-3 py-1.5 text-xs font-medium bg-mist hover:bg-mist-strong text-ink rounded-md transition-colors cursor-pointer"
                >
                  Add 4 extra guests
                </button>
                <button
                  type="button"
                  onClick={() => toggleDietary('Zero-Proof', true)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    brief.dietary.includes('Zero-Proof')
                      ? 'bg-forest text-white'
                      : 'bg-mist hover:bg-mist-strong text-ink'
                  }`}
                >
                  Zero-proof only
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitPrompt('Remove games')}
                  className="px-3 py-1.5 text-xs font-medium bg-mist hover:bg-mist-strong text-ink rounded-md transition-colors cursor-pointer"
                >
                  Skip games & favors
                </button>
              </div>
            </div>

            {/* Interactive Agent Dialogue */}
            <div className="bg-surface border border-line rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-line">
                <h3 className="font-display text-base font-medium text-ink">
                  CymbalMart Shopping Agent
                </h3>
                <p className="text-xs text-ink-muted">
                  Ask in plain English to adjust quantities, swap items, or re-check allergens
                </p>
              </div>

              <div className="px-5 py-4 space-y-4 max-h-[300px] overflow-y-auto">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.role === 'user' ? 'pl-6 text-right' : 'pr-2'}
                  >
                    <div
                      className={`inline-block text-left text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-mist text-ink px-3.5 py-2 rounded-lg'
                          : 'text-ink'
                      }`}
                    >
                      <p>{msg.text}</p>
                      {msg.highlights && msg.highlights.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-ink-muted border-t border-line pt-2">
                          {msg.highlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      )}
                      {msg.matchedItemIds && msg.matchedItemIds.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.matchedItemIds.map((mid) => {
                            const found = getCatalogItem(mid);
                            if (!found) return null;
                            return (
                              <button
                                key={mid}
                                type="button"
                                onClick={() => onInspectItem(mid)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-forest bg-forest-tint rounded-md cursor-pointer"
                              >
                                <span>{found.name}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-subtle tabular-nums">
                      <span>
                        {msg.role === 'user' ? 'You' : 'CymbalMart Agent'} · {msg.timestamp}
                      </span>
                      {msg.role === 'agent' && agentVoice.synthesisSupported && (
                        <button
                          type="button"
                          onClick={() => agentVoice.speak(msg.text, msg.id)}
                          className={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                            agentVoice.isSpeaking && agentVoice.speakingId === msg.id
                              ? 'text-forest'
                              : 'hover:text-ink'
                          }`}
                          aria-label={
                            agentVoice.isSpeaking && agentVoice.speakingId === msg.id
                              ? 'Stop reading reply'
                              : 'Read reply aloud'
                          }
                        >
                          {agentVoice.isSpeaking && agentVoice.speakingId === msg.id ? (
                            <>
                              <Square className="w-2.5 h-2.5 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {(agentVoice.isListening || agentVoice.isSpeaking || agentVoice.voiceError) && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`px-4 py-2 border-t border-line text-xs flex items-center justify-between gap-2 ${
                    agentVoice.voiceError ? 'bg-red-50 text-red-800' : 'bg-forest-tint text-ink'
                  }`}
                >
                  <span className="truncate">
                    {agentVoice.isListening
                      ? agentVoice.interimTranscript
                        ? `Listening: “${agentVoice.interimTranscript}”`
                        : 'Listening — speak an adjustment command'
                      : agentVoice.isSpeaking
                        ? 'Reading agent reply aloud…'
                        : agentVoice.voiceError}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (agentVoice.isListening) agentVoice.stopListening();
                      else if (agentVoice.isSpeaking) agentVoice.stopSpeaking();
                      else agentVoice.clearError();
                    }}
                    className="font-medium underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {agentVoice.isListening || agentVoice.isSpeaking ? 'Stop' : 'Dismiss'}
                  </button>
                </div>
              )}

              <form onSubmit={handleChatSubmit} className="p-4 border-t border-line bg-canvas flex gap-2">
                <button
                  type="button"
                  onClick={agentVoice.toggleListening}
                  aria-pressed={agentVoice.isListening}
                  aria-label={
                    !agentVoice.recognitionSupported
                      ? 'Voice input unavailable — type manually'
                      : agentVoice.isListening
                        ? 'Stop voice input'
                        : 'Start voice input'
                  }
                  title={
                    !agentVoice.recognitionSupported
                      ? 'Voice input unavailable in this browser — type manually'
                      : agentVoice.isListening
                        ? 'Stop listening'
                        : 'Speak an adjustment'
                  }
                  className={`w-10 h-10 inline-flex items-center justify-center rounded-md shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 ${
                    agentVoice.isListening
                      ? 'bg-red-700 hover:bg-red-800 text-white'
                      : agentVoice.recognitionSupported
                        ? 'bg-surface hover:bg-mist text-ink border border-line'
                        : 'bg-canvas text-ink-subtle border border-line'
                  }`}
                >
                  {agentVoice.isListening ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : agentVoice.recognitionSupported ? (
                    <Mic className="w-4 h-4" />
                  ) : (
                    <MicOff className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    agentVoice.isListening
                      ? 'Listening… or type manually'
                      : 'Type or speak: Add sparkling water, Cut budget to $350'
                  }
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-surface border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-forest hover:bg-forest-hover text-white rounded-md transition-colors shrink-0 cursor-pointer"
                  aria-label="Apply instruction"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Finalize Plan & Checkout Summary */}
          <div className="lg:col-span-6">
            {confirmedReceipt ? (
              <div className="bg-surface border border-line rounded-lg p-6 sm:p-8 space-y-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-forest shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div>
                    <p className="text-xs font-medium text-forest">Plan finalized · Demo order</p>
                    <h3 className="font-display text-2xl font-medium text-ink mt-0.5">
                      CymbalMart Order {confirmedReceipt.orderNumber}
                    </h3>
                    <p className="text-sm text-ink-muted mt-1">
                      Saved locally on {confirmedReceipt.placedAt} for {confirmedReceipt.customerName}.
                    </p>
                  </div>
                </div>

                <dl className="border-t border-b border-line py-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Event</dt>
                    <dd className="text-ink font-medium">{confirmedReceipt.eventTitle}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Delivery</dt>
                    <dd className="text-ink text-right max-w-[260px]">
                      {confirmedReceipt.deliveryAddress}
                    </dd>
                  </div>
                  {confirmedReceipt.deliveryNotes && (
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Notes</dt>
                      <dd className="text-ink text-right max-w-[260px]">
                        {confirmedReceipt.deliveryNotes}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="space-y-2 text-sm">
                  {confirmedReceipt.items.map((li) => (
                    <div key={li.id} className="flex justify-between">
                      <span className="text-ink-muted">
                        <span className="tabular-nums text-ink font-medium">{li.quantity}×</span>{' '}
                        {li.name}
                      </span>
                      <span className="tabular-nums text-ink">{formatCurrency(li.lineTotal)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-3 border-t border-line font-medium text-ink">
                    <span>Total</span>
                    <span className="tabular-nums">{formatCurrency(confirmedReceipt.total)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 border border-line text-sm font-medium text-ink rounded-md hover:bg-mist transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedReceipt(null);
                      onSelectStep('define');
                    }}
                    className="flex-1 py-2.5 px-4 bg-forest text-white text-sm font-medium rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
                  >
                    Plan Another Event
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleCheckoutSubmit}
                className="bg-surface border border-line rounded-lg p-6 sm:p-8 space-y-6"
              >
                <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
                  <div>
                    <h3 className="font-display text-2xl font-medium text-ink">
                      Finalize & Checkout
                    </h3>
                    <p className="text-xs text-ink-muted mt-1">
                      Generates a local CymbalMart order summary without external payments or API calls.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      isOverBudget ? 'text-red-700' : 'text-forest'
                    }`}
                  >
                    {isOverBudget ? 'Over target' : 'Within budget'}
                  </span>
                </div>

                {/* Compact itemized summary */}
                <div className="max-h-[210px] overflow-y-auto divide-y divide-line border-b border-line">
                  {items.map((line) => {
                    const info = resolveLineInfo(line);
                    if (!info) return null;
                    return (
                      <div key={info.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <span className="text-ink truncate">
                          <span className="tabular-nums font-medium">{line.quantity}×</span>{' '}
                          {info.name}
                        </span>
                        <span className="tabular-nums text-ink shrink-0">
                          {formatCurrency(info.lineTotal)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Delivery fields */}
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="final-name" className="block text-xs font-medium text-ink mb-1">
                        Host name
                      </label>
                      <input
                        id="final-name"
                        type="text"
                        required
                        value={hostName}
                        onChange={(e) => setHostName(e.target.value)}
                        placeholder="Maya Lin"
                        className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="final-email" className="block text-xs font-medium text-ink mb-1">
                        Email (optional)
                      </label>
                      <input
                        id="final-email"
                        type="email"
                        value={hostEmail}
                        onChange={(e) => setHostEmail(e.target.value)}
                        placeholder="maya@example.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="final-address" className="block text-xs font-medium text-ink mb-1">
                      Delivery address
                    </label>
                    <input
                      id="final-address"
                      type="text"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="420 Cedar St, Apt 3B"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30"
                    />
                  </div>
                  <div>
                    <label htmlFor="final-notes" className="block text-xs font-medium text-ink mb-1">
                      Special delivery or packing notes
                    </label>
                    <textarea
                      id="final-notes"
                      rows={2}
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="Keep chilled grazing boxes separate"
                      className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 resize-none"
                    />
                  </div>
                </div>

                {/* Totals */}
                <div className="pt-3 border-t border-line space-y-2 text-sm">
                  <div className="flex justify-between text-ink-muted">
                    <span>Items subtotal ({totalPacks} packs)</span>
                    <span className="tabular-nums text-ink">{formatCurrency(total)}</span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Target budget comparison</span>
                    <span
                      className={`tabular-nums font-medium ${
                        isOverBudget ? 'text-red-700' : 'text-forest'
                      }`}
                    >
                      {isOverBudget
                        ? `+${formatCurrency(Math.abs(remaining))} over`
                        : `${formatCurrency(remaining)} saved`}
                    </span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>CymbalMart delivery</span>
                    <span className="tabular-nums text-ink">
                      {deliveryFee === 0 ? 'Complimentary' : formatCurrency(deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Estimated tax</span>
                    <span className="tabular-nums text-ink">{formatCurrency(tax)}</span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t border-line font-medium text-base text-ink">
                    <span>Estimated total</span>
                    <span className="tabular-nums">{formatCurrency(orderGrandTotal)}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectStep('review')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-ink border border-line rounded-md hover:bg-mist transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Review</span>
                  </button>
                  <button
                    type="submit"
                    disabled={items.length === 0}
                    className="flex-1 py-2.5 px-5 bg-forest hover:bg-forest-hover disabled:opacity-50 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
                  >
                    Finalize Plan & Confirm Order · {formatCurrency(orderGrandTotal)}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
