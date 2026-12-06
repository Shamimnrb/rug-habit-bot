import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sound } from '../../web/src/sound';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { renderSettings } from '../../web/src/screens/settings';
import { playWeave } from '../../web/src/weave';
import type { HabitView } from '../../shared/views';

describe('weaving sounds', () => {
  beforeEach(() => {
    localStorage.clear();
    delete (globalThis as any).AudioContext;
    (globalThis as any).Telegram = { WebApp: { initData: 'note' } };
  });

  it('is on until the weaver turns it off, and remembers the choice', () => {
    expect(sound.enabled()).toBe(true);
    sound.setEnabled(false);
    expect(sound.enabled()).toBe(false);
    expect(localStorage.getItem('raj.sound')).toBe('off');
  });

  it('stays silent, without errors, on a phone with no audio', async () => {
    expect(() => { sound.unlock(); sound.knot(); sound.beat(); sound.finish(); }).not.toThrow();
    const habit = { days: 30, rows: Array(30).fill('future'), colorway: 'madder', scene: 0 } as unknown as HabitView;
    await expect(playWeave(null, habit, 1)).resolves.toBeUndefined();
  });

  it('plays nothing at all when turned off', () => {
    const start = vi.fn();
    (globalThis as any).AudioContext = class {
      state = 'running'; currentTime = 0; sampleRate = 8000; destination = {};
      resume() { return Promise.resolve(); }
      createOscillator() { return { connect: (n: any) => n, start, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, type: '' }; }
      createGain() { return { connect: (n: any) => n, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } }; }
      createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
      createBufferSource() { return { connect: (n: any) => n, start, stop() {}, buffer: null }; }
      createBiquadFilter() { return { connect: (n: any) => n, frequency: { setValueAtTime() {} }, Q: { setValueAtTime() {} }, type: '' }; }
    };
    sound.setEnabled(false);
    sound.unlock(); sound.knot(); sound.beat(); sound.finish();
    expect(start).not.toHaveBeenCalled();
    sound.setEnabled(true);
    sound.beat();
    expect(start).toHaveBeenCalled();
  });

  it('has a switch in Settings', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.body.innerHTML = '<main id="app"></main>';
    applyLang('en');
    state.user = { lang: 'en', tz: 'Asia/Tehran', tzSet: true, lastCall: true };
    const root = document.getElementById('app')!;
    renderSettings(root);
    const box = root.querySelector<HTMLInputElement>('input[name="sound"]')!;
    expect(box.checked).toBe(true);
    box.click();
    expect(localStorage.getItem('raj.sound')).toBe('off');
  });
});

describe('the weaving animation', () => {
  it('ticks as the knots go in, beats the row twice, then plays the finishing note', async () => {
    const calls: string[] = [];
    vi.spyOn(sound, 'knot').mockImplementation(() => { calls.push('knot'); });
    vi.spyOn(sound, 'beat').mockImplementation(() => { calls.push('beat'); });
    vi.spyOn(sound, 'finish').mockImplementation(() => { calls.push('finish'); });
    const haptic = vi.fn();
    (globalThis as any).Telegram = { WebApp: { initData: 'note', HapticFeedback: { impactOccurred: haptic, notificationOccurred: vi.fn() } } };
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => { now += 40; cb(now); }, 0));
    // A drawing surface that accepts every call and draws nothing.
    const g: any = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? { width: 390, height: 420 } : () => g), set: () => true });
    const habit = { days: 30, rows: Array(30).fill('future'), colorway: 'madder', scene: 0 } as unknown as HabitView;
    await playWeave(g, habit, 1);
    expect(calls.filter((c) => c === 'knot').length).toBeGreaterThanOrEqual(8);
    expect(calls.filter((c) => c === 'beat')).toHaveLength(2);
    expect(calls.at(-1)).toBe('finish');
    expect(calls.indexOf('beat')).toBeGreaterThan(calls.lastIndexOf('knot'));
    expect(haptic.mock.calls.filter(([s]) => s === 'medium')).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});

