import {
  AgentMessage,
  CatalogItem,
  Category,
  ConstraintFlag,
  DietaryTag,
  EventType,
  PartyBrief,
  PartyStyle,
  PlannedLineItem,
  PriceTier,
  VenueType,
} from '../types';
import {
  CATEGORIES,
  DEFAULT_BRIEF,
  formatCurrency,
  getCatalogItem,
  SAMPLE_CATALOG,
} from '../data/catalog';

const TIER_RANK: Record<PriceTier, number> = {
  Essential: 1,
  Curated: 2,
  Artisan: 3,
};

export function createMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Deterministic natural-language brief parser.
 * Extracts event type, guest count, budget, vibe, venue, dietary rules, and alcohol preferences.
 */
export function parseBriefText(text: string, base: PartyBrief = DEFAULT_BRIEF): PartyBrief {
  const lower = text.toLowerCase();

  // Guest count extraction
  const guestMatch =
    lower.match(/(\d{1,3})\s*(?:guests?|people|adults?|friends?|persons?|ppl|kids?|attendees?)/) ||
    lower.match(/(?:for|hosting|party of)\s+(\d{1,3})\b/);
  const guests = guestMatch ? Math.max(2, Math.min(200, parseInt(guestMatch[1], 10))) : base.guests;

  // Budget extraction
  const budgetMatch =
    lower.match(/\$\s*(\d{2,5}(?:,\d{3})?)/) ||
    lower.match(/(?:under|budget(?:\s+of)?|max|limit|cap|around|for)\s*\$?(\d{2,5})/) ||
    lower.match(/(\d{2,5})\s*(?:dollars|usd|bucks)/);
  let budget = base.budget;
  if (budgetMatch) {
    const parsed = parseInt(budgetMatch[1].replace(/,/g, ''), 10);
    if (parsed >= 50 && parsed <= 25000 && parsed !== guests) {
      budget = parsed;
    }
  }

  // Event type detection
  let eventType: EventType = base.eventType;
  if (/brunch|morning|mimosa|pastry|breakfast/.test(lower)) eventType = 'Garden Brunch';
  else if (/cocktail|soir[eé]e|mixer|aperitif|happy hour|drinks/.test(lower))
    eventType = 'Cocktail Soirée';
  else if (/birthday|bday|milestone|cake|taco/.test(lower)) eventType = 'Birthday';
  else if (/movie|cinema|film|watch party|game night/.test(lower)) eventType = 'Movie Night';
  else if (/holiday|winter|christmas|thanksgiving|nye|new year|festive dinner/.test(lower))
    eventType = 'Holiday Gathering';
  else if (/dinner|supper|feast|sit-down/.test(lower)) eventType = 'Dinner Party';

  // Style / vibe detection
  let style: PartyStyle = base.style;
  if (/candle|moody|cozy|warm|intimate|romantic/.test(lower)) style = 'Candlelit';
  else if (/retro|playful|colorful|disco|vintage|festive/.test(lower)) style = 'Festive Retro';
  else if (/minimal|modern|sleek|clean|architectural|scandi/.test(lower)) style = 'Modern Minimal';
  else if (/botanical|garden|eucalyptus|green|natural|outdoor|floral|organic/.test(lower))
    style = 'Botanical';

  // Venue detection
  let venue: VenueType = base.venue;
  if (/rooftop|roof|terrace|penthouse|balcony/.test(lower)) venue = 'Rooftop';
  else if (/backyard|patio|garden|lawn|yard|outdoor|park/.test(lower)) venue = 'Backyard / Patio';
  else if (/indoor|living room|apartment|dining room|inside|home/.test(lower)) venue = 'Indoor';

  // Dietary tags detection
  const dietarySet = new Set<DietaryTag>();
  if (lower.includes('vegan') || lower.includes('plant-based') || lower.includes('dairy-free')) {
    dietarySet.add('Vegan');
    dietarySet.add('Vegetarian');
  }
  if (lower.includes('vegetarian') || lower.includes('veggie')) dietarySet.add('Vegetarian');
  if (lower.includes('gluten-free') || lower.includes('gluten free') || /\bgf\b/.test(lower)) {
    dietarySet.add('Gluten-Free');
  }
  if (lower.includes('nut-free') || lower.includes('nut free') || lower.includes('no nuts')) {
    dietarySet.add('Nut-Free');
  }
  if (
    /zero-proof|zero proof|mocktail|non-alcoholic|no alcohol|alcohol-free|sober|kids/.test(lower)
  ) {
    dietarySet.add('Zero-Proof');
  }

  const dietary = dietarySet.size > 0 ? Array.from(dietarySet) : base.dietary;
  const includeAlcohol = !dietary.includes('Zero-Proof') && !/\b(?:no wine|no booze|dry party)\b/.test(lower);

  const excludeCategories: Category[] = [];
  if (/no games|without games|skip games/.test(lower)) excludeCategories.push('Games & Favors');
  if (/no decor|skip decor/.test(lower)) excludeCategories.push('Decor & Lighting');
  if (/no food|drinks only/.test(lower)) excludeCategories.push('Food & Provisions');

  const constraintsSet = new Set<ConstraintFlag>(base.constraints ?? []);
  if (/eco|compost|biodegrad|no plastic|low-waste|low waste|sustainable|zero waste/.test(lower)) {
    constraintsSet.add('eco-compostable');
  }
  if (/shatterproof|no glass|poolside|kids|outdoor safe|unbreakable/.test(lower)) {
    constraintsSet.add('shatterproof');
  }
  if (/easy cleanup|minimal prep|no cook|ready to serve|busy|fast setup|quick/.test(lower)) {
    constraintsSet.add('minimal-prep');
  }
  if (/strict budget|hard cap|must stay under|no overspend/.test(lower)) {
    constraintsSet.add('budget-strict');
  }

  const venuePrefix = venue === 'Rooftop' ? 'Rooftop' : venue === 'Backyard / Patio' ? 'Garden' : 'Indoor';
  const title =
    eventType === 'Dinner Party'
      ? `${venuePrefix} Dinner Party`
      : eventType === 'Cocktail Soirée'
        ? `${venuePrefix} Cocktail Soirée`
        : eventType === 'Garden Brunch'
          ? 'Sunday Garden Brunch'
          : eventType === 'Birthday'
            ? `${venuePrefix} Birthday Gathering`
            : eventType === 'Movie Night'
              ? 'Cozy Movie Night'
              : 'Seasonal Holiday Gathering';

  return {
    title,
    rawPrompt: text.trim() || base.rawPrompt,
    specialRequests: base.specialRequests ?? '',
    eventType,
    guests,
    budget,
    style,
    venue,
    dietary,
    constraints: Array.from(constraintsSet),
    excludeCategories,
    includeAlcohol,
  };
}

