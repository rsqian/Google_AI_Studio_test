import { CheckCircle2, Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { formatCurrency, getCatalogItem } from '../data/catalog';
import { CartItem, OrderReceipt } from '../types';
import { ProductArtwork } from './ProductArtwork';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  eventTitle: string;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
}

const FREE_DELIVERY_THRESHOLD = 150;
const DELIVERY_FEE = 14;
const TAX_RATE = 0.0825;

export function CartDrawer({
  open,
  onClose,
  cart,
  eventTitle,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);

  if (!open) return null;

  const lineItems = cart
    .map((entry) => {
      if (entry.customItem) {
        const unitPrice = entry.unitPriceOverride ?? entry.customItem.price;
        return {
          id: entry.itemId,
          name: entry.customItem.name,
          unitLabel: entry.customItem.unitLabel,
          price: unitPrice,
          quantity: entry.quantity,
          lineTotal: Math.round(unitPrice * entry.quantity * 100) / 100,
          catalogItem: undefined,
        };
      }
      const item = getCatalogItem(entry.itemId);
      if (!item) return null;
      const unitPrice = entry.unitPriceOverride ?? item.price;
      return {
        id: item.id,
        name: item.name,
        unitLabel: item.unitLabel,
        price: unitPrice,
        quantity: entry.quantity,
        lineTotal: Math.round(unitPrice * entry.quantity * 100) / 100,
        catalogItem: item,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const subtotal = Math.round(lineItems.reduce((sum, li) => sum + li.lineTotal, 0) * 100) / 100;
  const qualifiesFreeDelivery = subtotal >= FREE_DELIVERY_THRESHOLD || subtotal === 0;
  const deliveryFee = qualifiesFreeDelivery ? 0 : DELIVERY_FEE;
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  const total = Math.round((subtotal + deliveryFee + tax) * 100) / 100;
  const amountToFree = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);

  const handleConfirmOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !deliveryAddress.trim()) return;

    const orderNum = `CM-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReceipt: OrderReceipt = {
      orderNumber: orderNum,
      placedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      eventTitle,
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryNotes: deliveryNotes.trim(),
      items: lineItems.map((li) => ({
        id: li.id,
        name: li.name,
        unitLabel: li.unitLabel,
        price: li.price,
        quantity: li.quantity,
        lineTotal: li.lineTotal,
      })),
      subtotal,
      deliveryFee,
      tax,
      total,
    };
    setReceipt(newReceipt);
    onClearCart();
    setStep('confirmed');
  };

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('bag');
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div
        className="fixed inset-0 bg-ink/30 backdrop-blur-[2px] transition-opacity"
        onClick={handleClose}
      />

      <aside className="relative z-10 w-full max-w-md bg-surface h-full flex flex-col border-l border-line shadow-xl">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-medium text-ink">
              {step === 'bag'
                ? 'Shopping Bag'
                : step === 'checkout'
                  ? 'Local Order Summary'
                  : 'Order Confirmed'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {eventTitle}
              {step === 'bag' ? ` · ${lineItems.reduce((s, l) => s + l.quantity, 0)} packs` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist rounded-md transition-colors cursor-pointer"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bag View */}
        {step === 'bag' && (
          <>
            {lineItems.length > 0 && (
              <div className="px-6 py-3 bg-mist/60 border-b border-line">
                <div className="flex items-center justify-between text-xs text-ink-muted mb-1.5">
                  {qualifiesFreeDelivery ? (
                    <span className="text-forest font-medium">
                      Unlocked complimentary local delivery
                    </span>
                  ) : (
                    <span>
                      Add <strong className="text-ink tabular-nums">{formatCurrency(amountToFree)}</strong> for free delivery
                    </span>
                  )}
                  <span className="tabular-nums">
                    {Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100))}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-line rounded-full overflow-hidden">
                  <div
                    className="h-full bg-forest transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (subtotal / FREE_DELIVERY_THRESHOLD) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-line">
              {lineItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <p className="font-display text-lg text-ink">Your bag is empty</p>
                  <p className="text-sm text-ink-muted mt-2 max-w-[260px]">
                    Add your entire party plan in one click or browse individual catalog items.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-6 px-4 py-2 text-sm font-medium bg-forest text-white rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
                  >
                    Continue planning
                  </button>
                </div>
              ) : (
                lineItems.map((li) => (
                  <div key={li.id} className="py-4 flex gap-4">
                    <div className="w-20 h-20 rounded-md overflow-hidden shrink-0 border border-line/60 bg-mist flex items-center justify-center">
                      {li.catalogItem ? (
                        <ProductArtwork item={li.catalogItem} className="w-full h-full" />
                      ) : (
                        <span className="font-mono text-[10px] text-ink-subtle tracking-tight">
                          CUSTOM
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-sans text-sm font-medium text-ink leading-snug">
                          {li.name}
                        </h3>
                        <span className="text-sm font-medium text-ink tabular-nums shrink-0">
                          {formatCurrency(li.lineTotal)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                        {li.unitLabel} · {formatCurrency(li.price)} each
                      </p>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-line rounded-md">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(li.id, -1)}
                            className="w-8 h-8 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                            aria-label={`Decrease quantity of ${li.name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">
                            {li.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(li.id, 1)}
                            className="w-8 h-8 inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist transition-colors cursor-pointer"
                            aria-label={`Increase quantity of ${li.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(li.id)}
                          className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-red-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {lineItems.length > 0 && (
              <div className="px-6 py-5 border-t border-line bg-canvas space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-ink-muted">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-ink">{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Delivery</span>
                    <span className="tabular-nums text-ink">
                      {deliveryFee === 0 ? 'Complimentary' : formatCurrency(deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Estimated tax</span>
                    <span className="tabular-nums text-ink">{formatCurrency(tax)}</span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t border-line font-medium text-ink">
                    <span>Estimated total</span>
                    <span className="tabular-nums">{formatCurrency(total)}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('checkout')}
                    className="w-full py-2.5 px-4 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
                  >
                    Proceed to Order Summary
                  </button>
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="w-full py-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    Clear bag
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Checkout / Delivery Form (simulated local receipt — zero external API calls) */}
        {step === 'checkout' && (
          <form onSubmit={handleConfirmOrder} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <p className="text-xs text-ink-muted leading-relaxed">
                This creates a local mock order receipt using the built-in sample catalog. No payment information or external service is required.
              </p>

              <div className="space-y-4">
                <div>
                  <label htmlFor="checkout-name" className="block text-xs font-medium text-ink mb-1.5">
                    Recipient name
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-email" className="block text-xs font-medium text-ink mb-1.5">
                    Email for receipt copy
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="maya@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-medium text-ink mb-1.5">
                    Delivery address
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="420 Cedar St, Apt 3B"
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-notes" className="block text-xs font-medium text-ink mb-1.5">
                    Host notes (optional)
                  </label>
                  <textarea
                    id="checkout-notes"
                    rows={2}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Leave chilled boxes by the side gate"
                    className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest resize-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-line space-y-2 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>{lineItems.length} curated items</span>
                  <span className="tabular-nums text-ink">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Local delivery</span>
                  <span className="tabular-nums text-ink">
                    {deliveryFee === 0 ? 'Complimentary' : formatCurrency(deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Estimated tax</span>
                  <span className="tabular-nums text-ink">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-line font-medium text-ink">
                  <span>Order total (Pay on delivery demo)</span>
                  <span className="tabular-nums">{formatCurrency(total)}</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-line bg-canvas flex gap-3">
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="px-4 py-2.5 text-sm font-medium text-ink border border-line rounded-md hover:bg-mist transition-colors cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
              >
                Confirm Order · {formatCurrency(total)}
              </button>
            </div>
          </form>
        )}

        {/* Confirmed Receipt */}
        {step === 'confirmed' && receipt && (
          <div className="flex-1 overflow-y-auto px-6 py-8 flex flex-col">
            <div className="flex items-start gap-3 mb-6">
              <CheckCircle2 className="w-6 h-6 text-forest shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <h3 className="font-display text-2xl font-medium text-ink">
                  Order {receipt.orderNumber} Confirmed
                </h3>
                <p className="text-sm text-ink-muted mt-1">
                  Sample receipt saved locally on {receipt.placedAt} for {receipt.customerName}.
                </p>
              </div>
            </div>

            <div className="border-t border-b border-line py-4 space-y-2 text-sm mb-6">
              <div className="flex justify-between">
                <span className="text-ink-muted">Event</span>
                <span className="text-ink font-medium">{receipt.eventTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Delivery</span>
                <span className="text-ink text-right max-w-[220px]">{receipt.deliveryAddress}</span>
              </div>
              {receipt.deliveryNotes && (
                <div className="flex justify-between">
                  <span className="text-ink-muted">Notes</span>
                  <span className="text-ink text-right max-w-[220px]">{receipt.deliveryNotes}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5 mb-6 flex-1">
              {receipt.items.map((li) => (
                <div key={li.id} className="flex justify-between text-sm">
                  <span className="text-ink-muted">
                    <span className="tabular-nums text-ink font-medium">{li.quantity}×</span>{' '}
                    {li.name}
                  </span>
                  <span className="tabular-nums text-ink">{formatCurrency(li.lineTotal)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-3 border-t border-line font-medium text-ink">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(receipt.total)}</span>
              </div>
            </div>

            <div className="flex gap-3">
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
                onClick={handleClose}
                className="flex-1 py-2.5 px-4 bg-forest text-white text-sm font-medium rounded-md hover:bg-forest-hover transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
