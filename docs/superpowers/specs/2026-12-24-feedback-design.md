# Feedback to the maker, two-way (design)

**Why:** with few users, what they say is worth more than any chart, and today the only way to reach the owner is her Telegram username in the bot's description. She wants people to write to her from inside the app without seeing her account, and to answer them.

**Approved in chat (owner: "اره دوطرفه باشه، همینو بساز").**

## Approaches
- One-way: app → bot → owner's chat. Simplest, but no answer.
- **Two-way (chosen):** the owner replies (Telegram "Reply") to the bot's message in her own chat; the bot sends her answer to the person from Raj itself. Neither side sees the other's account.
- An inbox screen inside the app: more work, and the owner already lives in her Telegram chat.

## What people see
- Settings: a "Message the maker" button → #/feedback: one text box ("Anything at all: an idea, a problem, or just hi 🧶"), Send, then "Got it, thank you!".
- A finished rug's loom: a small "How was it?" link to the same screen.
- When the owner answers, they get a bot message "Reply from Raj's maker: …" with a button that opens #/feedback to write back.

## What the owner sees
- In her bot chat: "💬 Message from {first name} (person #N, K rugs): {text}" and a hint to Reply to answer. Persian when her own language is Persian.
- Her Reply is delivered; the bot confirms "✓ Sent". If the person blocked the bot, it says so instead.
- A Reply to any other message is ignored.

## Rules
- Text trimmed, 1–1000 characters; at most 5 messages per person per 24 hours (429 too_many).
- Only the mapping (person, time, owner message id) is stored: never the text. Nothing on the dashboard or in the data files.
- Plain text both ways (no HTML parsing), so nothing anyone types can format or inject.
- Remove "@shamimnrb" from the bot's descriptions; point to the in-app button instead.

## Left to the builder
Exact copy in both languages; styling consistent with the settings screen.