export function isItemDietarySafe(item: CatalogItem, brief: PartyBrief): boolean {
  if (item.category !== 'Food & Provisions' && item.category !== 'Beverages') return true;
  if (brief.dietary.includes('Vegan') && !item.dietary.includes('Vegan')) return false;
  if (brief.dietary.includes('Vegetarian') && !item.dietary.includes('Vegetarian')) return false;
  if (brief.dietary.includes('Gluten-Free') && !item.dietary.includes('Gluten-Free')) return false;
  if (brief.dietary.includes('Nut-Free') && !item.dietary.includes('Nut-Free')) return false;
  if (!brief.includeAlcohol && item.containsAllergens?.includes('alcohol')) return false;
  if (brief.dietary.includes('Zero-Proof') && item.containsAllergens?.includes('alcohol')) return false;
  return true;
}

export function computeRecommendedQty(item: CatalogItem, guests: number): number {
  if (item.category === 'Decor & Lighting') {
    if (item.essentialRole === 'lighting' && item.id === 'dc-string-lights') {
      return Math.max(1, Math.min(3, Math.ceil(guests / 20)));
    }
    if (item.essentialRole === 'linen') {
      return Math.max(1, Math.ceil(guests / 10));
    }
    if (item.essentialRole === 'centerpiece') {
      return Math.max(1, Math.min(4, Math.ceil(guests / 10)));
    }
    return Math.max(1, Math.min(4, Math.ceil(guests / 12)));
  }

  if (item.category === 'Games & Favors') {
    if (item.essentialRole === 'favor') {
      return Math.max(1, Math.ceil(guests / item.servingsPerUnit));
    }
    return 1;
  }

  if (item.id === 'bv-garnish-kit') return Math.max(1, Math.ceil(guests / 24));

  // Tableware, food, and beverages scale directly by servings
  if (item.category === 'Food & Provisions') {
    const portionFactor = item.essentialRole === 'appetizer' ? 0.85 : item.essentialRole === 'dessert' ? 0.8 : 0.9;
    return Math.max(1, Math.ceil((guests * portionFactor) / item.servingsPerUnit));
  }

  if (item.category === 'Beverages') {
    const drinkFactor = item.essentialRole === 'water' ? 1 : 0.9;
    return Math.max(1, Math.ceil((guests * drinkFactor) / item.servingsPerUnit));
  }

  return Math.max(1, Math.ceil(guests / item.servingsPerUnit));
}

