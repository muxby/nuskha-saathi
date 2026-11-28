"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Sunrise,
  Sun,
  Moon,
  MessageCircle,
  BellRing,
  ArrowRight,
  Pill,
  CalendarClock,
  Play,
  Clock3,
  Camera,
  Volume2,
  Pause,
  ScanLine,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import type { View } from "./AppShell";
import {
  IconMedallion,
  PrescriptionArt,
  WaveArt,
  StripArt,
} from "./MedicalArt";
import OpticalPrismFilter from "./OpticalPrismFilter";
import SpeakerButton, { announceAudio } from "./SpeakerButton";
import { urduSpeechUrl, type SavedReminderItem, type ScanResult } from "@/lib/api";

const SILENT_PRIME =
  "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";

const HERO_URDU_GUIDE =
  "السلام علیکم، برائے مہربانی اپنی صحت کا خیال رکھیں اور دوا وقت پر لیں۔ آپ کی دوا پیناڈول پانچ سو ملی گرام ہے۔ اس کی ایک گولی صبح اور ایک گولی رات، کھانے کے بعد سادہ پانی کے ساتھ لیں۔";

type ExplainerStep = "read" | "safety" | "verify";

export default function HomeExperience({
  navigate,
  scan,
  reminders = [],
}: {
  navigate: (v: View) => void;
  scan: ScanResult | null;
  reminders?: SavedReminderItem[];
}) {
  const { t } = useLanguage();
  const pendingReminders = reminders.filter((r) => r.status !== "TAKEN");
  const nextReminder = pendingReminders[0] || null;
  const [step, setStep] = useState<ExplainerStep>("read");
  const [showRxOverlay, setShowRxOverlay] = useState(true);
  const [pulseWave, setPulseWave] = useState(false);
  const portalRef = useRef<HTMLDivElement>(null);
  const homeRootRef = useRef<HTMLDivElement>(null);
  const heroAudioRef = useRef<HTMLAudioElement | null>(null);
  const heroSpeechUrlRef = useRef<string | null>(null);
  const heroSpeechReqRef = useRef(0);

  useEffect(() => {
    const onExternalPlay = (e: Event) => {
      if ((e as CustomEvent).detail !== "hero-pill") {
        heroSpeechReqRef.current += 1;
        heroAudioRef.current?.pause();
        setPulseWave(false);
      }
    };
    window.addEventListener("nuskha-play", onExternalPlay);
    return () => {
      window.removeEventListener("nuskha-play", onExternalPlay);
      heroSpeechReqRef.current += 1;
      heroAudioRef.current?.pause();
    };
  }, []);

  async function toggleHeroVoice() {
    if (pulseWave) {
      heroSpeechReqRef.current += 1;
      heroAudioRef.current?.pause();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      setPulseWave(false);
      return;
    }

    announceAudio("hero-pill");
    const reqId = ++heroSpeechReqRef.current;
    setPulseWave(true);

    if (heroAudioRef.current && heroSpeechUrlRef.current) {
      try {
        heroAudioRef.current.currentTime = 0;
        await heroAudioRef.current.play();
        return;
      } catch {
        // Fall through to re-prime
      }
    }

    const element = new Audio(SILENT_PRIME);
    void element.play().catch(() => undefined);

    let url = heroSpeechUrlRef.current;
    if (!url) {
      url = await urduSpeechUrl(HERO_URDU_GUIDE).catch(() => null);
      if (url) heroSpeechUrlRef.current = url;
    }
    if (reqId !== heroSpeechReqRef.current) return;

    if (url) {
      element.onplaying = () => setPulseWave(true);
      element.onpause = () => setPulseWave(false);
      element.onended = () => setPulseWave(false);
      element.onerror = () => setPulseWave(false);
      heroAudioRef.current = element;
      element.src = url;
      try {
        await element.play();
        return;
      } catch {
        // Fall through to Urdu device voice if audio element blocked
      }
    }

    const urduVoice =
      typeof window !== "undefined"
        ? window.speechSynthesis
            ?.getVoices()
            .find((v) => v.lang.toLowerCase().startsWith("ur"))
        : undefined;
    if (urduVoice) {
      const utterance = new SpeechSynthesisUtterance(HERO_URDU_GUIDE);
      utterance.voice = urduVoice;
      utterance.lang = urduVoice.lang;
      utterance.rate = 0.92;
      utterance.onend = () => setPulseWave(false);
      utterance.onerror = () => setPulseWave(false);
      window.speechSynthesis.speak(utterance);
      return;
    }

    setPulseWave(false);
  }

  useEffect(() => {
    const portal = portalRef.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const fine = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;
    if (!portal || reduce || !fine) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    let visible = true;

    const tick = () => {
      if (!visible || document.hidden) {
        raf = 0;
        return;
      }
      cx += (tx - cx) * 0.14;
      cy += (ty - cy) * 0.14;
      portal.style.setProperty("--tilt-x", `${cx.toFixed(2)}deg`);
      portal.style.setProperty("--tilt-y", `${cy.toFixed(2)}deg`);
      if (Math.abs(tx - cx) > 0.02 || Math.abs(ty - cy) > 0.02) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const scheduleTick = () => {
      if (!raf && visible && !document.hidden) {
        raf = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = portal.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 520));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 360));
      tx = ny * -3.2;
      ty = nx * 4.0;
      scheduleTick();
    };

    const onLeave = () => {
      tx = 0;
      ty = 0;
      scheduleTick();
    };

    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) scheduleTick();
    });
    io.observe(portal);

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  useEffect(() => {
    const root = homeRootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.classList.add("is-revealed"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -28px 0px" },
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const explainerCopy: Record<
    ExplainerStep,
    {
      titleKey: "sampleReadTitle" | "sampleSafetyTitle" | "sampleVerifyTitle";
      descKey: "sampleReadDesc" | "sampleSafetyDesc" | "sampleVerifyDesc";
      chipKey: "sampleReadChip" | "sampleSafetyChip" | "sampleVerifyChip";
    }
  > = {
    read: {
      titleKey: "sampleReadTitle",
      descKey: "sampleReadDesc",
      chipKey: "sampleReadChip",
    },
    safety: {
      titleKey: "sampleSafetyTitle",
      descKey: "sampleSafetyDesc",
      chipKey: "sampleSafetyChip",
    },
    verify: {
      titleKey: "sampleVerifyTitle",
      descKey: "sampleVerifyDesc",
      chipKey: "sampleVerifyChip",
    },
  };

  function scrollToWorkflow() {
    document
      .getElementById("how-it-works")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="homepage" ref={homeRootRef}>
      {/* Band 1: Opening Pill-Portal Split Stage (Pure Minimalism First Visual) */}
      <section className="pill-hero">
        <svg
          className="pill-hero-curves"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M-120 780 C 260 660, 420 260, 860 120 S 1340 40, 1560 -40"
            fill="none"
            stroke="currentColor"
            strokeWidth="72"
            opacity="0.32"
          />
          <path
            d="M-80 200 C 280 340, 520 700, 980 760 S 1380 860, 1540 920"
            fill="none"
            stroke="currentColor"
            strokeWidth="54"
            opacity="0.24"
          />
          <path
            d="M420 -80 C 560 220, 920 440, 1500 520"
            fill="none"
            stroke="currentColor"
            strokeWidth="32"
            opacity="0.2"
          />
        </svg>

        <div className="content-wrap pill-hero-inner">
          {/* Center Monumental Expanding Pill Aperture */}
          <div className="pill-center-unit">
            <h1 className="sr-only">
              {t("heroOne")} {t("heroTwo")}
            </h1>

            <div className="pill-split-stage" aria-hidden="false">
              <span className="split-wing split-wing-start" aria-hidden="true">
                {t("heroSplitLeft")}
              </span>

              <div
                ref={portalRef}
                className="hero-pill-portal"
              >
                <OpticalPrismFilter />
                <div className="portal-flutes" aria-hidden="true" />
                <div className="portal-capsule-seam" aria-hidden="true" />
                <div className="portal-bevel" aria-hidden="true" />

                <button
                  type="button"
                  className="portal-edge-btn portal-edge-start"
                  onClick={() => setShowRxOverlay((v) => !v)}
                  aria-label={t("pillPreviewToggle")}
                  aria-pressed={showRxOverlay}
                >
                  <Eye size={16} />
                </button>

                <div
                  className={`portal-inner-scene ${showRxOverlay ? "is-visible" : "is-prism-only"}`}
                  aria-hidden="true"
                >
                  <div className="portal-rx-minimal">
                    <span className="portal-rx-cap" dir="ltr">
                      Rx · Panadol 500mg
                    </span>
                    <strong className="portal-rx-dose" dir="ltr">
                      1 · 0 · 1
                    </strong>
                    <span className="portal-rx-meal">{t("afterFood")}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className={`portal-edge-btn portal-edge-end ${pulseWave ? "is-active" : ""}`}
                  onClick={() => void toggleHeroVoice()}
                  aria-label={pulseWave ? t("pause") : t("urduVoice")}
                  title={t("urduVoice")}
                  aria-pressed={pulseWave}
                >
                  {pulseWave ? <Pause size={16} /> : <Volume2 size={16} />}
                </button>

                {pulseWave && (
                  <div className="portal-wave-pill" aria-hidden="true">
                    {[10, 20, 14, 24, 16, 10, 18].map((h, i) => (
                      <i
                        key={i}
                        style={{
                          height: h,
                          animationDelay: `${i * -0.1}s`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <span className="split-wing split-wing-end" aria-hidden="true">
                {t("heroSplitRight")}
              </span>
            </div>

            <p className="pill-sub-statement">{t("heroOne")} <em>{t("heroTwo")}</em></p>
          </div>

          {/* Bottom Baseline Editorial Anchor Bar */}
          <div className="pill-hero-footer">
            <div className="pill-editorial-blurb">
              <p className="pill-editorial-copy">
                {t("heroEditorialRest")}
              </p>
            </div>

            <div className="pill-baseline-track" aria-hidden="true">
              <span className="pill-baseline-rule" />
            </div>

            <div className="pill-footer-actions">
              <button
                type="button"
                className="pill-cta-button"
                onClick={() => navigate("scan")}
              >
                <Camera size={18} />
                <span className="desktop-copy">{t("scan")}</span>
                <span className="mobile-copy">{t("openCamera")}</span>
                <ArrowRight className="directional" size={16} />
              </button>
            </div>
          </div>

          <div className="hero-scroll-wrap">
            <button
              type="button"
              className="hero-scroll-cue light-surface-cue"
              onClick={scrollToWorkflow}
            >
              <span>{t("scrollExplore")}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* Band 2: Porcelain Sheet — Strictly below the fold */}
      <div id="how-it-works" className="editorial-sheet">
        <div className="content-wrap sheet-inner">
          {/* Interactive Workflow Explorer (Minimal Swiss Layout) */}
          <section
            className="workspace-frame reveal-block"
            data-reveal
            aria-label={t("workspaceEyebrow")}
          >
            <div className="workspace-topbar">
              <div className="workspace-title-group">
                <span className="workspace-eyebrow">
                  {t("workspaceEyebrow")}
                </span>
                <h2>{t("workspaceTitle")}</h2>
              </div>
              <div
                className="workspace-tabs"
                role="tablist"
                aria-label={t("workspaceEyebrow")}
              >
                {(
                  [
                    { id: "read", label: "tabRead" },
                    { id: "safety", label: "tabSafety" },
                    { id: "verify", label: "tabVerify" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={step === tab.id}
                    className={step === tab.id ? "is-selected" : undefined}
                    onClick={() => setStep(tab.id)}
                  >
                    {t(tab.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="workspace-minimal-grid">
              <div className="workspace-minimal-copy">
                <span className="workspace-step-num" aria-hidden="true">
                  {step === "read" ? "01" : step === "safety" ? "02" : "03"}
                </span>
                <h3>{t(explainerCopy[step].titleKey)}</h3>
                <p>{t(explainerCopy[step].descKey)}</p>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => navigate("scan")}
                >
                  <Camera size={18} />
                  <span>{t("scan")}</span>
                  <ArrowRight className="directional" size={17} />
                </button>
              </div>

              <div className="workspace-minimal-specimen" key={step}>
                {step === "read" && (
                  <div className="specimen-rows" aria-hidden="true">
                    <div className="specimen-row">
                      <span dir="ltr">Augmentin 625 mg</span>
                      <span className="specimen-status is-good">
                        <CheckCircle2 size={14} />
                        {t("identityMatched")}
                      </span>
                    </div>
                    <div className="specimen-row">
                      <span dir="ltr">Unclear line</span>
                      <span className="specimen-status is-warn">
                        <AlertTriangle size={14} />
                        {t("confirmationRequired")}
                      </span>
                    </div>
                  </div>
                )}

                {step === "safety" && (
                  <div className="specimen-routine" aria-hidden="true">
                    <div className="preview-routine-card">
                      <div className="preview-slot">
                        <Sunrise size={20} />
                        <span>{t("morning")}</span>
                        <strong>1</strong>
                      </div>
                      <div className="preview-slot is-muted">
                        <Sun size={20} />
                        <span>{t("afternoon")}</span>
                        <strong>0</strong>
                      </div>
                      <div className="preview-slot">
                        <Moon size={20} />
                        <span>{t("night")}</span>
                        <strong>1</strong>
                      </div>
                    </div>
                    <p className="specimen-footnote">{t("afterFood")} · {t("timelineHigh")}</p>
                  </div>
                )}

                {step === "verify" && (
                  <div className="specimen-voice-card">
                    <p className="specimen-voice-quote" dir="rtl" lang="ur">
                      &ldquo;پیناڈول پانچ سو ملی گرام — ایک گولی صبح اور رات، کھانے کے بعد سادہ پانی کے ساتھ لیں۔&rdquo;
                    </p>
                    <div className="specimen-voice-actions">
                      <SpeakerButton
                        text={HERO_URDU_GUIDE}
                        label={t("urduVoice")}
                      />
                      <span>{t("urduVoice")} · 10s</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="workspace-pillars" aria-label={t("timelineHeading")}>
              <div className="pillar-item">
                <ShieldAlert size={16} />
                <div>
                  <strong>{t("timelineHigh")}</strong>
                  <span>{t("timelineHighSub")}</span>
                </div>
              </div>
              <div className="pillar-item">
                <AlertTriangle size={16} />
                <div>
                  <strong>{t("timelineBlur")}</strong>
                  <span>{t("timelineBlurSub")}</span>
                </div>
              </div>
              <div className="pillar-item">
                <CheckCircle2 size={16} />
                <div>
                  <strong>{t("timelineMatch")}</strong>
                  <span>{t("timelineMatchSub")}</span>
                </div>
              </div>
              <div className="pillar-item">
                <Volume2 size={16} />
                <div>
                  <strong>{t("timelineUrdu")}</strong>
                  <span>{t("timelineUrduSub")}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Band 3: Editorial Clinical Boundary */}
          <section className="boundary-band reveal-block" data-reveal>
            <div className="boundary-meta">
              <span className="eyebrow">{t("boundaryNumber")}</span>
            </div>
            <div className="boundary-copy">
              <h2>{t("boundaryTitle")}</h2>
              <p>{t("boundaryBody")}</p>
            </div>
          </section>

          {/* Band 4: Patient Tools Bento Grid */}
          <section className="core-showcase">
            <div className={`home-reminder-banner ${pendingReminders.length > 0 ? "has-active" : ""}`}>
              <div className="home-reminder-banner-main">
                <IconMedallion
                  icon={BellRing}
                  tone={pendingReminders.length > 0 ? "green" : "blue"}
                  size={20}
                />
                <div className="home-reminder-banner-copy">
                  <div className="home-reminder-banner-meta">
                    <span className="eyebrow">
                      {pendingReminders.length > 0
                        ? `${pendingReminders.length} ${t("liveActiveBadge")}`
                        : t("comingSoon")}
                    </span>
                  </div>
                  <h3>
                    {nextReminder
                      ? `${t("homeReminderBannerActiveTitle")}: ${nextReminder.brand_name} (${nextReminder.preferred_time || "08:00"})`
                      : reminders.length > 0
                        ? t("homeReminderBannerAllDone")
                        : t("homeReminderBannerEmptyTitle")}
                  </h3>
                  <p>
                    {pendingReminders.length > 0
                      ? pendingReminders
                          .slice(0, 3)
                          .map((r) => `${r.brand_name} · ${r.preferred_time || "08:00"}`)
                          .join("  |  ")
                      : t("homeReminderBannerEmptyBody")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="primary-button home-reminder-cta"
                onClick={() => navigate("reminders")}
              >
                <BellRing size={17} />
                <span>
                  {reminders.length > 0 ? t("homeReminderManage") : t("homeReminderQuickSet")}
                </span>
              </button>
            </div>

            <div className="core-header-left">
              <span className="eyebrow">{t("coreEyebrow")}</span>
              <h2>{t("coreTitle")}</h2>
              <p>{t("coreBody")}</p>
            </div>

            <section className="bento-grid" aria-label={t("home")}>
              <article className="bento-card scan-feature">
                <div className="feature-top">
                  <div className="feature-badge-row">
                    <IconMedallion icon={ScanLine} tone="blue" size={18} />
                    <span className="eyebrow">01 · {t("intelligence")}</span>
                  </div>
                </div>
                <h2>{t("scanTitle")}</h2>
                <PrescriptionArt />
                <div className="scan-feature-bottom">
                  <p>{t("scanDescription")}</p>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => navigate("scan")}
                  >
                    <Camera size={19} />
                    <span className="desktop-copy">{t("scan")}</span>
                    <span className="mobile-copy">{t("gallery")}</span>
                    <ArrowRight className="directional" size={18} />
                  </button>
                </div>
              </article>

              <button
                type="button"
                className="bento-card voice-feature"
                onClick={() => navigate(scan ? "results" : "scan")}
              >
                <div className="feature-top">
                  <div className="feature-badge-row">
                    <IconMedallion icon={Volume2} tone="blue" size={18} />
                    <span className="eyebrow">02 · {t("voice")}</span>
                  </div>
                  <ArrowUpRight size={20} />
                </div>
                <h2>{t("voiceTitle")}</h2>
                <WaveArt />
                <p>{t("voiceDescription")}</p>
                <div className="feature-foot">
                  <span>{t("urduVoice")}</span>
                  <span className="round-play">
                    <Play size={15} fill="currentColor" />
                  </span>
                </div>
              </button>

              <button
                type="button"
                className="bento-card verification-feature"
                onClick={() => navigate("verify")}
              >
                <div className="feature-top">
                  <IconMedallion icon={ShieldCheck} tone="blue" size={18} />
                  <span className="eyebrow">03</span>
                </div>
                <StripArt />
                <div className="bento-copy-foot">
                  <h3>{t("verificationTitle")}</h3>
                  <p>{t("verificationBody")}</p>
                </div>
              </button>

              <button
                type="button"
                className="bento-card schedule-feature"
                onClick={() => navigate("medicines")}
              >
                <div className="feature-top">
                  <IconMedallion icon={CalendarClock} tone="blue" size={18} />
                  <span className="eyebrow">04</span>
                </div>
                <div className="schedule-art" aria-hidden="true">
                  <span>
                    <Sunrise size={22} />
                    <i />
                  </span>
                  <span>
                    <Sun size={22} />
                    <i />
                  </span>
                  <span>
                    <Moon size={22} />
                    <i />
                  </span>
                </div>
                <div className="bento-copy-foot">
                  <h3>{t("scheduleTitle")}</h3>
                  <p>{t("scheduleBody")}</p>
                </div>
              </button>

              <button
                type="button"
                className="bento-card reminder-feature"
                onClick={() => navigate("reminders")}
              >
                <div className="feature-top">
                  <IconMedallion
                    icon={BellRing}
                    tone={pendingReminders.length > 0 ? "green" : "blue"}
                    size={18}
                  />
                  <span className="eyebrow">
                    {pendingReminders.length > 0
                      ? `05 · ${pendingReminders.length} ${t("liveActiveBadge")}`
                      : `05 · ${t("comingSoon")}`}
                  </span>
                </div>
                <div className="bento-copy-foot">
                  <h3>{t("remindersTitle")}</h3>
                  <p>
                    {nextReminder
                      ? `${t("homeReminderBannerActiveTitle")}: ${nextReminder.brand_name} (${nextReminder.preferred_time || "08:00"})`
                      : t("remindersBody")}
                  </p>
                </div>
              </button>

              <article className="bento-card safety-feature">
                <IconMedallion icon={ShieldCheck} tone="blue" size={22} />
                <div>
                  <span className="eyebrow">06 · {t("safetyTitle")}</span>
                  <p>{t("safetyBody")}</p>
                </div>
              </article>
            </section>
          </section>

          {/* Mobile Patient Schedule + Quick Actions */}
          <section className="mobile-schedule">
            <div className="section-heading">
              <h2>{t("today")}</h2>
              <IconMedallion icon={CalendarClock} tone="blue" size={18} />
            </div>
            <div className="panel mobile-schedule-panel">
              {pendingReminders.length > 0 ? (
                <div className="mobile-reminder-summary">
                  {pendingReminders.slice(0, 3).map((item) => (
                    <div key={item.id} className="mobile-reminder-row">
                      <strong dir="ltr">{item.brand_name}</strong>
                      <span className="reminder-time-badge" dir="ltr">
                        {item.preferred_time || "08:00"}
                      </span>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => navigate("reminders")}
                  >
                    {t("homeReminderManage")}
                  </button>
                </div>
              ) : scan?.medications.some(
                (m) => m.status === "VERIFIED" && m.schedule,
              ) ? (
                <>
                  <p>{t("currentSession")}</p>
                  <button
                    className="secondary-button"
                    onClick={() => navigate("results")}
                  >
                    {t("seeSchedule")}
                  </button>
                </>
              ) : (
                <div className="mobile-schedule-empty">
                  <IconMedallion icon={Sunrise} tone="neutral" size={20} />
                  <div>
                    <h3>{t("noSchedule")}</h3>
                    <p>{t("noScheduleBody")}</p>
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="mobile-quick-actions">
            <button type="button" onClick={() => navigate("verify")}>
              <IconMedallion icon={Pill} tone="blue" size={18} />
              <strong>{t("verify")}</strong>
              <span>{t("verificationBody")}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(scan ? "results" : "scan")}
            >
              <IconMedallion icon={Play} tone="blue" size={18} />
              <strong>{t("listen")}</strong>
              <span>{t("urduVoice")}</span>
            </button>
            <button type="button" onClick={() => navigate("medicines")}>
              <IconMedallion icon={CalendarClock} tone="blue" size={18} />
              <strong>{t("doseSchedule")}</strong>
              <span>{t("seeSchedule")}</span>
            </button>
            <button type="button" onClick={() => navigate("history")}>
              <IconMedallion icon={Clock3} tone="neutral" size={18} />
              <strong>{t("prescriptions")}</strong>
              <span>{t("savedRecords")}</span>
            </button>
            <button
              type="button"
              className="mobile-reminder-card"
              onClick={() => navigate("reminders")}
            >
              <IconMedallion
                icon={BellRing}
                tone={pendingReminders.length > 0 ? "green" : "blue"}
                size={18}
              />
              <strong>
                {t("remindersTitle")}
                {pendingReminders.length > 0
                  ? ` (${pendingReminders.length})`
                  : ""}
              </strong>
              <span>
                {nextReminder
                  ? `${nextReminder.brand_name} · ${nextReminder.preferred_time || "08:00"}`
                  : t("remindersBody")}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
