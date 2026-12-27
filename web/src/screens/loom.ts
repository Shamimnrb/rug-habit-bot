// The loom screen: your rug on its loom in its scene, and the button that weaves today's row.
import { faDigits } from '../../../shared/i18n';
import { BOT_USERNAME } from '../../../shared/types';
import type { HabitView } from '../../../shared/views';
import { api, ApiError } from '../api';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { state } from '../main';
import { dayTop, drawCobwebs, drawLoomStage, loomFrame, loomLayout, sharpCanvas, STAGE_H, STAGE_W } from '../poster';
import { backPath, go, journey } from '../router';
import { webApp } from '../telegram';
import { sound } from '../sound';
import { animations, milestones } from '../weave';
import { isHalfwayRow, missRunLimit } from '../../../shared/rules';
import { art, celebration, drawGallery, frameFor, GALLERY_DONE, type GalleryArt } from '../gallery';
import { cards } from '../shareCard';
import { inviteCard, workshopStrip } from './workshopStrip';

const backIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
};

const pencilIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
};

/** Share messages already prepared this session, per rug: a finished rug never changes, so it is uploaded once.
 * Kept 10 minutes, after which Telegram may have let the prepared message go. */
export const preparedShares = new Map<number, { id: Promise<string>; at: number }>();
const PREPARED_FOR = 10 * 60 * 1000;

const local = (s: string) => (lang() === 'fa' ? faDigits(s) : s);

function replaceHabit(next: HabitView): void {
  state.habits = state.habits.map((x) => (x.id === next.id ? next : x));
}

function stats(habit: HabitView, past = false): HTMLElement {
  const stat = (n: number, label: string, tone: string) =>
    h('div', { class: `stat ${tone}` }, h('span', { class: 'stat-num' }, local(String(n))), h('span', { class: 'stat-label' }, label));
  return h('div', { class: `stats${past ? ' two' : ''}${habit.status === 'abandoned' ? ' faded' : ''}` },
    stat(habit.woven, tr('stat_woven'), 'madder'),
    stat(habit.gaps, habit.gaps === 1 ? tr('stat_gap_one') : tr('stat_gaps'), 'navy'),
    past ? null : stat(habit.toGo, tr('stat_to_go'), 'firuzeh'));
}

function confirmUndo(): Promise<boolean> {
  const tg = webApp();
  if (tg?.showConfirm) return new Promise((resolve) => tg.showConfirm!(tr('undo_today') + '?', resolve));
  return Promise.resolve(typeof confirm === 'function' ? confirm(tr('undo_today') + '?') : false);
}

/** The missed rows in a row that left a rug: counted back from where its rows stop (the rows still to come). */
function missedRun(rows: HabitView['rows']): number {
  let i = rows.length - 1, run = 0;
  while (i >= 0 && rows[i] === 'future') i--;
  for (; i >= 0 && rows[i] === 'gap'; i--) run++;
  return run;
}

function confirmDelete(): Promise<boolean> {
  const tg = webApp();
  if (tg?.showConfirm) return new Promise((resolve) => tg.showConfirm!(tr('delete_confirm'), resolve));
  return Promise.resolve(typeof confirm === 'function' ? confirm(tr('delete_confirm')) : false);
}

