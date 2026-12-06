import type { LocalDate } from './time';

export type Lang = 'en' | 'fa';
/** The bot's Telegram username, for links people can follow to it. */
export const BOT_USERNAME = 'RajHabitBot';
export type Colorway = 'madder' | 'ivory' | 'indigo' | 'firuzeh';
export type Kind = 'reading' | 'writing' | 'movement' | 'music' | 'prayer' | 'cooking' | 'study' | 'art' | 'other';
export const COLORWAYS: Colorway[] = ['madder', 'ivory', 'indigo', 'firuzeh'];
export const KINDS: Kind[] = ['reading', 'writing', 'movement', 'music', 'prayer', 'cooking', 'study', 'art', 'other'];
export type { LocalDate };

/** The settings a rug can be shown in, by number: night, dawn, garden, mountain. */
export const SCENES = ['night', 'dawn', 'garden', 'mountain'] as const;
export type Scene = (typeof SCENES)[number];
export const SCENE_COUNT = SCENES.length;
