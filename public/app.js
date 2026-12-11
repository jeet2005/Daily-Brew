import { BeanPhysics } from '/js/bean-universe.js';
import { createRealisticBeanCollection } from '/js/bean-sprites.js';
import { EspressoTransition } from '/js/espresso-transition.js';
import { BeanParticleSystem } from '/js/bean-particles.js';
import { InteractiveMenu } from '/js/interactive-menu.js';
import { CoffeeMascot } from '/js/coffee-mascot.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function toast(message) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 2400);
}

// 1. Global Every-Click Coffee Physics System (Pooled Rigid-Body Bean Pool)
const particles = new BeanParticleSystem(document.getElementById('beanParticleCanvas'));

// 2. Opening Sequence: Sea of Realistic Beans -> Finger Sweep -> Powder-Traced "daily brew" -> Physical Spill
const openingSection = document.getElementById('openingSection');
const openingControls = document.getElementById('openingControls');
const openingPhaseLabel = document.getElementById('openingPhaseLabel');

const PHASE_LABELS = {
  beans: 'DRAG ACROSS THE BEANS',
  clearing: 'SWEEPING BEANS ASIDE…',
  tracing: 'TRACING DAILY BREW IN COFFEE POWDER…',
  spill: 'SPILLING BEANS ACROSS THE TABLE…',
  settled: 'READY TO EXPLORE'
};

const beanPhysics = new BeanPhysics(document.getElementById('openingCanvas'), {
  onPhaseChange(phase) {
    if (openingPhaseLabel) {
      openingPhaseLabel.textContent = PHASE_LABELS[phase] || '';
    }
    if (phase === 'settled') {
      openingSection.classList.add('is-cup-ready');
      openingControls?.classList.add('is-hidden');
    } else {
      openingSection.classList.remove('is-cup-ready');
      openingControls?.classList.remove('is-hidden');
    }
  }
});

document.getElementById('tipTableBtn')?.addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  particles.scatter(r.left + r.width / 2, r.top, 10);
  beanPhysics.triggerSpill();
});

document.getElementById('replayOpeningBtn')?.addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  particles.scatter(r.left + r.width / 2, r.top + r.height / 2, 10);
  beanPhysics.replay();
});

// 3. Espresso Split Transition
const espressoTransition = new EspressoTransition({
  puddlePath: document.getElementById('espressoPuddlePath'),
  cremaPath: document.getElementById('espressoCremaPath'),
  droplets: [...document.querySelectorAll('.espresso-drop')]
});

// 4. Interactive Coffee Menu & Cart
const menu = new InteractiveMenu({
  gridEl: document.getElementById('productGrid'),
  bagCountEl: document.getElementById('bagCount'),
  bagDialogCountEl: document.getElementById('bagDialogCount'),
  bagItemsEl: document.getElementById('bagItems'),
  bagSubtotalEl: document.getElementById('bagSubtotal'),
  offerBannerEl: document.getElementById('offerBanner'),
  offerFallbackEl: document.getElementById('offerFallback'),
  dialogEl: document.getElementById('productDialog'),
  dialogContentEl: document.getElementById('dialogContent'),
  mobileAddBarEl: document.getElementById('mobileAddBar'),
  bagDialogEl: document.getElementById('bagDialog'),
  bagButtonEl: document.getElementById('bagButton'),
  particles,
  toast
});
menu.load();

// 5. Brew Buddy Coffee-Bean Mascot & Real Groq AI Integration
new CoffeeMascot({
  mascotWrapEl: document.getElementById('mascotStage'),
  pupilsEl: [...document.querySelectorAll('.mascot-pupil')],
  eyelidsEl: [...document.querySelectorAll('.mascot-lid')],
  formEl: document.getElementById('buddyForm'),
  inputEl: document.getElementById('buddyQuestion'),
  messagesEl: document.getElementById('chatMessages'),
  statusTagEl: document.getElementById('buddyStatusTag'),
  particles
});

