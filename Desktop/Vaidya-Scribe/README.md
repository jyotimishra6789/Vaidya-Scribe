# Vaidya Scribe

A mobile-first, voice-first prescription assistant prototype for small clinics. The app turns a spoken or pasted consultation into an editable draft; the doctor must review and confirm before a visit is saved or a WhatsApp message is opened.

## Run locally

```powershell
npm install
npm run dev
```

Open the Vite URL in Chrome. Microphone and speech-recognition access require user permission and work on `localhost` or a secure HTTPS origin. The demo transcript buttons work without a microphone.

## Run with Docker

```powershell
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The container builds the static app and serves it with Nginx; no `.env` file or API key is required. The built-in demo parser works by default. To configure the optional structuring endpoint, set `VITE_STRUCTURING_ENDPOINT` in your environment or `.env` before building. This is a browser-visible endpoint URL, not a place for API keys.

## Prototype behavior

- React + TypeScript + Vite + Tailwind CSS, with an installable PWA shell.
- A public-facing overview page introduces the voice-first workflow and links into the clinician demo.
- Uses the browser Web Speech API (`hi-IN`, `mr-IN`, or `en-IN`) and Speech Synthesis when available.
- Sample transcripts are structured locally by a small, deterministic demo parser. It is not a clinical language model and does not provide diagnoses or treatment recommendations.
- A same-origin `VITE_STRUCTURING_ENDPOINT` can be configured for a server-side model integration. The app sends the transcript and patient details to that endpoint with a strict JSON schema and the instruction to extract only spoken facts. The returned structure is validated before display. Do not point this at a third-party endpoint or expose model credentials in the browser.
- Confirmed visits and locally queued offline drafts use IndexedDB on this device. The speech-recognition audio stream is not recorded or persisted by this app; browser speech recognition may process audio through the browser vendor's service.
- WhatsApp is opened only after clinician confirmation. The doctor still chooses whether to send the prefilled message.
- The bundled medicine-name list and paracetamol dose threshold are illustrative demo safeguards, not a complete or clinically validated medicine database. Do not use this prototype to make treatment decisions or issue real prescriptions.

## Before any clinical use

The prototype has no authentication, encryption-at-rest, multi-user access control, validated drug database, production transcription service, or medical-device/privacy review. Use fictional data only. A production deployment needs a clinician-reviewed safety case, a secure same-origin backend, clear consent and retention policies, and clinical validation in the target languages and accents.
