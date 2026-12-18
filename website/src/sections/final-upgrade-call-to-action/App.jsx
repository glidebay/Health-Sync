"use client";
export default function App() {
  return (
    <main className="section-frame">
      <section className="upgrade" aria-labelledby="upgrade-title">
        <div className="content">
          <span className="brand-pill">
            <img src="/images/healthsync-logo.png" alt="HealthSync" width="20" height="20" />
            HealthSync CLMS &middot; Glidebay
          </span>
          <h1 id="upgrade-title">Run your entire clinic on HealthSync</h1>
          <p>
            WhatsApp booking &amp; digital passes, Doctor PIN consultation &amp; custom A4 Rx pads, FEFO pharmacy PO/GRN/Returns, and branch-isolated Settings — in one unified system.
          </p>
          <div className="pillar-row">
            <span>WhatsApp Bot &amp; /ticket</span>
            <span>Doctor PIN &amp; Custom Rx</span>
            <span>PO, GRN, FEFO &amp; Returns</span>
            <span>Basic · Advanced · Pro Tiers</span>
          </div>
          <div className="actions">
            {/* WINDOWS_APP_HIDDEN: <a className="primary" href="/downloads/HealthSync-Setup-0.1.0.exe" download>Download Windows App (.exe)</a> */}
            <a className="primary" href="https://healthsync-amber.vercel.app" target="_blank" rel="noopener noreferrer">
              Open HealthSync Portal
            </a>
            <a className="secondary" href="https://wa.me/919400033158" target="_blank" rel="noopener noreferrer">
              WhatsApp: 9400033158
            </a>
            <a className="secondary" href="tel:+919400033158">
              Call: 9400033158
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
