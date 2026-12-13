// "A new rug" as a short wizard: one question per screen, and the rug on its loom taking shape as you answer.
// The kind starts as "other" (changeable later); the days can be every day, every other day or chosen weekdays.
// On a phone the keyboard takes half the screen: while a field is being typed in, the rug picture steps aside so the
// question, the field and Next stay in sight; Enter moves on, and a tap anywhere else closes the keyboard.
import { faDigits, type MessageKey } from '../../../shared/i18n';
import { CATEGORIES, DESIGNS } from '../../../shared/designs';
import type { Colorway } from '../../../shared/types';
import type { HabitView } from '../../../shared/views';
import { api, ApiError } from '../api';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { state } from '../main';
import { rugThumb } from '../poster';
import { go } from '../router';
import { dayPlanPicker, type DayPlan } from '../weekdays';

const DAYS = [7, 21, 30];
const TIMES = ['08:00', '12:00', '18:00', '21:00'];
const MAX_STEP = 80;
type Step = 'step' | 'days' | 'reminder' | 'colorway';
const STEPS: Step[] = ['step', 'days', 'reminder', 'colorway'];

const local = (s: string) => (lang() === 'fa' ? faDigits(s) : s);

export function renderNewRug(root: HTMLElement): void {
  // Answers live only as long as this screen: leaving and coming back starts afresh.
  const a = { step: '', days: 7, customDays: '', plan: { weekdays: 127, every: 1 } as DayPlan | null, reminder: '21:00', customTime: '', colorway: 'madder' as Colorway };
  let at = 0;

  const validDays = () => Number.isInteger(a.days) && a.days >= 7 && a.days <= 90;
  const stepOk = () => { const n = Array.from(a.step.trim()).length; return n > 0 && n <= MAX_STEP; };
  const ready = (s: Step) => (s === 'step' ? stepOk() : s === 'days' ? validDays() && !!a.plan : s === 'reminder' ? /^\d\d:\d\d$/.test(a.reminder) : true);

  const radio = (name: string, value: string, checked: boolean, label: string | Node, onPick: () => void) => {
    const input = h('input', { type: 'radio', name, value, checked });
    input.addEventListener('change', onPick);
    return h('label', { class: `choice ${name}-choice` }, input, label);
  };

  /** The rug as it will be: bare warp threads until a colour is chosen, as long as the days say. */
  const preview = () => {
    const coloured = STEPS[at] === 'colorway';
    const days = validDays() ? a.days : 7;
    const rows = Array(days).fill(coloured ? 'done' : 'future');
    const c = rugThumb({ days, rows, colorway: a.colorway }, 170, 200, 'wizard-preview', !coloured);
    c.dataset.colorway = a.colorway;
    return h('div', { class: 'wizard-stage' }, c);
  };

  const draw = () => {
    const step = STEPS[at];
    const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
    const nextBtn = h('button', { class: 'btn', type: 'button', 'data-action': step === 'colorway' ? 'finish' : 'next' },
      step === 'colorway' ? tr('start_weaving') : tr('wiz_next'));
    const refresh = () => { nextBtn.disabled = !ready(step); };
    let body: Node[];

    if (step === 'step') {
      const input = h('input', { name: 'step', type: 'text', dir: 'auto', maxlength: String(MAX_STEP), placeholder: tr('step_placeholder'), autocomplete: 'off', enterkeyhint: 'next', value: a.step });
      input.value = a.step;
      input.addEventListener('input', () => { a.step = input.value; refresh(); });
      const examples = tr('wiz_examples').split('|').map((text) =>
        h('button', { class: 'choice example', type: 'button', onclick: () => { input.value = text; a.step = text; refresh(); } }, text));
      body = [input, h('div', { class: 'choices chips' }, ...examples)];
    } else if (step === 'days') {
      const hint = h('p', { class: 'days-hint' });
      // A text field with the number keypad, so Persian shows Persian digits (a number field can't).
      const custom = h('input', { name: 'custom-days', type: 'text', maxlength: '2', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'next', placeholder: tr('days_custom'), 'aria-label': tr('days_custom'), value: local(a.customDays) });
      const choices = DAYS.map((n) => radio('days', String(n), !a.customDays && a.days === n, tr('days_value', { n }), () => {
        a.days = n; a.customDays = ''; custom.value = ''; hint.textContent = ''; redrawPreview(); refresh();
      }));
      custom.addEventListener('input', () => {
        const latin = custom.value.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '');
        custom.value = local(latin);
        a.customDays = latin;
        if (latin !== '') {
          a.days = Number(latin);
          choices.forEach((c) => (c.querySelector('input')!.checked = false));
        }
        hint.textContent = validDays() ? '' : tr('days_hint');
        redrawPreview(); refresh();
      });
      // The plan picker keeps its own chips; its answer is read back whenever it changes.
      const keep = a.plan ?? { weekdays: 127, every: 1 };
      const plan = dayPlanPicker(keep, () => { a.plan = plan.value(); refresh(); });
      body = [h('p', { class: 'wizard-sub' }, tr('days_label')), h('div', { class: 'choices' }, ...choices, custom), hint, plan.field];
    } else if (step === 'reminder') {
      const custom = h('input', { name: 'custom-time', type: 'time', 'aria-label': tr('days_custom'), value: a.customTime });
      const choices = TIMES.map((time) => radio('reminder', time, !a.customTime && a.reminder === time, local(time), () => {
        a.reminder = time; a.customTime = ''; custom.value = ''; refresh();
      }));
      custom.addEventListener('input', () => {
        a.customTime = custom.value;
        if (custom.value) { a.reminder = custom.value; choices.forEach((c) => (c.querySelector('input')!.checked = false)); }
        refresh();
      });
      body = [h('div', { class: 'choices' }, ...choices), h('label', { class: 'field other-time' }, h('span', {}, tr('days_custom')), custom)];
    } else {
      // The four classic rugs first; below them every other design, grouped by the habit it pictures.
      body = (['classic', ...CATEGORIES] as const).map((cat) => h('section', { class: 'design-group', 'data-category': cat },
        h('h2', {}, tr(`cat_${cat}` as MessageKey)),
        h('div', { class: 'choices swatches designs' }, ...DESIGNS.filter((d) => d.category === cat).map((d) =>
          radio('colorway', d.id, a.colorway === d.id,
            h('span', { class: 'design-pick' }, rugThumb({ days: 7, rows: Array(7).fill('done'), colorway: d.id }, 84, 70, 'design-thumb'), h('span', {}, d.name[lang()])),
            () => { a.colorway = d.id; redrawPreview(); })))));
    }

    nextBtn.addEventListener('click', () => {
      if (!ready(step)) return;
      if (step === 'colorway') void send(nextBtn, status);
      else { at++; draw(); }
    });
    const back = at > 0 ? h('button', { class: 'btn secondary', type: 'button', 'data-action': 'back', onclick: () => { at--; draw(); } }, tr('wiz_back')) : null;

    let stage = preview();
    function redrawPreview() { const next = preview(); stage.replaceWith(next); stage = next; }
    const nav = h('div', { class: 'wizard-nav' }, back, nextBtn);
    const wizard = h('div', { class: 'wizard' },
      h('header', { class: 'topbar' }, h('span', { class: 'brand' }, tr('workshop')),
        h('span', { class: 'wizard-dots', 'aria-hidden': 'true' }, ...STEPS.map((_, i) => h('i', { class: i <= at ? 'on' : '' })))),
      stage,
      h('section', { class: 'wizard-step panel form', 'data-step': step },
        h('h1', { class: 'wizard-q' }, tr(`wiz_${step}_q` as MessageKey)),
        ...body,
        status,
        nav),
    );
    keyboardFriendly(wizard, nav, nextBtn);
    root.replaceChildren(wizard);
    refresh();
  };

  const send = async (btn: HTMLButtonElement, status: HTMLElement) => {
    btn.disabled = true;
    status.textContent = '';
    try {
      const created = await api.post<HabitView>('/api/habits', {
        step: a.step.trim(), days: a.days, reminder: a.reminder, colorway: a.colorway, kind: 'other',
        weekdays: a.plan?.weekdays ?? 127, every: a.plan?.every ?? 1,
      });
      state.habits = [...state.habits, created];
      go(`rug/${created.id}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      status.textContent = code === 'step_required' ? tr('err_step_required') : code === 'step_too_long' ? tr('err_step_too_long') : tr('err_generic');
      btn.disabled = false;
    }
  };

  draw();
}

const typed = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && ['text', 'number', 'time'].includes(el.type);

/** While a field has the keyboard: hide the picture, keep Next just under the field, Enter = Next, a tap elsewhere = done. */
/** A phone or tablet, whose on-screen keyboard takes half the screen. */
const touchScreen = () => !window.matchMedia || window.matchMedia('(pointer: coarse)').matches;

function keyboardFriendly(wizard: HTMLElement, nav: HTMLElement, next: HTMLButtonElement): void {
  wizard.addEventListener('focusin', (e) => {
    if (!typed(e.target) || !touchScreen()) return; // a computer has no keyboard sliding over the page: nothing should move
    wizard.classList.add('typing');
    setTimeout(() => nav.scrollIntoView?.({ block: 'nearest' }), 300); // after the keyboard has slid up
  });
  wizard.addEventListener('focusout', () => setTimeout(() => { if (!typed(document.activeElement)) wizard.classList.remove('typing'); }, 0));
  wizard.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !typed(e.target)) return;
    e.preventDefault();
    if (next.disabled) (e.target as HTMLInputElement).blur();
    else next.click();
  });
  wizard.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    if (t.closest?.('input, button, label, select, textarea')) return;
    if (typed(document.activeElement)) document.activeElement.blur();
  });
}