function scoreCatalogItem(
  item: CatalogItem,
  brief: PartyBrief,
  preferredTier: PriceTier
): number {
  let score = 0;
  if (item.eventTypes.includes(brief.eventType)) score += 4;
  if (item.styles.includes(brief.style)) score += 3;
  if (item.venues.includes(brief.venue)) score += 2;
  if (item.tier === preferredTier) score += 3;
  else if (Math.abs(TIER_RANK[item.tier] - TIER_RANK[preferredTier]) === 1) score += 1;

  // Strongly prefer safe shatterproof cups for rooftop or explicit shatterproof constraint
  if (brief.venue === 'Rooftop' && item.id === 'tw-compost-cups') score += 3;
  if (brief.venue === 'Backyard / Patio' && item.id === 'dc-string-lights') score += 4;
  if (brief.venue === 'Rooftop' && item.id === 'dc-string-lights') score += 4;
  if (brief.eventType === 'Dinner Party' && item.id === 'dc-taper-set') score += 4;
  if (brief.eventType === 'Birthday' && item.id === 'fd-taco-bar-kit') score += 4;
  if (brief.eventType === 'Garden Brunch' && item.id === 'fd-citrus-pastry-box') score += 3;
  if (brief.dietary.includes('Zero-Proof') && item.id === 'bv-zero-aperitif') score += 5;

  const constraints = brief.constraints ?? [];
  if (constraints.includes('eco-compostable')) {
    if (['tw-bamboo-plates', 'tw-cotton-napkins', 'tw-birch-cutlery', 'dc-kraft-runner'].includes(item.id)) {
      score += 5;
    }
  }
  if (constraints.includes('shatterproof')) {
    if (['tw-compost-cups', 'tw-bamboo-plates', 'dc-string-lights', 'bv-yuzu-soda'].includes(item.id)) {
      score += 6;
    }
    if (['tw-ribbed-coupes', 'tw-stoneware-plates', 'dc-bud-vases'].includes(item.id)) {
      score -= 4;
    }
  }
  if (constraints.includes('minimal-prep')) {
    if (['fd-grazing-box', 'fd-gf-grazing-box', 'fd-dip-trio', 'fd-fruit-platter', 'tw-bamboo-plates', 'tw-cotton-napkins', 'dc-kraft-runner'].includes(item.id)) {
      score += 4;
    }
  }

  // Respect free-text specialRequests keywords
  const sr = (brief.specialRequests ?? '').toLowerCase();
  if (sr.includes('candle') && item.id === 'dc-taper-set') score += 5;
  if (sr.includes('light') && item.id === 'dc-string-lights') score += 5;
  if (sr.includes('flower') || sr.includes('floral') || sr.includes('vase')) {
    if (item.id === 'dc-bud-vases') score += 4;
  }
  if (sr.includes('taco') && item.id === 'fd-taco-bar-kit') score += 6;
  if (sr.includes('chocolate') && item.id === 'fd-dark-choc-bites') score += 5;
  if (sr.includes('lawn') || sr.includes('bocce')) {
    if (item.id === 'gm-lawn-boules') score += 6;
  }
  if (sr.includes('favor') && item.essentialRole === 'favor') score += 4;
  if (sr.includes('low-waste') || sr.includes('low waste') || sr.includes('compost')) {
    if (['tw-bamboo-plates', 'tw-cotton-napkins', 'tw-birch-cutlery'].includes(item.id)) score += 4;
  }

  return score;
}

export interface ResolvedLineInfo {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: Category;
  tier: string;
  unitLabel: string;
  unitPrice: number;
  basePrice: number;
  quantity: number;
  lineTotal: number;
  leadTime: string;
  isCustom: boolean;
  isPriceOverridden: boolean;
  catalogItem?: CatalogItem;
}

export function resolveLineInfo(line: PlannedLineItem): ResolvedLineInfo | null {
  if (line.customItem) {
    const unitPrice = line.unitPriceOverride ?? line.customItem.price;
    return {
      id: line.itemId,
      sku: 'CUSTOM',
      name: line.customItem.name,
      brand: 'Custom Entry',
      category: line.customItem.category,
      tier: 'Custom',
      unitLabel: line.customItem.unitLabel,
      unitPrice,
      basePrice: line.customItem.price,
      quantity: line.quantity,
      lineTotal: Math.round(unitPrice * line.quantity * 100) / 100,
      leadTime: 'Host sourced',
      isCustom: true,
      isPriceOverridden: line.unitPriceOverride !== undefined,
    };
  }

  const item = getCatalogItem(line.itemId);
  if (!item) return null;
  const unitPrice = line.unitPriceOverride ?? item.price;
  return {
    id: item.id,
    sku: item.sku,
    name: item.name,
    brand: item.brand,
    category: item.category,
    tier: item.tier,
    unitLabel: item.unitLabel,
    unitPrice,
    basePrice: item.price,
    quantity: line.quantity,
    lineTotal: Math.round(unitPrice * line.quantity * 100) / 100,
    leadTime: item.leadTime,
    isCustom: false,
    isPriceOverridden:
      line.unitPriceOverride !== undefined && line.unitPriceOverride !== item.price,
    catalogItem: item,
  };
}

