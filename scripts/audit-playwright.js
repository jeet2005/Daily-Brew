const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const { createAppServer } = require('../server');
const { clearRuntimeOrders } = require('../src/orders');
const { connectMongo, getMongoState, collections, closeMongo } = require('../src/mongo');

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false, hasTouch: false },
  { name: 'mobile', width: 375, height: 812, isMobile: true, hasTouch: true }
];

async function runAxeAudit(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  if (results.violations.length > 0) {
    const formatted = results.violations.map(
      v => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodes -> ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')})`
    );
    return { label, passed: false, violations: formatted };
  }
  return { label, passed: true, violations: [] };
}

async function runScreenReaderAudit(page, label) {
  const snapshot = await page.locator('body').ariaSnapshot();
  const audit = await page.evaluate(() => {
    const h1Count = document.querySelectorAll('h1').length;
    const hasMain = Boolean(document.querySelector('main, [role="main"]'));
    const hasNav = Boolean(document.querySelector('nav, [role="navigation"]'));
    const hasHeader = Boolean(document.querySelector('header, [role="banner"]'));
    const hasFooter = Boolean(document.querySelector('footer, [role="contentinfo"]'));

    const controls = [...document.querySelectorAll('a[href], button, input, textarea, select')].filter(el => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      if (el.closest('[hidden], dialog:not([open])')) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    const unlabeled = [];
    for (const el of controls) {
      const id = el.getAttribute('id');
      const hasForLabel = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim()) : false;
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      const ariaLabelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      const text = (el.textContent || el.value || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      if (!hasForLabel && !ariaLabel && !ariaLabelledBy && !text && !title) {
        unlabeled.push(`${el.tagName.toLowerCase()}#${id || el.className}`);
      }
    }

    const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    return { h1Count, hasMain, hasNav, hasHeader, hasFooter, controlCount: controls.length, unlabeled, overflowPx };
  });

  const issues = [];
  if (audit.h1Count !== 1) issues.push(`expected 1 h1, found ${audit.h1Count}`);
  if (!audit.hasMain) issues.push('missing <main> landmark');
  if (!audit.hasNav) issues.push('missing <nav> landmark');
  if (!audit.hasHeader) issues.push('missing <header> landmark');
  if (!audit.hasFooter) issues.push('missing <footer> landmark');
  if (audit.unlabeled.length > 0) issues.push(`unlabeled visible controls: ${audit.unlabeled.join(', ')}`);
  if (audit.overflowPx > 2) issues.push(`horizontal overflow of ${audit.overflowPx}px`);
  if (!snapshot || snapshot.trim().length < 20) issues.push('ARIA snapshot unexpectedly empty');

  return {
    label,
    passed: issues.length === 0,
    issues,
    controlCount: audit.controlCount,
    overflowPx: audit.overflowPx
  };
}

async function detectBrowsers() {
  // Prevent sandbox/system HTTP_PROXY from intercepting loopback 127.0.0.1 traffic in WebKit/Firefox
  for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy']) {
    delete process.env[key];
  }

  const candidates = [
    { name: 'chrome', launcher: chromium, options: { channel: 'chrome', headless: true, timeout: 30_000 } },
    { name: 'firefox', launcher: firefox, options: { headless: true, timeout: 30_000 } },
    { name: 'webkit', launcher: webkit, options: { headless: true, timeout: 30_000 } }
  ];
  const ready = [];
  for (const c of candidates) {
    console.log(`Probing ${c.name}...`);
    try {
      const browser = await c.launcher.launch(c.options);
      const version = browser.version();
      await browser.close();
      ready.push({ ...c, version });
    } catch (err) {
      console.warn(`Skipping ${c.name}: ${err.message.split('\n')[0]}`);
    }
  }
  return ready;
}

