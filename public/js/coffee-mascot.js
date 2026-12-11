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

    this.initInteractions();
  }

  initInteractions() {
    // Cursor awareness for mascot eyes
    if (!this.reducedMotion) {
      window.addEventListener('pointermove', (e) => {
        if (!this.mascotWrapEl) return;
        const rect = this.mascotWrapEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
        const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
        for (const p of this.pupilsEl) {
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

  setMood(mood) {
    if (this.mascotWrapEl) {
      this.mascotWrapEl.dataset.mood = mood;
    }
    if (this.statusTagEl) {
      this.statusTagEl.textContent =
        mood === 'thinking' ? 'BREWING ANSWER…' : mood === 'error' ? 'CONNECTION ISSUE' : 'ONLINE · READY';
    }
  }

  addMessage(text, role, extraClass = '') {
    const node = document.createElement('div');
    node.className = `buddy-msg ${role === 'user' ? 'buddy-msg--user' : 'buddy-msg--bot'}${extraClass ? ` ${extraClass}` : ''}`;
    node.textContent = text;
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
        this.addMessage(payload.answer || 'I couldn’t find an answer for that just yet.', 'bot');
        this.setMood('reply');
        this.hop();
        this.triggerOrbit();
        setTimeout(() => this.setMood('idle'), 2000);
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