// 6. Populate Final Section with Realistic Procedural Bean Cutouts
const finalBeansWrap = document.getElementById('finalScatteredBeans');
if (finalBeansWrap) {
  const urls = createRealisticBeanCollection(6).map(s => s.canvas.toDataURL());
  finalBeansWrap.innerHTML = urls
    .map((src, i) => `<img class="scatter-bean-img sb-${i + 1}" src="${src}" alt="" aria-hidden="true">`)
    .join('');
}

// 7. Hook Every-Click Coffee Physics System to Logo, Nav, Cart & Dialogs
document.getElementById('brandLogo')?.addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  particles.gatherCircle(r.left + r.width / 2, r.top + r.height / 2, 12);
});

document.querySelectorAll('[data-nav-scatter]').forEach(link => {
  link.addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    particles.scatter(r.left + r.width / 2, r.top + r.height / 2, 10);
  });
});

document.addEventListener('click', (event) => {
  const productBtn = event.target.closest('[data-product]');
  if (productBtn) menu.openProduct(productBtn.dataset.product, productBtn);

  const addBtn = event.target.closest('[data-add]');
  if (addBtn) menu.addToBag(addBtn.dataset.add, addBtn);

  const cartAction = event.target.closest('[data-cart-action]');
  if (cartAction) menu.handleCartAction(cartAction.dataset.cartAction, cartAction.dataset.id, cartAction);
});

// Dialog & Mobile Drawer Controls
document.getElementById('dialogClose')?.addEventListener('click', () => document.getElementById('productDialog').close());
document.getElementById('productDialog')?.addEventListener('click', e => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});
document.getElementById('productDialog')?.addEventListener('close', () => {
  const bar = document.getElementById('mobileAddBar');
  if (bar) bar.hidden = true;
});

document.getElementById('bagButton')?.addEventListener('click', () => {
  menu.updateBag();
  document.getElementById('bagDialog').showModal();
});
document.getElementById('bagClose')?.addEventListener('click', () => document.getElementById('bagDialog').close());
document.getElementById('bagDialog')?.addEventListener('click', e => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});

const menuToggle = document.getElementById('menuToggle');
const mobileDrawer = document.getElementById('mobileDrawer');
const closeDrawer = () => {
  mobileDrawer.hidden = true;
  menuToggle?.setAttribute('aria-expanded', 'false');
};
menuToggle?.addEventListener('click', () => {
  const open = mobileDrawer.hidden;
  mobileDrawer.hidden = !open;
  menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.querySelectorAll('[data-drawer-link]').forEach(a => a.addEventListener('click', closeDrawer));
document.getElementById('mobileCartBtn')?.addEventListener('click', () => {
  closeDrawer();
  menu.updateBag();
  document.getElementById('bagDialog').showModal();
});

// 8. GSAP ScrollTrigger Choreography
if (!REDUCED_MOTION && typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  // Trigger bean spill if user scrolls early + scrub organic espresso transition
  ScrollTrigger.create({
    trigger: '#openingSection',
    start: 'top top',
    end: 'bottom top',
    scrub: 0.25,
    onUpdate(self) {
      if (self.progress > 0.08 && beanPhysics.phase !== 'spill' && beanPhysics.phase !== 'settled') {
        beanPhysics.triggerSpill();
      }
      espressoTransition.update(self.progress);
    }
  });

  // Gentle parallax on Brand Story photo
  gsap.to('.story-photo-card', {
    y: -24,
    rotation: -1.5,
    scrollTrigger: { trigger: '#story', start: 'top bottom', end: 'bottom top', scrub: true }
  });

  // Scattered beans subtle float in Final Spill section
  gsap.to('.scatter-bean-img', {
    y: -18,
    stagger: 0.08,
    scrollTrigger: { trigger: '#final', start: 'top bottom', end: 'bottom bottom', scrub: true }
  });
}
