> **Status: done.** Project `juniormint-sharktank` is live at https://juniormint-sharktank.web.app. Email/password sign-in, Firestore (asia-south1) and the security rules are deployed, and the config is in `JuniorMint.html`. Keep the steps below for reference or for a fresh project.

# Turn on Firebase for JuniorMint (about 5 minutes)

Until you do this, the app runs in **Local demo mode**: everything works, but accounts are saved only in that browser.
After this, accounts, progress and the leaderboard are stored in Firebase. They sync across devices and are shared between users.

## 1. Create the project
1. Go to https://console.firebase.google.com → **Add project** (e.g. `juniormint`). Google Analytics is optional.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database** → choose a location (e.g. `asia-south1` Mumbai) → *Start in production mode*.

## 2. Paste your web config
1. **Project settings (⚙️) → General → Your apps → `</>` (Web)** → register the app (no hosting needed yet).
2. Copy the `firebaseConfig` values into the `FIREBASE_CONFIG` block near the top of the `<script>` in `JuniorMint.html`:
   ```js
   const FIREBASE_CONFIG={
     apiKey:"AIza...", authDomain:"juniormint-xxxx.firebaseapp.com", projectId:"juniormint-xxxx",
     storageBucket:"juniormint-xxxx.appspot.com", messagingSenderId:"...", appId:"1:...:web:..."
   };
   ```
   (The web API key is not a secret. Firebase is designed for it to sit in front-end code, and the security rules below are what protect the data.)

## 3. Publish the security rules
Firestore → **Rules** tab → paste the contents of `firestore.rules` → **Publish**.
With the CLI: `npm i -g firebase-tools && firebase login && firebase use --add && firebase deploy --only firestore:rules`

## 4. Run it
- **Best for the presentation:** deploy to a real URL with `firebase deploy --only hosting`. You get `https://<project>.web.app`, which judges can open on their phones.
- Or run it locally: `python3 -m http.server 8000` in this folder → open http://localhost:8000/JuniorMint.html

If you open the file straight from Finder (`file://`), Firebase may not load and the app falls back to local mode. Serving it over http(s) avoids that.

## What gets stored
| Collection | What | Who can read |
|---|---|---|
| `users/{uid}` | profile (email, username, hashed Parent PIN) + progress (portfolio, Money IQ, skills, journal, badges) | only that user |
| `leaderboard/{uid}` | name, score, track | any signed-in user |
| `usernames/{name}` | keeps usernames unique | any signed-in user |
| `messages/{id}` | parent/teacher contact form | write-only from the app (read in the console) |

Passwords are handled by Firebase Authentication. They are never stored in Firestore. "Forgot password" sends a real reset email.

## Demo tip
The two demo buttons (Aanya / Rohan) create real Firebase accounts the first time you click them (`aanya@demo.juniormint.app`, password `demo1234`, Parent PIN `1234`). Click both once before the presentation so they're ready.
