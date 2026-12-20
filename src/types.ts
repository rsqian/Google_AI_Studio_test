export type Category =
  | 'Tableware'
  | 'Decor & Lighting'
  | 'Food & Provisions'
  | 'Beverages'
  | 'Games & Favors';

export type PriceTier = 'Essential' | 'Curated' | 'Artisan';

export type EventType =
  | 'Dinner Party'
  | 'Cocktail Soirée'
  | 'Birthday'
  | 'Garden Brunch'
  | 'Movie Night'
  | 'Holiday Gathering';

export type PartyStyle = 'Botanical' | 'Modern Minimal' | 'Candlelit' | 'Festive Retro';

export type VenueType = 'Indoor' | 'Backyard / Patio' | 'Rooftop';

export type DietaryTag =
  | 'Vegan'
  | 'Vegetarian'
  | 'Gluten-Free'
  | 'Nut-Free'
  | 'Zero-Proof';

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: Category;
  price: number;
  unitLabel: string;
  servingsPerUnit: number;
  tier: PriceTier;
  styles: PartyStyle[];
  eventTypes: EventType[];
  venues: VenueType[];
  dietary: DietaryTag[];
  containsAllergens?: ('nuts' | 'dairy' | 'gluten' | 'alcohol')[];
  description: string;
  details: string[];
  inStock: boolean;
  leadTime: string;
  /** Used to link visual treatment: category hero shot or clean typographic swatch */
  featuredPhoto?: boolean;
  swatchHex: string;
  accentHex: string;
  iconKey:
    | 'plate'
    | 'napkin'
    | 'cutlery'
    | 'glass'
    | 'platter'
    | 'candle'
    | 'vase'
    | 'lantern'
    | 'garland'
    | 'runner'
    | 'board'
    | 'olives'
    | 'bread'
    | 'dip'
    | 'cake'
    | 'tacos'
    | 'fruit'
    | 'spritz'
    | 'wine'
    | 'tonic'
    | 'tea'
    | 'coffee'
    | 'ice'
    | 'blocks'
    | 'boules'
    | 'cards'
    | 'pouch'
    | 'miniCandle'
    | 'polaroid';
  essentialRole?: string;
  alternateIds: string[];
}

export type ConstraintFlag =
  | 'eco-compostable'
  | 'shatterproof'
  | 'minimal-prep'
  | 'budget-strict';

export type PlannerStep = 'define' | 'review' | 'checkout';

export interface PartyBrief {
  title: string;
  rawPrompt: string;
  specialRequests: string;
  eventType: EventType;
  guests: number;
  budget: number;
  style: PartyStyle;
  venue: VenueType;
  dietary: DietaryTag[];
  constraints: ConstraintFlag[];
  excludeCategories: Category[];
  includeAlcohol: boolean;
}

export interface CustomItemData {
  name: string;
  category: Category;
  price: number;
  unitLabel: string;
}

export interface PlannedLineItem {
  itemId: string;
  quantity: number;
  rationale: string;
  checked: boolean;
  customItem?: CustomItemData;
  unitPriceOverride?: number;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  highlights?: string[];
  timestamp: string;
  suggestedActions?: { label: string; command: string }[];
  matchedItemIds?: string[];
}

export interface SavedPlan {
  id: string;
  savedAt: string;
  brief: PartyBrief;
  items: PlannedLineItem[];
  messages: AgentMessage[];
}

export interface CartItem {
  itemId: string;
  quantity: number;
  customItem?: CustomItemData;
  unitPriceOverride?: number;
}

export interface OrderReceiptItem {
  id: string;
  name: string;
  unitLabel: string;
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderReceipt {
  orderNumber: string;
  placedAt: string;
  eventTitle: string;
  customerName: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryNotes: string;
  items: OrderReceiptItem[];
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
}

export type ActiveTab = 'planner' | 'catalog' | 'checklist' | 'saved';
