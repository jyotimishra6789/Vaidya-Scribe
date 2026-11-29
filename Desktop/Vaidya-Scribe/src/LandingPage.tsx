import {
  Activity, ArrowRight, AudioLines, Check, Clock3, FileText, Languages,
  Mic, ShieldCheck, Stethoscope, UserRound, Volume2,
} from 'lucide-react'

type LandingPageProps = {
  onGetStarted: () => void
}

const featureItems = [
  { icon: Mic, title: 'Voice to prescription', detail: 'Speak naturally in your language.' },
  { icon: ShieldCheck, title: 'Doctor stays in control', detail: 'Review every detail before sharing.' },
  { icon: Languages, title: 'Patient-friendly', detail: 'Instructions in Hindi, Marathi or English.' },
  { icon: Clock3, title: 'Follow-up captured', detail: 'Keep the next visit in the written record.' },
]

const steps = [
  { icon: UserRound, title: 'Enter patient details', detail: 'Start with the patient’s name and preferred language.' },
  { icon: Mic, title: 'Record your consultation', detail: 'Speak as you normally would with the patient.' },
  { icon: FileText, title: 'Review and confirm', detail: 'Check the transcript and every prescription detail.' },
  { icon: Volume2, title: 'Share with the patient', detail: 'Print the prescription or prepare a WhatsApp message.' },
]

const benefits = [
  'Reduce reliance on rushed handwritten slips',
  'Capture the spoken visit without a separate scribe',
  'Give patients clearer instructions in their language',
  'Keep the doctor in control of every prescription',
]

const waveformHeights = [8, 13, 20, 12, 27, 16, 32, 18, 24, 11, 34, 20, 14, 29, 17, 25, 10, 31, 16, 22, 12, 28, 17, 35, 18, 12, 26, 15, 32, 21, 13, 28, 17, 24, 11, 30, 18, 25, 12, 33, 17, 23, 10, 19, 13, 8]

function Logo() {
  return (
    <a className="landing-brand" href="#home" aria-label="Vaidya Scribe home">
      <span className="landing-brand-mark"><Activity size={25} strokeWidth={2.5} /></span>
      <span>Vaidya <strong>Scribe</strong></span>
    </a>
  )
}

function HeroPreview() {
  return (
    <div className="hero-art" aria-label="Illustration of the voice consultation workflow">
      <div className="hero-orbit hero-orbit-one" />
      <div className="hero-orbit hero-orbit-two" />
      <div className="hero-speech-bubble"><AudioLines size={17} /> “Paracetamol 500, din mein teen baar…”</div>
      <article className="recording-preview">
        <div className="preview-topline">
          <div className="preview-brand"><span className="preview-mark"><Activity size={15} /></span><strong>Vaidya Scribe</strong></div>
          <span className="preview-avatar"><UserRound size={15} /></span>
        </div>
        <div className="preview-patient">
          <span className="preview-patient-icon"><UserRound size={19} /></span>
          <span><strong>Rohan Patil</strong><small>Demo patient · 54 years</small></span>
          <span className="preview-history">Visit history</span>
        </div>
        <div className="preview-record">
          <div className="preview-pulse"><span><Mic size={27} fill="currentColor" /></span></div>
          <strong>Recording preview</strong>
          <small>00:24 · Hindi + English</small>
        </div>
        <div className="preview-wave" aria-hidden="true">
          {waveformHeights.map((height, index) => <span key={index} style={{ height }} />)}
        </div>
        <div className="preview-transcript">
          <span className="preview-live-dot" />
          <span>“...khaane ke baad, teen din.”</span>
        </div>
        <span className="preview-caption">Illustrative preview · not a live recording</span>
      </article>
      <div className="hero-proof"><ShieldCheck size={17} /> Nothing is shared without doctor confirmation</div>
    </div>
  )
}

