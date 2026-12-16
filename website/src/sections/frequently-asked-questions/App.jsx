"use client";
import React from 'react';
import faqs from './faqs.json';

export default function App() {
  return <main className="page"><section className="faq" aria-labelledby="faq-title">
    <div className="faq-grid">
      <div className="introduction">
        <h2 id="faq-title">Questions? We've got answers.</h2>
        <p>Still stuck? Mail <a href="mailto:hello@cap.so">hello@cap.so</a> and a human answers.</p>
      </div>
      <div className="questions">
        {faqs.map(([question, answer]) => <details key={question}>
          <summary>{question}<span className="indicator" aria-hidden="true"><span/><span/></span></summary>
          <p className="answer">{answer}</p>
        </details>)}
      </div>
    </div>
  </section></main>;
}
