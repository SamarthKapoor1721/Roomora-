import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import FeatureJourney from '../components/FeatureJourney';
import WorkflowJourney from '../components/WorkflowJourney';
import LandingFooter from '../components/ui/landing-footer';
import WorkspaceJourney from '../components/WorkspaceJourney';
import { warmApi } from '../lib/api';
import './Landing.css';

export default function Landing() {
  useEffect(() => { warmApi(); }, []);
  const landingRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLSpanElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const introBrandRef = useRef<HTMLSpanElement>(null);
  const [introActive, setIntroActive] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (!introActive) return;
    const overlay = introRef.current;
    const wordmark = introBrandRef.current;
    const target = brandRef.current;
    if (!overlay || !wordmark || !target) return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const content = Array.from(landingRef.current?.children ?? []).filter((element) => element !== overlay);
    content.forEach((element) => element.setAttribute('inert', ''));
    const animations: Animation[] = [];
    let cancelled = false;
    const finish = () => setIntroActive(false);
    preference.addEventListener('change', finish);

    const play = async () => {
      try {
        // Measure after fonts settle so the moving wordmark lands exactly on the navbar.
        await document.fonts.ready;
        if (cancelled) return;
        const entrance = wordmark.animate([
          { opacity: 0, transform: 'translateY(14px) scale(0.96)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
        ], { duration: 850, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
        animations.push(entrance);
        await entrance.finished;
        if (cancelled) return;
        const start = wordmark.getBoundingClientRect();
        const end = target.getBoundingClientRect();
        const flight = wordmark.animate([
          { transform: 'translate(0, 0) scale(1)' },
          { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px) scale(${end.width / start.width})` },
        ], { delay: 250, duration: 1000, easing: 'cubic-bezier(0.76, 0, 0.24, 1)', fill: 'forwards' });
        animations.push(flight);
        await flight.finished;
        if (cancelled) return;
        const reveal = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards',
        });
        animations.push(reveal);
        // Hand the wordmark to the navbar before fading away the black screen.
        target.style.visibility = 'visible';
        await reveal.finished;
        if (!cancelled) finish();
      } catch {
        if (!cancelled) finish();
      }
    };
    void play();
    return () => {
      cancelled = true;
      animations.forEach((animation) => animation.cancel());
      document.body.style.overflow = previousOverflow;
      content.forEach((element) => element.removeAttribute('inert'));
      target.style.visibility = '';
      preference.removeEventListener('change', finish);
    };
  }, [introActive]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const aiSectionRef = useRef<HTMLElement>(null);
  const [aiVisible, setAiVisible] = useState(false);

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePlayback = () => {
      if (motionPreference.matches) videoRef.current?.pause();
      else void videoRef.current?.play().catch(() => {});
    };
    updatePlayback();
    motionPreference.addEventListener('change', updatePlayback);
    return () => motionPreference.removeEventListener('change', updatePlayback);
  }, []);

  useEffect(() => {
    const section = aiSectionRef.current;
    if (!section) return;
    if (!('IntersectionObserver' in window)) {
      setAiVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setAiVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={landingRef} className={`landing-page min-h-screen bg-[#f7f7f2] ${introActive ? 'roomora-intro-active' : ''}`}>
      {introActive && (
        <div ref={introRef} className="roomora-intro" aria-hidden="true">
          <div className="roomora-intro-icons">
            {[
              { name: 'home', left: '15%', top: '19%', size: 72, rotation: -12 },
              { name: 'key', left: '46%', top: '13%', size: 42, rotation: 15 },
              { name: 'building', left: '78%', top: '24%', size: 64, rotation: 8 },
              { name: 'plant', left: '8%', top: '54%', size: 46, rotation: -8 },
              { name: 'door', left: '86%', top: '58%', size: 48, rotation: 12 },
              { name: 'sofa', left: '24%', top: '77%', size: 62, rotation: -6 },
              { name: 'lamp', left: '54%', top: '84%', size: 40, rotation: 10 },
              { name: 'home', left: '73%', top: '74%', size: 52, rotation: -10 },
            ].map((item, index) => (
              <span key={`${item.name}-${index}`} className="roomora-intro-icon" style={{ left: item.left, top: item.top, rotate: `${item.rotation}deg`, animationDelay: `${index * 55}ms` }}>
                <Icon name={item.name} size={item.size} strokeWidth={1.1} />
              </span>
            ))}
          </div>
          <span ref={introBrandRef} className="roomora-intro-wordmark font-wordmark font-bold tracking-tight text-white">Roomora</span>
        </div>
      )}
      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#142c23]">
        <header className="absolute inset-x-0 top-0 z-30">
          <nav className="flex h-16 w-full items-center justify-between px-4 sm:px-6" aria-label="Main navigation">
            <span ref={brandRef} style={{ visibility: introActive ? 'hidden' : 'visible' }} className="font-wordmark text-3xl font-bold tracking-tight text-white">Roomora</span>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link to="/login" className="btn h-11 px-4 text-base text-white hover:bg-white/15 sm:h-12 sm:px-6">
                Sign in
              </Link>
              <Link to="/register" className="btn-primary h-11 px-5 text-base sm:h-12 sm:px-7">
                Get started
              </Link>
            </div>
          </nav>
        </header>
        <video
          ref={videoRef}
          className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover"
          muted
          autoPlay
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        >
          <source src="/videos/background.mp4" type="video/mp4" />
        </video>
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-[#10251d]/60 via-[#10251d]/65 to-[#10251d]/85"
          aria-hidden="true"
        />

        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-4 pt-20 text-center sm:pt-24">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
            One calm place for
            <br />
            <span className="text-brand-300">properties, tenants</span> and{' '}
            <span className="text-brand-300">rent</span>
          </h1>
          <p className="mobile-secondary-copy mx-auto mt-5 max-w-xl text-base text-white/80 sm:text-lg">
            Intelligent applicant screening, 1-click digital leases, and automated rent tracking in one calm platform.
          </p>
        </div>
        <div className="relative z-10 mt-8 flex justify-center pb-24 sm:pb-28">
          <a
            href="#how-it-works"
            className="flex w-fit flex-col items-center gap-1 text-sm font-medium text-white"
          >
            <span>Scroll down</span>
            <svg
              className="h-6 w-6 animate-bounce motion-reduce:animate-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 6 6 6 6-6M6 12l6 6 6-6" />
            </svg>
          </a>
        </div>
        <svg
          className="pointer-events-none absolute bottom-0 left-0 z-0 h-16 w-full text-white sm:h-24"
          viewBox="0 0 1440 144"
          preserveAspectRatio="none"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M0 144 Q720 -20 1440 144 Z" />
        </svg>
      </section>

      <WorkflowJourney />
      <FeatureJourney />

      <WorkspaceJourney />

      {/* ── AI review workflow ──────────────────────────────────────── */}
      <section ref={aiSectionRef} className="bg-[#f7f7f2] px-4 py-16 sm:px-6 sm:py-20">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-[#123d31] text-white shadow-[0_24px_60px_rgba(18,61,49,0.2)]">
          <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand-400/15 blur-3xl" aria-hidden="true" />
          <div className="relative grid gap-10 p-7 sm:p-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16 lg:p-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-300">Thoughtful automation</p>
              <h2 className="mt-4 max-w-md font-display text-3xl font-semibold leading-tight sm:text-4xl">
                AI gives the insight. You make the call.
              </h2>
              <p className="mobile-secondary-copy mt-4 max-w-md text-base leading-relaxed text-white/75">
                AI highlights eligibility checks and risk summaries — the final decision is always yours.
              </p>
            </div>

            <div className="relative rounded-[1.5rem] border border-white/15 bg-white/[0.07] p-4 shadow-inner sm:p-6" aria-label="Illustration of an application review workflow">
              <div className="mb-5 border-b border-white/15 pb-4">
                <span className="text-sm font-semibold">Application review</span>
              </div>
              <div className="relative space-y-3">
                <div className="ai-flow-track absolute bottom-8 left-5 top-8 w-px bg-white/15 sm:left-6" aria-hidden="true">
                  <span className={aiVisible ? 'ai-flow-travel' : 'hidden'} />
                </div>
                {[
                  { icon: 'file' as IconName, step: '01', title: 'Application received', detail: 'Documents unified in one place', tone: 'text-white/70' },
                  { icon: 'sparkles' as IconName, step: '02', title: 'AI prepares insights', detail: 'Instant scoring and risk flags', tone: 'text-brand-300' },
                  { icon: 'key' as IconName, step: '03', title: 'You review & decide', detail: 'Full control remains with you', tone: 'text-white' },
                ].map((item, index) => (
                  <div
                    key={item.step}
                    className={`relative flex items-center gap-4 rounded-xl border border-white/10 bg-[#174b3a] p-3 sm:p-4 ${aiVisible ? 'ai-flow-enter' : 'opacity-0'}`}
                    style={{ animationDelay: `${index * 180}ms` }}
                  >
                    <span className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 ${item.tone} sm:h-12 sm:w-12`}>
                      <Icon name={item.icon} size={23} strokeWidth={1.7} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold sm:text-base">{item.title}</span>
                      <span className="mobile-secondary-copy block text-xs text-white/60 sm:text-sm">{item.detail}</span>
                    </span>
                    <span className="self-start text-xs font-medium tabular-nums text-white/35">{item.step}</span>
                    {index === 1 && <span className={aiVisible ? 'ai-flow-scan' : 'hidden'} aria-hidden="true" />}
                  </div>
                ))}
              </div>
              <p className="mobile-secondary-copy mt-5 text-center text-xs text-white/55">The AI advises. The owner decides.</p>
            </div>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
