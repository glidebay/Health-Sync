"use client";
import {useEffect, useRef, useState} from 'react';

function Icon({type}) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={type==='check'?2.5:2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type==='arrow'?<><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>:type==='tag'?<><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></>:type==='check'?<path d="M20 6 9 17l-5-5"/>:<><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></>}
  </svg>
}
export default function App(){
  const [copied,setCopied]=useState(false);
  const timer=useRef();
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  async function copyCode(){
    try {await navigator.clipboard.writeText('9400033158');} catch {
      const text=document.createElement('textarea');text.value='9400033158';text.style.position='fixed';text.style.opacity='0';document.body.append(text);text.select();try{document.execCommand('copy')}catch{}text.remove();
    }
    setCopied(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),1800);
  }
  return <main className="page"><section className="migration" aria-labelledby="migration-title"><div className="migration-card"><div className="copy"><h2 id="migration-title">Bring your existing medicine &amp; patient master</h2><p>Upload your CSV catalog of medicines, batches, suppliers, and doctor schedules and HealthSync loads everything cleanly — ready to consult on Day One.</p></div><div className="actions"><a className="import-button" href="tel:+919400033158">Book Free Data Migration<Icon type="arrow"/></a><div className="offer"><span className="tag"><Icon type="tag"/></span><span className="offer-text"><strong>Support Desk</strong><span> · Call or Copy</span></span><button type="button" onClick={copyCode} className={copied?'code copied':'code'} aria-label={copied?'Copied 9400033158':'Copy support number 9400033158'}>9400033158<Icon type={copied?'check':'copy'}/></button><span aria-live="polite" className="sr-only">{copied?'Number copied':''}</span></div></div></div></section></main>
}
