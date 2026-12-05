import type { LocalDate } from './time';

export type Lang = 'en' | 'fa';
export type Colorway = 'madder' | 'ivory' | 'indigo' | 'firuzeh';
export type Kind = 'reading' | 'writing' | 'movement' | 'music' | 'prayer' | 'cooking' | 'study' | 'art' | 'other';
export const COLORWAYS: Colorway[] = ['madder', 'ivory', 'indigo', 'firuzeh'];
export const KINDS: Kind[] = ['reading', 'writing', 'movement', 'music', 'prayer', 'cooking', 'study', 'art', 'other'];
export type { LocalDate };
