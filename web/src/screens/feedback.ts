// A message to Raj's maker: one box and Send. The bot delivers it to her chat; her answer comes back in the bot.
import { api, ApiError } from '../api';
import { h } from '../dom';
import { tr } from '../lang';

export const FEEDBACK_MAX = 1000;

export function renderFeedback(root: HTMLElement): void {
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  const box = h('textarea', { name: 'feedback', rows: '6', dir: 'auto', 'aria-label': tr('fb_title'), placeholder: tr('fb_prompt') }) as HTMLTextAreaElement;
  box.maxLength = FEEDBACK_MAX;
  const send = h('button', { class: 'btn', type: 'button', 'data-action': 'send-feedback' }, tr('fb_send')) as HTMLButtonElement;
  const update = () => { send.disabled = !box.value.trim(); };
  box.addEventListener('input', update);
  update();

  const panel = h('section', { class: 'panel form feedback' }, box, h('p', { class: 'muted' }, tr('fb_note')), send, status);
  send.addEventListener('click', async () => {
    const text = box.value.trim();
    if (!text) return;
    send.disabled = true;
    status.textContent = '';
    try {
      await api.post('/api/feedback', { text });
      panel.replaceChildren(h('p', { class: 'feedback-thanks' }, tr('fb_thanks')));
    } catch (e) {
      status.textContent = e instanceof ApiError && e.status === 429 ? tr('fb_too_many') : tr('err_generic');
      update();
    }
  });

  root.replaceChildren(
    h('header', { class: 'topbar' }, h('span', { class: 'brand' }, tr('workshop'))),
    h('div', { class: 'heading' }, h('h1', {}, tr('fb_title'))),
    panel,
  );
}
