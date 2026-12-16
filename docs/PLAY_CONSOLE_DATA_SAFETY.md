# Google Play Console Data Safety & Store Launch Reference (`com.vsbec.itvault`)

## Public Privacy Policy URL
- `https://it-taskmanager.vercel.app/privacy-policy`
  Served directly as crawler-ready HTML (200 OK, zero client JS required) by `server.ts` + `vercel.json`.

## Play Console Data Safety Answers
1. **Does your app collect or share any required user data types?**
   - **Yes** (data collected securely over HTTPS; zero data sold to third parties; zero ad tracking).
2. **Data Types Collected & Purpose:**
   - **Personal info (Name, Email address, Institutional Register ID):** App functionality, Account management. Encrypted in transit (`HTTPS`).
   - **Photos and videos / Files and docs (Task Proof Screenshots & PDFs):** App functionality (only when uploaded by the student/faculty). Auto-purged from CDN after 30 days.
   - **App info and performance (Crash logs & diagnostics):** Analytics / App reliability (`POST /api/telemetry/client-error`).
3. **Is data encrypted in transit?** Yes (`https://`).
4. **Account / Data Deletion Request:** Users can email `tharunkumark42007@gmail.com` or contact `Tharunkumar K` (`https://tharunkumark4743.netlify.app/`) for account removal.

## Optional Future Setup: Background FCM Push (Requires Your Firebase Project)
Android Push via FCM is intentionally unbundled right now to keep APK size minimal and avoid invalid empty configs:
1. Create a Firebase Android app in Firebase Console with package name `com.vsbec.itvault` and release SHA-256 `7A:AA:B3:CB:AD:99:84:7D:82:E2:2A:F9:D3:77:EF:FE:B9:7F:33:47:FB:E6:D4:A1:5D:8A:20:C1:90:F9:EC:B2`.
2. Download `google-services.json` into `android/app/google-services.json` (already wired cleanly in `android/app/build.gradle`).
3. Install `@capacitor/push-notifications@^6` and configure `FIREBASE_SERVICE_ACCOUNT` in `.env` / Vercel for `services/` push dispatch.