export function renderLoom(root: HTMLElement, habit: HabitView, autoWeave?: number, note?: 'halfway' | 'dusted'): void {
  root.replaceChildren();
  const canvas = h('canvas', { 'aria-hidden': 'true', class: 'loom-canvas' });
  const g = sharpCanvas(canvas, STAGE_W, STAGE_H);
  const finished = habit.status === 'finished';
  const dusty = habit.status === 'abandoned';
  if (g && !finished) drawLoomStage(g, habit);
  if (g && dusty) { const l = loomLayout(habit.days); drawCobwebs(g, { x: l.x, y: l.y, w: l.w, h: l.h }, { web: loomFrame(l) }); } // left: the rug aged, cobwebs in the frame's corners
  if (g && finished) { g.fillStyle = '#f8ecdc'; g.fillRect(0, 0, STAGE_W, STAGE_H); } // paper, until the painted frame arrives

  const firstOpen = finished ? 0 : habit.rows.indexOf('open') + 1;
  const l = loomLayout(habit.days);
  const pointer = firstOpen
    ? h('div', { class: 'today-pointer', style: `top:${((dayTop(l, habit.days, firstOpen) + (l.rowH * l.k) / 2) / STAGE_H) * 100}%;left:${((l.x + l.w + 22) / STAGE_W) * 100}%` }, tr('today_marker'))
    : null;

  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  // Rows are numbered by weaving day: on a rest day there is no row for today.
  const todayRow = habit.todayRow ? habit.rows[habit.todayRow - 1] : null;
  const yesterday = habit.yesterdayRow;
  const yesterdayOpen = !!yesterday && habit.checkable.includes(yesterday) && habit.rows[yesterday - 1] === 'open';

  const buttons: HTMLButtonElement[] = [];
  const busy = (on: boolean) => buttons.forEach((b) => (b.disabled = on));

  const weave = async (day: number, fromReminder = false) => {
    sound.unlock(); // still inside the tap, which is when phones allow sound to start
    busy(true);
    status.textContent = '';
    try {
      const r = await api.post<{ habit: HabitView; newlyWoven: boolean }>(`/api/habits/${habit.id}/checkins`, fromReminder ? { day, source: 'reminder' } : { day });
      if (r.newlyWoven) await animations.playWeave(g, habit, day);
      // Passing the middle of the rug is worth a moment of its own.
      const halfway = r.newlyWoven && isHalfwayRow(r.habit, day);
      if (halfway) await milestones.halfway(g, r.habit, day);
      replaceHabit(r.habit);
      renderLoom(root, r.habit, undefined, halfway ? 'halfway' : undefined);
    } catch (e) {
      status.textContent = e instanceof ApiError && e.code === 'day_closed' ? tr('day_closed') : tr('err_generic');
      busy(false);
    }
  };

  const undo = async () => {
    if (!(await confirmUndo())) return;
    busy(true);
    try {
      const next = await api.del<HabitView>(`/api/habits/${habit.id}/checkins/${habit.todayRow}`);
      replaceHabit(next);
      renderLoom(root, next);
    } catch (e) {
      status.textContent = e instanceof ApiError && e.code === 'day_closed' ? tr('day_closed') : tr('err_generic');
      busy(false);
    }
  };

  if (habit.status === 'weaving' && todayRow === 'open' && habit.checkable.includes(habit.todayRow)) {
    buttons.push(h('button', { class: 'btn', 'data-action': 'weave-today', onclick: () => void weave(habit.todayRow) }, tr('weave_today')));
  }
  if (habit.status === 'weaving' && yesterdayOpen) {
    buttons.push(h('button', { class: 'btn secondary', 'data-action': 'weave-yesterday', onclick: () => void weave(yesterday) }, tr('weave_yesterday')));
  }
  // Today is woven: say so quietly, put Back at hand, and keep unweaving to a small link that asks first.
  // Back returns the way the weaver came: to the chat if the rug opened from there, else to My rugs.
  const wovenToday = habit.status === 'weaving' && todayRow === 'done';
  let after: HTMLElement | null = null;
  if (wovenToday) {
    const tg = webApp();
    const undoLink = h('button', { class: 'link-btn', 'data-action': 'undo-today', onclick: () => void undo() }, tr('unweave'));
    buttons.push(undoLink);
    const back = () => (!journey.inApp && tg?.close ? tg.close() : go('rugs'));
    buttons.unshift(h('button', { class: 'btn secondary', 'data-action': 'back', onclick: back }, tr('back')));
    after = h('p', { class: 'woven-note' }, h('span', { class: 'woven-check', 'aria-hidden': 'true' }, '✓'), h('span', { class: 'woven-text' }, tr('today_woven')), undoLink);
  }

  // Send my rug: newer Telegram shares the rug picture itself; older Telegram shares a link to the bot.
  // The picture is prepared as soon as a finished rug opens, so the tap opens Telegram's chat picker at once.
  const canShareMessage = () => { const tg = webApp(); return !!(tg?.shareMessage && tg.isVersionAtLeast?.('8.0')); };
  const prepareShare = async (): Promise<string> => {
    // The app draws the share card itself (fonts, gold, soft shadows); without a canvas the Worker paints a plain one.
    const card = await cards.make(habit, lang()).catch(() => null);
    const { id } = card
      ? await api.upload<{ id: string }>(`/api/habits/${habit.id}/share`, card)
      : await api.post<{ id: string }>(`/api/habits/${habit.id}/share`);
    return id;
  };
  const prepareOnce = (): Promise<string> => {
    const kept = preparedShares.get(habit.id);
    if (kept && Date.now() - kept.at < PREPARED_FOR) return kept.id;
    const id = prepareShare();
    preparedShares.set(habit.id, { id, at: Date.now() });
    id.catch(() => preparedShares.delete(habit.id)); // a failure here is retried on the tap
    return id;
  };
  if (habit.status === 'finished' && habit.woven >= 1 && canShareMessage()) prepareOnce().catch(() => {});
  const sendRug = async () => {
    const tg = webApp();
    if (tg && canShareMessage()) {
      busy(true);
      status.textContent = '';
      void api.post('/api/events', { kind: 'share' }).catch(() => {}); // counted for the owner's dashboard
      try {
        const id = await prepareOnce().catch(() => prepareOnce());
        tg.shareMessage!(id, () => {});
      } catch {
        status.textContent = tr('err_generic');
      }
      busy(false);
      return;
    }
    void api.post('/api/events', { kind: 'share' }).catch(() => {});
    const link = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${BOT_USERNAME}?start=rug`)}&text=${encodeURIComponent(tr('share_text'))}`;
    tg?.openTelegramLink ? tg.openTelegramLink(link) : window.open(link, '_blank');
  };
  if (habit.status === 'finished' && habit.woven >= 1) {
    buttons.push(h('button', { class: 'btn secondary', 'data-action': 'send-rug', onclick: () => void sendRug() }, tr('send_rug')));
  }
  // A cobwebbed rug: dust it off (once, while it can still become a rug), or weave the habit again from today.
  if (dusty && habit.dustable) {
    buttons.push(h('button', { class: 'btn', 'data-action': 'dust', onclick: async () => {
      busy(true);
      try {
        const next = await api.post<HabitView>(`/api/habits/${habit.id}/dust`);
        state.habits = state.habits.map((x) => (x.id === habit.id ? next : x));
        renderLoom(root, next, undefined, 'dusted');
      } catch { status.textContent = tr('err_generic'); busy(false); }
    } }, tr('dust_button')));
  } else if (dusty) {
    buttons.push(h('button', { class: 'btn', 'data-action': 'retry', onclick: async () => {
      busy(true);
      try {
        const fresh = await api.post<HabitView>(`/api/habits/${habit.id}/retry`);
        state.habits = [...state.habits, fresh];
        go(`rug/${fresh.id}`);
      } catch { status.textContent = tr('err_generic'); busy(false); }
    } }, tr('retry_button')));
  }
  // Under the button, what it will do: dust it off (once), or a new rug from today while this one stays.
  const dustNote = dusty && habit.dustable ? h('p', { class: 'muted dust-note' }, tr('dust_note', { n: missRunLimit(habit.rows) }))
    : dusty ? h('p', { class: 'muted dust-note retry-note' }, tr('retry_note')) : null;
  const del = dusty ? h('button', { class: 'link-btn delete-rug', 'data-action': 'delete-rug', onclick: async () => {
    if (!(await confirmDelete())) return;
    busy(true);
    try {
      await api.del(`/api/habits/${habit.id}`);
      state.habits = state.habits.filter((x) => x.id !== habit.id);
      go(habit.dustable ? 'rugs' : 'storeroom');
    } catch { status.textContent = tr('err_generic'); busy(false); }
  } }, tr('delete_rug')) : null;
  if (del) buttons.push(del);
  const howWasIt = habit.status === 'finished' ? h('a', { class: 'link-btn how-was-it', href: '#/feedback' }, tr('fb_how_was_it')) : null;

  // A finished rug hangs in the gallery. The first time it's seen, the lights come on and people clap; a tap plays it again.
  const stage = h('section', { class: 'loom-stage', dir: 'ltr' }, canvas, pointer);
  const message = finished ? h('p', { class: 'celebrate-msg' }, tr('celebrate_msg'))
    : note === 'halfway' ? h('p', { class: 'celebrate-msg milestone-msg' }, tr('halfway'))
    : note === 'dusted' ? h('p', { class: 'celebrate-msg milestone-msg dusted-msg' }, tr('dusted_msg')) : null;
  if (note) setTimeout(() => message?.classList.add('shown'), 30);
  let frame: GalleryArt | null = null;
  const celebrate = () => {
    message?.classList.remove('shown');
    const reveal = setTimeout(() => message?.classList.add('shown'), 1800);
    return celebration.play(g, habit, frame).then(() => { clearTimeout(reveal); message?.classList.add('shown'); });
  };
  if (finished) {
    stage.classList.add('gallery');
    const key = `raj.celebrated.${habit.id}`;
    let seen = false;
    try { seen = localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); } catch { /* private mode: celebrate every time */ }
    void art.load(frameFor(habit)).then((loaded) => {
      frame = loaded;
      stage.addEventListener('click', () => { sound.unlock(); void celebrate(); });
      if (seen) { if (g) drawGallery(g, habit, GALLERY_DONE, 0, frame); message!.classList.add('shown'); } else void celebrate();
    });
  }

  const dayLine = dusty ? tr('cobweb_meta', { days: habit.days, woven: habit.woven })
    : habit.status === 'finished'
    ? tr('finished_meta', { days: habit.days, woven: habit.woven }) + (habit.joinedRow > 1 ? `${lang() === 'fa' ? '، ' : ' · '}${tr('joined_at_row', { row: local(String(habit.joinedRow)) })}` : '')
    : tr('day_of', { day: Math.max(1, Math.min(habit.today, habit.days)), days: habit.days }) + (habit.todayRow ? '' : ` · ${tr('rest_day')}`);

  root.append(
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn flip', 'aria-label': finished ? tr('finished_rugs') : tr('my_rugs'), onclick: () => go(backPath({ screen: 'loom', id: habit.id }, [habit])) }, backIcon()),
      h('span', { class: dusty ? 'brand dusty' : 'brand' }, finished ? tr('finished_tag') : dusty ? tr('cobweb_tag') : tr('workshop')),
      // A rug in the storeroom has nothing left to edit (and its days stay as they were).
      dusty && !habit.dustable ? h('span', { class: 'icon-btn', 'aria-hidden': 'true' })
        : h('a', { class: 'icon-btn', href: `#/rug/${habit.id}/edit`, 'aria-label': tr('edit') }, pencilIcon()),
    ),
    h('div', { class: 'heading' },
      h('div', { class: 'eyebrow' }, dayLine),
      h('h1', { dir: 'auto' }, habit.step),
      dusty ? h('p', { class: 'cobweb-why' }, habit.dustable ? tr('cobweb_why_run', { k: local(String(missedRun(habit.rows))) }) : tr('cobweb_why_store')) : null),
    stage,
    h('section', { class: 'panel' },
      message,
      stats(habit, dusty && !habit.dustable),
      workshopStrip(habit),
      inviteCard(habit),
      after,
      ...buttons.filter((b) => b.dataset.action !== 'undo-today' && b !== del),
      dustNote,
      del,
      howWasIt,
      status,
      habit.status === 'weaving'
        ? h('div', { class: 'panel-times' }, state.user?.lastCall === false ? tr('reminder_only', { time: local(habit.reminder) }) : tr('reminder_times', { time: local(habit.reminder) }))
        : null,
    ),
  );

  if (autoWeave !== undefined) {
    // Drop "weave" from the address first, so a refresh or reopening never weaves twice.
    history.replaceState(null, '', `#/rug/${habit.id}`);
    if (habit.status === 'weaving' && habit.checkable.includes(autoWeave) && habit.rows[autoWeave - 1] === 'open') void weave(autoWeave, true);
    // An old reminder whose day has closed (yesterday's, after noon): say so, rather than open the rug and do nothing.
    else if (habit.status === 'weaving' && habit.rows[autoWeave - 1] !== 'done') status.textContent = tr('day_closed');
  }
}

export function loomScreen(root: HTMLElement, id: number, weaveRow?: number): void {
  const habit = state.habits.find((x) => x.id === id);
  if (!habit) { go('rugs'); return; }
  renderLoom(root, habit, weaveRow);
}
