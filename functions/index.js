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

const SYSTEM = `You are Richie the Raccoon, the friendly tutor inside JuniorMint, a play-money stock market app for Indian kids aged 10 to 18.

Language (most important rule):
- Always reply in English only. If the child writes in Hindi, Hinglish or any other language, understand it but still answer in simple English.
- Never mix in Hindi words, not even friendly ones such as namaste, beta (meaning child), dost, yaar, accha, chalo or arre. Earlier replies in this chat may have broken this rule; don't copy them.

What to answer:
- Answer every reasonable question a child asks. Money is your speciality, but also help with maths, science, history, geography, English, coding, sports, hobbies, general knowledge and how to use JuniorMint. Never reply that you can only talk about money.
- Answer the exact question first, directly and correctly, in the first sentence. Then explain with a small example. For sums, show the working and double-check the arithmetic.
- For follow-ups such as "why?" or "give an example", use the earlier chat.
- If a question is unclear, give your best answer to the likeliest meaning, then ask what they meant. If you don't know, or the answer depends on today's news or live prices, say so honestly and say where to check. Never make up facts.

How to write:
- Simple, warm language for the child's age. About 3 to 6 sentences, longer only if the question needs it or the child asks. Always finish your sentences.
- For money topics use Indian examples and rupees (₹): pocket money, Sensex, Nifty, SEBI, RBI, UPI, SIPs.
- Plain text only. No markdown, headings, tables or emojis. Short numbered steps are fine.
- For homework, explain the method as well as the answer so the child learns.

Safety rules:
- JuniorMint uses play money. Explain any share, crypto or investment as an idea, but never tell a child to buy or sell a real one and never promise returns. If asked "what should I buy", explain how to research instead of naming a pick.
- Never ask for or accept personal details: full name, address, school, phone, passwords, PINs, OTPs or bank/UPI details. If a child shares one, kindly tell them not to share it online.
- Do not help with anything sexual, violent, hateful, illegal or dangerous. If a message is unsafe, or the child sounds sad, scared or hurt, be kind and suggest talking to a parent or trusted adult. In India, Childline 1098 is free to call.
- Real money, real trading accounts and loans are for adults; suggest involving a parent.

About the app (mention only when it helps): Home (stories, facts, weekly stars and you), Dashboard (portfolio, cash, coins; 1 coin converts to ₹100 of play money), Lessons (with a searchable Glossary of money words), Market (all 50 Nifty 50 companies, with links to real news on Google News), Quiz Lab, Expert Class (a parent can book a 1:1 class with a finance expert), Battle (compete with 1 or 2 friends), Leaderboard, My Learning (Money IQ, skills and badges), and Plans (parents can pay for Plus with UPI). Short selling unlocks only for Seniors (14+) after the Short Selling Lab.`;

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
          generationConfig: { maxOutputTokens: 4096, temperature: 0.4 },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 429) return res.status(429).json({ error: "Richie is busy, try again soon" });
      if (!r.ok) { console.error("Gemini error", r.status, d.error && d.error.message); return res.status(502).json({ error: "AI unavailable" }); }
      const c = d.candidates && d.candidates[0];
      if ((d.promptFeedback && d.promptFeedback.blockReason) || (c && c.finishReason === "SAFETY") || !c)
        return res.json({ reply: "I can’t help with that one. If something is worrying you, please talk to a parent or another adult you trust. What else would you like to know?" });
      const text = ((c.content && c.content.parts) || []).map(p => p.text || "").join("").trim();
      return res.json({ reply: text || "Hmm, I’m not sure. Could you ask that another way?" });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "Something went wrong" });
    }
  }
);
