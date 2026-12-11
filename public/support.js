const $ = selector => document.querySelector(selector);
const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

let allOrders = [];
let initialOrders = [];
let tickets = [];
let ticketCases = [];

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

function renderList(query = '') {
  const term = query.trim().toLowerCase();
  const normalizedPhone = term.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  const rows = allOrders
    .filter(o => {
      if (!term) return true;
      if (normalizedPhone.length >= 6 && String(o.customer_phone || '').includes(normalizedPhone)) return true;
      return ['order_id', 'customer_phone', 'customer_name', 'awb', 'pincode', 'items'].some(k =>
        String(o[k] || '').toLowerCase().includes(term)
      );
    })
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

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

  $('#queueCount').textContent = `${tickets.filter(t => t.status === 'open').length} OPEN`;
  $('#orderCount').textContent = allOrders.length.toLocaleString('en-IN');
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

function bindCopy() {
  const button = $('#copyReply');
  if (!button) return;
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

function drawTicketCase(ticketCase) {
  const { ticket, latest_order: order } = ticketCase;
  if (!order) {
    $('#casePanel').innerHTML = `<div class="case-content">
      <div class="case-top"><div><span class="eyebrow">OPEN SUPPORT TICKET · ${safe(ticket.ticket_id)}</span><h2>No matching order<small>${safe(ticket.customer_phone)}</small></h2></div></div>
      <div class="case-tags">${(ticketCase.flags || []).map(f => `<span class="case-tag attention">${safe(f.toUpperCase())}</span>`).join('')}</div>
      <div class="ticket-card"><div><span class="eyebrow">${safe(ticket.channel.toUpperCase())} · ${safe(ticket.created_at)}</span><p>“${safe(ticket.message)}”</p></div></div>
      <div class="reply-card"><div class="reply-heading"><div><span class="eyebrow">SUGGESTED REPLY</span><small>Confirm the order details before taking action.</small></div></div><textarea id="suggestedReply" rows="4">${safe(ticketCase.suggested_reply)}</textarea><div class="reply-actions"><span>Review before sending.</span><button id="copyReply" class="button">COPY REPLY ↗</button></div></div>
    </div>`;
    bindCopy();
    return;
  }

  $('#orderList').dataset.selected = order.order_id;
  renderList($('#orderQuery').value);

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
      <div class="case-fact"><span>ORDER TOTAL</span><b>₹${Number(order.total).toLocaleString('en-IN')}</b></div>
    </div>
    <div class="timeline"><span class="eyebrow">ORDER AT A GLANCE</span><div class="timeline-line"><i class="done"></i><span>Order placed <small>${new Date(order.created_at).toLocaleDateString('en-IN')}</small></span><i class="${['packed', 'shipped', 'delivered', 'returned'].includes(order.status) ? 'done' : ''}"></i><span>Being prepared <small>Every order, with care</small></span><i class="${['shipped', 'delivered', 'returned'].includes(order.status) ? 'done' : ''}"></i><span>${order.status === 'returned' ? 'Return in progress' : 'On its way'} <small>${safe(order.courier || 'Tracking follows dispatch')}</small></span></div></div>
    <div class="ticket-card"><div><span class="eyebrow">CUSTOMER MESSAGE · ${safe(ticket.channel.toUpperCase())}</span><p>“${safe(ticket.message)}”</p></div><span>${safe(ticket.ticket_id)} · ${new Date(ticket.created_at).toLocaleDateString('en-IN')}</span></div>
    <div class="reply-card"><div class="reply-heading"><div><span class="eyebrow">SUGGESTED REPLY</span><small>Written from the latest order status. Edit before copying.</small></div><span class="reply-spark">✳</span></div><textarea id="suggestedReply" rows="4">${safe(reply)}</textarea><div class="reply-actions"><span>Review before sending to the customer.</span><button id="copyReply" class="button">COPY REPLY <span>↗</span></button></div></div>
    <div class="case-foot">${late ? 'LATE SHIPMENT FLAG · ' : ''}CUSTOMER DETAILS ARE SYNTHETIC DEMO DATA · REPLIES ARE NEVER SENT AUTOMATICALLY.</div>
  </div>`;
  bindCopy();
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

async function runServerSearch(query) {
  try {
    const res = await fetch(`/api/orders?q=${encodeURIComponent(query)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.orders)) {
      allOrders = data.orders;
      renderList(query);
    }
  } catch {}
}

$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#orderQuery').value.trim();
  renderList(q);
  runServerSearch(q);
});

$('#orderQuery').addEventListener('input', () => {
  const q = $('#orderQuery').value;
  if (!q.trim() && initialOrders.length) allOrders = initialOrders;
  renderList(q);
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
    addMessage(
      response.ok ? data.answer : `${data.error || 'Brew Buddy is unavailable.'} Add GROQ_API_KEY for live model answers.`,
      'assistant'
    );
  } catch {
    waiting.remove();
    addMessage('I couldn’t reach the local helper just now. Try again in a moment.', 'assistant');
  }
});

fetch('/api/health')
  .then(r => (r.ok ? r.json() : null))
  .then(health => {
    const badge = $('#storageStatus');
    if (badge && health?.storage) {
      badge.innerHTML = `<i></i> ${safe(String(health.storage).toUpperCase())}`;
    }
  })
  .catch(() => {});

Promise.all([fetch('/api/orders'), fetch('/api/tickets')])
  .then(async ([o, t]) => {
    if (!o.ok || !t.ok) throw Error('API unavailable');
    const orders = await o.json();
    const queue = await t.json();
    allOrders = orders.orders || [];
    initialOrders = allOrders;
    tickets = queue.tickets || [];
    ticketCases = queue.cases || [];
    renderList();
    renderTicketQueue();
    if (ticketCases[0]) drawTicketCase(ticketCases[0]);
    else if (allOrders[0]) drawOrder(allOrders[0].order_id);
  })
  .catch(() => {
    $('#orderList').innerHTML = '<div class="no-results">Could not load orders. Refresh the page to try again.</div>';
  });
