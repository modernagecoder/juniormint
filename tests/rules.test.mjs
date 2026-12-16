// Firestore security rule tests. Run: cd tests && npm test (needs Java for the emulator).
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where, serverTimestamp, writeBatch } from "firebase/firestore";

let env;
const as = uid => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const seed = fn => env.withSecurityRulesDisabled(c => fn(c.firestore()));
const CHECK = "a".repeat(64);
const msg = (over = {}) => ({ uid: "kid", name: "A", email: "p@x.com", role: "Parent", msg: "hello there", at: 1, ...over });
const req = (over = {}) => ({ uid: "kid", teacherUid: "tea", teacherName: "Meera", topic: "SIPs", date: "2027-01-02", slot: "5:00 pm", note: "", name: "Aanya", age: 11, track: "j", paid: false, free: true, status: "Requested", at: 1, ...over });
const teacher = (over = {}) => ({ name: "Meera", qualification: "CA", experience: "5 years", topics: ["SIPs"], bio: "Hi", status: "approved", taking: true, createdAt: 1, ...over });

before(async () => { env = await initializeTestEnvironment({ projectId: "demo-juniormint", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, "admins/boss"), {});
    await setDoc(doc(db, "users/kid"), { profile: { email: "p@x.com" }, state: {} });
    await setDoc(doc(db, "users/kid2"), { profile: {}, state: {} });
    await setDoc(doc(db, "teachers/tea"), teacher());
    await setDoc(doc(db, "teachers/tea2"), teacher({ name: "Other" }));
    await setDoc(doc(db, "teachers/newbie"), teacher({ status: "pending" }));
    await setDoc(doc(db, "teacherPrivate/tea"), { email: "m@x.com", phone: "9", proof: "", reason: "" });
    await setDoc(doc(db, "usernames/aanya"), { uid: "kid" });
    await setDoc(doc(db, "classRequests/c1"), req());
    await setDoc(doc(db, "classContacts/c1"), { uid: "kid", parentEmail: "p@x.com" });
    await setDoc(doc(db, "parentPins/kid"), { check: CHECK });
    await setDoc(doc(db, "messages/m1"), { uid: "kid", msg: "hello", name: "A", email: "p@x.com", role: "Parent", at: 1 });
  });
});

const accept = async () => seed(async db => { await updateDoc(doc(db, "classRequests/c1"), { status: "Accepted" }); await setDoc(doc(db, "classLinks/c1"), { uid: "kid", teacherUid: "tea", link: "https://meet.example/x" }); });

