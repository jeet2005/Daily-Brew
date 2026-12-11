import {
  initHeroPortal3D,
  initCoffeeReactor3D,
  initBrewBuddyOrb3D,
  initFinalPortal3D
} from '/scenes3d.js';

const formatINR = value => new Intl.NumberFormat('en-IN').format(value);
const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const stars = value => {
  const count = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  return '★'.repeat(count) + '☆'.repeat(5 - count);
};

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE_POINTER = window.matchMedia('(pointer: fine)').matches;

let products = [];
let offers = [];
const bag = new Map();
let toastTimer;

// Restore bag from sessionStorage if available
try {
  const saved = JSON.parse(sessionStorage.getItem('dailyBrewBag') || '[]');
  for (const [id, qty] of saved) {
    if (typeof id === 'string' && Number(qty) > 0) bag.set(id, { quantity: Number(qty) });
  }
} catch {}

function persistBag() {
  try {
    const serialized = [...bag.entries()].map(([id, row]) => [id, row.quantity]);
    sessionStorage.setItem('dailyBrewBag', JSON.stringify(serialized));
  } catch {}
}

// Preserve ?now= offer preview timestamp behavior
const previewParam = new URLSearchParams(location.search).get('now');
const offerPreviewTime = previewParam && Number.isFinite(Date.parse(previewParam)) ? new Date(previewParam) : new Date();

function toast(message) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2500);
}

function activeOffer(productId, now = offerPreviewTime) {
  return offers.find(
    offer => offer.products.includes(productId) && new Date(offer.startsAt) <= now && now < new Date(offer.endsAt)
  );
}

function productPrice(product) {
  const offer = activeOffer(product.id);
  return {
    offer,
    price: offer ? Math.round((product.price * (100 - offer.discountPercent)) / 100) : product.price
  };
}

function productImageFor(product) {
  if (/hazelnut/i.test(product.id) || /hazelnut/i.test(product.name)) {
    return '/assets/hazelnut-cold-brew.jpg';
  }
  return '/assets/classic-cold-brew.jpg';
}

function productCard(product, index) {
  const { offer, price } = productPrice(product);
  const hazelnut = /hazelnut/i.test(product.name);
  const imgSrc = productImageFor(product);
  const edition = hazelnut ? 'HAZELNUT EDITION' : 'ORIGINAL SLOW STEEP';
  const badge = offer ? `${offer.code} · −${offer.discountPercent}%` : hazelnut ? 'NUTTY ROAST' : '12H COLD BREW';

  return `<article class="portal-product ${hazelnut ? 'portal-product--hazelnut' : 'portal-product--classic'}">
    <button class="portal-product-open" type="button" data-product="${safe(product.id)}" aria-label="Inspect ${safe(product.name)} details">
      <div class="product-visual-stage">
        <img src="${imgSrc}" alt="${safe(product.name)} 200ml bottle studio photograph" loading="lazy" decoding="async">
        <div class="product-sheen" aria-hidden="true"></div>
        <div class="product-orbital-frame" aria-hidden="true"></div>
        <span class="scene-index">DB // 0${index + 1}</span>
        <span class="scene-badge">${safe(badge)}</span>
        <div class="scene-caption-bar">
          <span>${safe(product.subtitle || 'COFFEE, RECOMPOSED')}</span>
          <span class="scene-inspect">INSPECT LAB NOTES ↗</span>
        </div>
      </div>
    </button>

    <div class="portal-product-info">
      <div class="portal-product-meta">
        <div>
          <span class="product-edition">${edition}</span>
          <h3>${safe(product.name)}</h3>
          <p>${safe(product.description || '')}</p>
          ${product.rating ? `<div class="product-rating-line"><b>${stars(product.rating)}</b> &nbsp;${safe(product.rating)} / 5 · ${safe(product.reviews || 0)} REVIEWS</div>` : ''}
        </div>
        <div class="portal-price">
          ₹${formatINR(price)}
          ${offer ? `<del>₹${formatINR(product.price)}</del>` : product.mrp > product.price ? `<del>₹${formatINR(product.mrp)}</del>` : ''}
        </div>
      </div>

      <div class="portal-product-buy">
        <span class="portal-product-size">
          ${safe(product.size || '')}
          ${offer ? `<span>${safe(offer.code)} ACTIVE</span>` : ''}
        </span>
        <button class="portal-add" type="button" data-add="${safe(product.id)}" aria-label="Add ${safe(product.name)} to cart">
          ADD TO CART <span>+</span>
        </button>
      </div>
    </div>
  </article>`;
}

