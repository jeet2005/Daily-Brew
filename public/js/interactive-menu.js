/**
 * Interactive Coffee Menu & Cart Manager.
 * Uses actual /data/products.json and /data/offers.json (including ?now= preview time).
 * Expressive tactile 2D artwork: layered shadows, coffee illustrations, floating beans,
 * subtle crema ripple on hover, and bean scatter/jump physics via BeanParticleSystem.
 */

import { createRealisticBeanCollection } from './bean-sprites.js';

const formatINR = value => new Intl.NumberFormat('en-IN').format(value);
const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const stars = value => {
  const count = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  return '★'.repeat(count) + '☆'.repeat(5 - count);
};

export class InteractiveMenu {
  constructor({ gridEl, bagCountEl, bagDialogCountEl, bagItemsEl, bagSubtotalEl, offerBannerEl, offerFallbackEl, dialogEl, dialogContentEl, mobileAddBarEl, bagDialogEl, bagButtonEl, particles, toast }) {
    this.gridEl = gridEl;
    this.bagCountEl = bagCountEl;
    this.bagDialogCountEl = bagDialogCountEl;
    this.bagItemsEl = bagItemsEl;
    this.bagSubtotalEl = bagSubtotalEl;
    this.offerBannerEl = offerBannerEl;
    this.offerFallbackEl = offerFallbackEl;
    this.dialogEl = dialogEl;
    this.dialogContentEl = dialogContentEl;
    this.mobileAddBarEl = mobileAddBarEl;
    this.bagDialogEl = bagDialogEl;
    this.bagButtonEl = bagButtonEl;
    this.particles = particles;
    this.toast = toast;
    this.beanUrls = createRealisticBeanCollection(6).map(s => s.canvas.toDataURL());

    this.products = [];
    this.offers = [];
    this.bag = new Map();

    const previewParam = new URLSearchParams(location.search).get('now');
    this.offerPreviewTime = previewParam && Number.isFinite(Date.parse(previewParam)) ? new Date(previewParam) : new Date();

    this.restoreBag();
  }

