"use client";
const downloadUrl = '/downloads/HealthSync-Setup-0.1.0.exe';

export default function App() {
  return (
    <main>
      <section className="download-section" aria-labelledby="download-heading">
        <div className="download-card">
          <div className="download-copy">
            <h2 id="download-heading">Install HealthSync on your clinic laptop</h2>
            <p>Windows Desktop App with silent Rx printing, live queue sync, and pre-loaded master data.</p>
          </div>
          <a className="download-button" href={downloadUrl} download>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3" />
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <path d="m7 10 5 5 5-5" />
            </svg>
            Download Windows App
          </a>
        </div>
      </section>
    </main>
  );
}
