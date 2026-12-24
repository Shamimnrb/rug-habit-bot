// A group rug on its loom: everyone's rug side by side (yours first), how many wove today, and the invite.
import { faDigits } from '../../../shared/i18n';
import { BOT_USERNAME } from '../../../shared/types';
import type { HabitView } from '../../../shared/views';
import { api } from '../api';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { rugThumb } from '../poster';
import { webApp } from '../telegram';

const num = (n: number) => (lang() === 'fa' ? faDigits(String(n)) : String(n));

/** Opens Telegram's share sheet with the group habit's invite link. */
export function shareInvite(habit: Pick<HabitView, 'step'>, code: string): void {
  void api.post('/api/events', { kind: 'invite' }).catch(() => {}); // counted for the owner's dashboard; never blocks the share
  const url = `https://t.me/${BOT_USERNAME}?start=ws_${code}`;
  const link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(tr('ws_share_text', { step: habit.step }))}`;
  const tg = webApp();
  tg?.openTelegramLink ? tg.openTelegramLink(link) : window.open(link, '_blank');
}

/** Can someone still join? Only while a few rows are left. */
const joinable = (habit: HabitView) => habit.status === 'weaving' && habit.toGo >= 3;

/** While the weaver is alone in their workshop: a card that asks them to bring people in. */
export function inviteCard(habit: HabitView): HTMLElement | null {
  const ws = habit.workshop;
  if (!ws || ws.members.length > 1 || !joinable(habit)) return null;
  return h('div', { class: 'invite-card' },
    h('p', {}, tr('ws_invite_card')),
    h('button', { class: 'btn secondary', type: 'button', 'data-action': 'send-invite', onclick: () => shareInvite(habit, ws.code) }, tr('ws_send_invite')));
}

/** Everyone weaving this habit, each rug as it stands today: how many wove leads, never who didn't. */
export function workshopStrip(habit: HabitView): HTMLElement | null {
  const ws = habit.workshop;
  if (!ws || ws.members.length < 2 || habit.status !== 'weaving') return null;
  return h('section', { class: 'workshop' },
    h('p', { class: 'workshop-today' }, tr('ws_today', { n: num(ws.wove), m: num(ws.members.length) })),
    h('div', { class: 'workshop-strip' }, ...ws.members.map((m) => h('div', { class: m.mine ? 'workshop-member mine' : 'workshop-member' },
      rugThumb({ days: m.days, rows: m.rows, colorway: m.colorway }, 44, 60, 'member-rug', true),
      h('span', { class: 'member-name', dir: 'auto' }, m.name),
      m.wovenToday ? h('span', { class: 'member-wove', 'aria-label': tr('today_woven') }, '✓') : null))),
    joinable(habit) ? h('button', { class: 'link-btn', type: 'button', 'data-action': 'send-invite', onclick: () => shareInvite(habit, ws.code) }, tr('ws_invite_more')) : null);
}