function openProduct(productId) {
  const product = products.find(item => item.id === productId);
  if (!product) return;
  const { offer, price } = productPrice(product);
  const imgSrc = productImageFor(product);
  const reviews = product.reviewsPreview || [];
  const faqs = product.faqs || [];
  const benefits = product.benefits || [];

  document.getElementById('dialogContent').innerHTML = `
    <div class="portal-dialog-grid">
      <div class="portal-dialog-art">
        <img src="${imgSrc}" alt="${safe(product.name)} bottle">
      </div>
      <div class="portal-dialog-info">
        <span class="portal-kicker portal-kicker--dark">${safe(product.size || 'SMALL BATCH')} // DAILY BREW</span>
        <h2 id="dialogTitle">${safe(product.name)}</h2>
        ${product.rating ? `<div class="product-rating-line"><b>${stars(product.rating)}</b> &nbsp;${safe(product.rating)} / 5 · ${safe(product.reviews || 0)} reviews</div>` : ''}
        <p>${safe(product.description || '')}</p>
        ${offer ? `<p class="detail-line"><b>${safe(offer.discountPercent)}% off</b> with code <code>${safe(offer.code)}</code> while this offer is active.</p>` : ''}
        <button class="portal-add" type="button" data-add="${safe(product.id)}">ADD TO CART <span>↗</span> · ₹${formatINR(price)}</button>
        <h3>LAB NOTES</h3>
        ${benefits.length ? `<p class="detail-line">${benefits.map(safe).join(' · ')}</p>` : ''}
        ${product.ingredients ? `<p class="detail-line"><b>Ingredients:</b> ${safe(product.ingredients)}</p>` : ''}
        ${product.serving ? `<p class="detail-line"><b>How to serve:</b> ${safe(product.serving)}</p>` : ''}
        ${faqs.length ? `<details><summary>FREQUENTLY ASKED QUESTIONS</summary>${faqs.map(item => `<p><b>${safe(item.q)}</b><br>${safe(item.a)}</p>`).join('')}</details>` : ''}
        ${reviews.length ? `<div class="review-snippet"><b>${safe(reviews[0].name || 'DAILY BREW CUSTOMER')} // VERIFIED SIPPER</b><p>“${safe(reviews[0].text || '')}”</p></div>` : ''}
      </div>
    </div>`;

  const mobileBar = document.getElementById('mobileAddBar');
  if (mobileBar) {
    mobileBar.innerHTML = `<span>₹${formatINR(price)}</span><button class="portal-add" type="button" data-add="${safe(product.id)}">ADD TO CART <span>+</span></button>`;
    mobileBar.hidden = false;
  }
  document.getElementById('productDialog').showModal();
}

function updateBag() {
  const count = [...bag.values()].reduce((sum, row) => sum + row.quantity, 0);
  document.getElementById('bagCount').textContent = count;
  document.getElementById('bagDialogCount').textContent = `(${count})`;

  const lines = [...bag.entries()].map(([id, row]) => {
    const product = products.find(item => item.id === id);
    if (!product) return '';
    const { price } = productPrice(product);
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

  document.getElementById('bagItems').innerHTML = lines || '<p class="bag-empty">Your capsule is empty. Add a six-pack from the Flavour Dimension.</p>';

  const subtotal = [...bag.entries()].reduce((sum, [id, row]) => {
    const product = products.find(item => item.id === id);
    return sum + (product ? productPrice(product).price * row.quantity : 0);
  }, 0);
  document.getElementById('bagSubtotal').textContent = `₹${formatINR(subtotal)}`;
  persistBag();
}

function addToBag(productId) {
  const product = products.find(item => item.id === productId);
  if (!product) return;
  const current = bag.get(productId);
  bag.set(productId, { quantity: (current?.quantity || 0) + 1 });
  updateBag();
  toast(`${product.name} added to your cart.`);
}

// --- 3D Scenes ---
const hero3d = initHeroPortal3D(document.getElementById('heroCanvas'));
const reactor3d = initCoffeeReactor3D(document.getElementById('reactorCanvas'));
const orb3d = initBrewBuddyOrb3D(document.getElementById('buddyOrbCanvas'));
initFinalPortal3D(document.getElementById('finalCanvas'));

// --- Brew Buddy AI Chat ---
function setOrbMood(mood, labelText) {
  orb3d?.state?.setMood?.(mood);
  const caption = document.getElementById('orbStatusLabel');
  const modelTag = document.getElementById('chatModelTag');
  if (caption && labelText) caption.textContent = labelText;
  if (modelTag) {
    modelTag.textContent = mood === 'thinking' ? 'THINKING…' : mood === 'error' ? 'OFFLINE' : 'READY';
  }
}

function addChatMessage(text, role, extraClass = '') {
  const node = document.createElement('div');
  node.className = `portal-chat-message ${role === 'user' ? 'portal-chat-message--user' : 'portal-chat-message--bot'}${extraClass ? ` ${extraClass}` : ''}`;
  node.textContent = text;
  const box = document.getElementById('chatMessages');
  box.append(node);
  node.scrollIntoView({ block: 'nearest', behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  return node;
}

async function askBrewBuddy(questionText) {
  const form = document.getElementById('buddyForm');
  const input = document.getElementById('buddyQuestion');
  const button = form.querySelector('button');
  const question = String(questionText || '').trim();
  if (!question || button.disabled) return;

  addChatMessage(question, 'user');
  input.value = '';
  button.disabled = true;
  setOrbMood('thinking', 'BREW BUDDY // PROCESSING');
  const pending = addChatMessage('Synthesizing from Daily Brew knowledge base…', 'bot', 'portal-chat-message--pending');

  try {
    const response = await fetch('/api/brew-buddy', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question })
    });
    const payload = await response.json();
    pending.remove();

    if (response.ok) {
      addChatMessage(payload.answer || 'I couldn’t find an answer for that just yet.', 'bot');
      setOrbMood('reply', 'BREW BUDDY // ANSWER TRANSMITTED');
      setTimeout(() => setOrbMood('idle', 'BREW BUDDY // IDLE ORBIT'), 2200);
    } else {
      addChatMessage(payload.error || 'Brew Buddy is having trouble connecting. Try again in a moment.', 'bot', 'portal-chat-message--error');
      setOrbMood('error', 'BREW BUDDY // CONNECTION ERROR');
    }
  } catch {
    pending.remove();
    addChatMessage('I couldn’t reach Brew Buddy just now. Check your connection and try again.', 'bot', 'portal-chat-message--error');
    setOrbMood('error', 'BREW BUDDY // CONNECTION ERROR');
  } finally {
    button.disabled = false;
    input.focus();
  }
}

document.getElementById('buddyForm').addEventListener('submit', event => {
  event.preventDefault();
  askBrewBuddy(document.getElementById('buddyQuestion').value);
});

document.querySelectorAll('[data-prompt]').forEach(chip => {
  chip.addEventListener('click', () => {
    askBrewBuddy(chip.dataset.prompt);
  });
});

// --- Reactor Stage Synchronization ---
const REACTOR_TELEMETRY = [
  { code: 'PHASE 01 / 05', name: 'RAW COFFEE BEANS', temp: '22°C · UNROASTED ORIGIN' },
  { code: 'PHASE 02 / 05', name: 'ROASTING', temp: '205°C · CARAMELIZATION' },
  { code: 'PHASE 03 / 05', name: 'GRINDING', temp: 'COARSE BURR · UNIFORM FLOW' },
  { code: 'PHASE 04 / 05', name: 'BREWING', temp: '4°C · 12H SLOW COLD STEEP' },
  { code: 'PHASE 05 / 05', name: 'FINAL CUP', temp: 'CHILLED · READY TO POUR' }
];

function setActiveReactorStage(stageIdx) {
  const clamped = Math.max(0, Math.min(4, Math.round(stageIdx)));
  document.querySelectorAll('.brew-stage').forEach((el, idx) => {
    const active = idx === clamped;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const info = REACTOR_TELEMETRY[clamped];
  if (info) {
    document.getElementById('reactorPhaseCode').textContent = info.code;
    document.getElementById('reactorPhaseName').textContent = info.name;
    document.getElementById('reactorPhaseTemp').textContent = info.temp;
  }
}

document.querySelectorAll('.brew-stage').forEach(el => {
  const activate = () => {
    const idx = Number(el.dataset.stage || 0);
    setActiveReactorStage(idx);
    reactor3d?.state?.setStage?.(idx);
    if (REDUCED_MOTION) reactor3d?.renderOnce?.();
  };
  el.addEventListener('click', activate);
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate();
    }
  });
});

// --- Desktop Cursor Aura, Magnetic CTA & 3D Product Card Tilt ---
if (FINE_POINTER && !REDUCED_MOTION) {
  document.body.classList.add('has-pointer');
  const aura = document.getElementById('cursorAura');
  window.addEventListener('pointermove', e => {
    if (aura) {
      aura.style.left = `${e.clientX}px`;
      aura.style.top = `${e.clientY}px`;
    }
  }, { passive: true });

  document.querySelectorAll('.magnetic').forEach(btn => {
    btn.addEventListener('pointermove', e => {
      const r = btn.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * 0.2;
      const y = (e.clientY - r.top - r.height / 2) * 0.2;
      btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.transform = '';
    });
  });
}

function bindProductCardTilt() {
  if (!FINE_POINTER || REDUCED_MOTION) return;
  document.querySelectorAll('.portal-product-open').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      const rx = (0.5 - ny) * 9;
      const ry = (nx - 0.5) * 10;
      card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      card.style.setProperty('--px', `${(nx * 100).toFixed(1)}%`);
      card.style.setProperty('--py', `${(ny * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

// --- GSAP + ScrollTrigger Animations ---
function initGSAPMotion() {
  if (REDUCED_MOTION || typeof window.gsap === 'undefined') return;
  const { gsap, ScrollTrigger } = window;
  if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  // Hero entrance choreography
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.from('.portal-hero .portal-kicker', { y: 18, opacity: 0, duration: 0.6 })
    .from('.hero-headline .line > span', { yPercent: 110, opacity: 0, duration: 0.8, stagger: 0.1 }, '-=0.35')
    .from('.hero-sub', { y: 18, opacity: 0, duration: 0.6 }, '-=0.45')
    .from('.portal-hero-actions', { y: 18, opacity: 0, duration: 0.55 }, '-=0.35')
    .from('.hero-footnote', { opacity: 0, duration: 0.5 }, '-=0.3')
    .from('.portal-stage', { scale: 0.92, opacity: 0, duration: 0.9 }, 0.15);

  if (!ScrollTrigger) return;

  // Hero 3D Scroll Parallax
  ScrollTrigger.create({
    trigger: '.portal-hero',
    start: 'top top',
    end: 'bottom top',
    scrub: true,
    onUpdate: self => hero3d?.state?.setScrollProgress?.(self.progress)
  });

  // Coffee Reactor ScrollTrigger driving 3D transformation stages 0 -> 4
  ScrollTrigger.create({
    trigger: '#reactor',
    start: 'top 65%',
    end: 'bottom 45%',
    scrub: 0.4,
    onUpdate: self => {
      const stageFloat = self.progress * 4;
      reactor3d?.state?.setStage?.(stageFloat);
      setActiveReactorStage(Math.round(stageFloat));
    }
  });

  // Story image reveal
  gsap.from('.story-media img', {
    scale: 1.12,
    duration: 1.1,
    ease: 'power2.out',
    scrollTrigger: { trigger: '.story-section', start: 'top 75%', once: true }
  });
}

// --- Mobile Drawer & Floating Brew Buddy Button ---
const menuToggle = document.getElementById('menuToggle');
const mobileDrawer = document.getElementById('mobileDrawer');
function closeDrawer() {
  mobileDrawer.hidden = true;
  menuToggle.setAttribute('aria-expanded', 'false');
}
menuToggle?.addEventListener('click', () => {
  const open = mobileDrawer.hidden;
  mobileDrawer.hidden = !open;
  menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.querySelectorAll('[data-drawer-link]').forEach(link => link.addEventListener('click', closeDrawer));
document.getElementById('mobileCartBtn')?.addEventListener('click', () => {
  closeDrawer();
  updateBag();
  document.getElementById('bagDialog').showModal();
});

const floatingBtn = document.getElementById('floatingBuddyBtn');
floatingBtn?.addEventListener('click', () => {
  document.getElementById('buddy')?.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  setTimeout(() => document.getElementById('buddyQuestion')?.focus({ preventScroll: true }), 450);
});
if (floatingBtn && 'IntersectionObserver' in window) {
  const buddySection = document.getElementById('buddy');
  if (buddySection) {
    new IntersectionObserver(
      entries => floatingBtn.classList.toggle('is-hidden', entries[0]?.isIntersecting),
      { threshold: 0.2 }
    ).observe(buddySection);
  }
}

// --- Global Click Delegation & Dialog Controls ---
document.addEventListener('click', event => {
  const productBtn = event.target.closest('[data-product]');
  if (productBtn) openProduct(productBtn.dataset.product);

  const addBtn = event.target.closest('[data-add]');
  if (addBtn) addToBag(addBtn.dataset.add);

  const cartAction = event.target.closest('[data-cart-action]');
  if (cartAction) {
    const id = cartAction.dataset.id;
    const row = bag.get(id);
    if (cartAction.dataset.cartAction === 'remove' || (cartAction.dataset.cartAction === 'minus' && row?.quantity <= 1)) {
      bag.delete(id);
    } else if (row) {
      row.quantity += cartAction.dataset.cartAction === 'plus' ? 1 : -1;
    }
    updateBag();
  }
});

document.getElementById('dialogClose').addEventListener('click', () => document.getElementById('productDialog').close());
document.getElementById('productDialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
document.getElementById('productDialog').addEventListener('close', () => {
  const bar = document.getElementById('mobileAddBar');
  if (bar) bar.hidden = true;
});

document.getElementById('bagButton').addEventListener('click', () => {
  updateBag();
  document.getElementById('bagDialog').showModal();
});
document.getElementById('bagClose').addEventListener('click', () => document.getElementById('bagDialog').close());
document.getElementById('bagDialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// --- Load Real Product & Offer Data ---
Promise.all([
  fetch('/data/products.json').then(r => { if (!r.ok) throw new Error('Products unavailable'); return r.json(); }),
  fetch('/data/offers.json').then(r => { if (!r.ok) throw new Error('Offers unavailable'); return r.json(); })
])
  .then(([productData, offerData]) => {
    products = productData.products || [];
    offers = offerData.offers || [];

    const currentOffer = offers.find(
      offer => new Date(offer.startsAt) <= offerPreviewTime && offerPreviewTime < new Date(offer.endsAt)
    );
    if (currentOffer) {
      document.getElementById('offerTitle').textContent = currentOffer.title;
      document.getElementById('offerDescription').textContent = currentOffer.description;
      document.getElementById('offerCode').textContent = currentOffer.code;
      document.getElementById('offerBanner').hidden = false;
      document.getElementById('offerFallback').hidden = true;
    } else {
      document.getElementById('offerBanner').hidden = true;
      document.getElementById('offerFallback').hidden = false;
    }

    document.getElementById('productGrid').innerHTML = products.map(productCard).join('');
    bindProductCardTilt();
    updateBag();

    if (!REDUCED_MOTION && typeof window.gsap !== 'undefined') {
      window.gsap.from('.portal-product', {
        y: 36,
        opacity: 0,
        duration: 0.75,
        stagger: 0.14,
        ease: 'power3.out',
        scrollTrigger: window.ScrollTrigger ? { trigger: '#shop', start: 'top 78%', once: true } : undefined
      });
    }
  })
  .catch(() => {
    document.getElementById('productGrid').innerHTML = '<p class="portal-loading">Unable to load the coffee menu right now. Please refresh to try again.</p>';
  });

initGSAPMotion();
