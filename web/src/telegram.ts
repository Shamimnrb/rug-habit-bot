// The little bit of Telegram we use. Telegram's script (loaded in index.html) puts it on window.Telegram.WebApp.
export interface WebApp {
  initData: string;
  ready(): void;
  expand(): void;
  close?(): void;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  showConfirm?(msg: string, cb: (ok: boolean) => void): void;
  isVersionAtLeast?(v: string): boolean;
  /** Telegram 8.0+: opens a chat picker for a message the bot prepared. */
  shareMessage?(id: string, cb?: (sent: boolean) => void): void;
  openTelegramLink?(url: string): void;
  HapticFeedback?: { impactOccurred(s: 'light' | 'medium' | 'heavy'): void; notificationOccurred?(s: 'success' | 'warning' | 'error'): void };
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void };
  MainButton?: {
    setText(t: string): void; show(): void; hide(): void; enable(): void; disable(): void;
    showProgress(): void; hideProgress(): void; onClick(cb: () => void): void; offClick(cb: () => void): void;
  };
}

export function webApp(): WebApp | undefined {
  return (globalThis as any).Telegram?.WebApp;
}
