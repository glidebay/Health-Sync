"use client";
const testimonials = [
  {
    "quote": "We run Aster Prime Clinic across multiple consultation cabins now with zero paper clipboards. WhatsApp self-booking fills slots automatically and cuts lobby crowding in half.",
    "name": "Dr. Harish Kumar",
    "handle": "Aster Prime Clinic · Chief Consultant",
    "img": "/images/doctor-presenter.jpg",
    "href": "https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic"
  },
  {
    "quote": "Four-digit branch PINs mean every doctor only sees their own queue and clinical notes, while our pharmacy counter receives live FEFO batch deductions the moment Rx is signed.",
    "name": "Dr. Meera Nair",
    "handle": "Indiranagar Branch · Gynecology",
    "img": "/images/doctor-presenter-speaking.jpg",
    "href": "https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic"
  },
  {
    "quote": "When a doctor runs twenty minutes late, reception clicks Reschedule, promotes waiting walk-ins into gaps, and every patient gets an automatic WhatsApp alert.",
    "name": "Ananya Menon",
    "handle": "Front Desk & Assistant Lead",
    "img": "/images/doctor-presenter-oh.jpg",
    "href": "https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic"
  }
];

export default function App() {
  return <main className="page-frame">
    <section id="testimonials" aria-labelledby="testimonials-title">
      <div className="section-inner">
        <div className="intro">
          <h2 id="testimonials-title">Trusted by Aster Prime &amp; modern clinics</h2>
          <p>See how multi-branch clinics run WhatsApp booking, live doctor queues, calibrated Rx printing, and FEFO pharmacy stock in one system.</p>
        </div>
        <div className="testimonials-grid">
          {testimonials.map(person => <a className="testimonial" href={person.href} target="_blank" rel="noopener noreferrer" key={person.handle}>
            <p className="quote">{person.quote}</p>
            <span className="author">
              <img src={person.img} width="36" height="36" alt="" />
              <span className="author-details"><span className="name">{person.name}</span><span className="handle">{person.handle}</span></span>
            </span>
          </a>)}
        </div>
        <div className="more"><a href="https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic" target="_blank" rel="noopener noreferrer">Open Aster Prime Clinic Live Portal</a></div>
      </div>
    </section>
  </main>;
}
