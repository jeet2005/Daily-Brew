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
    this.bindCheckout();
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
    const benefits = Array.isArray(product.benefits) ? product.benefits : [];
    const faqs = Array.isArray(product.faqs) ? product.faqs : [];
    const reviews = Array.isArray(product.reviewsPreview) ? product.reviewsPreview : [];

    return `<article class="menu-card ${hazelnut ? 'menu-card--hazelnut' : 'menu-card--classic'}">
      <button class="menu-card-art" type="button" data-product="${safe(product.id)}" aria-label="Open ${safe(product.name)} details">
        <div class="art-paper-back" aria-hidden="true"></div>
        <svg class="art-ring-svg" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="14 6 40 8" opacity="0.24"/>
          <circle cx="103" cy="102" r="70" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.14"/>
        </svg>
        <div class="art-photo-frame">
          <img src="${imgSrc}" alt="${safe(product.name)} bottle photography" loading="eager" decoding="async">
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
            <b>₹${formatINR(offer ? price : product.price)}</b>
            ${offer ? `<span class="price-catalog">Catalog ₹${formatINR(product.price)}</span>` : ''}
            ${product.mrp > product.price ? `<del>MRP ₹${formatINR(product.mrp)}</del>` : ''}
          </div>
        </div>

        <p class="menu-card-desc">${safe(product.description || '')}</p>

        ${benefits.length ? `<ul class="card-benefits" aria-label="Key benefits">${benefits.map(b => `<li>${safe(b)}</li>`).join('')}</ul>` : ''}

        <dl class="card-specs">
          ${product.ingredients ? `<div><dt>INGREDIENTS</dt><dd>${safe(product.ingredients)}</dd></div>` : ''}
          ${product.serving ? `<div><dt>HOW TO SERVE</dt><dd>${safe(product.serving)}</dd></div>` : ''}
        </dl>

        ${faqs.length ? `<details class="card-faqs">
          <summary>FAQS (${faqs.length}) — BREWING, CAFFEINE &amp; STORAGE</summary>
          <div class="card-faq-list">${faqs.map(item => `<p><b>${safe(item.q)}</b><br>${safe(item.a)}</p>`).join('')}</div>
        </details>` : ''}

        ${reviews.length ? `<div class="card-reviews" aria-label="Customer reviews">
          <div class="menu-card-rating"><span>${stars(product.rating)}</span> ${safe(product.rating)} / 5 · ${safe(product.reviews || 0)} reviews</div>
          <div class="card-review-quotes">${reviews.slice(0, 2).map(r => `<blockquote><b>${safe(r.name)}</b> — “${safe(r.text)}”</blockquote>`).join('')}</div>
        </div>` : ''}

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

    const catalogSubtotal = [...this.bag.entries()].reduce((sum, [id, row]) => {
      const product = this.products.find(p => p.id === id);
      return sum + (product ? Number(product.price) * row.quantity : 0);
    }, 0);

    const promoInput = document.getElementById('checkoutPromo');
    const promoCode = String(promoInput?.value || '').trim().toUpperCase();
    const matchedOffer = promoCode
      ? this.offers.find(
          o =>
            String(o.code || '').toUpperCase() === promoCode &&
            new Date(o.startsAt) <= this.offerPreviewTime &&
            this.offerPreviewTime < new Date(o.endsAt)
        )
      : null;

    const discountedTotal = [...this.bag.entries()].reduce((sum, [id, row]) => {
      const product = this.products.find(p => p.id === id);
      if (!product) return sum;
      const eligible = matchedOffer && (matchedOffer.products || []).includes(id);
      const unit = eligible
        ? Math.round((Number(product.price) * (100 - Number(matchedOffer.discountPercent || 0))) / 100)
        : Number(product.price);
      return sum + unit * row.quantity;
    }, 0);

    const discountAmount = Math.max(0, catalogSubtotal - discountedTotal);
    this.bagSubtotalEl.textContent = `₹${formatINR(catalogSubtotal)}`;

    const discountRow = document.getElementById('bagDiscountRow');
    const discountEl = document.getElementById('bagDiscount');
    const appliedCodeEl = document.getElementById('bagAppliedCode');
    const finalTotalEl = document.getElementById('bagFinalTotal');
    if (discountRow && discountEl && appliedCodeEl) {
      if (discountAmount > 0 && matchedOffer) {
        appliedCodeEl.textContent = matchedOffer.code;
        discountEl.textContent = `-₹${formatINR(discountAmount)}`;
        discountRow.hidden = false;
      } else {
        discountRow.hidden = true;
      }
    }
    if (finalTotalEl) finalTotalEl.textContent = `₹${formatINR(discountedTotal)}`;

    const submitBtn = document.getElementById('placeOrderBtn');
    if (submitBtn) submitBtn.disabled = count === 0;
    this.persistBag();
  }

  bindCheckout() {
    const form = document.getElementById('checkoutForm');
    const promoInput = document.getElementById('checkoutPromo');
    const errorEl = document.getElementById('checkoutError');
    const receiptEl = document.getElementById('checkoutReceipt');
    if (!form) return;

    promoInput?.addEventListener('input', () => this.updateBag());

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = '';
      }
      if (receiptEl) {
        receiptEl.hidden = true;
        receiptEl.textContent = '';
      }

      const items = [...this.bag.entries()].map(([id, row]) => ({ id, quantity: row.quantity }));
      if (!items.length) {
        if (errorEl) {
          errorEl.textContent = 'Add at least one pack to your cup before placing an order.';
          errorEl.hidden = false;
        }
        return;
      }

      const submitBtn = document.getElementById('placeOrderBtn');
      const originalLabel = submitBtn?.innerHTML || '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'VERIFYING OFFER & CREATING ORDER…';
      }

      try {
        const payload = {
          customer_name: document.getElementById('checkoutName')?.value || '',
          customer_phone: document.getElementById('checkoutPhone')?.value || '',
          pincode: document.getElementById('checkoutPincode')?.value || '',
          promo_code: document.getElementById('checkoutPromo')?.value || '',
          items
        };

        const res = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
          if (errorEl) {
            errorEl.textContent = data.error || 'Could not place order. Check your details and retry.';
            errorEl.hidden = false;
          }
          return;
        }

        const order = data.order;
        this.bag.clear();
        this.updateBag();
        if (receiptEl && order) {
          receiptEl.innerHTML = `
            <strong>Order confirmed: <b>${safe(order.order_id)}</b></strong><br>
            <span>${safe(order.items)} · PIN ${safe(order.pincode)}</span><br>
            <span>Total paid: <b>₹${formatINR(order.total)}</b>${order.discount_total > 0 ? ` (saved ₹${formatINR(order.discount_total)} with <code>${safe(order.promo_code)}</code>)` : ''}</span>
          `;
          receiptEl.hidden = false;
        }
        this.toast(`Order ${order?.order_id || ''} placed!`);
      } catch {
        if (errorEl) {
          errorEl.textContent = 'Network error while creating your order. Please try again.';
          errorEl.hidden = false;
        }
      } finally {
        if (submitBtn) {
          submitBtn.innerHTML = originalLabel;
          submitBtn.disabled = this.bag.size === 0;
        }
      }
    });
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

  hydrateSectionContent({ hero, menuSection, story }) {
    if (hero) {
      const kickerEl = document.querySelector('#home .kicker-row .tactile-kicker');
      if (kickerEl && hero.kicker) kickerEl.innerHTML = `<i class="lime-dot"></i> ${safe(hero.kicker)}`;
      const h1El = document.getElementById('homeTitle');
      if (h1El && Array.isArray(hero.headlineLines)) {
        h1El.innerHTML = `${hero.headlineLines.map(safe).join('<br>')}<br><em>${safe(hero.headlineAccent || '')}</em>`;
      }
      const pEl = document.querySelector('#home .home-hero-copy > p');
      if (pEl && hero.subcopy) pEl.textContent = hero.subcopy;
      const ctaEl = document.querySelector('#home .hero-pill-primary');
      if (ctaEl && hero.primaryCta) ctaEl.innerHTML = `${safe(hero.primaryCta)} <span aria-hidden="true">→</span>`;
      const replayEl = document.getElementById('replayIntroBtn');
      if (replayEl && hero.replayCta) replayEl.innerHTML = `<span class="play-badge" aria-hidden="true">▶</span> ${safe(hero.replayCta)}`;
    }

    if (menuSection) {
      const kickerEl = document.querySelector('#shop .menu-heading .tactile-kicker');
      if (kickerEl && menuSection.kicker) kickerEl.textContent = menuSection.kicker;
      const h2El = document.getElementById('menuTitle');
      if (h2El && menuSection.headlinePrefix) {
        h2El.innerHTML = `${safe(menuSection.headlinePrefix)}<br><em>${safe(menuSection.headlineAccent || '')}</em>`;
      }
      const descEl = document.querySelector('#shop .menu-heading > p');
      if (descEl && menuSection.description) descEl.textContent = menuSection.description;
      const footSpans = document.querySelectorAll('#shop .menu-footnote span');
      if (footSpans[0] && menuSection.footnoteLeft) footSpans[0].textContent = menuSection.footnoteLeft;
      if (footSpans[1] && menuSection.footnoteRight) footSpans[1].textContent = menuSection.footnoteRight;
    }

    if (story) {
      const kickerEl = document.querySelector('#story .story-copy .tactile-kicker');
      if (kickerEl && story.kicker) kickerEl.textContent = story.kicker;
      const h2El = document.getElementById('storyTitle');
      if (h2El && Array.isArray(story.headlineLines)) {
        h2El.innerHTML = `${story.headlineLines.map(safe).join('<br>')} <em>${safe(story.headlineAccent || '')}</em>`;
      }
      const leadEl = document.querySelector('#story .story-lead');
      if (leadEl && story.lead) leadEl.textContent = story.lead;
      const bodyEl = document.querySelector('#story .story-copy > p:not(.story-lead)');
      if (bodyEl && story.body) bodyEl.textContent = story.body;
      const factsEl = document.querySelector('#story .story-facts');
      if (factsEl && Array.isArray(story.facts)) {
        factsEl.innerHTML = story.facts.map(f => `<div><b>${safe(f.value)}</b><span>${safe(f.label)}</span></div>`).join('');
      }
      const stickerEl = document.querySelector('#story .story-sticker');
      if (stickerEl && story.sticker) stickerEl.textContent = story.sticker;
    }
  }

  async load() {
    try {
      const [productRes, offerRes, heroRes, storyRes] = await Promise.all([
        fetch('/data/products.json'),
        fetch('/data/offers.json'),
        fetch('/data/hero.json').catch(() => null),
        fetch('/data/story.json').catch(() => null)
      ]);
      if (!productRes.ok || !offerRes.ok) throw new Error('Menu unavailable');
      const [productData, offerData] = await Promise.all([productRes.json(), offerRes.json()]);
      const heroData = heroRes && heroRes.ok ? await heroRes.json() : null;
      const storyData = storyRes && storyRes.ok ? await storyRes.json() : null;

      this.hydrateSectionContent({
        hero: heroData,
        menuSection: productData.section || null,
        story: storyData
      });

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

        const promoInput = document.getElementById('checkoutPromo');
        if (promoInput && !promoInput.value) promoInput.value = currentOffer.code;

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
