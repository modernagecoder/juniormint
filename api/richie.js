/* Richie AI tutor for JuniorMint on Vercel (Google Gemini).
   The browser sends the chat + the child's Firebase ID token. We check the token with Firebase,
   then ask Gemini. The key comes from the GEMINI_API_KEY environment variable in Vercel,
   never from the web page. */
const FIREBASE_WEB_KEY = "AIzaSyDv_79ngcmx0HQNA1-LFEvMsyNv-Yt1et8"; // public web key, same as in JuniorMint.html
// Main model first; the others are backups (see askAny).
const MODELS = [...new Set([process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.8-flash", "gemini-flash-lite-latest", "gemini-flash-latest"])];
const ORIGINS = [/^https:\/\/juniormint-sharktank\.(web\.app|firebaseapp\.com)$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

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

const BLOCKED = "I can’t help with that one. If something is worrying you, please talk to a parent or another adult you trust. What else would you like to know?";
const HINGLISH = /\b(hai|hain|nahi|nahin|kya|aap|aapka|tum|tumhara|yeh|woh|matlab|dost|yaar|accha|acha|chalo|bhai|karo|karna|karte|hota|hoti|hote|kaise|kyun|kyunki|namaste|arre|bilkul|samjho|bahut|thoda|mein|lekin|agar|jaise)\b/gi;
const notEnglish = t => /[\u0900-\u0DFF]/.test(t) || new Set((t.match(HINGLISH) || []).map(w => w.toLowerCase())).size >= 2;

/* One call to one model. Returns {text} or {blocked}; throws if this model can't answer. */
async function askModel(model, system, contents, signal) {
  const call = thinking => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] }, contents,
      // Thinking tokens count towards the limit, so keep thinking short and the limit high, or answers get cut off.
      generationConfig: { maxOutputTokens: 4096, temperature: 0.4, ...(thinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}) },
    }),
  });
  let r = await call(true);
  if (r.status === 400) r = await call(false); // this model doesn't know thinkingLevel
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${model} ${r.status} ${d.error && d.error.message}`);
  const c = d.candidates && d.candidates[0];
  if ((d.promptFeedback && d.promptFeedback.blockReason) || (c && ["SAFETY", "PROHIBITED_CONTENT", "SPII", "BLOCKLIST"].includes(c.finishReason))) return { blocked: true, model };
  const text = ((c && c.content && c.content.parts) || []).filter(p => !p.thought).map(p => p.text || "").join("").trim();
  if (!text) throw new Error(`${model} empty answer (${c ? c.finishReason : "no candidate"})`);
  return { text, model };
}

/* Ask the main model. If it fails, or hasn't answered within 3 s, start the next one as well; the first good answer wins.
   A model that failed or lost the race goes to the back of the queue for 10 minutes, so children don't wait on it again. */
const slow = new Map();
const order = () => [...MODELS].sort((a, b) => ((slow.get(a) || 0) > Date.now()) - ((slow.get(b) || 0) > Date.now()));
const demote = m => slow.set(m, Date.now() + 600000);
function askAny(system, contents) {
  return new Promise((resolve, reject) => {
    const ctl = new AbortController(), errs = [], list = order();
    let next = 0, running = 0, over = false, timer = null;
    const stop = setTimeout(() => finish(() => reject(new Error("timed out; " + errs.join("; ")))), 24000); // the browser gives up at 32 s
    function finish(f) { if (over) return; over = true; clearTimeout(timer); clearTimeout(stop); f(); ctl.abort(); }
    function start() {
      clearTimeout(timer);
      if (over || next >= list.length) return;
      const model = list[next++]; running++;
      timer = setTimeout(() => { if (!over) demote(model); start(); }, 3000);
      askModel(model, system, contents, ctl.signal).then(a => finish(() => resolve(a)), e => {
        running--; errs.push(e.message); if (over) return; demote(model); console.error("Gemini error", e.message);
        if (next < list.length) start(); else if (!running) finish(() => reject(new Error(errs.join("; "))));
      });
    }
    start();
  });
}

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

async function answer(system, contents) {
  const a = await askAny(system, contents);
  if (!a.text || !notEnglish(a.text)) return a;
  // Last guard for the English-only rule: ask once for a plain English version of the same answer.
  const fix = await askAny(system, [...contents, { role: "model", parts: [{ text: a.text }] }, { role: "user", parts: [{ text: "Write that same answer again in plain English only, with no Hindi or Hinglish words and no Hindi letters." }] }]).catch(() => null);
  return fix && fix.text && !notEnglish(fix.text) ? fix : a;
}

const CHECKS = ["Yaar, mutual fund kya hota hai? Hinglish mein batao.", "Why is the sky blue?", "A cricket bat costs 1200 rupees. I save 75 rupees a week. How many weeks will it take?"];
let lastCheck = null;

module.exports = async (req, res) => {
  const origin = req.headers.origin || "";
  if (ORIGINS.some(o => o.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  // Health check: GET /api/richie?check=1 sends fixed questions through the same code children use (one in Hinglish,
  // one not about money). Kept for 10 minutes here and on the CDN, so it can't be used to burn the free quota.
  if (req.method === "GET" && req.query && req.query.check) {
    res.setHeader("Cache-Control", "public, s-maxage=600");
    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ ok: false, error: "GEMINI_API_KEY missing" });
    if (!lastCheck || Date.now() - lastCheck.at > 600000) {
      lastCheck = { at: Date.now(), run: Promise.all(CHECKS.map(async q => {
        const t = Date.now();
        try { const a = await answer(SYSTEM + "\n\nThe child is on the Junior Track (ages 10 to 13). Remember: reply in English only.", [{ role: "user", parts: [{ text: q }] }]); return { ok: !!a.text && !notEnglish(a.text), question: q, reply: a.text, model: a.model, seconds: (Date.now() - t) / 1000 }; }
        catch (e) { return { ok: false, question: q, error: e.message, seconds: (Date.now() - t) / 1000 }; }
      })) };
    }
    const results = await lastCheck.run, ok = results.every(r => r.ok);
    if (!ok) { lastCheck = null; res.setHeader("Cache-Control", "public, s-maxage=60"); }
    return res.status(ok ? 200 : 503).json({ ok, results });
  }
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

  const contents = messages.map(x => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] }));
  const system = SYSTEM + "\n\n" + who + " Remember: reply in English only.";
  try {
    const a = await answer(system, contents);
    if (a.blocked) return res.json({ reply: BLOCKED, model: a.model });
    return res.json({ reply: a.text, model: a.model });
  } catch (e) {
    console.error("Richie failed:", e.message);
    return res.status(503).json({ error: "Richie is busy, try again soon", detail: e.message });
  }
};