test("admin reads everything, others cannot", async () => {
  await ok(getDocs(collection(as("boss"), "users")));
  await ok(getDocs(collection(as("boss"), "classRequests")));
  await ok(getDocs(collection(as("boss"), "messages")));
  await ok(getDocs(collection(as("boss"), "events")));
  await ok(getDoc(doc(as("boss"), "classContacts/c1")));
  await ok(getDoc(doc(as("boss"), "teacherPrivate/tea")));
  await no(getDoc(doc(as("kid2"), "users/kid")));
  await no(getDocs(collection(as("kid"), "users")));
  await no(getDocs(collection(as("kid"), "messages")));
  await no(getDocs(collection(as("kid"), "events")));
  await no(getDoc(doc(as("tea"), "users/kid")));
  await no(getDoc(doc(as("tea"), "classContacts/c1")));
  await no(getDoc(doc(as("kid"), "teacherPrivate/tea")));
  await no(getDoc(doc(anon(), "teachers/tea")));
});
test("only the invited Google accounts are admins", async () => {
  const who = (email, provider = "google.com", verified = true) => env.authenticatedContext("x1", { email, email_verified: verified, firebase: { sign_in_provider: provider } }).firestore();
  for (const e of ["shilpaprahladka@gmail.com", "simplykhushi@gmail.com", "kejriwalswati2005@gmail.com", "shradhasaraf0201@gmail.com", "nehagoelofficial83@gmail.com"])
    await ok(getDocs(collection(who(e), "users")));
  await ok(getDocs(collection(who("SimplyKhushi@gmail.com"), "blocked")));
  await no(getDocs(collection(who("someone@gmail.com"), "users")));
  await no(getDocs(collection(who("someone@gmail.com"), "blocked")));
  await no(getDocs(collection(who("simplykhushi@gmail.com", "password"), "users")));
  await no(getDocs(collection(who("simplykhushi@gmail.com", "google.com", false), "users")));
  await no(setDoc(doc(who("simplykhushi@gmail.com"), "admins/other"), {}));
});
test("nobody can make themselves admin", async () => {
  await no(setDoc(doc(as("kid"), "admins/kid"), {}));
  await no(setDoc(doc(as("boss"), "admins/kid"), {}));
  await ok(getDoc(doc(as("kid"), "admins/kid")));
  await no(getDoc(doc(as("kid"), "admins/boss")));
});
test("events: own entries, server time, create only", async () => {
  const e = { uid: "kid", role: "student", name: "Aanya", type: "login", text: "", at: serverTimestamp() };
  await ok(setDoc(doc(as("kid"), "events/e1"), e));
  await no(setDoc(doc(as("kid2"), "events/e2"), e));
  await no(setDoc(doc(as("kid"), "events/e3"), { ...e, at: new Date(0) }));
  await no(setDoc(doc(as("kid"), "events/e4"), { ...e, text: "x".repeat(501) }));
  await no(updateDoc(doc(as("kid"), "events/e1"), { text: "edited" }));
  await no(deleteDoc(doc(as("kid"), "events/e1")));
});
test("paused student cannot write", async () => {
  await no(setDoc(doc(as("kid"), "blocked/kid"), { at: 1 }));
  await ok(setDoc(doc(as("boss"), "blocked/kid"), { at: 1 }));
  await ok(getDoc(doc(as("kid"), "blocked/kid")));
  await no(updateDoc(doc(as("kid"), "users/kid"), { state: { cash: 9 } }));
  await no(setDoc(doc(as("kid"), "leaderboard/kid"), { score: 1 }));
  await no(addDoc(collection(as("kid"), "messages"), msg()));
  await no(deleteDoc(doc(as("kid"), "users/kid")));
  await no(deleteDoc(doc(as("kid"), "usernames/aanya")));
  await no(setDoc(doc(as("kid"), "classRequests/c9"), req()));
  await no(setDoc(doc(as("kid"), "events/e9"), { uid: "kid", role: "student", name: "A", type: "login", text: "", at: serverTimestamp() }));
});
test("student books only approved, taking teachers", async () => {
  await ok(setDoc(doc(as("kid"), "classRequests/c2"), req()));
  await no(setDoc(doc(as("kid"), "classRequests/c3"), req({ teacherUid: "newbie" })));
  await no(setDoc(doc(as("kid"), "classRequests/c4"), req({ status: "Accepted" })));
  await no(setDoc(doc(as("kid2"), "classRequests/c5"), req()));
  await no(setDoc(doc(as("kid"), "classRequests/x');alert(1);('"), req()));
  await ok(setDoc(doc(as("kid"), "classContacts/c2"), { uid: "kid", parentEmail: "p@x.com" }));
  await no(setDoc(doc(as("kid2"), "classContacts/c1"), { uid: "kid2", parentEmail: "z@x.com" }));
});
test("student sees and cancels only their own requests", async () => {
  await ok(getDocs(query(collection(as("kid"), "classRequests"), where("uid", "==", "kid"))));
  await no(getDoc(doc(as("kid2"), "classRequests/c1")));
  await no(updateDoc(doc(as("kid"), "classRequests/c1"), { status: "Accepted" }));
  await no(updateDoc(doc(as("kid2"), "classRequests/c1"), { status: "Cancelled" }));
  await ok(updateDoc(doc(as("kid"), "classRequests/c1"), { status: "Cancelled" }));
});
test("teacher handles only their own requests", async () => {
  await ok(getDocs(query(collection(as("tea"), "classRequests"), where("teacherUid", "==", "tea"))));
  await no(getDoc(doc(as("tea2"), "classRequests/c1")));
  await no(updateDoc(doc(as("tea2"), "classRequests/c1"), { status: "Declined" }));
  await no(updateDoc(doc(as("tea"), "classRequests/c1"), { status: "Done" }));
  await no(updateDoc(doc(as("tea"), "classRequests/c1"), { status: "Accepted" })); // no link
  const db = as("tea"), b = writeBatch(db);
  b.set(doc(db, "classLinks/c1"), { uid: "kid", teacherUid: "tea", link: "http://x" }); b.update(doc(db, "classRequests/c1"), { status: "Accepted" });
  await no(b.commit());
  const db2 = as("tea"), g = writeBatch(db2);
  g.set(doc(db2, "classLinks/c1"), { uid: "kid", teacherUid: "tea", link: "https://meet.example/x" }); g.update(doc(db2, "classRequests/c1"), { status: "Accepted" });
  await ok(g.commit());
  await ok(updateDoc(doc(as("tea"), "classRequests/c1"), { status: "Done" }));
});
test("video link needs the parent unlock", async () => {
  await accept();
  await ok(getDoc(doc(as("tea"), "classLinks/c1")));
  await no(getDoc(doc(as("kid"), "classLinks/c1")));
  await no(getDoc(doc(as("kid"), "parentPins/kid")));
  await no(setDoc(doc(as("kid"), "parentPins/kid"), { check: "b".repeat(64) })); // cannot overwrite
  await no(setDoc(doc(as("kid"), "classUnlocks/c1"), { uid: "kid", check: "b".repeat(64) }));
  await no(setDoc(doc(as("kid2"), "classUnlocks/c1"), { uid: "kid2", check: CHECK }));
  await ok(setDoc(doc(as("kid"), "classUnlocks/c1"), { uid: "kid", check: CHECK }));
  await ok(getDoc(doc(as("kid"), "classLinks/c1")));
  await no(getDoc(doc(as("kid2"), "classLinks/c1")));
  await ok(updateDoc(doc(as("kid"), "classRequests/c1"), { status: "Cancelled" }));
  await no(getDoc(doc(as("kid"), "classLinks/c1")));
});
test("teacher applications", async () => {
  const db = as("fresh1");
  await no(setDoc(doc(db, "teachers/fresh1"), teacher({ status: "approved" })));
  await ok(setDoc(doc(db, "teachers/fresh1"), teacher({ status: "pending" })));
  await ok(setDoc(doc(db, "teacherPrivate/fresh1"), { email: "f@x.com", phone: "1", proof: "", reason: "" }));
  await no(updateDoc(doc(db, "teachers/fresh1"), { status: "approved" }));
  await ok(updateDoc(doc(db, "teachers/fresh1"), { qualification: "CFA" }));
  await no(updateDoc(doc(as("tea"), "teachers/tea"), { name: "Someone else" }));
  await no(updateDoc(doc(as("tea"), "teachers/tea"), { qualification: "PhD" }));
  await ok(updateDoc(doc(as("tea"), "teachers/tea"), { bio: "New bio", taking: false }));
  await ok(updateDoc(doc(as("boss"), "teachers/newbie"), { status: "approved" }));
  await ok(getDocs(query(collection(as("kid"), "teachers"), where("status", "==", "approved"))));
  await no(getDocs(collection(as("kid"), "teachers")));
});
test("suspended teacher loses access", async () => {
  await accept();
  await ok(updateDoc(doc(as("boss"), "teachers/tea"), { status: "suspended" }));
  await no(getDoc(doc(as("tea"), "classRequests/c1")));
  await no(getDoc(doc(as("tea"), "classLinks/c1")));
  await no(updateDoc(doc(as("tea"), "classRequests/c1"), { status: "Done" }));
});
test("messages: admin marks done and notes", async () => {
  await ok(updateDoc(doc(as("boss"), "messages/m1"), { status: "done", note: "called" }));
  await no(updateDoc(doc(as("boss"), "messages/m1"), { msg: "changed" }));
  await no(updateDoc(doc(as("kid"), "messages/m1"), { status: "done" }));
  await no(addDoc(collection(as("kid2"), "messages"), { uid: "kid", msg: "spoof", at: 1 }));
});
test("teacher profiles keep their shape", async () => {
  for (const bad of [{ topics: "x" }, { taking: "yes" }, { bio: "x".repeat(301) }]) {
    await no(updateDoc(doc(as("tea"), "teachers/tea"), bad));
    await no(setDoc(doc(as("fresh1"), "teachers/fresh1"), teacher({ status: "pending", ...bad })));
  }
  await no(updateDoc(doc(as("tea"), "teacherPrivate/tea"), { phone: "1" }));
  await no(setDoc(doc(as("tea"), "teacherPrivate/tea"), { reason: "x" }, { merge: true }));
});
test("usernames cannot be listed", async () => {
  await ok(getDoc(doc(as("tea"), "usernames/aanya")));
  await no(getDocs(collection(as("tea"), "usernames")));
});
test("student documents are limited in shape and size", async () => {
  await ok(addDoc(collection(as("kid"), "messages"), msg()));
  await no(addDoc(collection(as("kid"), "messages"), msg({ msg: "x".repeat(501) })));
  await no(addDoc(collection(as("kid"), "messages"), msg({ extra: 1 })));
  await no(setDoc(doc(as("kid"), "classRequests/c7"), req({ note: "x".repeat(301) })));
  await no(setDoc(doc(as("kid"), "classRequests/c8"), req({ link: "https://x" })));
});
test("an unlocked link cannot be swapped, and suspension hides it", async () => {
  await accept();
  await ok(updateDoc(doc(as("tea"), "classLinks/c1"), { link: "https://meet.example/y" }));
  await ok(setDoc(doc(as("kid"), "classUnlocks/c1"), { uid: "kid", check: CHECK }));
  await no(updateDoc(doc(as("tea"), "classLinks/c1"), { link: "https://meet.example/z" }));
  await seed(db => updateDoc(doc(db, "classRequests/c1"), { status: "Done" }));
  await seed(db => updateDoc(doc(db, "teachers/tea"), { status: "suspended" }));
  await no(getDoc(doc(as("kid"), "classLinks/c1")));
});
