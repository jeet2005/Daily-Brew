/**
 * Brew Buddy Friendly Coffee-Bean Mascot & Real Groq AI Integration.
 * Preserves POST /api/brew-buddy with loading, error, and safe-handoff states.
 */

export class CoffeeMascot {
  constructor({ mascotWrapEl, pupilsEl, eyelidsEl, formEl, inputEl, messagesEl, statusTagEl, particles }) {
    this.mascotWrapEl = mascotWrapEl;
    this.pupilsEl = pupilsEl || [];
    this.eyelidsEl = eyelidsEl || [];
    this.formEl = formEl;
    this.inputEl = inputEl;
    this.messagesEl = messagesEl;
    this.statusTagEl = statusTagEl;
    this.particles = particles;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.baseStatusLabel = 'ONLINE · READY';

    this.initInteractions();
    this.syncHealth();
  }

  async syncHealth() {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const health = await res.json();
      const isGroq = health.ai === 'Groq AI';
      this.baseStatusLabel = isGroq ? 'GROQ AI · READY' : 'LOCAL KB · FALLBACK';
      this.mascotWrapEl?.closest('#buddyPopup')?.classList.toggle('is-groq-live', isGroq);
      if (this.statusTagEl && this.mascotWrapEl?.dataset.mood !== 'thinking') {
        this.statusTagEl.textContent = this.baseStatusLabel;
      }
    } catch {}
  }

  initInteractions() {
    // Cursor awareness for BOTH the floating homepage mascot and the open popup mascot eyes
    if (!this.reducedMotion) {
      window.addEventListener('pointermove', (e) => {
        for (const p of this.pupilsEl) {
          const host = p.closest('svg');
          if (!host) continue;
          const rect = host.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
          const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
          p.setAttribute('transform', `translate(${(dx * 4.5).toFixed(2)}, ${(dy * 3.5).toFixed(2)})`);
        }
      }, { passive: true });
    }

    // Hover / Click triggers bean orbit around mascot
    this.mascotWrapEl?.addEventListener('pointerenter', () => {
      this.triggerOrbit();
    });
    this.mascotWrapEl?.addEventListener('click', () => {
      this.hop();
      this.triggerOrbit();
      this.inputEl?.focus();
    });

    // Quick prompt suggestion chips
    document.querySelectorAll('[data-prompt]').forEach(chip => {
      chip.addEventListener('click', () => {
        this.ask(chip.dataset.prompt);
      });
    });

    this.formEl?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.ask(this.inputEl.value);
    });
  }

  triggerOrbit() {
    if (!this.particles || !this.mascotWrapEl) return;
    const r = this.mascotWrapEl.getBoundingClientRect();
    this.particles.orbit(r.left + r.width / 2, r.top + r.height / 2, Math.min(95, r.width * 0.45), 11);
  }

  hop() {
    if (!this.mascotWrapEl) return;
    this.mascotWrapEl.classList.remove('mascot-hop');
    void this.mascotWrapEl.offsetWidth;
    this.mascotWrapEl.classList.add('mascot-hop');
  }

  setMood(mood, routeLabel = '') {
    if (this.mascotWrapEl) {
      this.mascotWrapEl.dataset.mood = mood;
    }
    if (this.statusTagEl) {
      this.statusTagEl.textContent =
        mood === 'thinking'
          ? 'BREWING ANSWER…'
          : mood === 'error'
          ? 'CONNECTION ISSUE'
          : routeLabel || this.baseStatusLabel;
    }
  }

  addMessage(text, role, extraClass = '', sourceTopics = [], route = '') {
    const node = document.createElement('div');
    node.className = `buddy-msg ${role === 'user' ? 'buddy-msg--user' : 'buddy-msg--bot'}${extraClass ? ` ${extraClass}` : ''}`;
    const body = document.createElement('span');
    body.textContent = text;
    node.append(body);
    const topics = [...new Set((sourceTopics || []).filter(Boolean))];
    if (role !== 'user' && !extraClass.includes('pending') && !extraClass.includes('error') && (topics.length || route)) {
      const src = document.createElement('small');
      src.className = 'buddy-sources';
      const engine =
        route === 'retrieval-llm' || route === 'empathetic-llm' || route === 'conversational-llm'
          ? 'Groq AI'
          : route === 'retrieval-local-no-key' || route === 'conversational-local-no-key'
          ? 'Local KB fallback'
          : route.includes('skip-llm')
          ? 'Instant KB'
          : '';
      src.textContent = [engine, topics.length ? topics.join(' · ') : ''].filter(Boolean).join(' · ');
      node.append(src);
    }
    this.messagesEl.append(node);
    node.scrollIntoView({ block: 'nearest', behavior: this.reducedMotion ? 'auto' : 'smooth' });
    return node;
  }

  async ask(questionText) {
    const q = String(questionText || '').trim();
    const button = this.formEl.querySelector('button[type="submit"]');
    if (!q || button.disabled) return;

    this.addMessage(q, 'user');
    this.inputEl.value = '';
    button.disabled = true;
    this.setMood('thinking');
    this.hop();
    const pending = this.addMessage('Finding the freshest answer from our coffee notes…', 'bot', 'buddy-msg--pending');

    try {
      const response = await fetch('/api/brew-buddy', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: q })
      });
      const payload = await response.json();
      pending.remove();

      if (response.ok) {
        const isLiveLlm = payload.route === 'retrieval-llm' || payload.route === 'empathetic-llm' || payload.route === 'conversational-llm';
        if (isLiveLlm) this.baseStatusLabel = 'GROQ AI · READY';
        this.addMessage(
          payload.answer || 'I couldn’t find an answer for that just yet.',
          'bot',
          '',
          payload.source_topics || payload.sources || [],
          payload.route || ''
        );
        const replyTag = isLiveLlm
          ? 'GROQ AI · LIVE'
          : payload.route === 'retrieval-local-no-key' || payload.route === 'conversational-local-no-key'
          ? 'LOCAL KB · FALLBACK'
          : 'INSTANT KB · READY';
        this.setMood('reply', replyTag);
        this.hop();
        this.triggerOrbit();
        setTimeout(() => this.setMood('idle'), 2200);
      } else {
        this.addMessage(
          payload.error || 'Brew Buddy couldn’t connect right now. Try again in a moment.',
          'bot',
          'buddy-msg--error'
        );
        this.setMood('error');
      }
    } catch {
      pending.remove();
      this.addMessage('I couldn’t reach Brew Buddy just now. Check your connection and try again.', 'bot', 'buddy-msg--error');
      this.setMood('error');
    } finally {
      button.disabled = false;
      this.inputEl.focus();
    }
  }
}
