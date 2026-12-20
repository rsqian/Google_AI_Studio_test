import {
  ActiveTab,
  CartItem,
  PartyBrief,
  PlannedLineItem,
  PlannerStep,
} from '../types';
import {
  CATEGORY_DESCRIPTIONS,
  formatCurrency,
  getCatalogItem,
  SAMPLE_CATALOG,
} from '../data/catalog';
import { calculatePlanTotal, handleAgentCommand } from './partyAgent';

export interface AssistantNavAction {
  label: string;
  target:
    | { kind: 'tab'; tab: ActiveTab }
    | { kind: 'step'; step: PlannerStep }
    | { kind: 'bag' }
    | { kind: 'prompt'; text: string };
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: string[];
  matchedItemIds?: string[];
  actions?: AssistantNavAction[];
  timestamp: string;
}

export interface AssistantContext {
  brief: PartyBrief;
  planItems: PlannedLineItem[];
  cart: CartItem[];
}

export interface AssistantResult {
  reply: AssistantMessage;
  updatedBrief?: PartyBrief;
  updatedPlanItems?: PlannedLineItem[];
  agentNote?: string;
  autoNavigate?: Exclude<AssistantNavAction['target'], { kind: 'prompt' }>;
}

function makeId(): string {
  return `cm-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function timeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getInitialAssistantMessage(context: AssistantContext): AssistantMessage {
  const total = calculatePlanTotal(context.planItems);
  return {
    id: 'cm-bot-welcome',
    role: 'assistant',
    text: `Hi! I'm the CymbalMart Assistant. I run entirely locally using built-in rules and your sample catalog—no API key needed. Your current plan (${context.brief.title}) has ${context.planItems.length} items totaling ${formatCurrency(total)}.`,
    timestamp: 'Ready',
    actions: [
      { label: 'Check my budget', target: { kind: 'prompt', text: 'Check my budget' } },
      { label: 'Optimize cost', target: { kind: 'prompt', text: 'Optimize my budget' } },
      { label: 'Delivery info', target: { kind: 'prompt', text: 'How does delivery work?' } },
      { label: 'Find vegan snacks', target: { kind: 'prompt', text: 'Find vegan snacks' } },
    ],
  };
}

/**
 * Deterministic rule-based chatbot engine for CymbalMart.
 * Combines store FAQs, catalog lookup, budget status checks, and live plan-editing commands.
 */
