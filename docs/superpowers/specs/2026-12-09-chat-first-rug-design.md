# First rug in the chat — design

## Why
People start @RajHabitBot but never make a rug. A rug can only be made in the mini app today, and
nobody without a rug ever hears from the bot again (reminders and last calls need a rug). A short
conversation in Telegram itself lowers the step to the first rug and reaches the people we are
silently losing. The same conversation is the base for a later New Year "who do you want to be"
ritual (out of scope here).

## Goals
- A person can make their first rug entirely in the chat, in three questions.
- New people get the conversation right at /start (the workshop button stays next to it).
- People without a rug get one gentle message, once, a few days after joining (this includes the
  people already in the bot today without a rug).

## Non-goals
- Editing or deleting rugs in the chat (the workshop does that).
- Goals, intentions, the New Year flow.
- Changing the mini app's new-rug form.

## Anti-goals
- Nagging: the rug-less message is sent at most once per person, ever.
- Trapping: every step has a way out (Later / open the workshop); commands always work.
- Showing anyone's step text anywhere but their own chat (dashboard rule stands).

## The conversation (fa shown; en mirrors it)
1. "می‌خوای هر روز چه کار کوچیکی بکنی؟ یه جمله بنویس. مثلاً «۱۰ صفحه کتاب»"
   Buttons: [بعداً] [باز کردن کارگاه]. The next text message is the step (same rules as the app:
   not empty, at most 80 letters; otherwise a gentle retry).
2. "چند روز ببافیمش؟" [۷] [۲۱] [۳۰] [۶۶]
3. "کِی یادت بندازم؟" [۸ صبح] [۱۲ ظهر] [۱۸ عصر] [۲۱ شب]
4. The rug is created; the bot sends its picture-free confirmation and offers today's row:
   [بافتم ✅] (the existing c:habit:day callback) [باز کردن کارگاه].

## Approaches
- **Chosen: keep the half-finished rug in the database.** A `draft` (JSON) column on users holds
  the stage and answers; it is cleared when the rug is made or the person taps Later.
- Rejected: carrying the answers in button data. Telegram allows 64 bytes per button, and the
  step (up to 80 letters, in Persian two bytes each) does not fit; the free-text step needs state anyway.
- Rejected: Telegram's force-reply alone. It shows a reply box but still keeps no answers between steps.

## Decided
- Both entry points: /start (new people, and /start again from anyone with no rug) and a one-time
  nudge. /new also starts the conversation, with the workshop button beside it.
- Defaults the chat does not ask: every day, a random colorway, kind "other". All editable in the workshop.
- Rugs are made through the same code path as the app (same checks, same scheduling).

## My calls (Claude's — correct any)
- Nudge after 3 days without a rug (not 7: the first days are when interest is warm), sent between
  10:00 and 20:00 in the person's time zone, recorded in a `nudged_at` column so it never repeats.
- Time zone: the chat cannot know it. It uses the stored one (Tehran unless the app set another);
  when it was never set, the confirmation adds "times are Tehran time; you can change it in the workshop".
- Day choices 7/21/30/66 and hour choices 8/12/18/21; anything else lives in the workshop.

## Left to the builder
Exact copy for en, the retry wording, the migration number, tests per existing vitest patterns.