  restoreBag() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('dailyBrewBag') || '[]');
      for (const [id, qty] of saved) {
        if (typeof id === 'string' && Number(qty) > 0) this.bag.set(id, { quantity: Number(qty) });
      }
    } catch {}
  }

  persistBag() {
    try {
      sessionStorage.setItem('dailyBrewBag', JSON.stringify([...this.bag.entries()].map(([id, r]) => [id, r.quantity])));
    } catch {}
  }

  activeOffer(productId, now = this.offerPreviewTime) {
    return this.offers.find(
      offer => offer.products.includes(productId) && new Date(offer.startsAt) <= now && now < new Date(offer.endsAt)
    );
  }

  productPrice(product) {
    const offer = this.activeOffer(product.id);
    return {
      offer,
      price: offer ? Math.round((product.price * (100 - offer.discountPercent)) / 100) : product.price
    };
  }

  productImageFor(product) {
    if (/hazelnut/i.test(product.id) || /hazelnut/i.test(product.name)) {
      return '/assets/hazelnut-cold-brew.jpg';
    }
    return '/assets/classic-cold-brew.jpg';
  }

  renderCard(product, index) {
    const { offer, price } = this.productPrice(product);
    const hazelnut = /hazelnut/i.test(product.name);
    const imgSrc = this.productImageFor(product);
    const tag = offer ? `${offer.code} · −${offer.discountPercent}%` : hazelnut ? 'NUTTY ROAST' : '12H SLOW STEEP';

    return `<article class="menu-card ${hazelnut ? 'menu-card--hazelnut' : 'menu-card--classic'}">
      <button class="menu-card-art" type="button" data-product="${safe(product.id)}" aria-label="Open ${safe(product.name)} details">
        <div class="art-paper-back" aria-hidden="true"></div>
        <svg class="art-ring-svg" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="14 6 40 8" opacity="0.24"/>
          <circle cx="103" cy="102" r="70" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.14"/>
        </svg>
        <div class="art-photo-frame">
          <img src="${imgSrc}" alt="${safe(product.name)} bottle photography" loading="lazy" decoding="async">
          <div class="art-crema-wave" aria-hidden="true"></div>
        </div>
        <img class="floating-bean-cutout bean-a" src="${this.beanUrls[(index * 3) % this.beanUrls.length]}" alt="" aria-hidden="true">
        <img class="floating-bean-cutout bean-b" src="${this.beanUrls[(index * 3 + 1) % this.beanUrls.length]}" alt="" aria-hidden="true">
        <img class="floating-bean-cutout bean-c" src="${this.beanUrls[(index * 3 + 2) % this.beanUrls.length]}" alt="" aria-hidden="true">
        <span class="card-index">0${index + 1} // ${hazelnut ? 'HAZELNUT' : 'CLASSIC'}</span>
        <span class="card-offer-pill">${safe(tag)}</span>
        <span class="card-inspect-hint">TAP TO INSPECT &amp; SCATTER BEANS ↗</span>
      </button>

      <div class="menu-card-body">
        <div class="menu-card-top">
          <div>
            <span class="menu-card-sub">${safe(product.subtitle || 'Slow steeped coffee')}</span>
            <h3>${safe(product.name)}</h3>
          </div>
          <div class="menu-card-price">
            <b>₹${formatINR(price)}</b>
            ${offer ? `<del>₹${formatINR(product.price)}</del>` : product.mrp > product.price ? `<del>₹${formatINR(product.mrp)}</del>` : ''}
          </div>
        </div>

        <p class="menu-card-desc">${safe(product.description || '')}</p>

        ${product.rating ? `<div class="menu-card-rating"><span>${stars(product.rating)}</span> ${safe(product.rating)} / 5 · ${safe(product.reviews || 0)} reviews</div>` : ''}

        <div class="menu-card-actions">
          <span class="menu-card-size">${safe(product.size || '')}${offer ? ` <em>${safe(offer.code)}</em>` : ''}</span>
          <button class="tactile-btn tactile-btn--espresso" type="button" data-add="${safe(product.id)}" aria-label="Add ${safe(product.name)} to cart">
            ADD TO CUP <span>+</span>
          </button>
        </div>
      </div>
    </article>`;
  }

  openProduct(productId, triggerEl) {
    const product = this.products.find(p => p.id === productId);
    if (!product) return;

    if (triggerEl && this.particles) {
      const r = triggerEl.getBoundingClientRect();
      this.particles.scatter(r.left + r.width / 2, r.top + r.height / 2, 16, true);
    }

    const { offer, price } = this.productPrice(product);
    const imgSrc = this.productImageFor(product);
    const reviews = product.reviewsPreview || [];
    const faqs = product.faqs || [];
    const benefits = product.benefits || [];

    this.dialogContentEl.innerHTML = `
      <div class="tactile-dialog-grid">
        <div class="tactile-dialog-art">
          <img src="${imgSrc}" alt="${safe(product.name)} bottle">
        </div>
        <div class="tactile-dialog-info">
          <span class="tactile-kicker">${safe(product.size || 'SMALL BATCH')} · DAILY BREW</span>
          <h2 id="dialogTitle">${safe(product.name)}</h2>
          ${product.rating ? `<div class="menu-card-rating"><span>${stars(product.rating)}</span> ${safe(product.rating)} / 5 · ${safe(product.reviews || 0)} reviews</div>` : ''}
          <p>${safe(product.description || '')}</p>
          ${offer ? `<p class="detail-offer-note"><b>${safe(offer.discountPercent)}% off</b> with code <code>${safe(offer.code)}</code> while active.</p>` : ''}
          <button class="tactile-btn tactile-btn--espresso" type="button" data-add="${safe(product.id)}">ADD TO CUP · ₹${formatINR(price)} <span>+</span></button>
          <h3>GOOD TO KNOW</h3>
          ${benefits.length ? `<p class="detail-line">${benefits.map(safe).join(' · ')}</p>` : ''}
          ${product.ingredients ? `<p class="detail-line"><b>Ingredients:</b> ${safe(product.ingredients)}</p>` : ''}
          ${product.serving ? `<p class="detail-line"><b>How to serve:</b> ${safe(product.serving)}</p>` : ''}
          ${faqs.length ? `<details><summary>QUESTIONS &amp; ANSWERS</summary>${faqs.map(item => `<p><b>${safe(item.q)}</b><br>${safe(item.a)}</p>`).join('')}</details>` : ''}
          ${reviews.length ? `<div class="review-quote"><b>${safe(reviews[0].name || 'CUSTOMER')} · VERIFIED SIPPER</b><p>“${safe(reviews[0].text || '')}”</p></div>` : ''}
        </div>
      </div>`;

    if (this.mobileAddBarEl) {
      this.mobileAddBarEl.innerHTML = `<span>₹${formatINR(price)}</span><button class="tactile-btn tactile-btn--espresso" type="button" data-add="${safe(product.id)}">ADD TO CUP <span>+</span></button>`;
      this.mobileAddBarEl.hidden = false;
    }
    this.dialogEl.showModal();
  }

  updateBag() {
    const count = [...this.bag.values()].reduce((sum, r) => sum + r.quantity, 0);
    this.bagCountEl.textContent = count;
    this.bagDialogCountEl.textContent = `(${count})`;

    const lines = [...this.bag.entries()].map(([id, row]) => {
      const product = this.products.find(p => p.id === id);
      if (!product) return '';
      const { price } = this.productPrice(product);
      return `<article class="bag-line">
        <h3>${safe(product.name)}</h3>
        <span>₹${formatINR(price * row.quantity)}</span>
        <small>${safe(product.size || '')} · ₹${formatINR(price)} each</small>
        <div class="bag-line-controls">
          <button type="button" data-cart-action="minus" data-id="${safe(id)}" aria-label="Remove one ${safe(product.name)}">−</button>
          <span>${row.quantity}</span>
          <button type="button" data-cart-action="plus" data-id="${safe(id)}" aria-label="Add one ${safe(product.name)}">+</button>
          <button type="button" class="bag-remove" data-cart-action="remove" data-id="${safe(id)}">REMOVE</button>
        </div>
      </article>`;
    }).join('');

    this.bagItemsEl.innerHTML = lines || '<p class="bag-empty">Your cup is empty. Add a cold brew six-pack to get started.</p>';

    const subtotal = [...this.bag.entries()].reduce((sum, [id, row]) => {
      const product = this.products.find(p => p.id === id);
      return sum + (product ? this.productPrice(product).price * row.quantity : 0);
    }, 0);
    this.bagSubtotalEl.textContent = `₹${formatINR(subtotal)}`;
    this.persistBag();
  }

  addToBag(productId, triggerEl) {
    const product = this.products.find(p => p.id === productId);
    if (!product) return;
    const current = this.bag.get(productId);
    this.bag.set(productId, { quantity: (current?.quantity || 0) + 1 });
    this.updateBag();
    this.toast(`${product.name} jumped into your cup!`);

    // Jump beans into miniature coffee cup in header
    if (this.particles && this.bagButtonEl) {
      const toRect = this.bagButtonEl.getBoundingClientRect();
      const fromRect = triggerEl ? triggerEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
      this.particles.jumpToCart(
        fromRect.left + fromRect.width / 2,
        fromRect.top + fromRect.height / 2,
        toRect.left + toRect.width / 2,
        toRect.top + toRect.height / 2,
        9
      );
      this.bagButtonEl.classList.remove('cup-bounce');
      void this.bagButtonEl.offsetWidth;
      this.bagButtonEl.classList.add('cup-bounce');
    }
  }

  handleCartAction(action, id, triggerEl) {
    const row = this.bag.get(id);
    if (!row) return;

    if (action === 'remove' || (action === 'minus' && row.quantity <= 1)) {
      this.bag.delete(id);
      if (this.particles && triggerEl) {
        const r = triggerEl.getBoundingClientRect();
        this.particles.fallOut(r.left + r.width / 2, r.top + r.height / 2, 10);
      }
    } else if (action === 'minus') {
      row.quantity -= 1;
      if (this.particles && triggerEl) {
        const r = triggerEl.getBoundingClientRect();
        this.particles.fallOut(r.left + r.width / 2, r.top + r.height / 2, 6);
      }
    } else if (action === 'plus') {
      row.quantity += 1;
      if (this.particles && this.bagButtonEl && triggerEl) {
        const fromRect = triggerEl.getBoundingClientRect();
        const toRect = this.bagButtonEl.getBoundingClientRect();
        this.particles.jumpToCart(fromRect.left + fromRect.width / 2, fromRect.top, toRect.left + toRect.width / 2, toRect.top + toRect.height / 2, 5);
      }
    }
    this.updateBag();
  }

  async load() {
    try {
      const [productRes, offerRes] = await Promise.all([
        fetch('/data/products.json'),
        fetch('/data/offers.json')
      ]);
      if (!productRes.ok || !offerRes.ok) throw new Error('Menu unavailable');
      const [productData, offerData] = await Promise.all([productRes.json(), offerRes.json()]);

      this.products = productData.products || [];
      this.offers = offerData.offers || [];

      const currentOffer = this.offers.find(
        offer => new Date(offer.startsAt) <= this.offerPreviewTime && this.offerPreviewTime < new Date(offer.endsAt)
      );
      if (currentOffer) {
        document.getElementById('offerTitle').textContent = currentOffer.title;
        document.getElementById('offerDescription').textContent = currentOffer.description;
        document.getElementById('offerCode').textContent = currentOffer.code;
        this.offerBannerEl.hidden = false;
        this.offerFallbackEl.hidden = true;

        const hwBox = document.getElementById('handwrittenDiscount');
        const hwCode = document.getElementById('hwDiscountCode');
        const hwLead = document.getElementById('hwDiscountLead');
        const hwHtml = document.getElementById('hwDiscountCodeHtml');
        if (hwBox && hwCode) {
          hwCode.textContent = currentOffer.code;
          if (hwLead) hwLead.textContent = `${currentOffer.discountPercent}% OFF · ${currentOffer.title}`.toUpperCase();
          if (hwHtml) hwHtml.textContent = currentOffer.code;
          hwBox.hidden = false;
        }
      } else {
        this.offerBannerEl.hidden = true;
        this.offerFallbackEl.hidden = false;
        const hwBox = document.getElementById('handwrittenDiscount');
        if (hwBox) hwBox.hidden = true;
      }

      this.gridEl.innerHTML = this.products.map((p, i) => this.renderCard(p, i)).join('');
      this.updateBag();
    } catch {
      this.gridEl.innerHTML = '<p class="menu-loading">The coffee shelf is taking a moment. Refresh to try again.</p>';
    }
  }
}
