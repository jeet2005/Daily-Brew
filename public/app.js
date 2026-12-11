import { IntroExperience } from '/js/intro-experience.js';
import { HomeBeanCup } from '/js/home-cup.js';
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

// 1. Global Pooled Rigid-Body Bean Pool
const particles = new BeanParticleSystem(document.getElementById('beanParticleCanvas'));

// 2. PART 2: Distinct Home Hero Bean-Made Coffee Cup
// Breaking the cup scatters its beans across the page and reveals the discount code + "Bring Back Cup" control.
const homeCupStage = document.getElementById('homeCupStage');
const breakCupBtn = document.getElementById('breakCupBtn');
const bringBackCupBtn = document.getElementById('bringBackCupBtn');
const homeCup = new HomeBeanCup(document.getElementById('homeCupCanvas'), {
  onScatter(cx, cy, exportedBeans) {
    homeCupStage?.classList.add('is-revealed');
    if (breakCupBtn) breakCupBtn.hidden = true;
    if (bringBackCupBtn) bringBackCupBtn.hidden = false;
    // Transfer ALL real cup beans directly onto the full-viewport canvas (zero div confinement)
    particles.spillFullPage(exportedBeans);
  }
});

breakCupBtn?.addEventListener('click', (e) => {
  const r = document.getElementById('homeCupCanvas')?.getBoundingClientRect();
  const cx = r ? r.left + r.width / 2 : e.clientX;
  const cy = r ? r.top + r.height / 2 : e.clientY;
  homeCup.scatterPermanently(cx, cy);
});

bringBackCupBtn?.addEventListener('click', () => {
  homeCupStage?.classList.remove('is-revealed');
  if (bringBackCupBtn) bringBackCupBtn.hidden = true;
  if (breakCupBtn) breakCupBtn.hidden = false;
  const r = homeCupStage?.getBoundingClientRect();
  if (r) particles.gatherCircle(r.left + r.width / 2, r.top + r.height / 2, 10);
  homeCup.init();
});

// 3. PART 1: Dedicated Full-Screen Intro
const intro = new IntroExperience({
  overlayEl: document.getElementById('introOverlay'),
  canvasEl: document.getElementById('introCanvas'),
  phaseLabelEl: document.getElementById('introPhaseLabel'),
  onComplete() {
    homeCup.triggerFallIn();
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  }
});

document.getElementById('skipIntroBtn')?.addEventListener('click', () => {
  intro.triggerSpill();
});

// 4. Espresso Split Transition (scroll from Home Hero into Menu)
const espressoTransition = new EspressoTransition({
  puddlePath: document.getElementById('espressoPuddlePath'),
  cremaPath: document.getElementById('espressoCremaPath'),
  droplets: [...document.querySelectorAll('.espresso-drop')]
});

// 5. Interactive Coffee Menu & Cart (also populates handwritten discount code behind cup)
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

// 6. Floating Brew Buddy Chatbot & Groq AI Integration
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

const buddyPopup = document.getElementById('buddyPopup');
const floatingBuddyBtn = document.getElementById('floatingBuddyBtn');
const closeBuddyBtn = document.getElementById('closeBuddyBtn');

function openBuddyPopup() {
  if (!buddyPopup) return;
  buddyPopup.hidden = false;
  floatingBuddyBtn?.classList.add('is-hidden');
  floatingBuddyBtn?.setAttribute('aria-expanded', 'true');
  const rect = buddyPopup.getBoundingClientRect();
  particles.orbit(rect.left + 40, rect.top + 34, 48, 8);
  setTimeout(() => document.getElementById('buddyQuestion')?.focus(), 120);
}

function closeBuddyPopup() {
  if (!buddyPopup) return;
  buddyPopup.hidden = true;
  floatingBuddyBtn?.classList.remove('is-hidden');
  floatingBuddyBtn?.setAttribute('aria-expanded', 'false');
}

floatingBuddyBtn?.addEventListener('click', openBuddyPopup);
closeBuddyBtn?.addEventListener('click', closeBuddyPopup);
document.querySelectorAll('[data-open-buddy]').forEach(el => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    openBuddyPopup();
  });
});

// 7. Populate Hero Depth Bokeh Beans + Final Section Scattered Beans
const beanUrls = createRealisticBeanCollection(6).map(s => s.canvas.toDataURL());
const heroDepthWrap = document.getElementById('heroDepthBeans');
if (heroDepthWrap) {
  heroDepthWrap.innerHTML = [
    `<img class="depth-bean db-tl" src="${beanUrls[0]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-tr" src="${beanUrls[2]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-tm" src="${beanUrls[3]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-rm" src="${beanUrls[5]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-bl" src="${beanUrls[4]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-bc" src="${beanUrls[1]}" alt="" aria-hidden="true">`,
    `<img class="depth-bean db-br" src="${beanUrls[2]}" alt="" aria-hidden="true">`
  ].join('');
}
const finalBeansWrap = document.getElementById('finalScatteredBeans');
if (finalBeansWrap) {
  finalBeansWrap.innerHTML = beanUrls
    .map((src, i) => `<img class="scatter-bean-img sb-${i + 1}" src="${src}" alt="" aria-hidden="true">`)
    .join('');
}

// Sticky nav frosted backdrop on scroll
const navEl = document.querySelector('.tactile-nav');
window.addEventListener('scroll', () => {
  navEl?.classList.toggle('is-scrolled', window.scrollY > 28);
}, { passive: true });

// 8. Click-Anywhere Bean Scatter + Specific Action Interactions
document.addEventListener('pointerdown', (e) => {
  if (document.body.classList.contains('intro-active')) return;
  if (e.target.closest('#homeCupCanvas') || e.target.closest('input, textarea')) return;
  particles.scatter(e.clientX, e.clientY, 10);
});

document.getElementById('brandLogo')?.addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  particles.gatherCircle(r.left + r.width / 2, r.top + r.height / 2, 12);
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

// 9. GSAP ScrollTrigger Choreography
if (!REDUCED_MOTION && typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  ScrollTrigger.create({
    trigger: '#home',
    start: 'top top',
    end: 'bottom top',
    scrub: 0.25,
    onUpdate(self) {
      espressoTransition.update(self.progress);
    }
  });

  gsap.to('.story-photo-card', {
    y: -24,
    rotation: -1.5,
    scrollTrigger: { trigger: '#story', start: 'top bottom', end: 'bottom top', scrub: true }
  });

  gsap.to('.scatter-bean-img', {
    y: -18,
    stagger: 0.08,
    scrollTrigger: { trigger: '#final', start: 'top bottom', end: 'bottom bottom', scrub: true }
  });
}
