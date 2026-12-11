const $ = selector => document.querySelector(selector);
const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

let allOrders = [];
let ordersPage = { has_more: false, next_cursor: null, total: 0 };
let activeQuery = '';
let searchDebounce = null;
let tickets = [];
let ticketCases = [];
let ticketsPage = { has_more: false, next_cursor: null, total: 0 };
let currentUser = null;

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

function statusLabel(status) {
  const s = String(status || 'unknown').toLowerCase();
  return `<span class="status-badge status-${safe(s)}"><i></i>${safe(s.toUpperCase())}</span>`;
}

function flagsFor(order) {
  return Array.isArray(order.flags) ? order.flags : [];
}

function renderList(query = activeQuery, { serverFiltered = false } = {}) {
  const term = query.trim().toLowerCase();
  const normalizedPhone = term.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  const rows = (serverFiltered
    ? [...allOrders]
    : allOrders.filter(o => {
        if (!term) return true;
        if (normalizedPhone.length >= 6 && String(o.customer_phone || '').includes(normalizedPhone)) return true;
        return ['order_id', 'customer_phone', 'customer_name', 'awb', 'pincode', 'items'].some(k =>
          String(o[k] || '').toLowerCase().includes(term)
        );
      })
  ).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  $('#orderList').innerHTML = rows.length
    ? rows
        .map(
          o => `<button class="order-row ${$('#orderList').dataset.selected === o.order_id ? 'selected' : ''}" data-order="${safe(o.order_id)}">
            <span class="order-row-top"><b>${safe(o.customer_name)}</b>${statusLabel(o.status)}</span>
            <span class="order-row-mid">${safe(o.order_id)} <i>·</i> ${safe(o.items)}</span>
            <span class="order-row-foot">${safe(o.customer_phone)}${flagsFor(o).map(f => ` <em>${safe(f.toUpperCase())}</em>`).join('')}</span>
          </button>`
        )
        .join('')
    : '<div class="no-results">No orders found. Try a phone number, customer name, order ID, or AWB.</div>';

  const openTotal = ticketsPage.total || tickets.filter(t => t.status === 'open').length;
  $('#queueCount').textContent = `${openTotal} OPEN`;
  const totalOrders = Number.isFinite(ordersPage.total) && ordersPage.total > 0 ? ordersPage.total : allOrders.length;
  $('#orderCount').textContent = totalOrders.toLocaleString('en-IN');

  const moreOrdersBtn = $('#loadMoreOrdersBtn');
  if (moreOrdersBtn) {
    moreOrdersBtn.hidden = !ordersPage.has_more;
    moreOrdersBtn.disabled = false;
  }
}

function renderTicketQueue() {
  $('#ticketQueue').innerHTML = ticketCases.length
    ? ticketCases
        .map(c => {
          const name = c.latest_order?.customer_name || c.ticket.customer_phone;
          return `<button class="ticket-row" data-case="${safe(c.ticket.ticket_id)}">
            <b>${safe(name)}</b>
            <small>${safe(c.ticket.ticket_id)} · ${safe(c.latest_order?.order_id || 'No matching order')}</small>
            <span>${safe(c.ticket.message)}</span>
            <i>${(c.flags || []).map(f => `<em>${safe(f.toUpperCase())}</em>`).join(' ')}</i>
          </button>`;
        })
        .join('')
    : '<p class="no-results">No open tickets.</p>';

  const moreTicketsBtn = $('#loadMoreTicketsBtn');
  if (moreTicketsBtn) {
    moreTicketsBtn.hidden = !ticketsPage.has_more;
    moreTicketsBtn.disabled = false;
  }
}

function replyFor(order, ticket) {
  if (!order) {
    return 'I can’t find an order for those details yet. Please confirm the order ID or phone number and our team will check again.';
  }
  if (order.status === 'shipped') {
    return `Your order ${order.order_id} has shipped${order.courier ? ` with ${order.courier}` : ''}${order.awb ? ` (tracking ${order.awb})` : ''}. Delivery typically takes 3–7 business days after dispatch. Please check the courier tracking page for the latest scan.`;
  }
  if (order.status === 'packed') {
    return `Your order ${order.order_id} is packed and preparing to ship. Orders usually ship in 1–2 business days; tracking will be shared after dispatch.`;
  }
  if (order.status === 'delivered') {
    return `The courier marked order ${order.order_id} delivered. If you cannot find it, please check with household members or reception, then reply and we’ll ask support to investigate.`;
  }
  if (order.status === 'returned' && /refund/i.test(ticket?.message || '')) {
    return `Order ${order.order_id} is marked returned. I’ve noted your refund request; our support team will verify the return and update you about the refund.`;
  }
  if (order.status === 'returned') {
    return `Order ${order.order_id} is marked returned. I can ask our support team to check the return status.`;
  }
  return `Order ${order.order_id} is currently ${order.status}. Please check with support for the next update.`;
}

