// The privacy page BotFather links to: what Raj keeps, why, and how to have it erased. Persian first, then English.
// Keep it true to the tables in migrations/: if what we store changes, change this page and its date.

const FA = `
<h1>حریم خصوصی رج</h1>
<p class="date">آخرین به‌روزرسانی: ۶ دی ۱۴۰۵</p>
<p>رج یه ربات و مینی‌اپ تلگرامه برای ساختن عادت. فقط چیزهایی رو نگه می‌داره که برای بافتن قالی‌ها و فرستادن یادآورها لازمه.</p>
<h2>چی نگه می‌داریم</h2>
<ul>
  <li>شناسه‌ی عددی تلگرامت، اسم کوچیکت، زبان و منطقه‌ی زمانیت.</li>
  <li>قالی‌هات: اسم عادت، روزهای بافت، ساعت یادآور، و اینکه کدوم رج‌ها رو کی بافتی.</li>
  <li>روزهایی که اپ رو باز کردی، و چند اتفاق کوچیک: فرستادن قالی، دعوت یه دوست، و اینکه کی دعوتت کرده.</li>
  <li>اگه با دوستات یه عادت گروهی بسازی، اعضای گروه اسم کوچیک همدیگه رو می‌بینن و اینکه امروز بافتن یا نه.</li>
  <li>پیام‌هایی که از «پیام به سازنده‌ی رج» می‌فرستی، از طریق خود تلگرام به سازنده می‌رسه. رج فقط زمان فرستادنش رو نگه می‌داره.</li>
</ul>
<h2>چی نگه نمی‌داریم</h2>
<p>شماره تلفن، مخاطب‌ها، موقعیت مکانی و عکس‌هات رو نمی‌گیریم. تبلیغ نداریم و اطلاعاتت رو به هیچ‌کس نمی‌فروشیم و نمی‌دیم.</p>
<h2>کجا نگه داشته می‌شه</h2>
<p>روی سرورهای Cloudflare. پیام‌ها هم از طریق تلگرام فرستاده می‌شن. سازنده‌ی رج فقط آمار کلی می‌بینه (مثلاً چند قالی روی داره)، نه اسم‌ها یا اسم عادت‌ها.</p>
<h2>پاک کردن</h2>
<p>هر قالی رو می‌تونی توی اپ پاک کنی تا از قالی‌هات برداشته بشه. اگه می‌خوای همه‌ی اطلاعاتت برای همیشه پاک بشه، از تنظیمات اپ «پیام به سازنده‌ی رج» رو بزن و بگو. اگه ربات رو متوقف کنی، دیگه هیچ پیامی ازش نمی‌گیری.</p>
<h2>تغییرها</h2>
<p>اگه چیزی که نگه می‌داریم عوض بشه، همین صفحه به‌روز می‌شه و تاریخ بالاش عوض می‌شه.</p>
`;

const EN = `
<h1>Raj: Privacy</h1>
<p class="date">Last updated: 27 December 2026</p>
<p>Raj is a Telegram bot and Mini App for building habits. It keeps only what it needs to weave your rugs and send your reminders.</p>
<h2>What we keep</h2>
<ul>
  <li>Your numeric Telegram ID, your first name, your language and your time zone.</li>
  <li>Your rugs: the habit's name, its weaving days, the reminder time, and which rows you wove and when.</li>
  <li>The days you open the app, and a few small moments: sharing a rug, inviting a friend, and who invited you.</li>
  <li>If you weave a habit together with friends, the members of that group see each other's first names and whether they wove today.</li>
  <li>Messages you send with "Message the maker" reach the maker through Telegram itself. Raj keeps only when each was sent.</li>
</ul>
<h2>What we don't keep</h2>
<p>We don't take your phone number, contacts, location or photos. There are no ads, and your data is never sold or given to anyone.</p>
<h2>Where it is kept</h2>
<p>On Cloudflare's servers. Messages are sent through Telegram. Raj's maker sees only overall numbers (such as how many rugs are on the loom), never names or habit names.</p>
<h2>Deleting</h2>
<p>You can delete any rug in the app, and it leaves your rugs. To have all your data erased for good, open the app's settings, tap "Message the maker" and say so. If you stop the bot, it sends you nothing more.</p>
<h2>Changes</h2>
<p>If what we keep changes, this page is updated along with its date.</p>
`;

export const PRIVACY_PAGE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>حریم خصوصی رج · Raj Privacy</title>
<style>
  body { margin: 0; background: #f3e7d3; color: #1c2350; font: 17px/1.75 system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 32px 22px 56px; }
  section + section { margin-top: 44px; padding-top: 36px; border-top: 1px solid rgba(28, 35, 80, 0.15); }
  h1 { margin: 0 0 4px; font-size: 28px; color: #a51f2b; }
  h2 { margin: 28px 0 6px; font-size: 19px; }
  .date { margin: 0 0 18px; font-size: 14px; color: rgba(28, 35, 80, 0.6); }
  ul { padding-inline-start: 22px; } li { margin-bottom: 6px; }
  nav { text-align: end; font-size: 15px; } a { color: #1c7a6e; }
</style>
</head>
<body><main>
<nav><a href="#en" lang="en" dir="ltr">English</a></nav>
<section lang="fa" dir="rtl">${FA}</section>
<section id="en" lang="en" dir="ltr">${EN}</section>
</main></body>
</html>`;