export function calculatePlanTotal(items: PlannedLineItem[]): number {
  const raw = items.reduce((sum, line) => {
    const info = resolveLineInfo(line);
    return sum + (info ? info.lineTotal : 0);
  }, 0);
  return Math.round(raw * 100) / 100;
}

export function calculateCategoryBreakdown(items: PlannedLineItem[]): {
  category: Category;
  total: number;
  count: number;
  share: number;
}[] {
  const grandTotal = calculatePlanTotal(items);
  return CATEGORIES.map((category) => {
    const matching = items
      .map((line) => resolveLineInfo(line))
      .filter((info): info is ResolvedLineInfo => Boolean(info && info.category === category));
    const total = Math.round(matching.reduce((s, info) => s + info.lineTotal, 0) * 100) / 100;
    return {
      category,
      total,
      count: matching.length,
      share: grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0,
    };
  });
}

function buildRationale(item: CatalogItem, qty: number, brief: PartyBrief): string {
  if (item.category === 'Tableware') {
    return `Scaled to ${qty} ${item.unitLabel.toLowerCase()} for ${brief.guests} guests (${brief.venue.toLowerCase()} fit).`;
  }
  if (item.category === 'Decor & Lighting') {
    return `Matches ${brief.style.toLowerCase()} aesthetic for ${brief.venue.toLowerCase()} tables.`;
  }
  if (item.category === 'Food & Provisions') {
    const dietLabel = brief.dietary.length > 0 ? ` · Meets ${brief.dietary.filter((d) => d !== 'Zero-Proof').join(', ') || 'all'}` : '';
    return `Covers ~${qty * item.servingsPerUnit} servings for ${brief.guests} guests${dietLabel}.`;
  }
  if (item.category === 'Beverages') {
    return `${qty * item.servingsPerUnit} pours (${item.containsAllergens?.includes('alcohol') ? 'cellar wine' : 'zero-proof'}).`;
  }
  return item.essentialRole === 'favor'
    ? `Send-home favor scaled for ${brief.guests} guests.`
    : `Group activity suited for ${brief.eventType.toLowerCase()}.`;
}

