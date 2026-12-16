# Admin and teacher pages: implementation plan

**Goal:** An admin page that shows and controls everything, and a teacher side where approved
teachers take the classes parents book.

**Architecture:** Two new self-contained pages (`admin.html`, `teacher.html`) beside
`JuniorMint.html`, one Firebase project, all permissions in `firestore.rules`.

**Tech:** Firebase compat SDK 10.12.2 from CDN, Firestore emulator for tests.

**Spec:** `docs/superpowers/specs/2026-12-10-admin-teacher-design.md`

## Constraints
- Inline SVG icons, no emojis, same look as the site, works on phones.
- Free Firebase plan. Nothing is deployed and nothing committed without the owner's yes.
- `?emu=1`, honoured only on localhost/127.0.0.1, points every page at the emulators
  (project `demo-juniormint`). Tests never touch the live project.
- Admin and teacher pages use named Firebase app instances (`"admin"`, `"teacher"`).

## Data
- `events/{auto}` `{uid, role, name, type, text(<=500), at: serverTimestamp}`
- `blocked/{uid}` `{at}`; `admins/{uid}` `{}`
- `teachers/{uid}` `{name, qualification, experience, topics[], bio, status: pending|approved|rejected|suspended, taking, createdAt}`
- `teacherPrivate/{uid}` `{email, phone, proof, reason}`
- `classRequests/{id}` `{uid, teacherUid, teacherName, topic, date, slot, note, name, age, track, paid, free, status: Requested|Accepted|Declined|Done|Cancelled, at}`
- `classContacts/{id}` `{uid, parentEmail}`; `classLinks/{id}` `{uid, teacherUid, link}`
- `classUnlocks/{id}` `{uid, check}`; `parentPins/{uid}` `{check = sha256("unlock|"+uid+"|"+pin)}`
- `messages/{id}` adds `status: new|done`, `note`

## Review focus (each has a rules test)
1. A student or teacher reading someone else's data.
2. A paused student or suspended teacher still writing or reading.
3. A video link read before the unlock, or with a wrong PIN check.
4. A teacher approving themselves, or changing name/qualification after approval.
5. A non-`https://` link, or a student setting a class to Accepted.

## Tasks
- [ ] **1. Rules.** Files: `firestore.rules`, `firestore.indexes.json` (events: uid asc, at desc),
  `firebase.json` (emulator ports 9099/8085, hosting ignores `tests/**`), `.vercelignore`,
  `tests/rules.test.mjs`, `tests/package.json`. Write the tests first, see them fail, then the
  rules. Run: `firebase emulators:exec --project demo-juniormint "node --test tests/"`.
- [ ] **2. Activity.** `JuniorMint.html`: `BE.log(type,text)` (no-op in local mode); called on
  signup, login (once per browser session), logout, tab change, `act()`, battle join, contact,
  Richie question, account delete. Paused screen. Monitoring notice. Footer teacher link.
- [ ] **3. Expert Class.** `JuniorMint.html`: `BE.teachers()`, `BE.classReq(r)`,
  `BE.classWatch(cb)`, `BE.cancelClass(id)`, `BE.unlock(id,pin) -> link`. Sample teachers in
  `?local=1`. Statuses and copy as in the spec.
- [ ] **4. Teacher page.** `teacher.html`: apply, status, dashboard, accept/decline/done,
  profile edit, `?sample=1`.
- [ ] **5. Admin page.** `admin.html`: Overview, Activity, Students (detail, pause), Teachers,
  Classes, Messages, CSV export, `?sample=1`. Pausing/suspending cancels that person's requests.
- [ ] **6. Browser test** against the emulators: sign up, apply, approve, book, accept, unlock,
  message, pause; admin sees each. Check phone width and both sample modes.
- [ ] **7. Docs.** `docs/manual.html` + `node docs/build-manual.mjs`, `FIREBASE_SETUP.md`
  (add the admin entry, deploy steps).
