"use client";
import React from 'react';
import faqs from './faqs.json';

export default function App() {
  return <main className="page"><section className="faq" aria-labelledby="faq-title">
    <div className="faq-grid">
      <div className="introduction">
        <h2 id="faq-title">Questions? We've got answers.</h2>
        <p>Still have questions? Call <a href="tel:+919400033158">9400033158</a> or <a href="https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic" target="_blank" rel="noopener noreferrer">open Aster Prime Portal</a>.</p>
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
