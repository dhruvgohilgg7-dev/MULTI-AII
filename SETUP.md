# MultiAI: poora setup (Supabase + Vercel + GPay + Admin)

## 1. Kaun si key kahan jaati hai
| Key | Kahan | Browser ko milti hai? |
|---|---|---|
| Supabase URL + anon key | `config.js` | Haan (public hoti hain, safe) |
| Supabase service_role | Vercel env | Kabhi nahi |
| Gemini key (chat, free) | Vercel env `GEMINI_API_KEY` | Kabhi nahi |
| Code API key (paid) | Vercel env `CODE_API_KEY` | Kabhi nahi |
| fal.ai key (image + video, paid) | Vercel env `FAL_KEY` | Kabhi nahi |
| Telegram bot token (optional) | Vercel env | Kabhi nahi |

## 2. Setup steps (is order mein)
1. Supabase SQL Editor: pehle `supabase.sql` Run karo, phir `supabase-v2.sql` Run karo.
2. Supabase Authentication: Email provider ON, "Confirm email" ON. Google provider chalu karo (steps neeche). Site URL = apna Vercel link.
3. `config.js` mein `SUPA_URL` aur `SUPA_KEY` (anon) paste karo. Phir GitHub par push karo.
4. Vercel, Settings, Environment Variables: `.env.example` ke saare naam daalo. `ADMIN_EMAILS` mein sirf apni confirmed email. `UPI_ID` baad mein daal sakte ho (jab tak khali hai, payment screen "not set up" dikhayegi).
5. Redeploy karo. Phir `yourapp.vercel.app/admin.html` kholo, apni admin email se login karo.

Google login: Google Cloud Console mein OAuth client banao, redirect URI `https://<project>.supabase.co/auth/v1/callback`. Client ID aur Secret Supabase, Authentication, Providers, Google mein paste karo.

## 3. Payment kaise chalta hai
1. User Plans page par "Upgrade Now" dabata hai. Usse tumhari UPI ID, exact amount aur "Open GPay" button dikhta hai. Payment note mein uska User ID likha aata hai.
2. User paise bhejta hai, phir 12 digit UTR number daalkar "I have paid" dabata hai.
3. Tumhare admin panel mein request aati hai (beep + browser alert). Telegram laga ho to phone par bhi message aata hai.
4. Tum **apna GPay ya bank app kholkar** dekhte ho ki paise aaye ya nahi. Admin panel mein tick lagaye bina "Approve" button chalta hi nahi.
5. Approve dabate hi user ki screen par 60 second ka countdown chalta hai, phir plan unlock ho jata hai.
6. Direct dena ho to "Give a plan directly" mein User ID ya email daalo.

## 4. Scam se bachne ke niyam
- Notification sirf "request" hai, paisa nahi. Approve tabhi karo jab tumhare apne GPay ya bank app mein paise dikh rahe hon.
- Amount aur UTR dono match karo. Note mein user ka ID bhi dekho.
- Ek UTR dobara use nahi ho sakta (database rokta hai).
- Admin panel sirf `ADMIN_EMAILS` wali confirmed email se khulta hai. Server har action par ye check karta hai.
- Koi bhi link ya screenshot par bharosa mat karo, sirf apna bank app.
- API credits sirf official provider se khareedo (fal.ai, Google, OpenAI). "16 dollar mein bahut saare credits" jaise third-party sellers se mat lo: chori ke card, achanak band hone ka risk.
- fal.ai prepaid balance hai, yani jitna daloge utna hi kharch hoga. Pehle chhota balance daalo.
- Personal GPay par bahut zyada payments aane par bank flag kar sakta hai. Users badhein to Razorpay jaisa business gateway lo.

## 5. Nuksan se bachne ka hisaab
Credits ka daam real API kharch se upar rakha hai (`lib/core.js` ke `MODELS` aur `index.html` ke `MODELS` dono mein same hona chahiye).
| Cheez | Credits | Tumhara andaaza kharch | Sabse sasta plan par kamai (Ultimate, ~$0.80 per 1000) |
|---|---|---|---|
| Chat (Gemini free) | 1 to 10 | $0 | sab munafa |
| Code | 3 to 8 | bahut kam | theek |
| Image | 50 / 150 | $0.003 se $0.06 | $0.04 / $0.12 |
| Video (5 sec) | 2000 | $0.5 se $1.25 (model par nirbhar) | $1.60 |
Video ka asli daam model ke hisaab se badalta hai. fal.ai ke model page par "price per clip" dekho, phir `Motion Short` ke credits itne rakho ki kamai kharch se kam se kam 1.5 guna ho. Pehle har model ek baar khud chalakar bill dekho.
Paid plan 30 din ka hai. Time khatam hone par user apne aap Basic ho jata hai, jab tak wo dobara pay na kare.

## 6. Privacy ka dhyan
Gemini free tier ke prompts Google product sudharne mein use kar sakta hai. Privacy Policy mein ye zaroor likho. Chats abhi user ke browser mein hi save hote hain (server par nahi).

## 7. Test list
- Naya account banao, email confirm karo, login karo.
- Doosre account se Pro ki request bhejo (koi bhi 12 digit UTR), admin panel mein dikhe, Approve karo, countdown aaye.
- Basic user se image try karo: "needs the Pro plan" aana chahiye.
- Same UTR dobara daalo: "already submitted" aana chahiye.
- Admin email ke bina `/admin.html` kholo: "not an admin" aana chahiye.
