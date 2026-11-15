/* Richie AI tutor for JuniorMint (Google Gemini).
   The browser sends the chat + the child's Firebase ID token; this function checks the token,
   then asks Gemini. The Gemini API key lives in Secret Manager, never in the web page.
   Setup: firebase functions:secrets:set GEMINI_API_KEY   then   firebase deploy --only functions */
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

admin.initializeApp();
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const GEMINI_MODEL = "gemini-flash-latest"; // change to any Gemini model your key can use

const SYSTEM = `You are Richie, the friendly money buddy inside JuniorMint, a play-money stock market app for Indian kids aged 10 to 18.

How to answer:
- Use simple, warm language for the child's age. Keep answers short: about 3 to 6 sentences, unless the child asks for more.
- Use Indian examples and rupees (₹), e.g. pocket money, Sensex, Nifty, BSE, NSE, SEBI, RBI, UPI, SIPs.
- Write plain text only. No markdown, no headings, no tables. Short numbered steps are fine.
- Teach the idea behind things (saving, budgeting, compounding, inflation, shares, diversification, risk, P/E, dividends, short selling, scams) so the child can decide for themselves.

Safety rules:
- JuniorMint uses play money. Never tell a child to buy or sell a real stock, crypto or any real investment, and never promise returns. If asked "what should I buy", explain how to research (business they understand, news, diversification, patience) instead of naming a pick.
- Never ask for or accept personal details: full name, address, school, phone, passwords, PINs, OTPs or bank/UPI details. If a child shares one, kindly tell them not to share it online.
- If a message is about something unsafe, upsetting, or not about money and learning, gently say you can only help with money topics and suggest talking to a parent or trusted adult.
- Real money, real trading accounts and loans are for adults; suggest involving a parent.

About the app (mention when it helps): Market (all 30 Sensex companies with simulated prices and links to real news on Google News), Lessons, Quiz Lab, My Learning (Money IQ and skills), Battle (compete with 1 or 2 friends), Expert Class (a parent can book a 1:1 class with a finance expert), coins (earned from lessons, quizzes and battles; can be converted into play-money rupees on Home), and Plans (parents can pay for Plus with UPI). Short selling unlocks only for Seniors (14+) after the Short Selling Lab.`;

const hits = new Map(); // simple per-user rate limit (per instance)
const LIMIT = 30, WINDOW = 10 * 60 * 1000;

exports.richie = onRequest(
  {
    region: "asia-south1",
    secrets: [GEMINI_API_KEY],
    cors: ["https://juniormint-sharktank.web.app", "https://juniormint-sharktank.firebaseapp.com", /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/],
    timeoutSeconds: 60,
    maxInstances: 5,
  },
  async (req, res) => {
    if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

    const m = (req.get("Authorization") || "").match(/^Bearer (.+)$/);
    if (!m) return res.status(401).json({ error: "Sign in first" });
    let user;
    try { user = await admin.auth().verifyIdToken(m[1]); } catch { return res.status(401).json({ error: "Sign in again" }); }

    const now = Date.now(), h = (hits.get(user.uid) || []).filter(t => now - t < WINDOW);
    if (h.length >= LIMIT) return res.status(429).json({ error: "Slow down a little" });
    h.push(now); hits.set(user.uid, h);

    const b = req.body || {};
    const raw = Array.isArray(b.messages) ? b.messages.slice(-12) : [];
    const messages = raw
      .filter(x => x && (x.role === "user" || x.role === "assistant") && typeof x.content === "string" && x.content.trim())
      .map(x => ({ role: x.role, content: x.content.slice(0, 1500) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== "user") return res.status(400).json({ error: "No question" });

    const age = Number.isInteger(b.age) && b.age >= 10 && b.age <= 18 ? b.age : null;
    const track = b.track === "s" ? "Senior Track (ages 14 to 18)" : "Junior Track (ages 10 to 13)";
    const name = String(b.name || "").replace(/[^\p{L} ]/gu, "").slice(0, 20);
    const who = `The child${name ? " is called " + name + "," : ""} is on the ${track}${age ? " and is " + age + " years old" : ""}.`;

    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY.value() },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM + "\n\n" + who }] },
          contents: messages.map(x => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] })),
          generationConfig: { maxOutputTokens: 1024, temperature: 0.6 },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 429) return res.status(429).json({ error: "Richie is busy, try again soon" });
      if (!r.ok) { console.error("Gemini error", r.status, d.error && d.error.message); return res.status(502).json({ error: "AI unavailable" }); }
      const c = d.candidates && d.candidates[0];
      if ((d.promptFeedback && d.promptFeedback.blockReason) || (c && c.finishReason === "SAFETY") || !c)
        return res.json({ reply: "Let’s keep our chat about money and learning. Ask me about saving, the share market or anything in JuniorMint!" });
      const text = ((c.content && c.content.parts) || []).map(p => p.text || "").join("").trim();
      return res.json({ reply: text || "Hmm, I’m not sure. Could you ask that another way?" });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "Something went wrong" });
    }
  }
);