async function auditBrowserViewport(browser, browserName, baseUrl, viewport, phoneSeed) {
  console.log(`Running ${browserName}/${viewport.name}...`);
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch
  });
  // Abort external requests (e.g. Google Fonts) quickly when running offline/sandboxed
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, route => route.abort());
  const page = await context.newPage();
  const pageErrors = [];
  const server5xx = [];
  page.on('pageerror', err => pageErrors.push(err.message));
  page.on('response', res => {
    if (res.status() >= 500 && !res.url().includes('/api/brew-buddy')) server5xx.push(`${res.status()} ${res.url()}`);
  });

  const axeResults = [];
  const srResults = [];

  // 1. Storefront (/)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  const skipBtn = page.locator('#skipIntroBtn');
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
  }
  await page.waitForSelector('.menu-card', { timeout: 10_000 });

  // Verify handwritten discount SVG is completely hidden before cup bean spill, then reveals after click
  const beforeReveal = await page.locator('#handwrittenDiscount').evaluate(el => {
    const s = getComputedStyle(el);
    return { opacity: s.opacity, visibility: s.visibility };
  });
  assert.equal(beforeReveal.visibility, 'hidden', 'Handwritten discount SVG must never show before cup spill');
  assert.equal(beforeReveal.opacity, '0', 'Handwritten discount SVG opacity must be 0 before cup spill');

  srResults.push(await runScreenReaderAudit(page, `${browserName}/${viewport.name} storefront`));
  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} storefront`));

  await page.locator('#breakCupBtn').click();
  await page.waitForSelector('#homeCupStage.is-revealed', { timeout: 5_000 });
  const afterRevealVis = await page.locator('#handwrittenDiscount').evaluate(el => getComputedStyle(el).visibility);
  assert.equal(afterRevealVis, 'visible', 'Handwritten discount SVG should become visible after cup spill');
  await page.locator('#bringBackCupBtn').click();
  await page.waitForSelector('#homeCupStage:not(.is-revealed)', { timeout: 5_000 });
  await page.waitForSelector('#breakCupBtn:not([hidden])', { timeout: 5_000 });

  // Open product detail modal to verify full benefits, ingredients, serving, FAQs & reviews render cleanly on click
  await page.locator('.menu-card [data-product="classic-cold-brew-6"]').first().click();
  await page.waitForSelector('#productDialog[open]', { timeout: 5_000 });
  const modalText = await page.locator('#dialogContent').innerText();
  assert.match(modalText, /INGREDIENTS/i);
  assert.match(modalText, /HOW TO SERVE/i);
  assert.match(modalText, /CUSTOMER REVIEWS/i);
  await page.click('#dialogClose');

  // Interactive Checkout + BREW15 server verification
  const addBtn = page.locator('.menu-card [data-add="classic-cold-brew-6"]').first();
  await addBtn.click();
  await page.locator('#bagButton').click();
  await page.waitForSelector('#bagDialog[open]');

  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} cart-dialog`));
  srResults.push(await runScreenReaderAudit(page, `${browserName}/${viewport.name} cart-dialog`));

  const testPhone = `98${phoneSeed}`;
  await page.fill('#checkoutName', 'Audit Customer');
  await page.fill('#checkoutPhone', testPhone);
  await page.fill('#checkoutPincode', '560034');
  await page.fill('#checkoutPromo', 'BREW15');
  await page.click('#placeOrderBtn');

  await page.waitForSelector('#checkoutReceipt:not([hidden])', { timeout: 10_000 });
  const receiptText = await page.locator('#checkoutReceipt').innerText();
  assert.match(receiptText, /DB\d+/);
  assert.match(receiptText, /459/);

  await page.click('#bagClose');

  // Floating Brew Buddy test (including compact header geometry so close button & mascot never clip/expand)
  await page.click('#floatingBuddyBtn');
  await page.waitForSelector('#buddyPopup:not([hidden])');
  const buddyBox = await page.locator('#buddyPopup').boundingBox();
  const mascotBox = await page.locator('#mascotStage').boundingBox();
  const closeBox = await page.locator('#closeBuddyBtn').boundingBox();
  assert.ok(mascotBox && mascotBox.height <= 64, `Expected compact mascot header height <= 64px, got ${mascotBox?.height}`);
  assert.ok(
    buddyBox && closeBox && closeBox.x + closeBox.width <= buddyBox.x + buddyBox.width + 1,
    'Expected close button strictly inside #buddyPopup'
  );
  const zOrderOk = await page.evaluate(() => {
    const popupZ = Number(getComputedStyle(document.getElementById('buddyPopup')).zIndex) || 0;
    const canvasZ = Number(getComputedStyle(document.getElementById('beanParticleCanvas')).zIndex) || 0;
    return popupZ > canvasZ;
  });
  assert.ok(zOrderOk, 'Expected #buddyPopup z-index above #beanParticleCanvas');
  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} brew-buddy-popup`));
  await page.fill('#buddyQuestion', 'Where is my order?');
  await page.click('#buddyForm button[type="submit"]');
  await page.waitForSelector('.buddy-msg--bot >> nth=1', { timeout: 10_000 });
  await page.click('#closeBuddyBtn');

  // 2. Support Desk (/support.html): Auth Gate + RBAC + Cursor Pagination
  await page.goto(`${baseUrl}/support.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#deskAuthGate:not([hidden])');

  srResults.push(await runScreenReaderAudit(page, `${browserName}/${viewport.name} support-auth`));
  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} support-auth`));

  // Verify customer role is blocked from ticket queue (403 RBAC)
  await page.fill('#authUsername', 'customer');
  await page.fill('#authPassword', 'brew-sip-demo');
  await page.click('#deskLoginForm button[type="submit"]');
  await page.waitForSelector('#authError:not([hidden])', { timeout: 10_000 });
  const rbacErr = await page.locator('#authError').innerText();
  assert.match(rbacErr, /support or admin role required/i);

  // Sign in as support agent
  await page.fill('#authUsername', 'support');
  await page.fill('#authPassword', 'brew-desk-demo');
  await page.click('#deskLoginForm button[type="submit"]');
  await page.waitForSelector('#deskWorkspace:not([hidden])', { timeout: 25_000 });
  await page.waitForSelector('#orderList .order-row', { timeout: 25_000 });

  const initialCount = await page.locator('#orderList .order-row').count();
  assert.equal(initialCount, 25, 'Expected first cursor page of 25 orders');
  await page.click('#loadMoreOrdersBtn');
  await page.waitForFunction(() => document.querySelectorAll('#orderList .order-row').length === 50, null, { timeout: 25_000 });

  // Verify Part C order lookup by order ID, AWB, and normalized phone all return customer's full newest-first history (DB10231 + DB10233)
  for (const term of ['DB10231', 'DL883201', '+91 98765-00011']) {
    await page.fill('#orderQuery', term);
    await page.click('#searchForm button[type="submit"]');
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('#orderList .order-row')];
      return rows.length === 2 && rows[0].dataset.order === 'DB10231' && rows[1].dataset.order === 'DB10233';
    }, null, { timeout: 25_000 });
  }
  await page.locator('#orderList .order-row').first().click();
  await page.fill('#suggestedReply', 'Edited reply ready for human send.');
  assert.equal(await page.inputValue('#suggestedReply'), 'Edited reply ready for human send.');

  // Reset search before accessibility snapshot
  await page.fill('#orderQuery', '');
  await page.click('#searchForm button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('#orderList .order-row').length === 25, null, { timeout: 25_000 });

  srResults.push(await runScreenReaderAudit(page, `${browserName}/${viewport.name} support-desk`));
  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} support-desk`));

  // 3. Live AI Logs (/ai-logs): Plain semantic HTML telemetry + inline prompt test
  await page.goto(`${baseUrl}/ai-logs`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#logsBody tr', { timeout: 10_000 });
  await page.fill('#promptInput', 'Hello!');
  await page.click('#sendBtn');
  await page.waitForFunction(() => document.querySelector('#testStatus')?.textContent?.includes('greeting-skip-llm'), null, { timeout: 10_000 });
  axeResults.push(await runAxeAudit(page, `${browserName}/${viewport.name} ai-logs`));
  srResults.push(await runScreenReaderAudit(page, `${browserName}/${viewport.name} ai-logs`));

  await context.close();
  return { browserName, viewport: viewport.name, pageErrors, server5xx, axeResults, srResults };
}

