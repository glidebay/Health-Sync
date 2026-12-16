"use client";
import { useState } from 'react';
import data from './footer-data.json';

function FooterGroup({ title, links, index }) {
  const [open, setOpen] = useState(false);
  return <section className={'link-group' + (open ? ' is-open' : '')}>
    <button className="group-toggle" aria-expanded={open} aria-controls={`links-${index}`} onClick={() => setOpen(!open)}>{title}<svg viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z"/></svg></button>
    {title === 'Tools' ? <a className="group-heading" href="https://cap.so/tools">Tools</a> : <h3 className="group-heading">{title}</h3>}
    <div className="collapse" id={`links-${index}`}><div className="collapse-inner"><ul>{links.map(([text, href, target]) => <li key={text}><a href={new URL(href, 'https://cap.so').href} target={target || undefined} rel={target ? 'noopener noreferrer' : undefined}>{text}</a></li>)}</ul></div></div>
  </section>;
}
function Badge({ label }) {
  return <a className="badge" href="https://trust.cap.so" target="_blank" rel="noopener noreferrer" title={`${label} — compliant`} aria-label={`${label} compliant. View Cap's Trust Portal`}>
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true"><circle cx="22" cy="22" r="21" stroke="currentColor"/><circle cx="22" cy="22" r="17.5" stroke="currentColor" strokeDasharray="1 2.5"/>{label === 'ISO 27001' ? <><text x="22" y="21" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor">ISO</text><text x="22" y="29.5" textAnchor="middle" fontSize="6.5" fontWeight="600" letterSpacing=".4" fill="currentColor">27001</text></> : <text x="22" y="25.5" textAnchor="middle" fontSize={label === 'HIPAA' ? '8' : '8.5'} fontWeight="700" letterSpacing={label === 'HIPAA' ? '.1' : '.2'} fill="currentColor">{label}</text>}</svg>
  </a>;
}
export default function App() {
  return <footer className="footer"><div className="wrapper">
    <img className="watermark" src="https://assets.21st.dev/42nd/studio/67a9e3fd71ed2125b4feaae7a3964ce89d9d33cd67a50474c7c1e2b8916e24b2/assets/cap-watermark.svg" alt="" aria-hidden="true"/>
    <div className="footer-content"><div className="main-row">
      <div className="brand"><div style={{display:'inline-flex',alignItems:'center',gap:'10px'}}><img className="brand-logo" src="/images/healthsync-logo.png" alt="HealthSync Logo" style={{width:34,height:34,objectFit:'contain',borderRadius:8}}/><strong style={{fontSize:20,fontWeight:700}}>HealthSync</strong></div><p>Complete Clinic, WhatsApp Booking &amp; EcoGreen-style Pharmacy Operating System — available on Windows &amp; Web.</p><div className="socials">{data.social.map(s=><a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} dangerouslySetInnerHTML={{__html:s.svg}}/>)}</div></div>
      <nav className="link-columns" aria-label="Footer">{data.groups.map((g,i)=><FooterGroup key={g.title} {...g} index={i}/>)}</nav>
    </div><div className="bottom-row"><div className="legal-left"><div><div className="badges"><Badge label="SOC 2"/><Badge label="HIPAA"/><Badge label="ISO 27001"/></div><p className="compliance">Strict Clinic Isolation · Doctor PIN Security · Support: 9400033158</p></div><p className="copyright">© HealthSync 2026.</p></div><div className="policy-links"><a href="#terms">Terms &amp; Conditions</a><a href="#privacy">Privacy Policy</a><a href="tel:+919400033158">Support: 9400033158</a></div></div></div>
  </div></footer>;
}
