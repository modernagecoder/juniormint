# JuniorMint – Shark Tank demo notes

**Live site:** https://juniormint-sharktank.web.app

- Firebase project `juniormint-sharktank`. Firestore is in Mumbai (`asia-south1`).
- The demo accounts already exist.
- **Continue with Google** works on the live site. First-time Google users see a short "Finish your profile" step (age, username, Parent PIN, consent).
- New deploys show up straight away: the site tells browsers not to cache the app page.
- To publish changes, run `firebase deploy` in this folder.
- If there's no internet, open `JuniorMint.html` locally. It falls back to Local demo mode.

## 3-minute demo script
1. **Login screen**: real accounts (Firebase Authentication), Parent PIN, parental-consent checkbox for the DPDP Act. Tap **Aanya · 11 · Junior**.
2. **Home and Dashboard**: Home has the welcome, a money story, a money fact, Shining Stars of the Week and Ask Richie. Dashboard has the portfolio, Money IQ, the coin wallet (convert coins to play-money ₹), and a "next step" card that points to the child's weakest skill.
3. **My Learning → Money IQ check**. Answer a couple wrong. This sets the baseline.
4. **Lessons → How to pick a stock**, then **Market → "What do you like?" → 🛍️ Food → ITC**.
   - Pick a reason ("I know & use this company") → Buy.
   - Show the Richie tip if you pick "Just guessing".
5. **My Learning → Retake**. The **Growth since you joined** card now shows baseline vs. now, skill by skill. *This is the proof that learning is happening.*
6. **Plans → Upgrade** (Parent PIN `1234`) → all 30 companies unlocked → **Parents** tab shows the weekly report card.
7. **Log out → Rohan · 15 · Senior**: screener (P/E vs sector, beta, dividend) → **Short Selling Lab** → pass → **Short sell**.
8. **Battle → On this device**: 2–3 judges play a 1-minute battle on one laptop. Same 6 stocks, same ₹10,000, most money wins. (Online battles use a 5-letter code across phones.)
9. **Ask Richie the Raccoon** (on Home): AI answers in English to any sensible question (Google Gemini), with built-in answers and a 125-word glossary as an offline fallback.
10. **Expert Class**: request a 1:1 class with a CA / CFA / CFP / SEBI RIA, parent PIN + UPI.
11. **Leaderboard → Top portfolios**: podium of the best-performing portfolios.
12. **What's Next**: the roadmap (live prices, AutoPay, voice Richie, schools). Let a judge vote.

Demo logins: `aanya@demo.juniormint.app` / `rohan@demo.juniormint.app`, password `demo1234`, Parent PIN `1234`.

## Curriculum (what students actually learn)
- **Junior (16 lessons)**
  - Money basics: what money is, needs vs. wants, 50-30-20 budget, pocket money, banks & interest, inflation
  - Share market: what a share is, how the exchange works, bulls & bears, how to pick a stock, short selling as a story
  - Goals & emergency fund
  - Stay safe: scam spotter
- **Senior (22 lessons)**
  - Money & freedom: compounding & Rule of 72 (calculator), **financial freedom / FIRE (calculator)**, loans & credit score, taxes (STCG/LTCG)
  - Investing: risk and return; asset classes; mutual funds, index funds & SIPs; rupee cost averaging; sector weights
  - Markets & analysis: research checklist, reading company results, news detective, IPOs
  - Mind & safety: investor psychology, scams, Short Selling Lab
- **Points**
  - Coins for passing each lesson, plus +3 for every first correct answer.
  - Quiz Lab: 20-question bank per age group, played in random rounds of 8, unseen questions first. +10 coins per question, once only.
- Every answer feeds the skill-mastery scores in My Learning.

## How we prove learning is happening
- **Money IQ, measured before and after.** Baseline at sign-up, retakes later. The growth is shown per skill.
- **Skill mastery (7 skills).** Every answer in lessons, quizzes and Money IQ is tagged to a skill, and recent answers count more.
- **Decision journal.** Every buy or short records *why*. "Decision quality" is the % of trades backed by research instead of tips or guesses.
- **Behaviour signals.** Diversification across sectors, trading on fresh news, streaks, badges and an activity timeline.
- **Parent report card (Plus).** Strongest and weakest skill, Money IQ change, decision quality and diversification.

## Answers to the judges' questions
**1. Login and profiles**
- Firebase Authentication (email + password, real password-reset emails).
- Cloud Firestore stores each child's progress, protected by per-user security rules.
- Unique usernames, a hashed Parent PIN, password rules that depend on age, parental consent at sign-up, and change-password and delete-account options.

**2. Monetisation**
- Free: 10 companies.
- Plus: ₹99/month or ₹799/year, approved with the Parent PIN.
- Schools: ₹299 per student per year.
- Investor-education partners, and a broker referral at 18.
- No ads to kids, and we never sell their data.

**3. UPI**
- UPI checkout is in the app (demo): Plans → Plus, and Expert Class payments. Parent enters their UPI ID, approves in their UPI app; Parent PIN required first.
- Going live needs an RBI-authorised payment aggregator (e.g. Razorpay), parent KYC and NPCI AutoPay mandates.
- Trading is always play money. Kids never enter payment details.

**4. Realism and how a child picks a stock**
- All 30 Sensex companies. Each stock moves with the market, its sector and the news (factor model).
- Juniors pick through "What do you like?" and a report card.
- Seniors pick through the screener and a pre-trade checklist.
- Phase 2: delayed real BSE/NSE prices from a licensed data vendor.

**5. Short selling**
- Juniors: taught as a story only.
- Seniors: unlocked after passing the Short Selling Lab test.
- Trades need 100% margin, with an automatic margin call at a 50% loss.
- The lesson teaches India's rules: intraday-only for retail, F&O or SLB to hold overnight, no naked shorts, 18+ to trade for real.
