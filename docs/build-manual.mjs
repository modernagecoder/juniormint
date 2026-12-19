// Builds docs/JuniorMint-Manual.pdf.
//   node docs/build-manual.mjs          -> fresh screenshots + PDF
//   node docs/build-manual.mjs --pdf    -> PDF only (reuse existing screenshots)
// Needs Google Chrome and python3. Runs the app in local demo mode (?local=1), so it never touches live data.
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 8099, DBG = 9333, ONLY_PDF = process.argv.includes("--pdf");
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
const prof = mkdtempSync(join(tmpdir(), "jm-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });

async function connect() {
  for (let i = 0; i < 60; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); const p = l.find(t => t.type === "page"); if (p) return p.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error("Chrome did not start");
}
let ws, id = 0; const pending = new Map();
function cdp(method, params = {}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }); }
async function js(expr) { const r = await cdp("Runtime.evaluate", { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(expr.slice(0, 80) + " -> " + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description)); return r.result.value; }
async function load(url) { await cdp("Page.navigate", { url }); await sleep(1500); }
async function size(w, h, mobile = false) { await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile }); }
async function shot(name, clipSel) {
  await sleep(900);
  await js(`const t=document.getElementById("toast");if(t){t.classList.remove("on");t.style.display="none"}`);
  let params = { format: "png" };
  if (clipSel) { const b = await js(`const r=document.querySelector(${JSON.stringify(clipSel)}).getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height}`); params.clip = { ...b, scale: 1 }; params.captureBeyondViewport = true; }
  const r = await cdp("Page.captureScreenshot", params);
  writeFileSync(join(ROOT, "docs/img", name + ".png"), Buffer.from(r.data, "base64"));
  console.log("  shot", name);
}
const go = h => js(`location.hash="${h}";await new Promise(r=>setTimeout(r,500));scrollTo(0,0);`);