export function generatePartyPlan(brief: PartyBrief): {
  items: PlannedLineItem[];
  explanation: string[];
  total: number;
  optimizedNote?: string;
} {
  const perGuestBudget = brief.budget / Math.max(1, brief.guests);
  const preferredTier: PriceTier =
    perGuestBudget >= 42 ? 'Artisan' : perGuestBudget >= 24 ? 'Curated' : 'Essential';

  const pickBest = (
    category: Category,
    role?: string,
    excludeIds: Set<string> = new Set()
  ): CatalogItem | undefined => {
    const candidates = SAMPLE_CATALOG.filter(
      (item) =>
        item.category === category &&
        (!role || item.essentialRole === role) &&
        !excludeIds.has(item.id) &&
        isItemDietarySafe(item, brief)
    );
    if (candidates.length === 0) return undefined;
    candidates.sort(
      (a, b) => scoreCatalogItem(b, brief, preferredTier) - scoreCatalogItem(a, brief, preferredTier)
    );
    return candidates[0];
  };

  const chosen: CatalogItem[] = [];
  const usedIds = new Set<string>();
  const addItem = (item?: CatalogItem) => {
    if (!item || usedIds.has(item.id)) return;
    chosen.push(item);
    usedIds.add(item.id);
  };

  // Tableware essentials
  if (!brief.excludeCategories.includes('Tableware')) {
    addItem(pickBest('Tableware', 'plates', usedIds));
    addItem(pickBest('Tableware', 'napkins', usedIds));
    addItem(pickBest('Tableware', 'cutlery', usedIds));
    addItem(pickBest('Tableware', 'glassware', usedIds));
  }

  // Decor & Lighting
  if (!brief.excludeCategories.includes('Decor & Lighting')) {
    addItem(pickBest('Decor & Lighting', 'lighting', usedIds));
    addItem(pickBest('Decor & Lighting', 'centerpiece', usedIds));
    if (perGuestBudget >= 26 || brief.eventType === 'Dinner Party') {
      addItem(pickBest('Decor & Lighting', 'linen', usedIds));
    }
  }

  // Food & Provisions
  if (!brief.excludeCategories.includes('Food & Provisions')) {
    addItem(pickBest('Food & Provisions', 'appetizer', usedIds));
    if (['Dinner Party', 'Birthday', 'Garden Brunch', 'Holiday Gathering'].includes(brief.eventType)) {
      addItem(pickBest('Food & Provisions', 'main', usedIds));
    }
    addItem(pickBest('Food & Provisions', 'dessert', usedIds));
  }

  // Beverages
  if (!brief.excludeCategories.includes('Beverages')) {
    addItem(pickBest('Beverages', 'signatureDrink', usedIds));
    addItem(pickBest('Beverages', 'mixer', usedIds));
    addItem(pickBest('Beverages', 'water', usedIds));
  }

  // Games & Favors
  if (!brief.excludeCategories.includes('Games & Favors')) {
    addItem(pickBest('Games & Favors', 'game', usedIds));
    if (perGuestBudget >= 28) {
      addItem(pickBest('Games & Favors', 'favor', usedIds));
    }
  }

  let planItems: PlannedLineItem[] = chosen.map((item) => {
    const qty = computeRecommendedQty(item, brief.guests);
    return {
      itemId: item.id,
      quantity: qty,
      rationale: buildRationale(item, qty, brief),
      checked: false,
    };
  });

  // Auto-optimize if initial plan exceeds budget
  let optimizedNote: string | undefined;
  const rawTotal = calculatePlanTotal(planItems);
  if (rawTotal > brief.budget) {
    const opt = optimizePlanForBudget(planItems, brief, brief.budget);
    planItems = opt.items;
    if (opt.savedAmount > 0) {
      optimizedNote = `Auto-swapped ${opt.swapsCount} higher-tier ${
        opt.swapsCount === 1 ? 'item' : 'items'
      } to save ${formatCurrency(opt.savedAmount)} toward your ${formatCurrency(brief.budget)} budget.`;
    }
  }

  const total = calculatePlanTotal(planItems);
  const explanation: string[] = [
    `Parsed ${brief.guests} guests · ${brief.eventType} · ${brief.venue} · Budget ${formatCurrency(brief.budget)} (${formatCurrency(perGuestBudget)}/guest).`,
    `Selected ${preferredTier}-tier base matched to your ${brief.style.toLowerCase()} theme.`,
  ];

  if (brief.dietary.length > 0) {
    explanation.push(`Filtered food & drink catalog strictly for: ${brief.dietary.join(', ')}.`);
  }
  if ((brief.constraints ?? []).length > 0) {
    const labelMap: Record<ConstraintFlag, string> = {
      'eco-compostable': 'Eco / compostable',
      shatterproof: 'Shatterproof / outdoor safe',
      'minimal-prep': 'Minimal prep & cleanup',
      'budget-strict': 'Strict budget cap',
    };
    explanation.push(
      `Applied constraints: ${(brief.constraints ?? []).map((c) => labelMap[c]).join(', ')}.`
    );
  }
  if (brief.specialRequests.trim()) {
    explanation.push(`Noted special request: "${brief.specialRequests.trim()}".`);
  }
  if (optimizedNote) {
    explanation.push(optimizedNote);
  }

  return { items: planItems, explanation, total, optimizedNote };
}

/**
 * Downgrades higher-tier items to value alternatives in the same role/category until <= targetBudget.
 */
