import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { Icon } from './Icon';
import './ApplicationReviewJourney.css';

const steps = [
  { id: 'intake', label: 'Application received', icon: 'inbox' },
  { id: 'screening', label: 'AI prepares insights', icon: 'sparkles' },
  { id: 'decision', label: 'You review and decide', icon: 'key' },
] as const;

const documents = ['Identity proof', 'Address proof', 'Income proof'];
const checks = [
  { label: 'Identity match', detail: 'The name on the ID matches the application.', matched: true },
  { label: 'Address match', detail: 'The document confirms the declared address.', matched: true },
  { label: 'Monthly income', detail: 'The income document leaves the pay period unclear.', matched: false },
];

type Decision = 'approved' | 'rejected';

export default function ApplicationReviewJourney() {
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [decision, setDecision] = useState<Decision>();
  const reducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const stage = useMotionValue(0);
  const beam = useTransform(stage, [0, steps.length - 1], [0, 1]);
  const scanX = useTransform(stage, [0.56, 1.25], ['-115%', '135%']);
  const scanOpacity = useTransform(stage, [0.56, 0.68, 1.1, 1.25], [0, 1, 1, 0]);

  // Follow the real card positions so expanded evidence and responsive layouts share the timeline.
  const update = useCallback(() => {
    if (cardRefs.current.length !== steps.length || cardRefs.current.some((card) => !card)) return;
    let current = 0;
    const cue = Math.min(document.documentElement.clientHeight * 0.48, 360);
    const tops = cardRefs.current.map((card) => card?.getBoundingClientRect().top ?? Infinity);
    tops.forEach((top, index) => {
      if (top <= cue) current = index;
    });
    const next = tops[current + 1];
    const fraction = next === undefined ? 0 : Math.max(0, Math.min(1, (cue - tops[current]) / (next - tops[current])));
    stage.set(current + fraction);
    setActive(current);
  }, [stage]);

  useMotionValueEvent(scrollY, 'change', update);

  useEffect(() => {
    update();
    const resize = new ResizeObserver(update);
    cardRefs.current.forEach((card) => { if (card) resize.observe(card); });
    window.addEventListener('resize', update);
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [update]);

  return (
    <section className="review-journey" aria-labelledby="review-journey-heading">
      <div className="review-journey-layout" data-stage={active}>
        <div className="review-journey-intro">
          <p className="review-journey-eyebrow">Thoughtful automation</p>
          <h2 id="review-journey-heading">AI gives the insight. <span>You make the call.</span></h2>
          <p className="review-journey-summary">See how Roomora brings documents and eligibility checks into one review so you can make the final decision.</p>

          {/* The scroll-drawn rail follows the timeline pattern on 21st.dev. */}
          <nav className="review-step-nav" aria-label="Application review steps">
            <span className="review-rail" aria-hidden="true">
              <motion.span style={{ scaleY: reducedMotion ? active / (steps.length - 1) : beam }} />
            </span>
            <ol>
              {steps.map(({ id, label, icon }, index) => (
                <li key={id}>
                  <a href={`#review-${id}`} aria-current={active === index ? 'step' : undefined}>
                    <span className="review-step-icon"><Icon name={icon} size={17} /></span>
                    <span>{label}</span>
                    <Icon className="review-step-arrow" name="arrowUpRight" size={15} />
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <div className="review-stage-list">
          <article
            ref={(node) => { cardRefs.current[0] = node; }}
            id="review-intake"
            className="review-stage"
            data-current={active === 0}
            aria-labelledby="review-intake-title"
          >
            <header className="review-stage-heading">
              <span className="review-stage-icon"><Icon name="inbox" size={22} /></span>
              <div><p>Intake</p><h3 id="review-intake-title">Application received</h3></div>
            </header>
            <div className="review-applicant">
              <span aria-hidden="true">AK</span>
              <div><strong>Avery Kapoor</strong><small>Maple Residency · Room 102</small></div>
              <span className="review-sample-tag">Sample application</span>
            </div>
            <ul className="review-documents" aria-label="Submitted documents">
              {documents.map((document) => (
                <li key={document}><Icon name="file" size={17} /><span>{document}</span><small>Received</small></li>
              ))}
            </ul>
          </article>

          <article
            ref={(node) => { cardRefs.current[1] = node; }}
            id="review-screening"
            className="review-stage"
            data-current={active === 1}
            aria-labelledby="review-screening-title"
          >
            {!reducedMotion && <motion.span className="review-scan" style={{ x: scanX, opacity: scanOpacity }} aria-hidden="true" />}
            <header className="review-stage-heading">
              <span className="review-stage-icon"><Icon name="sparkles" size={22} /></span>
              <div><p>Screening</p><h3 id="review-screening-title">AI prepares insights</h3></div>
            </header>
            <div className="review-check-tally">
              <div><strong>2 of 3</strong><span> checks matched</span></div>
              <div className="review-check-meter" aria-hidden="true"><i /><i /><i /></div>
            </div>
            <div className="review-checks" aria-label="Document findings">
              {checks.map(({ label, detail, matched }) => (
                <details key={label}>
                  <summary>
                    <span>{label}</span>
                    <span className={matched ? 'review-check-match' : 'review-check-attention'}>{matched ? 'Matched' : 'Review needed'}</span>
                    <Icon name="chevronDown" size={15} />
                  </summary>
                  <p>{detail}</p>
                </details>
              ))}
            </div>
          </article>

          <article
            ref={(node) => { cardRefs.current[2] = node; }}
            id="review-decision"
            className="review-stage"
            data-current={active === 2}
            aria-labelledby="review-decision-title"
          >
            <header className="review-stage-heading">
              <span className="review-stage-icon"><Icon name="key" size={22} /></span>
              <div><p>Owner review</p><h3 id="review-decision-title">You review and decide</h3></div>
            </header>
            <p className="review-decision-copy">Try a decision on this sample application after reviewing the evidence.</p>
            <div className="review-outcome" data-decision={decision} role="status">
              <Icon name={decision === 'approved' ? 'check' : decision === 'rejected' ? 'x' : 'clock'} size={20} />
              <span>{decision ? `Sample application ${decision}` : 'Waiting for your decision'}</span>
            </div>
            <div className="review-decision-actions" data-decision={decision}>
              <button type="button" aria-pressed={decision === 'approved'} onClick={() => setDecision('approved')}>Approve sample</button>
              <button type="button" aria-pressed={decision === 'rejected'} onClick={() => setDecision('rejected')}>Reject sample</button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