describe('a drawing error mid-animation', () => {
  it('ends the animation instead of freezing the button, and still closes the row with its note', async () => {
    const finish = vi.spyOn(sound, 'finish').mockImplementation(() => {});
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(performance.now()), 0));
    const g: any = new Proxy({}, { get: (_t, k) => (k === 'clearRect' ? () => { throw new Error('boom'); } : () => g), set: () => true });
    const habit = { days: 30, rows: Array(30).fill('future'), colorway: 'madder', scene: 0 } as unknown as HabitView;
    await expect(playWeave(g, habit, 1)).resolves.toBeUndefined();
    expect(finish).toHaveBeenCalled();
    vi.unstubAllGlobals();
  }, 2000);

  it('ends a celebration on the lit gallery even if something fails along the way', async () => {
    const { playCelebration } = await import('../../web/src/gallery');
    (globalThis as any).Telegram = { WebApp: { initData: 'note', HapticFeedback: { impactOccurred() {} } } }; // no notificationOccurred
    const ops: string[] = [];
    const g = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : typeof k === 'string' && /^(fill|stroke|clear|begin|move|line|close|arc|ellipse|bezier|quadratic|save|restore)/.test(k) ? (...a: any[]) => ops.push(String(k)) : undefined), set: () => true }) as any;
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    vi.stubGlobal('requestAnimationFrame', (cb: (n: number) => void) => { t += 400; setTimeout(() => cb(t), 0); return 0; });
    const rug = { days: 30, rows: Array(30).fill('done'), colorway: 'madder' } as any;
    await expect(playCelebration(g, rug)).resolves.toBeUndefined();
    expect(t).toBeGreaterThanOrEqual(4900);
    vi.unstubAllGlobals();
  });

  it('plays the celebration inside a painted frame and ends on it, lit, with the petals gone', async () => {
    const { playCelebration } = await import('../../web/src/gallery');
    (globalThis as any).Telegram = { WebApp: { initData: 'note' } };
    const drawn: any[] = [];
    const fills: string[] = [];
    const g = new Proxy({}, { get: (_t, k) => (k === 'drawImage' ? (...a: any[]) => drawn.push(a[0]) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : typeof k === 'string' && /^(fill|stroke|clear|begin|move|line|close|arc|ellipse|save|restore|translate|rotate)/.test(k) ? () => {} : undefined), set: (_t, k, v) => { if (k === 'fillStyle') fills.push(String(v)); return true; } }) as any;
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    vi.stubGlobal('requestAnimationFrame', (cb: (n: number) => void) => { t += 250; setTimeout(() => cb(t), 0); return 0; });
    const img = {} as CanvasImageSource;
    const rug = { days: 30, rows: Array(30).fill('done'), colorway: 'madder' } as any;
    await playCelebration(g, rug, { img, lamps: [{ x: 100, y: 60 }, { x: 290, y: 60 }] });
    expect(t).toBeGreaterThanOrEqual(6400); // long enough for the last petal to land
    expect(drawn.every((d) => d === img)).toBe(true);
    // The last frame: no dusk veil left over the room.
    fills.length = 0; drawn.length = 0;
    const { drawGallery } = await import('../../web/src/gallery');
    drawGallery(g, rug, undefined, 0, { img, lamps: [] });
    expect(drawn).toEqual([img]);
    expect(fills.some((f) => f.startsWith('rgba(48,36,28'))).toBe(false);
    vi.unstubAllGlobals();
  });

  it('makes applause from many small claps, and stays silent when sound is off', async () => {
    vi.resetModules();
    localStorage.clear();
    const { sound } = await import('../../web/src/sound'); // a fresh copy, so no audio context is left over from other tests
    const start = vi.fn();
    (globalThis as any).AudioContext = class {
      state = 'running'; currentTime = 0; sampleRate = 8000; destination = {};
      resume() { return Promise.resolve(); }
      createOscillator() { return { connect: (n: any) => n, start, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, type: '' }; }
      createGain() { return { connect: (n: any) => n, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } }; }
      createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
      createBufferSource() { return { connect: (n: any) => n, start, stop() {}, buffer: null }; }
      createBiquadFilter() { return { connect: (n: any) => n, frequency: { setValueAtTime() {} }, Q: { setValueAtTime() {} }, type: '' }; }
    };
    sound.applause(3);
    expect(start.mock.calls.length).toBeGreaterThan(40);
    start.mockClear();
    sound.setEnabled(false);
    sound.applause(3); sound.lamp();
    expect(start).not.toHaveBeenCalled();
  });
});