export function optimizePlanForBudget(
  currentItems: PlannedLineItem[],
  brief: PartyBrief,
  targetBudget: number
): { items: PlannedLineItem[]; savedAmount: number; swapsCount: number; changes: string[] } {
  const working = currentItems.map((l) => ({ ...l }));
  const startTotal = calculatePlanTotal(working);
  const changes: string[] = [];
  let swapsCount = 0;

  if (startTotal <= targetBudget) {
    return { items: working, savedAmount: 0, swapsCount: 0, changes: [] };
  }

  // Pass 1: Swap expensive catalog items to cheaper dietary-safe same-role alternatives (preserve custom items)
  const sortedIndices = working
    .map((line, index) => {
      if (line.customItem) return { index, cost: 0 };
      const info = resolveLineInfo(line);
      return { index, cost: info ? info.lineTotal : 0 };
    })
    .sort((a, b) => b.cost - a.cost);

  for (const { index } of sortedIndices) {
    if (calculatePlanTotal(working) <= targetBudget) break;
    const line = working[index];
    if (line.customItem) continue;
    const current = getCatalogItem(line.itemId);
    if (!current) continue;

    const currentCost = (line.unitPriceOverride ?? current.price) * line.quantity;
    const alts = SAMPLE_CATALOG.filter(
      (cand) =>
        cand.id !== current.id &&
        cand.category === current.category &&
        cand.essentialRole === current.essentialRole &&
        !working.some((w) => w.itemId === cand.id) &&
        isItemDietarySafe(cand, brief)
    )
      .map((cand) => {
        const qty = computeRecommendedQty(cand, brief.guests);
        return { cand, qty, cost: cand.price * qty };
      })
      .filter((x) => x.cost < currentCost - 2)
      .sort((a, b) => a.cost - b.cost);

    if (alts.length > 0) {
      const best = alts[0];
      working[index] = {
        itemId: best.cand.id,
        quantity: best.qty,
        rationale: `Swapped from ${current.name} to save ${formatCurrency(currentCost - best.cost)}.`,
        checked: line.checked,
      };
      changes.push(`${current.name} → ${best.cand.name} (-${formatCurrency(currentCost - best.cost)})`);
      swapsCount += 1;
    }
  }

  // Pass 2: Trim non-essential optional accents if still above budget
  const optionalRoles = ['favor', 'linen', 'garnish', 'game'];
  for (const role of optionalRoles) {
    if (calculatePlanTotal(working) <= targetBudget) break;
    const idx = working.findIndex((l) => getCatalogItem(l.itemId)?.essentialRole === role);
    if (idx !== -1) {
      const removed = getCatalogItem(working[idx].itemId);
      const removedCost = removed ? removed.price * working[idx].quantity : 0;
      working.splice(idx, 1);
      if (removed) {
        changes.push(`Removed optional ${removed.name} (-${formatCurrency(removedCost)})`);
        swapsCount += 1;
      }
    }
  }

  const endTotal = calculatePlanTotal(working);
  return {
    items: working,
    savedAmount: Math.max(0, startTotal - endTotal),
    swapsCount,
    changes,
  };
}

/**
 * Upgrades key items one tier higher when budget headroom allows.
 */
export function upgradePlanItems(
  currentItems: PlannedLineItem[],
  brief: PartyBrief
): { items: PlannedLineItem[]; addedCost: number; changes: string[] } {
  const working = currentItems.map((l) => ({ ...l }));
  const startTotal = calculatePlanTotal(working);
  const changes: string[] = [];

  for (let i = 0; i < working.length; i++) {
    const line = working[i];
    const current = getCatalogItem(line.itemId);
    if (!current || current.tier === 'Artisan') continue;

    const currentCost = current.price * line.quantity;
    const upgrades = SAMPLE_CATALOG.filter(
      (cand) =>
        cand.id !== current.id &&
        cand.category === current.category &&
        cand.essentialRole === current.essentialRole &&
        TIER_RANK[cand.tier] > TIER_RANK[current.tier] &&
        !working.some((w) => w.itemId === cand.id) &&
        isItemDietarySafe(cand, brief)
    )
      .map((cand) => {
        const qty = computeRecommendedQty(cand, brief.guests);
        return { cand, qty, cost: cand.price * qty };
      })
      .sort((a, b) => a.cost - b.cost);

    if (upgrades.length > 0 && changes.length < 3) {
      const pick = upgrades[0];
      working[i] = {
        itemId: pick.cand.id,
        quantity: pick.qty,
        rationale: `Upgraded to ${pick.cand.tier.toLowerCase()} tier for elevated presentation.`,
        checked: line.checked,
      };
      changes.push(`${current.name} → ${pick.cand.name} (+${formatCurrency(pick.cost - currentCost)})`);
    }
  }

  return {
    items: working,
    addedCost: calculatePlanTotal(working) - startTotal,
    changes,
  };
}

export function getSwapAlternatives(
  itemId: string,
  brief: PartyBrief,
  currentQty: number
): { item: CatalogItem; recommendedQty: number; priceDelta: number; safe: boolean; note: string }[] {
  const base = getCatalogItem(itemId);
  if (!base) return [];

  const currentTotal = base.price * currentQty;
  const directSet = new Set(base.alternateIds);

  const candidates = SAMPLE_CATALOG.filter(
    (cand) =>
      cand.id !== base.id &&
      (directSet.has(cand.id) || cand.category === base.category)
  );

  return candidates
    .map((cand) => {
      const recommendedQty = computeRecommendedQty(cand, brief.guests);
      const safe = isItemDietarySafe(cand, brief);
      const priceDelta = cand.price * recommendedQty - currentTotal;
      let note = `${cand.tier} tier`;
      if (priceDelta < 0) note = `Saves ${formatCurrency(Math.abs(priceDelta))}`;
      else if (priceDelta > 0) note = `+${formatCurrency(priceDelta)} upgrade`;
      if (!safe) note = 'Contains excluded allergen';
      return { item: cand, recommendedQty, priceDelta, safe, note };
    })
    .sort((a, b) => {
      if (a.safe !== b.safe) return a.safe ? -1 : 1;
      if (directSet.has(a.item.id) !== directSet.has(b.item.id)) {
        return directSet.has(a.item.id) ? -1 : 1;
      }
      return Math.abs(a.priceDelta) - Math.abs(b.priceDelta);
    })
    .slice(0, 4);
}

