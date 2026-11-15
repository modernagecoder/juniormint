/* Richie AI tutor for JuniorMint on Vercel (Google Gemini).
   The browser sends the chat + the child's Firebase ID token. We check the token with Firebase,
   then ask Gemini. The key comes from the GEMINI_API_KEY environment variable in Vercel,
   never from the web page. */
const FIREBASE_WEB_KEY = "AIzaSyDv_79ngcmx0HQNA1-LFEvMsyNv-Yt1et8"; // public web key, same as in JuniorMint.html
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const ORIGINS = [/^https:\/\/juniormint-sharktank\.(web\.app|firebaseapp\.com)$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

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

const hits = new Map();
const LIMIT = 30, WINDOW = 10 * 60 * 1000;

async function uidFromToken(tok) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: tok }),
  });
  if (!r.ok) return null;
  const d = await r.json();
  return d.users && d.users[0] ? d.users[0].localId : null;
}

module.exports = async (req, res) => {
  const origin = req.headers.origin || "";
  if (ORIGINS.some(o => o.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "AI not configured" });

  const m = (req.headers.authorization || "").match(/^Bearer (.+)$/);
  if (!m) return res.status(401).json({ error: "Sign in first" });
  let uid = null;
  try { uid = await uidFromToken(m[1]); } catch {}
  if (!uid) return res.status(401).json({ error: "Sign in again" });

  const now = Date.now(), h = (hits.get(uid) || []).filter(t => now - t < WINDOW);
  if (h.length >= LIMIT) return res.status(429).json({ error: "Slow down a little" });
  h.push(now); hits.set(uid, h);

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
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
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
    if ((d.promptFeedback && d.promptFeedback.blockReason) || !c || c.finishReason === "SAFETY")
      return res.json({ reply: "Let’s keep our chat about money and learning. Ask me about saving, the share market or anything in JuniorMint!" });
    const text = ((c.content && c.content.parts) || []).map(p => p.text || "").join("").trim();
    return res.json({ reply: text || "Hmm, I’m not sure. Could you ask that another way?" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Something went wrong" });
  }
};
