import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { FooterToyScene } from './footer-toy-scene';
import './landing-footer.css';

const wordmark = 'Roomora';

export default function LandingFooter() {
  const artworkRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<FooterToyScene | null>(null);
  const [canDrop, setCanDrop] = useState(false);

  useEffect(() => {
    const artwork = artworkRef.current;
    const stage = stageRef.current;
    if (!artwork || !stage) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cancelled = false;

    const syncMotion = () => {
      sceneRef.current?.setReducedMotion(motionPreference.matches);
      setCanDrop(sceneRef.current !== null && !motionPreference.matches);
    };
    const discardScene = () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setCanDrop(false);
    };

    // Keep the footer links available immediately. Load Three.js as the artwork approaches.
    const load = async () => {
      try {
        const { mountFooterToyScene } = await import('./footer-toy-scene');
        if (cancelled) return;
        sceneRef.current = mountFooterToyScene(artwork, stage, motionPreference.matches, discardScene);
        syncMotion();
      } catch {
        if (!cancelled) discardScene();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void load();
    }, { rootMargin: '320px 0px' });
    observer.observe(artwork);
    motionPreference.addEventListener('change', syncMotion);

    return () => {
      cancelled = true;
      observer.disconnect();
      motionPreference.removeEventListener('change', syncMotion);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const artwork = artworkRef.current;
    const word = wordmarkRef.current;
    if (!artwork || !word) return;

    const glyphs = Array.from(word.children, (child) => child as HTMLElement);
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previousBend = -1;

    const paint = () => {
      frame = 0;
      const targetWidth = artwork.clientWidth * .98;
      const currentWidth = word.offsetWidth;
      if (currentWidth && targetWidth && Math.abs(targetWidth - currentWidth) > 1) {
        const fontSize = Number.parseFloat(window.getComputedStyle(word).fontSize);
        word.style.fontSize = `${fontSize * targetWidth / currentWidth}px`;
      }
      const { top, height } = artwork.getBoundingClientRect();
      const visible = (window.innerHeight - top) / Math.max(1, height);
      const bend = motionPreference.matches ? 0 : 1 - Math.max(0, Math.min(1, visible));
      if (bend === previousBend) return;
      previousBend = bend;
      glyphs.forEach((glyph, index) => {
        const offset = index / (glyphs.length - 1) * 2 - 1;
        glyph.style.transform = bend
          ? `translate(${bend * 0.11 * offset}em, ${bend * 0.16 * offset ** 2}em) rotate(${bend * 11 * offset}deg)`
          : '';
      });
    };
    const schedulePaint = () => {
      if (!frame) frame = window.requestAnimationFrame(paint);
    };

    schedulePaint();
    const observer = new ResizeObserver(schedulePaint);
    observer.observe(artwork);
    observer.observe(word);

    window.addEventListener('scroll', schedulePaint, { passive: true });
    window.addEventListener('resize', schedulePaint);
    motionPreference.addEventListener('change', schedulePaint);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedulePaint);
      window.removeEventListener('resize', schedulePaint);
      motionPreference.removeEventListener('change', schedulePaint);
    };
  }, []);

  return (
    <footer className="landing-footer">
      <div className="landing-footer__content">
        <div className="landing-footer__top">
          <div>
            <Link to="/" className="landing-footer__brand">Roomora</Link>
            <p className="landing-footer__tagline">A better way to keep rentals moving.</p>
          </div>
          <nav aria-label="Footer" className="landing-footer__links">
            <div>
              <p className="landing-footer__label">Explore</p>
              <ul>
                <li><a href="#how-it-works">How it works</a></li>
                <li><a href="#features">Features</a></li>
              </ul>
            </div>
            <div>
              <p className="landing-footer__label">Account</p>
              <ul>
                <li><Link to="/login">Sign in</Link></li>
                <li><Link to="/register">Get started</Link></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="landing-footer__bottom">
          <small>© {new Date().getFullYear()} Roomora</small>
          {canDrop && (
            <button type="button" onClick={() => sceneRef.current?.drop()}>
              Drop the toys again
            </button>
          )}
        </div>
      </div>

      <div ref={artworkRef} className="landing-footer__artwork" aria-hidden="true">
        <div ref={wordmarkRef} className="landing-footer__wordmark">
          {Array.from(wordmark, (letter, index) => <span key={index}>{letter}</span>)}
        </div>
        <div ref={stageRef} className="landing-footer__stage" />
      </div>
    </footer>
  );
}
