"use client";
export default function App() {
  return <main className="section-frame">
    <section className="upgrade" aria-labelledby="upgrade-title">
      <div className="content">
        <h1 id="upgrade-title">Ready to upgrade how your clinic runs?</h1>
        <p>WhatsApp booking, PIN-locked consultation, silent Rx printing, and EcoGreen-style PO/GRN pharmacy in one turnkey system. Support: 9400033158.</p>
        <div className="actions">
          {/* WINDOWS_APP_HIDDEN: <a className="primary" href="/downloads/HealthSync-Setup-0.1.0.exe" download>Download Windows App (.exe)</a> */}
          <a className="primary" href="https://healthsync-amber.vercel.app" target="_blank" rel="noopener noreferrer">Open Web Portal</a>
          <a className="secondary" href="tel:+919400033158">Call Support: 9400033158</a>
        </div>
      </div>
    </section>
  </main>;
}
