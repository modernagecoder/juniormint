# JuniorMint: admin page and teacher page

Date: 10 December 2026. Status: waiting for approval.

## Intent

The owner wants to see, in full detail, who registers, who logs in, what each student does and
who contacts a teacher, and to act on it. People who want to teach apply on the site, and once
approved they offer classes from their own dashboard. Parents pick the teacher.

**Not included:** real payments or teacher payouts, video calls inside the site, in-site chat,
deleting a login account from the admin page, seeing passwords, history from before this ships.

## Approaches

1. **All inside `JuniorMint.html`**, with extra menus for admin and teachers. One file, but every
   student downloads the admin code and a large file gets much larger.
2. **Two new pages, `admin.html` and `teacher.html`**, on the same Firebase project, locked by
   database rules. Works on the current free setup. **Chosen** (builder's pick).
3. **Two new pages plus server code** with full account control (delete logins, set passwords).
   Needs a server key and probably a paid plan, for powers that "pause account" mostly covers.

## Admin page (`/admin.html`)

- **Who gets in:** accounts listed in `admins/{uid}`. Nobody can write that list from a web page;
  the owner adds their own entry once in the Firebase console. First version: one admin.
- **Overview:** students, new today and this week, logins today, active in the last 15 minutes,
  teacher applications waiting, open class requests, unread messages.
- **Activity:** newest first, with time, person and action. Filter by person, type and date.
- **Students:** search and list; each opens to profile (name, username, age, email, sign-up date,
  last login), portfolio, cash, coins, trades and reasons, lessons, quizzes, Money IQ, skills,
  badges, battles, class requests, messages and full activity. Pause or resume the account.
- **Teachers:** applications with all details; approve, reject (with a reason), suspend.
- **Classes:** every request with student, teacher, topic, note, time, parent email, status and
  video link; cancel it.
- **Messages:** full text of every contact message; mark done, add a private note, reply by email.
- **Export:** students, teachers, classes, messages and activity as CSV.

## Teacher page (`/teacher.html`)

- **Apply:** sign up with email or Google, then name, phone, qualification, experience, topics,
  short bio and a link to proof (such as LinkedIn). Status shows as waiting, approved or rejected.
- **Dashboard once approved:** new requests (accept or decline), upcoming classes, past classes,
  students taught, edit profile, switch "taking new classes" on or off.
- **For each request:** student's first name, age, track, topic, question, date and time.
  Never the parent's or child's email.
- **Accepting** needs an `https://` video link. Afterwards the teacher can mark the class done.
- Name and qualification are locked after approval; the admin can change them. Bio and topics
  stay editable. (Builder's call.)
- **Suspending a teacher or pausing a student** cancels their open and accepted requests and
  removes access to the links. (Builder's call.)

## Video links: a parent unlocks them

After a teacher accepts, the child sees "Accepted, ask a parent to unlock". The link appears only
after the Parent PIN is entered, and the database refuses to hand it over before that.

Limit: a 4-digit PIN checked this way stops a child from simply opening the link. It would not
stop a technical teenager who sets out to work the PIN out.

## Sample mode for the pitch

`/admin.html?sample=1` and `/teacher.html?sample=1` open without signing in, filled with made-up
students, teachers and classes. They never connect to the database; changes vanish on reload.

## Changes to the student site

- Expert Class lists approved teachers who are taking classes, in place of the four expert types.
  With none, it says no teachers are available yet. `?local=1` shows sample teachers.
- A request goes to the chosen teacher. "My class requests" shows live status (Requested,
  Accepted, Declined, Done, Cancelled); the video link needs the parent unlock. Cancelling now reaches
  the database (today it only changes the student's own screen).
- Declined or cancelled paid requests say the demo payment will be refunded. A declined or
  cancelled free class can be booked again.
- Text that promises an emailed link, recorded classes or verified experts is rewritten to match
  what really happens ("approved by JuniorMint").
- A paused student sees "Your account is paused" and a contact line, and can't save anything.
- A short notice tells parents and students that JuniorMint's admin can see account activity,
  including questions asked to Richie.
- Footer link "Teach on JuniorMint". A teacher who logs in on the student site is pointed to the
  teacher page. Admin and teacher sign-ins are kept separate from the student sign-in.

## What gets recorded

Sign-up, login (one per visit, including "stayed signed in"), logout, each tab opened, every
action the app already lists (trades, lessons, quizzes, coins, badges, payments, password
changes), battles joined, class requests, contact messages and **questions asked to Richie**
(first 500 characters, not the answers).

Limits: failed logins are not recorded. Records are written by the student's browser, so they are
good for supervision but are not tamper-proof evidence.

## Data and rules

| Collection | Holds | Read | Write |
|---|---|---|---|
| `admins/{uid}` | who is admin | that user | console only |
| `events/{id}` | uid, role, type, text, server time | admin | own entries, create only |
| `blocked/{uid}` | paused accounts | admin, that user | admin |
| `teachers/{uid}` | name, qualification, topics, bio, status | admin, self; others only if approved | self (not status), admin |
| `teacherPrivate/{uid}` | email, phone, proof link, rejection reason | admin, self | self, admin (reason) |
| `classRequests/{id}` | request, `teacherUid`, status | admin, that student, that teacher | student creates and cancels; teacher accepts, declines, completes; admin |
| `classLinks/{id}` | video link | admin, that teacher, student once unlocked | that teacher |
| `classUnlocks/{id}` | proof a parent unlocked | nobody | student, accepted only if the PIN matches |
| `parentPins/{uid}` | PIN check value | nobody | student, once |
| `classContacts/{id}` | parent email | admin | student, create only |
| `users`, `messages`, `battles` | as today | plus admin | `messages` status and note by admin |

Paused accounts are refused by the rules, not just hidden by the page.

## Deleted and demo accounts (builder's calls)

- If a student deletes their account, the profile goes as it does today. Activity, class requests
  and messages are kept and shown as "deleted account"; the notice says so.
- The public demo students (Aanya, Rohan) behave like other students, with a "demo" tag in the
  admin page.

## Constraints

- Single self-contained HTML files, inline SVG icons and no emojis, current look, works on phones.
- Free Firebase plan; both the Firebase and Vercel addresses keep working.
- Children's data: every admin and teacher permission is enforced in `firestore.rules` and tested,
  including that one student or teacher cannot read another's data.
- Update `docs/manual.html`, rebuild the PDF and update `FIREBASE_SETUP.md`.
- Nothing goes live until the owner says so.

## Left to the builder

Page layout, how testing is done, indexes, paging of long lists.