function bindCaseActions(ticket) {
  const button = $('#copyReply');
  if (button) {
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText($('#suggestedReply').value);
      } catch {
        $('#suggestedReply').select();
        document.execCommand('copy');
      }
      showToast('Reply copied. Ready for human review.');
    };
  }

  const toggleBtn = $('#toggleTicketStatus');
  if (toggleBtn && ticket?.ticket_id && ticket.ticket_id !== 'No open ticket') {
    toggleBtn.onclick = async () => {
      const nextStatus = ticket.status === 'resolved' ? 'open' : 'resolved';
      toggleBtn.disabled = true;
      try {
        const res = await fetch(`/api/tickets/${encodeURIComponent(ticket.ticket_id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: nextStatus })
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          showToast(data.error || 'Unable to update ticket status.');
          return;
        }
        showToast(`Ticket ${ticket.ticket_id} marked ${nextStatus}.`);
        await loadWorkspaceData();
      } catch {
        showToast('Could not update ticket status.');
      } finally {
        toggleBtn.disabled = false;
      }
    };
  }
}

function drawTicketCase(ticketCase) {
  const { ticket, latest_order: order } = ticketCase;
  const resolveBtnHtml =
    ticket?.ticket_id && ticket.ticket_id !== 'No open ticket'
      ? `<button id="toggleTicketStatus" class="button button--secondary" type="button">${ticket.status === 'resolved' ? 'REOPEN TICKET' : 'MARK RESOLVED'}</button>`
      : '';

  if (!order) {
    $('#casePanel').innerHTML = `<div class="case-content">
      <div class="case-top"><div><span class="eyebrow">OPEN SUPPORT TICKET · ${safe(ticket.ticket_id)}</span><h2>No matching order<small>${safe(ticket.customer_phone)}</small></h2></div></div>
      <div class="case-tags">${(ticketCase.flags || []).map(f => `<span class="case-tag attention">${safe(f.toUpperCase())}</span>`).join('')}</div>
      <div class="ticket-card"><div><span class="eyebrow">${safe(ticket.channel.toUpperCase())} · ${safe(ticket.created_at)}</span><p>“${safe(ticket.message)}”</p></div></div>
      <div class="reply-card"><div class="reply-heading"><div><span class="eyebrow">SUGGESTED REPLY</span><small>Confirm the order details before taking action.</small></div></div><textarea id="suggestedReply" rows="4" aria-label="Suggested customer reply">${safe(ticketCase.suggested_reply)}</textarea><div class="reply-actions"><span>Review before sending.</span><div class="reply-action-btns">${resolveBtnHtml}<button id="copyReply" class="button" type="button">COPY REPLY ↗</button></div></div></div>
    </div>`;
    bindCaseActions(ticket);
    return;
  }

  $('#orderList').dataset.selected = order.order_id;
  renderList($('#orderQuery').value, { serverFiltered: Boolean(activeQuery) });

  const late = (ticketCase.flags || []).some(f => f === 'Shipped over 7 days');
  const tags = (ticketCase.flags || [])
    .map(f => `<span class="case-tag ${f === 'Shipped over 7 days' || f === 'Multiple open tickets' ? 'warning' : 'attention'}">${safe(f.toUpperCase())}</span>`)
    .join('');
  const reply = ticketCase.suggested_reply || replyFor(order, ticket);

  $('#casePanel').innerHTML = `<div class="case-content">
    <div class="case-top"><div><span class="eyebrow">OPEN CUSTOMER TICKET · ${safe(ticket.ticket_id)}</span><h2>${safe(order.customer_name)}<small>${safe(order.customer_phone)}</small></h2></div>${statusLabel(order.status)}</div>
    <div class="case-tags">${tags}</div>
    <div class="case-grid">
      <div class="case-fact"><span>LATEST ORDER · PLACED</span><b>${new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b></div>
      <div class="case-fact"><span>COURIER / AWB</span><b>${order.courier ? `${safe(order.courier)} · ${safe(order.awb || 'AWB pending')}` : 'Not dispatched yet'}</b></div>
      <div class="case-fact"><span>DELIVERY PIN</span><b>${safe(order.pincode)}</b></div>
      <div class="case-fact"><span>ORDER TOTAL</span><b>₹${Number(order.total).toLocaleString('en-IN')}${order.promo_code ? ` <small>(${safe(order.promo_code)})</small>` : ''}</b></div>
    </div>
    <div class="timeline"><span class="eyebrow">ORDER AT A GLANCE</span><div class="timeline-line"><i class="done"></i><span>Order placed <small>${new Date(order.created_at).toLocaleDateString('en-IN')}</small></span><i class="${['packed', 'shipped', 'delivered', 'returned'].includes(order.status) ? 'done' : ''}"></i><span>Being prepared <small>Every order, with care</small></span><i class="${['shipped', 'delivered', 'returned'].includes(order.status) ? 'done' : ''}"></i><span>${order.status === 'returned' ? 'Return in progress' : 'On its way'} <small>${safe(order.courier || 'Tracking follows dispatch')}</small></span></div></div>
    <div class="ticket-card"><div><span class="eyebrow">CUSTOMER MESSAGE · ${safe(ticket.channel.toUpperCase())}</span><p>“${safe(ticket.message)}”</p></div><span>${safe(ticket.ticket_id)} · ${new Date(ticket.created_at).toLocaleDateString('en-IN')}</span></div>
    <div class="reply-card"><div class="reply-heading"><div><span class="eyebrow">SUGGESTED REPLY</span><small>Written from the latest order status. Edit before copying.</small></div><span class="reply-spark">✳</span></div><textarea id="suggestedReply" rows="4" aria-label="Suggested customer reply">${safe(reply)}</textarea><div class="reply-actions"><span>Review before sending to the customer.</span><div class="reply-action-btns">${resolveBtnHtml}<button id="copyReply" class="button" type="button">COPY REPLY <span>↗</span></button></div></div></div>
    <div class="case-foot">${late ? 'LATE SHIPMENT FLAG · ' : ''}CUSTOMER DETAILS ARE SYNTHETIC DEMO DATA · REPLIES ARE NEVER SENT AUTOMATICALLY.</div>
  </div>`;
  bindCaseActions(ticket);
}

function drawOrder(orderId) {
  const order = allOrders.find(o => o.order_id === orderId);
  if (!order) return;
  const open = tickets.filter(t => t.customer_phone === order.customer_phone && t.status === 'open');
  const ticket = open.sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
  const orderFlags = flagsFor(order);
  drawTicketCase({
    ticket: ticket || {
      ticket_id: 'No open ticket',
      customer_phone: order.customer_phone,
      channel: 'order lookup',
      message: 'No open customer message.',
      created_at: order.created_at
    },
    latest_order: order,
    flags: orderFlags.length ? orderFlags : open.length > 1 ? ['Multiple open tickets'] : [],
    suggested_reply: replyFor(order, ticket)
  });
}

let activeOrderAbort = null;

async function fetchOrdersPage({ query = activeQuery, cursor = null, append = false } = {}) {
  const params = new URLSearchParams({ limit: '25' });
  if (query) params.set('q', query);
  if (cursor) params.set('cursor', cursor);

  if (activeOrderAbort) activeOrderAbort.abort();
  const controller = new AbortController();
  activeOrderAbort = controller;

  try {
    const res = await fetch(`/api/orders?${params.toString()}`, { signal: controller.signal });
    if (res.status === 401 || res.status === 403) {
      showAuthGate(res.status === 403 ? 'Your account role does not have support access.' : '');
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    if (controller.signal.aborted) return;
    if (Array.isArray(data.orders)) {
      allOrders = append ? [...allOrders, ...data.orders] : data.orders;
      ordersPage = data.page || { has_more: false, next_cursor: null, total: allOrders.length };
      renderList(query, { serverFiltered: Boolean(query) });
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }
}

async function fetchTicketsPage({ cursor = null, append = false } = {}) {
  const params = new URLSearchParams({ limit: '25' });
  if (cursor) params.set('cursor', cursor);

  try {
    const res = await fetch(`/api/tickets?${params.toString()}`);
    if (res.status === 401 || res.status === 403) {
      showAuthGate(res.status === 403 ? 'Role "customer" cannot access internal support tickets (403 Forbidden).' : '');
      return false;
    }
    if (!res.ok) return false;
    const queue = await res.json();
    tickets = queue.tickets || [];
    ticketCases = append ? [...ticketCases, ...(queue.cases || [])] : (queue.cases || []);
    ticketsPage = queue.page || { has_more: false, next_cursor: null, total: tickets.length };
    renderTicketQueue();
    return true;
  } catch {
    return false;
  }
}

function showAuthGate(message = '') {
  $('#deskAuthGate').hidden = false;
  $('#deskWorkspace').hidden = true;
  if (currentUser) {
    $('#authRoleBadge').textContent = `${String(currentUser.role || '').toUpperCase()} · ${currentUser.username}`;
    $('#authRoleBadge').hidden = false;
    $('#deskLogoutBtn').hidden = false;
  } else {
    $('#authRoleBadge').hidden = true;
    $('#deskLogoutBtn').hidden = true;
  }
  const errEl = $('#authError');
  if (message) {
    errEl.textContent = message;
    errEl.hidden = false;
  } else {
    errEl.hidden = true;
  }
}

async function loadWorkspaceData() {
  activeQuery = $('#orderQuery')?.value.trim() || '';
  try {
    const [ordersRes, ticketsRes] = await Promise.all([
      fetch(`/api/orders?limit=25${activeQuery ? `&q=${encodeURIComponent(activeQuery)}` : ''}`),
      fetch('/api/tickets?limit=25')
    ]);
    if (ordersRes.status === 401 || ticketsRes.status === 401) {
      showAuthGate('');
      return;
    }
    if (ticketsRes.status === 403 || ordersRes.status === 403) {
      showAuthGate(`Signed in as "${currentUser?.role || 'customer'}" — support or admin role required for the Order Desk.`);
      return;
    }
    if (!ordersRes.ok || !ticketsRes.ok) throw new Error('API unavailable');

    const ordersData = await ordersRes.json();
    const queueData = await ticketsRes.json();
    allOrders = ordersData.orders || [];
    ordersPage = ordersData.page || { has_more: false, next_cursor: null, total: allOrders.length };
    tickets = queueData.tickets || [];
    ticketCases = queueData.cases || [];
    ticketsPage = queueData.page || { has_more: false, next_cursor: null, total: tickets.length };

    $('#deskAuthGate').hidden = true;
    $('#deskWorkspace').hidden = false;

    renderList();
    renderTicketQueue();
    if (ticketCases[0]) drawTicketCase(ticketCases[0]);
    else if (allOrders[0]) drawOrder(allOrders[0].order_id);
  } catch {
    $('#orderList').innerHTML = '<div class="no-results">Could not load orders. Refresh the page to try again.</div>';
  }
}

$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  clearTimeout(searchDebounce);
  activeQuery = $('#orderQuery').value.trim();
  ordersPage = { has_more: false, next_cursor: null, total: ordersPage.total };
  fetchOrdersPage({ query: activeQuery, cursor: null, append: false });
});

$('#orderQuery').addEventListener('input', () => {
  const q = $('#orderQuery').value.trim();
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    activeQuery = q;
    ordersPage = { has_more: false, next_cursor: null, total: ordersPage.total };
    fetchOrdersPage({ query: activeQuery, cursor: null, append: false });
  }, 180);
});

$('#loadMoreOrdersBtn')?.addEventListener('click', () => {
  if (!ordersPage.next_cursor) return;
  $('#loadMoreOrdersBtn').disabled = true;
  fetchOrdersPage({ query: activeQuery, cursor: ordersPage.next_cursor, append: true });
});

$('#loadMoreTicketsBtn')?.addEventListener('click', () => {
  if (!ticketsPage.next_cursor) return;
  $('#loadMoreTicketsBtn').disabled = true;
  fetchTicketsPage({ cursor: ticketsPage.next_cursor, append: true });
});

$('#orderList').addEventListener('click', e => {
  const button = e.target.closest('[data-order]');
  if (button) drawOrder(button.dataset.order);
});

$('#ticketQueue').addEventListener('click', e => {
  const button = e.target.closest('[data-case]');
  if (button) {
    const found = ticketCases.find(c => c.ticket.ticket_id === button.dataset.case);
    if (found) drawTicketCase(found);
  }
});

async function submitLogin(username, password) {
  const errEl = $('#authError');
  errEl.hidden = true;
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = data.error || 'Sign-in failed.';
      errEl.hidden = false;
      return;
    }
    currentUser = data.user;
    $('#authRoleBadge').textContent = `${String(currentUser.role || '').toUpperCase()} · ${currentUser.username}`;
    $('#authRoleBadge').hidden = false;
    $('#deskLogoutBtn').hidden = false;
    await loadWorkspaceData();
  } catch {
    errEl.textContent = 'Sign-in request failed. Check your connection and retry.';
    errEl.hidden = false;
  }
}

$('#deskLoginForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  await submitLogin($('#authUsername').value.trim(), $('#authPassword').value);
});

$('#demoAuthButtons')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-demo-user]');
  if (!btn) return;
  $('#authUsername').value = btn.dataset.demoUser;
  $('#authPassword').value = btn.dataset.demoPass;
  submitLogin(btn.dataset.demoUser, btn.dataset.demoPass);
});

$('#deskLogoutBtn')?.addEventListener('click', async () => {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {}
  currentUser = null;
  allOrders = [];
  tickets = [];
  ticketCases = [];
  $('#orderCount').textContent = '—';
  showAuthGate('');
});

function addMessage(text, who) {
  const node = document.createElement('div');
  node.className = `chat-bubble ${who === 'user' ? 'user-bubble' : 'assistant-bubble'} ${who.includes('thinking') ? 'thinking' : ''}`;
  node.textContent = text;
  $('#chatMessages').append(node);
  $('#chatMessages').scrollTop = $('#chatMessages').scrollHeight;
  return node;
}

$('#buddyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('#buddyQuestion');
  const question = input.value.trim();
  if (!question) return;
  addMessage(question, 'user');
  input.value = '';
  const waiting = addMessage('Finding the right detail…', 'assistant thinking');
  try {
    const response = await fetch('/api/brew-buddy', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question })
    });
    const data = await response.json();
    waiting.remove();
    if (response.ok) {
      const modeTag =
        data.route === 'retrieval-llm' || data.route === 'empathetic-llm'
          ? 'Groq AI live'
          : data.route === 'retrieval-local-no-key'
          ? 'Local KB fallback'
          : 'Instant KB';
      addMessage(`${data.answer} (${modeTag})`, 'assistant');
    } else {
      addMessage(`${data.error || 'Brew Buddy is unavailable.'} Add GROQ_API_KEY for live model answers.`, 'assistant');
    }
    refreshHealth();
  } catch {
    waiting.remove();
    addMessage('I couldn’t reach the local helper just now. Try again in a moment.', 'assistant');
  }
});

async function refreshHealth() {
  try {
    const r = await fetch('/api/health');
    if (!r.ok) return;
    const health = await r.json();
    const badge = $('#storageStatus');
    if (badge && health?.storage) {
      const connected = health.storage === 'MongoDB';
      badge.classList.toggle('is-connected', connected);
      badge.innerHTML = `<i></i> ${safe(String(health.storage).toUpperCase())}`;
    }
    const modelNote = $('#deskModelNote');
    if (modelNote && health?.ai) {
      const isGroq = health.ai === 'Groq AI';
      modelNote.innerHTML = `<span class="status-dot"></span> BM25 RETRIEVAL · ${isGroq ? 'GROQ AI CONNECTED' : 'LOCAL KB FALLBACK'}`;
    }
  } catch {}
}

refreshHealth();

fetch('/api/auth/me')
  .then(r => (r.ok ? r.json() : { authenticated: false, user: null, demo_enabled: false }))
  .then(async info => {
    currentUser = info.user || null;
    if (info.demo_enabled && $('#demoAuthButtons')) {
      $('#demoAuthButtons').hidden = false;
    }
    if (currentUser) {
      $('#authRoleBadge').textContent = `${String(currentUser.role || '').toUpperCase()} · ${currentUser.username}`;
      $('#authRoleBadge').hidden = false;
      $('#deskLogoutBtn').hidden = false;
      await loadWorkspaceData();
    } else {
      showAuthGate('');
    }
  })
  .catch(() => showAuthGate('Could not verify session status.'));