(async () => {
  const browsers = await detectBrowsers();
  assert.ok(browsers.length > 0, 'No Playwright browsers available.');
  console.log('Detected browsers:', browsers.map(b => `${b.name} (${b.version})`).join(', '));

  const server = createAppServer({ maxBuddyRequests: 60 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const summary = [];
  const testPhones = [];
  let phoneCounter = Number(String(Date.now()).slice(-7)) * 10;

  try {
    await connectMongo();
    for (const b of browsers) {
      const instance = await b.launcher.launch(b.options);
      try {
        for (const vp of VIEWPORTS) {
          clearRuntimeOrders();
          phoneCounter += 1;
          const seed = String(phoneCounter).padStart(8, '0').slice(-8);
          testPhones.push(`98${seed}`);
          const result = await auditBrowserViewport(instance, b.name, baseUrl, vp, seed);
          summary.push(result);
        }
      } finally {
        await instance.close();
      }
    }
  } finally {
    clearRuntimeOrders();
    if (getMongoState() === 'MongoDB' && testPhones.length) {
      await collections().orders.deleteMany({ customer_phone: { $in: testPhones } }).catch(() => {});
    }
    await closeMongo();
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }

  let totalFailures = 0;
  for (const run of summary) {
    console.log(`\n=== ${run.browserName.toUpperCase()} · ${run.viewport.toUpperCase()} ===`);
    if (run.pageErrors.length) {
      totalFailures += run.pageErrors.length;
      console.error('  Page errors:', run.pageErrors);
    }
    if (run.server5xx.length) {
      totalFailures += run.server5xx.length;
      console.error('  Server 5xx:', run.server5xx);
    }
    for (const axe of run.axeResults) {
      if (!axe.passed) {
        totalFailures += axe.violations.length;
        console.error(`  FAIL [axe] ${axe.label}:`, axe.violations);
      } else {
        console.log(`  PASS [axe WCAG 2.1 AA] ${axe.label}: 0 violations`);
      }
    }
    for (const sr of run.srResults) {
      if (!sr.passed) {
        totalFailures += sr.issues.length;
        console.error(`  FAIL [screen-reader/layout] ${sr.label}:`, sr.issues);
      } else {
        console.log(`  PASS [screen-reader/ARIA + layout] ${sr.label}: ${sr.controlCount} controls labeled, overflow=${sr.overflowPx}px`);
      }
    }
  }

  if (totalFailures > 0) {
    console.error(`\nPlaywright audit finished with ${totalFailures} issue(s).`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${summary.length} cross-browser viewport runs passed with 0 axe/ARIA/overflow/runtime errors.`);
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
