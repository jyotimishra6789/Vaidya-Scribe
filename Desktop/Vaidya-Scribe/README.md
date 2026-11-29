# Vaidya Scribe

**A voice-first prescription documentation prototype for small clinics in India.**

Vaidya Scribe is designed for a busy consultation: the doctor speaks naturally, the app turns the visit into an editable prescription draft, and the doctor reviews it before confirming. It aims to make spoken instructions easier to read, share, and find later without asking the doctor to type during the visit.

> **Prototype only — not for clinical use.** Vaidya Scribe documents what a clinician says. It does not diagnose, recommend treatment, or replace clinical judgement. Use fictional patient data in this demo.

## What the app can do

- **Patient check-in:** enter a patient's name, age, phone number, and preferred message language (Hindi, Marathi, or English). Voice check-in can fill those details and ask the doctor to confirm them.
- **Voice consultation:** with consent and browser microphone permission, run speech recognition and show a live transcript, timer, and noise indicator. If speech recognition is unavailable or permission is denied, use the transcript box instead.
- **Try without a microphone:** choose one of the bundled Hindi-English fever, Marathi-English, or uncertain-drug examples, or paste your own transcript.
- **Editable draft:** review complaints, vitals, diagnosis, medicines, advice, and follow-up. The demo leaves diagnosis blank unless it was spoken.
- **Safety review:** uncertain medicine names show candidates instead of being silently selected. Missing or uncertain required medicine details, and the limited demo dose warning, can block confirmation until reviewed.
- **Patient output:** after confirmation, prepare a print-friendly prescription and a message in the patient's selected language. The doctor can play the message aloud or open WhatsApp with the text prefilled. The app does not send the message automatically.
- **Visit history:** search locally saved visits by typing or voice.
- **Installable web app:** the PWA shell can be installed from a supported browser and may be available offline after it has loaded once.

## Try the demo

1. Open the app and choose **Get Started** or **Try the demo**.
2. Enter fictional patient details and choose the patient's message language.
3. To test voice, tick the consent checkbox and select **Start consultation**. Allow microphone access if your browser asks. Otherwise, select a sample transcript or type/paste one into **Consultation transcript**.
4. Choose **Structure transcript**. Review every field in the draft. Tap uncertain fields to edit them or select the correct medicine candidate. The draft is based on a small local parser, so check it carefully.
5. **Confirm & send** saves the clinician-reviewed visit and opens the output screen. It does not message the patient.
6. On the output screen, review the patient message, then choose **Play message**, **Print prescription**, or **Send on WhatsApp**. WhatsApp opens with a prefilled message; the doctor still chooses whether to send it.
7. Open **Visit history** to search the saved visit. The first empty browser profile is populated with four fictional visits for three demo patients.

The noisy/uncertain sample is useful for seeing how a possible drug-name match is presented and why confirmation remains blocked until required fields are resolved.

| Demo sample | What it demonstrates |
| --- | --- |
| Hindi-English fever | Two medicines, complaints, a spoken blood-pressure value, advice, and follow-up. Diagnosis remains blank because none was spoken. |
| Marathi-English | A Dolo example with Marathi phrasing and a patient message in Marathi. |
| Noisy / uncertain | An unclear drug name with candidate matches; confirmation stays blocked until the clinician resolves the uncertain fields. |

## Run it on your own laptop

### Option A: Run with Node.js

Install **Node.js 22** (22.12 or newer recommended) and npm. Then open a terminal in the project folder:

If you have not downloaded the project yet:

```sh
git clone https://github.com/jyotimishra6789/Vaidya-Scribe.git
cd Vaidya-Scribe
```

**Windows PowerShell**

```powershell
cd C:\path\to\Vaidya-Scribe
npm ci
npm run dev
```

**macOS or Linux**

```sh
cd /path/to/Vaidya-Scribe
npm ci
npm run dev
```