async function screenshots() {
  const APP = `http://127.0.0.1:${PORT}/JuniorMint.html?local=1`;
  await size(1280, 800);
  await load(APP);
  await js(`localStorage.clear();sessionStorage.clear();localStorage.setItem("jm-theme","light");`);
  await load(APP);
  await shot("login");

  // ---- Senior: Rohan ----
  await js(`demo('s');await new Promise(r=>setTimeout(r,1500));`);
  await js(`S.coins=180;S.done.short=1;readNews("*");
    const b=(sym,q,r)=>{SEL=ST.findIndex(x=>x.s===sym);Q=q;RZ=r;trade("b")};
    b("HDFCBANK",20,"biz");b("INFY",10,"value");b("ITC",40,"div");b("BHARTIARTL",6,"news");b("SBIN",15,"div");for(let i=0;i<25;i++)tick();
    S.iq.push({t:Date.now()-864e5*7,score:50,by:{basics:50,value:0,div:100,news:0,risk:50,save:0},ans:[]});
    S.iq.push({t:Date.now(),score:75,by:{basics:100,value:50,div:100,news:100,risk:50,save:50},ans:[]});
    ["basics","value","div","news","risk","save"].forEach((k,i)=>{for(let j=0;j<4+i;j++)rec(k,j%3!==0)});
    S.days=[0,1,2].map(d=>{const x=new Date();x.setDate(x.getDate()-d);return dkey(x)});
    checkBadges(true);TM="";save();render();`);
  await go("#home"); await shot("home");
  await go("#dash"); await shot("dashboard");
  await shot("home-coin", ".stack .card");
  await go("#market"); await js(`SEL=ST.findIndex(x=>x.s==="INFY");render();`); await shot("market-senior");
  await go("#hub"); await shot("lessons");
  await js(`openMod("jpay");LS.i=1;render();document.querySelector(".words .chip").click();`); await shot("lesson-open");
  await go("#glossary"); await js(`GQ="card";render();`); await shot("glossary");
  await go("#quiz"); await shot("quiz");
  await js(`qa(QZ[S.track][QSET.ids[0]][2]);`); await shot("quiz-answer");
  await go("#home"); await js(`await ask("What is a P/E ratio?");`); await shot("richie", "#richie");
  await go("#learning"); await shot("learning");
  await go("#board"); await sleep(600); await shot("board-score");
  await js(`LBT="port";render();await new Promise(r=>setTimeout(r,600));`); await shot("board-portfolios");
  // The manual never shows the real experts (they change over time): hide "Meet our experts" before the picture.
  await go("#expert"); await js(`const c=document.querySelector(".xpc");if(c){const g=c.parentElement;if(g.previousElementSibling)g.previousElementSibling.remove();g.remove()}`); await shot("expert");
  await go("#battle"); await shot("battle-setup");
  await js(`BSET.n=3;render();$("#bn1").value="Kabir";$("#bn2").value="Diya";bStartLocal();BT.start=Date.now()-36000;BQ=5;
    bTrade(0,0,1);bTrade(0,1,1);bTrade(0,2,1);bTrade(1,3,1);bTrade(1,3,1);bTrade(2,4,1);BQ=1;render();`); await shot("battle-live");
  await js(`BT.start=Date.now()-BT.dur*1000-1000;btTick();`); await shot("battle-results");
  await js(`BT=null;`);
  await go("#plans"); await shot("plans-upi-card", "#upicard");
  await go("#plans"); await js(`UP="m";PMETH="upi";render();`); await shot("plans-checkout");
  await js(`$("#ppin").value="1234";pay();`); await js(`$("#vpa").value="priya@okicici";`); await shot("upi-1");
  await js(`upiSend();`); await shot("upi-2");
  await js(`upiOk();`); await shot("upi-3");
  await js(`upiDone();await new Promise(r=>setTimeout(r,400));`);
  await go("#support"); await shot("parents");
  await go("#profile"); await shot("profile");
  await go("#future"); await shot("whats-next");
  await go("#guide"); await shot("help");
  await go("#about"); await shot("about");
  await js(`await logout();await new Promise(r=>setTimeout(r,600));`);

  // ---- Junior: Aanya ----
  await js(`demo('j');await new Promise(r=>setTimeout(r,1500));`);
  await go("#market"); await js(`FK="food";SEL=ST.findIndex(x=>x.s==="ITC");render();`); await shot("market-junior");
  await go("#hub"); await shot("lessons-junior");
  await size(390, 844, true); await go("#home"); await shot("mobile-home");
  await js(`DRAWER=true;render();`); await shot("mobile-menu");
  await size(1280, 800);

  // ---- Teacher page, with made-up data ----
  await load(`http://127.0.0.1:${PORT}/teacher.html?sample=1`); await shot("teacher");
}

async function pdf() {
  await size(1240, 1754);
  await load(`http://127.0.0.1:${PORT}/docs/manual.html`);
  await sleep(1500);
  const r = await cdp("Page.printToPDF", {
    printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: "<div></div>",
    footerTemplate: `<div style="width:100%;font:8px Helvetica,Arial;color:#8a958f;padding:0 14mm;display:flex;justify-content:space-between"><span>JuniorMint User Manual</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
  const buf = Buffer.from(r.data, "base64");
  writeFileSync(join(ROOT, "docs/JuniorMint-Manual.pdf"), buf);
  writeFileSync(join(ROOT, "JuniorMint-Manual.pdf"), buf); // the copy the website's Download button serves
  console.log("PDF written: docs/JuniorMint-Manual.pdf (+ JuniorMint-Manual.pdf for the website)");
}

try {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await sleep(800);
  if (!ONLY_PDF) await screenshots();
  await pdf();
} catch (e) { console.error(e); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch {} chrome.kill(); server.kill(); setTimeout(() => { try { rmSync(prof, { recursive: true, force: true }); } catch {} }, 500); }
