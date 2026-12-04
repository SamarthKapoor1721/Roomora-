import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import ApplicationReviewJourney from '../components/ApplicationReviewJourney';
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

  return (
    <div ref={landingRef} className={`landing-page relative min-h-screen bg-[#f7f7f2] ${introActive ? 'roomora-intro-active' : ''}`}>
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
      <header className="landing-header absolute inset-x-0 top-0 z-40">
        <nav className="landing-nav flex h-16 items-center justify-between gap-2" aria-label="Main navigation">
          <span ref={brandRef} style={{ visibility: introActive ? 'hidden' : 'visible' }} className="font-wordmark text-2xl font-bold tracking-tight text-white sm:text-3xl">Roomora</span>
          <Link to="/register" className="btn-primary h-11 shrink-0 whitespace-nowrap px-3 max-[359px]:after:hidden sm:h-12 sm:px-7 sm:text-base">
            Get started
          </Link>
          <Link to="/login" className="landing-sign-in btn fixed h-11 border border-[#89a591] bg-[#142c23] text-white shadow-md hover:bg-[#244437] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 sm:h-12 sm:text-base">
            Sign in
          </Link>
        </nav>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#142c23]">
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

      <ApplicationReviewJourney />

      <LandingFooter />
    </div>
  );
}
