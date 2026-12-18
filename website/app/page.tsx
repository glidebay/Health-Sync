"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { LegalModal } from "../components/LegalModal";

import "../src/sections/hero-and-recorder/style.css";
import "../src/sections/instant-mode/style.css";
import "../src/sections/studio-mode/style.css";
import "../src/sections/download-call-to-action/style.css";
import "../src/sections/screenshot-mode/style.css";
import "../src/sections/cap-ai/style.css";
import "../src/sections/recording-ownership-and/style.css";
import "../src/sections/platforms-and-developer/style.css";
import "../src/sections/cap-for-agents/style.css";
import "../src/sections/customer-testimonials/style.css";
import "../src/sections/pricing/style.css";
import "../src/sections/pricing/styles.css";
import "../src/sections/frequently-asked-questions/style.css";
import "../src/sections/loom-library-migration/style.css";
import "../src/sections/final-upgrade-call-to-action/style.css";
import "../src/sections/footer/style.css";

const HeroAndRecorder = dynamic(() => import("../src/sections/hero-and-recorder/App.jsx"), { ssr: false });
const InstantMode = dynamic(() => import("../src/sections/instant-mode/App.jsx"), { ssr: false });
const StudioMode = dynamic(() => import("../src/sections/studio-mode/App.jsx"), { ssr: false });
const DownloadCallToAction = dynamic(() => import("../src/sections/download-call-to-action/App.jsx"), { ssr: false });
const ScreenshotMode = dynamic(() => import("../src/sections/screenshot-mode/RxPadShowcase.jsx"), { ssr: false });
const CapAi = dynamic(() => import("../src/sections/cap-ai/App.jsx"), { ssr: false });
const RecordingOwnershipAnd = dynamic(() => import("../src/sections/recording-ownership-and/App.jsx"), { ssr: false });
const PlatformsAndDeveloper = dynamic(() => import("../src/sections/platforms-and-developer/App.jsx"), { ssr: false });
const CapForAgents = dynamic(() => import("../src/sections/cap-for-agents/App.jsx"), { ssr: false });
const CustomerTestimonials = dynamic(() => import("../src/sections/customer-testimonials/App.jsx"), { ssr: false });
const Pricing = dynamic(() => import("../src/sections/pricing/App.jsx"), { ssr: false });
const FrequentlyAskedQuestions = dynamic(() => import("../src/sections/frequently-asked-questions/App.jsx"), { ssr: false });
const LoomLibraryMigration = dynamic(() => import("../src/sections/loom-library-migration/App.jsx"), { ssr: false });
const FinalUpgradeCallToAction = dynamic(() => import("../src/sections/final-upgrade-call-to-action/App.jsx"), { ssr: false });
const Footer = dynamic(() => import("../src/sections/footer/App.jsx"), { ssr: false });

export default function CapWebsitePage() {
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<"privacy" | "terms">("privacy");

  useEffect(() => {
    const onHashOrClick = () => {
      const h = window.location.hash;
      if (h === "#privacy") {
        setLegalTab("privacy");
        setLegalOpen(true);
      } else if (h === "#terms") {
        setLegalTab("terms");
        setLegalOpen(true);
      }
    };
    onHashOrClick();
    window.addEventListener("hashchange", onHashOrClick);
    return () => window.removeEventListener("hashchange", onHashOrClick);
  }, []);

  return (
    <>
      <div className="hero-and-recorder-root"><HeroAndRecorder /></div>
      <div className="instant-mode-root"><InstantMode /></div>
      <div className="studio-mode-root"><StudioMode /></div>
      {/* WINDOWS_APP_HIDDEN: Uncomment when Windows Desktop App is ready (see WINDOWS_DESKTOP_GUIDE.md)
      <div className="download-call-to-action-root"><DownloadCallToAction /></div>
      */}
      <div className="screenshot-mode-root"><ScreenshotMode /></div>
      <div className="cap-ai-root"><CapAi /></div>
      <div className="recording-ownership-and-root"><RecordingOwnershipAnd /></div>
      <div className="platforms-and-developer-root"><PlatformsAndDeveloper /></div>
      <div className="cap-for-agents-root"><CapForAgents /></div>
      <div className="customer-testimonials-root"><CustomerTestimonials /></div>
      <div className="pricing-root"><Pricing /></div>
      <div className="frequently-asked-questions-root"><FrequentlyAskedQuestions /></div>
      <div className="loom-library-migration-root"><LoomLibraryMigration /></div>
      <div className="final-upgrade-call-to-action-root"><FinalUpgradeCallToAction /></div>
      <div className="footer-root"><Footer /></div>
      <LegalModal
        isOpen={legalOpen}
        activeTab={legalTab}
        onChangeTab={setLegalTab}
        onClose={() => {
          setLegalOpen(false);
          if (window.location.hash === "#privacy" || window.location.hash === "#terms") {
            history.replaceState(null, "", window.location.pathname);
          }
        }}
      />
    </>
  );
}