Open the local URL printed by Vite, normally [http://localhost:5173](http://localhost:5173). To create and preview a production build:

```sh
npm run build
npm run preview
```

The preview command prints its local URL, normally [http://localhost:4173](http://localhost:4173).

### Option B: Run with Docker

Install Docker Desktop (or Docker Engine with Docker Compose) and run this from the project folder:

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). Stop the app with `Ctrl+C`, or run `docker compose down` in another terminal. Docker builds the static site and serves it with Nginx. No `.env` file, account, API key, or external model service is required for the default demo.

### Install it as a web app

For a PWA install, use the production preview (`npm run build` followed by `npm run preview`) or the Docker URL, rather than the Vite development server. Open the local site in Chrome or Edge and choose **Install app** from the address-bar install icon or browser menu; the exact menu wording depends on the browser. After the first successful load/install, the cached app shell may open offline. Microphone and speech-recognition features can still require network access.

### Microphone and phone access

Microphone and browser speech-recognition features need browser support, permission, and a secure origin. `localhost` is treated as a secure origin for local testing, so microphone testing works on the laptop when opened at `localhost`. A plain `http://<laptop-ip>` address on another device may not allow microphone access; use HTTPS for device testing. The sample transcripts and typing fallback do not require a microphone.

## Configuration

The default app uses the local demo parser. `.env.example` documents the optional variable:

```dotenv
VITE_STRUCTURING_ENDPOINT=
```

Leave it blank to run without a backend. If configured, the endpoint must be a **same-origin** server endpoint that accepts the transcript and patient details and returns the required validated draft structure. For local development, create a private `.env` from the example and set the endpoint URL; for Docker, set `VITE_STRUCTURING_ENDPOINT` before building and rebuild the image. `VITE_` variables are included in browser code, so **never put API keys, passwords, or other secrets in them**. Do not send patient information to a third-party endpoint.

## Privacy and data storage

- Confirmed visits and offline draft snapshots are stored in IndexedDB in the current browser profile on this device. They are not synced to an account or cloud service by this prototype.
- The app does not save microphone audio. Browser speech recognition may process audio through the browser provider's service; review the browser's privacy terms before using voice.
- Use fictional data for demonstrations. Data may be lost when browser site data is cleared or the browser profile is removed.
- **Delete this visit** removes the selected visit and its saved draft. For a full local reset, clear the site's browser data as well.

## How the prototype works

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, and Lucide icons.
- **Speech:** browser Web Speech API recognition uses `hi-IN`, `mr-IN`, or `en-IN` based on the selected patient language. Browser Speech Synthesis reads the prepared message when supported.
- **Structuring:** by default, a deterministic client-side parser handles the included demo examples and a limited set of fields. It is not a general-purpose medical transcription or language model.
- **Medicine checks:** a bundled list of 110 medicine names supports demo name matching. Dose thresholds and warnings are illustrative and incomplete, not clinically validated.
- **Storage and offline:** IndexedDB stores local visits and queued drafts. The PWA service worker caches the app shell; speech recognition and any configured backend may still need a network connection.
- **Review gate:** the clinician must resolve blocking issues and confirm before the visit is saved as confirmed and the patient output becomes available.

## Project files

- `src/App.tsx` — screens and consultation workflow.
- `src/LandingPage.tsx` — public overview page.
- `src/parser.ts` and `src/drugCatalog.ts` — local demo structuring and medicine matching.
- `src/speech.ts` — browser speech recognition and text-to-speech helpers.
- `src/storage.ts` — IndexedDB visits, demo records, and draft snapshots.
- `vite.config.ts` — Vite, Tailwind, and PWA configuration.
- `Dockerfile`, `docker-compose.yml`, and `nginx.conf` — container build and web serving.

## Walkthrough materials

- [Narrated walkthrough video](./submission/vaidya-scribe-walkthrough.mp4) — female English voiceover; covers the workflow, benefits, and limitations.
- [Walkthrough subtitles](./submission/vaidya-scribe-walkthrough.srt)
- [Voiceover script](./submission/voiceover-script.txt)

## Limitations and next steps

This is a product prototype, not a medical device or production prescription service. It has no login, encryption at rest, role-based access, cloud backup, EMR integration, production transcription service, or clinically validated medicine database and safety rules. Speech accuracy, accent handling, drug matching, dose checks, and patient-language messages need clinical and privacy review before any real-world use. A responsible next step would be a clinician-supervised shadow-mode pilot where every draft is reviewed and nothing is sent automatically.
