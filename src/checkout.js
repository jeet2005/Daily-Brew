const { isOfferActive } = require('./offers');
const { normalizePhone } = require('./order-logic');
const productsData = require('../data/products.json');
const offersData = require('../data/offers.json');

const SHORT_NAMES = {
  'classic-cold-brew-6': 'Cold Brew 6-pack',
  'hazelnut-cold-brew-6': 'Hazelnut Cold Brew 6-pack'
};

function generateOrderId(now = new Date()) {
  const ts = String(new Date(now).getTime()).slice(-5);
  const rand = Math.floor(100 + Math.random() * 900);
  return `DB${ts}${rand}`;
}

/**
 * Validates checkout payload strictly against authoritative catalog & offer rules.
 * Ignores any client-provided item prices or totals.
 */
function validateAndBuildOrder({
  body,
  products = productsData.products || [],
  offers = offersData.offers || [],
  existingOrders = [],
  now = new Date(),
  createId = generateOrderId
} = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Checkout payload must be a JSON object.' };
  }

  const customer_name = String(body.customer_name || '').trim();
  if (customer_name.length < 2 || customer_name.length > 80) {
    return { ok: false, status: 400, error: 'Please enter a customer name (2–80 characters).' };
  }

  const customer_phone = normalizePhone(body.customer_phone || '');
  if (!/^\d{10}$/.test(customer_phone)) {
    return { ok: false, status: 400, error: 'Please enter a valid 10-digit Indian phone number.' };
  }

  const pincode = String(body.pincode || '').trim();
  if (!/^\d{6}$/.test(pincode)) {
    return { ok: false, status: 400, error: 'Please enter a valid 6-digit delivery PIN code.' };
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { ok: false, status: 400, error: 'Your cart is empty. Add at least one product to checkout.' };
  }

  const productMap = new Map(products.map(p => [p.id, p]));
  const mergedQty = new Map();
  for (const rawItem of body.items) {
    const id = String(rawItem?.id || '').trim();
    const qty = Number(rawItem?.quantity);
    if (!productMap.has(id)) {
      return { ok: false, status: 400, error: `Unknown product "${id}".` };
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { ok: false, status: 400, error: `Invalid quantity for "${id}". Choose 1–20 packs.` };
    }
    const nextQty = (mergedQty.get(id) || 0) + qty;
    if (nextQty > 20) {
      return { ok: false, status: 400, error: `Maximum 20 packs allowed per product ("${id}").` };
    }
    mergedQty.set(id, nextQty);
  }

  const promoRequested = String(body.promo_code || '').trim().toUpperCase();
  let activePromo = null;
  if (promoRequested) {
    const offer = offers.find(o => String(o.code || '').toUpperCase() === promoRequested);
    if (!offer) {
      return { ok: false, status: 400, error: `Promo code "${promoRequested}" is not recognized.` };
    }
    if (!isOfferActive(offer, now)) {
      return { ok: false, status: 400, error: `Promo code "${offer.code}" is not active right now.` };
    }
    const eligibleQty = [...mergedQty.keys()].some(id => (offer.products || []).includes(id));
    if (!eligibleQty) {
      return { ok: false, status: 400, error: `Promo code "${offer.code}" does not apply to the items in your cart.` };
    }
    const alreadyUsed = existingOrders.some(
      o =>
        normalizePhone(o.customer_phone) === customer_phone &&
        String(o.promo_code || '').toUpperCase() === offer.code &&
        String(o.status || '').toLowerCase() !== 'cancelled'
    );
    if (alreadyUsed) {
      return { ok: false, status: 409, error: `Promo code "${offer.code}" is limited to one use per customer and has already been redeemed.` };
    }
    activePromo = offer;
  }

  let subtotal = 0;
  let total = 0;
  const line_items = [];
  const summaryParts = [];

  for (const [id, quantity] of mergedQty.entries()) {
    const product = productMap.get(id);
    const unit_price = Number(product.price);
    const eligible = activePromo && (activePromo.products || []).includes(id);
    const discounted_unit_price = eligible
      ? Math.round((unit_price * (100 - Number(activePromo.discountPercent || 0))) / 100)
      : unit_price;
    const line_subtotal = unit_price * quantity;
    const line_total = discounted_unit_price * quantity;
    subtotal += line_subtotal;
    total += line_total;
    line_items.push({
      id,
      name: product.name,
      quantity,
      unit_price,
      discounted_unit_price,
      line_total
    });
    summaryParts.push(`${SHORT_NAMES[id] || product.name} x${quantity}`);
  }

  const discount_total = subtotal - total;
  const created_at = new Date(now).toISOString();

  const order = {
    order_id: createId(now),
    customer_phone,
    customer_name,
    created_at,
    status: 'packed',
    courier: '',
    awb: '',
    pincode,
    items: summaryParts.join(', '),
    line_items,
    subtotal,
    discount_total,
    total,
    promo_code: activePromo ? activePromo.code : ''
  };

  return { ok: true, status: 201, order };
}

module.exports = { validateAndBuildOrder, generateOrderId };
