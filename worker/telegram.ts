// One place that creates the Telegram API client, so tests can record outgoing calls instead of sending them.
import { Api, type Transformer } from 'grammy';
import type { Env } from './env';

export const telegramTestHooks: { transformers: Transformer[] } = { transformers: [] };

export function getApi(env: Env): Api {
  const api = new Api(env.BOT_TOKEN);
  if (telegramTestHooks.transformers.length) api.config.use(...telegramTestHooks.transformers);
  return api;
}