/**
 * Interactive follow-up command handler for the Shopping Agent chat composer.
 */
export function handleAgentCommand(
  input: string,
  currentBrief: PartyBrief,
  currentItems: PlannedLineItem[]
): {
  brief: PartyBrief;
  items: PlannedLineItem[];
  reply: AgentMessage;
} {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();

  // 1. Optimize / cut budget command
  if (/optimi[sz]e|cheaper|cut cost|save money|trim|reduce budget|under budget|lower price/.test(lower)) {
    const budgetMatch = lower.match(/\$?\s*(\d{2,5})/);
    const targetBudget = budgetMatch ? parseInt(budgetMatch[1], 10) : currentBrief.budget;
    const nextBrief = { ...currentBrief, budget: targetBudget };
    const opt = optimizePlanForBudget(currentItems, nextBrief, targetBudget);
    const total = calculatePlanTotal(opt.items);
    const text =
      opt.swapsCount > 0
        ? `Done — I adjusted ${opt.swapsCount} items to save ${formatCurrency(opt.savedAmount)}. Your updated plan totals ${formatCurrency(total)} (${total <= targetBudget ? 'under' : 'still close to'} your ${formatCurrency(targetBudget)} target).`
        : `Your current plan (${formatCurrency(total)}) is already well-optimized for ${formatCurrency(targetBudget)}. You can remove optional games or favors if you want to lower it further.`;

    return {
      brief: nextBrief,
      items: opt.items,
      reply: {
        id: createMessageId(),
        role: 'agent',
        text,
        highlights: opt.changes.slice(0, 4),
        timestamp: nowTimeLabel(),
        suggestedActions: [
          { label: 'Upgrade one item back', command: 'Upgrade the plan' },
          { label: 'Remove games', command: 'Remove games' },
        ],
      },
    };
  }

  // 2. Upgrade command
  if (/upgrade|luxury|artisan|elevate|fancier|nicer|premium/.test(lower)) {
    const up = upgradePlanItems(currentItems, currentBrief);
    const total = calculatePlanTotal(up.items);
    const text =
      up.changes.length > 0
        ? `Upgraded ${up.changes.length} focal items (+${formatCurrency(up.addedCost)}). Your plan is now ${formatCurrency(total)} total.`
        : `Every key item in your plan is already at the highest matching tier.`;

    return {
      brief: currentBrief,
      items: up.items,
      reply: {
        id: createMessageId(),
        role: 'agent',
        text,
        highlights: up.changes,
        timestamp: nowTimeLabel(),
        suggestedActions:
          total > currentBrief.budget
            ? [{ label: 'Trim back under budget', command: `Optimize under $${currentBrief.budget}` }]
            : [{ label: 'Add lighting', command: 'Add lighting' }],
      },
    };
  }

  // 3. Remove category/item command
  if (/^remove\b|drop\b|skip\b|without\b/.test(lower)) {
    let targetCategory: Category | null = null;
    if (/game|favor|activity/.test(lower)) targetCategory = 'Games & Favors';
    else if (/decor|candle|flower|vase|linen/.test(lower)) targetCategory = 'Decor & Lighting';
    else if (/food|snack|appetizer|main|dessert/.test(lower)) targetCategory = 'Food & Provisions';
    else if (/drink|beverage|wine|water/.test(lower)) targetCategory = 'Beverages';
    else if (/plate|napkin|cup|tableware|cutlery/.test(lower)) targetCategory = 'Tableware';

    if (targetCategory) {
      const removed = currentItems.filter((l) => getCatalogItem(l.itemId)?.category === targetCategory);
      const nextItems = currentItems.filter((l) => getCatalogItem(l.itemId)?.category !== targetCategory);
      const saved = calculatePlanTotal(removed);
      return {
        brief: currentBrief,
        items: nextItems,
        reply: {
          id: createMessageId(),
          role: 'agent',
          text:
            removed.length > 0
              ? `Removed ${removed.length} items from ${targetCategory}, saving ${formatCurrency(saved)}. New total: ${formatCurrency(calculatePlanTotal(nextItems))}.`
              : `There are currently no items from ${targetCategory} in your plan.`,
          timestamp: nowTimeLabel(),
          suggestedActions: [{ label: 'Rebuild full plan', command: currentBrief.rawPrompt }],
        },
      };
    }
  }

  // 4. Scale guest count command
  const scaleMatch = lower.match(/(?:increase|change|scale|set|update|bump).*?(\d{1,3})\s*(?:guests?|people|adults?|friends?|persons?)?/);
  if (scaleMatch && /guest|people|adult|scale|increase|decrease|change.*to|set.*to/.test(lower) && !/budget|\$/.test(lower)) {
    const newGuests = Math.max(2, Math.min(200, parseInt(scaleMatch[1], 10)));
    const nextBrief = { ...currentBrief, guests: newGuests };
    const nextItems = currentItems.map((line) => {
      const item = getCatalogItem(line.itemId);
      if (!item) return line;
      const qty = computeRecommendedQty(item, newGuests);
      return { ...line, quantity: qty, rationale: buildRationale(item, qty, nextBrief) };
    });
    const newTotal = calculatePlanTotal(nextItems);
    return {
      brief: nextBrief,
      items: nextItems,
      reply: {
        id: createMessageId(),
        role: 'agent',
        text: `Scaled pack quantities across all ${nextItems.length} items for ${newGuests} guests. Estimated total is now ${formatCurrency(newTotal)} (${formatCurrency(newTotal / newGuests)}/guest).`,
        highlights:
          newTotal > nextBrief.budget
            ? [`Over your ${formatCurrency(nextBrief.budget)} target by ${formatCurrency(newTotal - nextBrief.budget)}.`]
            : [`Within your ${formatCurrency(nextBrief.budget)} target with ${formatCurrency(nextBrief.budget - newTotal)} remaining.`],
        timestamp: nowTimeLabel(),
        suggestedActions:
          newTotal > nextBrief.budget
            ? [{ label: 'Optimize to fit budget', command: `Optimize under $${nextBrief.budget}` }]
            : [{ label: 'Upgrade tableware', command: 'Upgrade the plan' }],
      },
    };
  }

  // 5. Add specific item / keyword search
  if (/^add\b|^find\b|^show\b|^recommend\b|^suggest\b/.test(lower)) {
    const keywords = lower
      .replace(/^(add|find|show|recommend|suggest|me|some|more|a|an|the|please|for|my)\s+/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 2);

    const matches = SAMPLE_CATALOG.filter((item) => {
      const haystack = `${item.name} ${item.category} ${item.description} ${item.brand} ${item.dietary.join(' ')} ${item.styles.join(' ')}`.toLowerCase();
      return keywords.some((kw) => haystack.includes(kw));
    });

    if (matches.length > 0) {
      const nextItems = [...currentItems];
      const addedNames: string[] = [];
      for (const m of matches.slice(0, 2)) {
        if (!nextItems.some((line) => line.itemId === m.id) && isItemDietarySafe(m, currentBrief)) {
          const qty = computeRecommendedQty(m, currentBrief.guests);
          nextItems.push({
            itemId: m.id,
            quantity: qty,
            rationale: `Added per your request (${qty} × ${m.unitLabel.toLowerCase()}).`,
            checked: false,
          });
          addedNames.push(`${m.name} (${qty})`);
        }
      }

      if (addedNames.length > 0) {
        return {
          brief: currentBrief,
          items: nextItems,
          reply: {
            id: createMessageId(),
            role: 'agent',
            text: `Added ${addedNames.join(' and ')} to your plan. Updated total: ${formatCurrency(calculatePlanTotal(nextItems))}.`,
            matchedItemIds: matches.slice(0, 3).map((m) => m.id),
            timestamp: nowTimeLabel(),
          },
        };
      }

      return {
        brief: currentBrief,
        items: currentItems,
        reply: {
          id: createMessageId(),
          role: 'agent',
          text: `Here are the closest catalog matches for "${keywords.join(' ')}". The top match is already in your plan or excluded by your dietary filter.`,
          matchedItemIds: matches.slice(0, 3).map((m) => m.id),
          timestamp: nowTimeLabel(),
        },
      };
    }
  }

  // 6. Full re-plan from brief description (also captures special constraints/notes)
  const parsed = parseBriefText(trimmed, currentBrief);
  const generated = generatePartyPlan(parsed);
  return {
    brief: parsed,
    items: generated.items,
    reply: {
      id: createMessageId(),
      role: 'agent',
      text: `Updated your CymbalMart plan for ${parsed.guests} guests (${parsed.eventType}, ${parsed.style.toLowerCase()} theme). Total comes to ${formatCurrency(generated.total)} across ${generated.items.length} items.`,
      highlights: generated.explanation,
      timestamp: nowTimeLabel(),
      suggestedActions: [
        { label: 'Align to 20% lower budget', command: `Optimize under $${Math.max(120, Math.round(parsed.budget * 0.8))}` },
        { label: 'Upgrade focal items', command: 'Upgrade the plan' },
        { label: 'Make zero-proof', command: 'Make drinks zero-proof only' },
      ],
    },
  };
}