function LandingPage({ onGetStarted }: LandingPageProps) {
  return (
    <div className="landing-page" id="home">
      <header className="landing-header">
        <div className="landing-nav landing-container">
          <Logo />
          <nav className="landing-links" aria-label="Main navigation">
            <a className="landing-link active" href="#home">Home</a>
            <a className="landing-link" href="#features">Features</a>
            <a className="landing-link" href="#how-it-works">How It Works</a>
            <a className="landing-link" href="#clinics">For Clinics</a>
            <a className="landing-link" href="#faqs">FAQs</a>
          </nav>
          <button className="landing-button landing-button-primary landing-header-cta" type="button" onClick={onGetStarted}>
            Get Started <ArrowRight size={16} />
          </button>
        </div>
      </header>

      <main>
        <section className="landing-hero landing-container">
          <div className="hero-copy">
            <span className="landing-eyebrow"><AudioLines size={15} /> Voice-first prescription assistant</span>
            <h1>Your Voice.<br />Their Care.<br /><span>Clear Prescriptions.</span></h1>
            <p>Turn spoken consultations into clear, typed prescription drafts—while keeping the doctor in control.</p>
            <div className="hero-actions">
              <button className="landing-button landing-button-primary" type="button" onClick={onGetStarted}>
                Try the demo <ArrowRight size={16} />
              </button>
              <a className="landing-button landing-button-outline" href="#how-it-works">
                <span className="play-icon">▶</span> Learn More
              </a>
            </div>
            <div className="hero-note"><ShieldCheck size={15} /> Doctor reviews every draft. Nothing is auto-sent.</div>
          </div>
          <HeroPreview />
        </section>

        <section className="feature-strip" id="features" aria-label="Product highlights">
          <div className="feature-strip-inner landing-container">
            {featureItems.map(({ icon: Icon, title, detail }) => (
              <article className="feature-item" key={title}>
                <span className="feature-icon"><Icon size={22} /></span>
                <span><strong>{title}</strong><small>{detail}</small></span>
              </article>
            ))}
          </div>
        </section>

        <section className="how-section landing-container" id="how-it-works">
          <div className="how-intro">
            <span className="section-pill">How it works</span>
            <h2>From speech<br />to a clear prescription</h2>
            <p>Just speak. Review the draft. You decide what gets shared.</p>
            <button className="landing-button landing-button-primary" type="button" onClick={onGetStarted}>
              See it in action <ArrowRight size={16} />
            </button>
          </div>
          <div className="steps-grid">
            {steps.map(({ icon: Icon, title, detail }, index) => (
              <article className="step-card" key={title}>
                <span className="step-number">{index + 1}</span>
                <span className="step-card-icon"><Icon size={26} /></span>
                <h3>{title}</h3>
                <p>{detail}</p>
                {index < steps.length - 1 && <ArrowRight className="step-arrow" size={18} aria-hidden="true" />}
              </article>
            ))}
          </div>
        </section>

        <section className="clinics-section" id="clinics">
          <div className="clinics-layout landing-container">
            <div className="clinics-heading">
              <span className="section-pill">Why Vaidya Scribe?</span>
              <h2>A clearer visit<br />for every clinic</h2>
              <p>Less time deciphering notes. More clarity for doctors and patients.</p>
            </div>
            <ul className="benefit-list">
              {benefits.map((benefit) => (
                <li key={benefit}><span><Check size={13} /></span>{benefit}</li>
              ))}
            </ul>
            <article className="safety-card">
              <span className="safety-icon"><Stethoscope size={29} /></span>
              <p className="safety-kicker">Built around doctor control</p>
              <h3>A scribe, not a diagnostician.</h3>
              <p>Vaidya Scribe documents what the clinician says. The doctor reviews and confirms every prescription.</p>
              <button className="landing-button landing-button-light" type="button" onClick={onGetStarted}>
                Try the demo <ArrowRight size={16} />
              </button>
            </article>
          </div>
        </section>

        <section className="faq-section landing-container" id="faqs">
          <div className="faq-heading">
            <span className="section-pill">FAQs</span>
            <h2>Designed for real clinic workflows</h2>
          </div>
          <div className="faq-grid">
            <article><h3>Does it diagnose or suggest treatment?</h3><p>No. It is designed to document spoken information, not to make clinical decisions.</p></article>
            <article><h3>Does a prescription get sent automatically?</h3><p>No. The clinician must review and confirm the draft. WhatsApp opens only when the doctor chooses to share.</p></article>
            <article><h3>Can patients get instructions in their language?</h3><p>The prototype can prepare a message in Hindi, Marathi or English for the doctor to review.</p></article>
            <article><h3>What if speech recognition is unavailable?</h3><p>The demo includes a transcript field so you can paste or type what was said.</p></article>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner landing-container">
          <Logo />
          <p>Voice-first documentation. Doctor-reviewed prescriptions.</p>
          <span>Prototype only · Not for clinical use</span>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
