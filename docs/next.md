# Ideas for later

## Weave together (the next big feature)

Two friends weave the same habit side by side. Doing a habit with a partner is one of the strongest reasons people keep it, and it gives people a real reason to invite each other.

- One weaver invites a friend to a shared habit, e.g. "Read 10 pages", with the same start date and length.
- Each of them weaves their own rug, but the loom screen shows both rugs side by side.
- The bot tells each one when the other has woven today's row: "Sara wove her row. Your turn."
- Builds on the invite links (`/start inv_<code>`) added with "Invite a friend".

**When:** build it once a few people are weaving regularly, so there are real pairs to try it. That's close now: check the dashboard's "Wove in the last 3 days" number. Before building, settle the open questions below.

Open questions to settle before building:
- Can more than two people weave together?
- What happens if one of them stops or deletes the rug?
- How much does each see of the other: rows only, or gaps too?

## A rug with your own picture (premium idea)

From a user: "If I want to run a marathon next year, I'd like my rug to show that." The rug's central motif becomes a picture of the goal (a runner, a book, a mountain), woven in row by row like any other rug.

- **Without AI:** the person picks a photo or drawing. The phone shrinks it to the rug's grid and repaints it in the rug's few wool colours. This is an old, simple technique (resizing plus reducing colours). It's free to run, and the photo never has to leave the phone.
- **With AI:** the person types the goal ("marathon") and an image model draws a motif. Nicer, but each picture costs money, so it fits a paid tier.
- **Premium:** Telegram has its own in-app currency, Stars, that bots can charge in. The database already has a `stars` column on users, kept for something like this.

Open questions:
- Photo-to-pattern only, AI only, or both?
- What do people pay: per rug, or once?
- Small grids lose detail. Which pictures still read well at rug size?

## A gallery of finished rugs (community)

A Telegram channel, e.g. "Raj Gallery", where finished rugs are hung for everyone to see. It celebrates the people who finished, and shows newcomers what they could make.

**When:** open it with the first finished rug, or once there are a few, so the gallery never starts empty. The dashboard's "Rugs on the loom · N finished" tile shows when that happens. The first rugs that started on 6 December finish at the earliest around 13 December (7-row rugs) or 5 January (30-row rugs).

- When a rug is finished, the gallery screen offers "Hang it in the Raj Gallery". It's always the person's choice, never automatic.
- The bot posts the share card to the channel. The person chooses whether their habit name and first name are shown.
- A channel (only the bot posts) needs no moderation. A group (anyone can talk) feels warmer but has to be looked after.
- The share card and the bot's welcome can link to the gallery.

Open questions:
- Channel, group, or a channel with comments?
- Should someone be able to take their rug down later?