export function respondWithCymbalMartAssistant(
  rawInput: string,
  context: AssistantContext
): AssistantResult {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const { brief, planItems, cart } = context;
  const planTotal = calculatePlanTotal(planItems);
  const remaining = brief.budget - planTotal;
  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
  const cartSubtotal = cart.reduce((sum, c) => {
    const it = getCatalogItem(c.itemId);
    return sum + (it ? it.price * c.quantity : 0);
  }, 0);

  // 1. Greeting
  if (/^(hi|hello|hey|howdy|good\s+(morning|afternoon|evening)|yo)\b/.test(lower)) {
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Hello! Ask me anything about your ${brief.title} plan, our 36-item sample catalog, local delivery, or tell me to tweak guests, budget, or dietary rules.`,
        timestamp: timeLabel(),
        actions: [
          { label: 'Summarize plan', target: { kind: 'prompt', text: 'Summarize my plan' } },
          { label: 'Browse catalog', target: { kind: 'tab', tab: 'catalog' } },
          { label: 'Store FAQ', target: { kind: 'prompt', text: 'Help' } },
        ],
      },
    };
  }

  // 2. Thanks / closing
  if (/\b(thanks|thank you|thx|appreciate it|awesome|great|perfect)\b/.test(lower) && input.length < 40) {
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Happy to help! Let me know whenever you want to adjust guest count, swap items, check delivery details, or finalize your list.`,
        timestamp: timeLabel(),
        actions: [
          { label: 'Go to Checkout', target: { kind: 'step', step: 'checkout' } },
          { label: 'Open Checklist', target: { kind: 'tab', tab: 'checklist' } },
        ],
      },
    };
  }

  // 3. Help / Capabilities
  if (/^(help|what can you do|commands|menu|options|how does this work)\b|how to use/.test(lower)) {
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Here is what I can handle for you locally (no API key needed):`,
        highlights: [
          'Budget & plan checks: "Check my budget", "Summarize my plan", "Cost per guest"',
          'Live edits: "Scale to 20 guests", "Optimize under $350", "Upgrade picks", "Remove games"',
          'Hands-free navigation: "Open catalog", "Open checklist", "Go to checkout", "Open my bag"',
          'Product lookup: "Find candles", "Show zero-proof drinks", "Vegan appetizers"',
          'Store help: "Delivery fee", "Return policy", "Chilled items", "Allergen safety"',
        ],
        timestamp: timeLabel(),
        actions: [
          { label: '01. Define Event', target: { kind: 'step', step: 'define' } },
          { label: '02. Review List', target: { kind: 'step', step: 'review' } },
          { label: '03. Refine & Checkout', target: { kind: 'step', step: 'checkout' } },
        ],
      },
    };
  }

  // 3b. Hands-free navigation commands
  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:the\s+|my\s+)?(?:shopping\s+)?(bag|cart)\b/.test(lower)) {
    return {
      autoNavigate: { kind: 'bag' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text:
          cartCount === 0
            ? 'Opening your shopping bag. It is currently empty—you can sync items from Review List.'
            : `Opening your shopping bag with ${cartCount} ${cartCount === 1 ? 'pack' : 'packs'} totaling ${formatCurrency(cartSubtotal)}.`,
        timestamp: timeLabel(),
        actions: [{ label: 'Open Bag', target: { kind: 'bag' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:the\s+)?catalog\b/.test(lower)) {
    return {
      autoNavigate: { kind: 'tab', tab: 'catalog' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: 'Opening the 36-item CymbalMart sample catalog.',
        timestamp: timeLabel(),
        actions: [{ label: 'Open Catalog', target: { kind: 'tab', tab: 'catalog' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:the\s+|my\s+)?checklist\b/.test(lower)) {
    return {
      autoNavigate: { kind: 'tab', tab: 'checklist' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Opening your shopping checklist with ${planItems.length} items.`,
        timestamp: timeLabel(),
        actions: [{ label: 'Open Checklist', target: { kind: 'tab', tab: 'checklist' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:the\s+|my\s+)?saved\s*plans?\b/.test(lower)) {
    return {
      autoNavigate: { kind: 'tab', tab: 'saved' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: 'Opening your Saved Plans library.',
        timestamp: timeLabel(),
        actions: [{ label: 'View Saved Plans', target: { kind: 'tab', tab: 'saved' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:step\s*(?:1|one)\b|(?:the\s+)?define(?:\s+event)?\b|(?:the\s+)?event\s+brief\b)/.test(lower)) {
    return {
      autoNavigate: { kind: 'step', step: 'define' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: 'Opening Step 1: Define Event.',
        timestamp: timeLabel(),
        actions: [{ label: '01. Define Event', target: { kind: 'step', step: 'define' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:step\s*(?:2|two)\b|(?:the\s+|my\s+)?(?:review\s+list|shopping\s+list|plan|list)\b)/.test(lower)) {
    return {
      autoNavigate: { kind: 'step', step: 'review' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Opening Step 2: Review List (${planItems.length} items totaling ${formatCurrency(planTotal)}).`,
        timestamp: timeLabel(),
        actions: [{ label: '02. Review List', target: { kind: 'step', step: 'review' } }],
      },
    };
  }

  if (/^(?:go to|open|show|take me to|navigate to|view)\s+(?:step\s*(?:3|three)\b|(?:the\s+)?(?:checkout|refine(?:\s*(?:and|&)\s*checkout)?|finalize)\b)/.test(lower)) {
    return {
      autoNavigate: { kind: 'step', step: 'checkout' },
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Opening Step 3: Refine and Checkout. Your current subtotal is ${formatCurrency(planTotal)}.`,
        timestamp: timeLabel(),
        actions: [{ label: '03. Refine & Checkout', target: { kind: 'step', step: 'checkout' } }],
      },
    };
  }

  // 4. Delivery / shipping FAQ
  if (/deliver|shipping|free delivery|how fast|arrive|lead time|gate|chilled|cold/.test(lower)) {
    const gap = Math.max(0, 150 - planTotal);
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text:
          gap === 0
            ? `Your current plan (${formatCurrency(planTotal)}) qualifies for complimentary CymbalMart local delivery (free at $150+).`
            : `Local delivery is $14 flat rate under $150, and free at $150+. Add ${formatCurrency(gap)} more to unlock free delivery on your plan.`,
        highlights: [
          'Dry goods & tableware: ships same day in recyclable packs.',
          'Grazing boxes, dips, & fruit trays: next-day chilled delivery.',
          'Bakery breads & pastries: local morning bake.',
          'Alcoholic wine items require ID check at delivery.',
        ],
        timestamp: timeLabel(),
        actions: [
          { label: 'Open Bag', target: { kind: 'bag' } },
          { label: 'Finalize & Checkout', target: { kind: 'step', step: 'checkout' } },
        ],
      },
    };
  }

  // 5. Returns / Swaps / Refunds / Payment FAQ
  if (/return|refund|cancel|exchange|policy|payment|pay|credit card|checkout/.test(lower)) {
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `CymbalMart lets you swap items freely before checkout, and unopened non-perishable tableware or decor can be returned within 30 days.`,
        highlights: [
          'This preview uses a local demo checkout—no payment card or API key is requested.',
          'Confirming an order saves a snapshot to Saved Plans and creates a printable receipt.',
          'Tax is estimated at 8.25% on the subtotal during checkout.',
        ],
        timestamp: timeLabel(),
        actions: [
          { label: 'Review List & Swaps', target: { kind: 'step', step: 'review' } },
          { label: 'Refine & Checkout', target: { kind: 'step', step: 'checkout' } },
        ],
      },
    };
  }

  // 6. Tax / Pricing FAQ
  if (/\btax\b|how much is tax|fees/.test(lower)) {
    const estTax = Math.round(planTotal * 0.0825 * 100) / 100;
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Estimated tax is calculated at 8.25% of your subtotal. On your current plan (${formatCurrency(planTotal)}), estimated tax is ${formatCurrency(estTax)}.`,
        timestamp: timeLabel(),
        actions: [
          { label: 'Go to Checkout', target: { kind: 'step', step: 'checkout' } },
        ],
      },
    };
  }

  // 7. Budget status / Plan summary / Per-guest cost
  if (
    /check.*budget|am i under|over budget|how much.*total|plan total|per guest|cost per|summari[sz]e|status|what'?s in my (plan|bag|cart)|my bag/.test(
      lower
    )
  ) {
    const perGuest = brief.guests > 0 ? planTotal / brief.guests : 0;
    const isBagQuery = /\b(bag|cart)\b/.test(lower);

    if (isBagQuery) {
      return {
        reply: {
          id: makeId(),
          role: 'assistant',
          text:
            cartCount === 0
              ? `Your shopping bag is currently empty. You can sync all ${planItems.length} items from your plan into your bag with one click in Review List.`
              : `Your bag has ${cartCount} packs totaling ${formatCurrency(cartSubtotal)} before tax and delivery.`,
          timestamp: timeLabel(),
          actions: [
            { label: 'Open Bag', target: { kind: 'bag' } },
            { label: 'Review List', target: { kind: 'step', step: 'review' } },
          ],
        },
      };
    }

    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text:
          remaining >= 0
            ? `Your ${brief.title} plan is ${formatCurrency(planTotal)}—that is ${formatCurrency(remaining)} under your ${formatCurrency(brief.budget)} budget (${formatCurrency(perGuest)}/guest).`
            : `Your ${brief.title} plan is ${formatCurrency(planTotal)}—currently ${formatCurrency(Math.abs(remaining))} over your ${formatCurrency(brief.budget)} budget (${formatCurrency(perGuest)}/guest).`,
        highlights: [
          `${brief.eventType} · ${brief.guests} guests · ${brief.style} theme · ${brief.venue}`,
          `Items: ${planItems.length} catalog lines (${planItems.reduce((s, l) => s + l.quantity, 0)} packs)`,
          `Dietary: ${brief.dietary.length > 0 ? brief.dietary.join(', ') : 'No restrictions'}`,
        ],
        timestamp: timeLabel(),
        actions:
          remaining < 0
            ? [
                { label: 'Auto-optimize budget', target: { kind: 'prompt', text: 'Optimize my budget' } },
                { label: 'Review List', target: { kind: 'step', step: 'review' } },
              ]
            : [
                { label: 'Upgrade picks', target: { kind: 'prompt', text: 'Upgrade the plan' } },
                { label: 'Refine & Checkout', target: { kind: 'step', step: 'checkout' } },
              ],
      },
    };
  }

  // 8. Export / Checklist / Save help
  if (/checklist|export|csv|print|save plan|saved plans/.test(lower)) {
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `You can check off purchased items, copy a plain-text list, export a CSV, or print directly from the Checklist view. Saved plans persist locally in your browser.`,
        timestamp: timeLabel(),
        actions: [
          { label: 'Open Checklist', target: { kind: 'tab', tab: 'checklist' } },
          { label: 'View Saved Plans', target: { kind: 'tab', tab: 'saved' } },
        ],
      },
    };
  }

  // 9. Allergen / Dietary safety FAQ
  if (/allergen|nut[- ]free|gluten[- ]free|dairy[- ]free|vegan option|zero[- ]proof|mocktail|alcohol/.test(lower) && !/make |plan |change |set |switch /.test(lower)) {
    const wantsZeroProof = /zero[- ]proof|mocktail|alcohol/.test(lower);
    const wantsGF = /gluten/.test(lower);
    const wantsVegan = /vegan|dairy/.test(lower);
    const wantsNut = /nut/.test(lower);

    const matches = SAMPLE_CATALOG.filter((item) => {
      if (wantsZeroProof) return item.category === 'Beverages' && item.dietary.includes('Zero-Proof');
      if (wantsGF) return item.category === 'Food & Provisions' && item.dietary.includes('Gluten-Free');
      if (wantsVegan) return item.category === 'Food & Provisions' && item.dietary.includes('Vegan');
      if (wantsNut) return item.category === 'Food & Provisions' && item.dietary.includes('Nut-Free');
      return item.category === 'Food & Provisions';
    }).slice(0, 4);

    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `Every food and beverage item in CymbalMart’s sample catalog includes explicit allergen and dietary metadata. Here are safe matches you can inspect or add:`,
        matchedItemIds: matches.map((m) => m.id),
        timestamp: timeLabel(),
        actions: [
          { label: 'Open Catalog', target: { kind: 'tab', tab: 'catalog' } },
          { label: 'Edit dietary brief', target: { kind: 'step', step: 'define' } },
        ],
      },
    };
  }

  // 10. Category overview question
  if (/what (?:tableware|decor|food|drinks|beverages|games|favors|categories)|catalog overview|what do you sell/.test(lower)) {
    const categoryLines = Object.entries(CATEGORY_DESCRIPTIONS).map(
      ([cat, desc]) => `${cat}: ${desc}`
    );
    return {
      reply: {
        id: makeId(),
        role: 'assistant',
        text: `CymbalMart stocks 36 curated party essentials across 5 categories:`,
        highlights: categoryLines,
        timestamp: timeLabel(),
        actions: [{ label: 'Browse Catalog', target: { kind: 'tab', tab: 'catalog' } }],
      },
    };
  }

  // 11. Actionable plan modification commands (scale, optimize, upgrade, remove, add, replan)
  const isActionCommand =
    /optimi[sz]e|cheaper|cut cost|save money|trim|reduce budget|upgrade|elevate|luxury|premium|^remove\b|^drop\b|^skip\b|(?:increase|change|scale|set|update|bump).*?\d|for\s+\d+\s*(?:guests?|people|adults?)|under\s*\$?\d{2,5}|zero[- ]proof only|make .*vegan|make .*gluten|plan a /.test(
      lower
    );

  if (isActionCommand) {
    const res = handleAgentCommand(input, brief, planItems);
    return {
      updatedBrief: res.brief,
      updatedPlanItems: res.items,
      agentNote: res.reply.text,
      reply: {
        id: makeId(),
        role: 'assistant',
        text: res.reply.text,
        highlights: res.reply.highlights,
        matchedItemIds: res.reply.matchedItemIds,
        timestamp: timeLabel(),
        actions: [
          { label: 'View Review List', target: { kind: 'step', step: 'review' } },
          { label: 'Refine & Checkout', target: { kind: 'step', step: 'checkout' } },
        ],
      },
    };
  }

  // 12. Catalog keyword search ("find ...", "show ...", "recommend ...", or direct item word)
  const cleanedTokens = lower
    .replace(/^(find|show|search|recommend|suggest|do you have|got any|any|me|some|a|an|the|for|my|please)\s+/g, '')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length > 2 && !['party', 'have', 'with', 'that', 'what', 'your', 'about', 'can'].includes(w));

  if (cleanedTokens.length > 0) {
    const hits = SAMPLE_CATALOG.filter((item) => {
      const hay = `${item.name} ${item.brand} ${item.category} ${item.description} ${item.styles.join(' ')} ${item.dietary.join(' ')}`.toLowerCase();
      return cleanedTokens.some((tok) => hay.includes(tok));
    }).slice(0, 4);

    if (hits.length > 0) {
      return {
        reply: {
          id: makeId(),
          role: 'assistant',
          text: `I found ${hits.length} matching ${hits.length === 1 ? 'item' : 'items'} in the CymbalMart sample catalog. Click any item to see details, scaling, and alternatives:`,
          matchedItemIds: hits.map((h) => h.id),
          timestamp: timeLabel(),
          actions: [
            { label: 'Open full catalog', target: { kind: 'tab', tab: 'catalog' } },
            { label: `Add ${hits[0].name.split(' ')[0]}`, target: { kind: 'prompt', text: `Add ${hits[0].name}` } },
          ],
        },
      };
    }
  }

  // 13. Graceful rule-based fallback
  return {
    reply: {
      id: makeId(),
      role: 'assistant',
      text: `I didn't catch an exact rule for "${input}". I'm a built-in rule-based assistant, so try one of these common requests or ask about delivery, returns, budget, or specific items:`,
      timestamp: timeLabel(),
      actions: [
        { label: 'Check my budget', target: { kind: 'prompt', text: 'Check my budget' } },
        { label: 'Optimize cost', target: { kind: 'prompt', text: 'Optimize my budget' } },
        { label: 'Delivery info', target: { kind: 'prompt', text: 'How does delivery work?' } },
        { label: 'Find candles', target: { kind: 'prompt', text: 'Find candles' } },
      ],
    },
  };
}
