import { FilePenLine, FileText, KeyRound, Sparkles } from 'lucide-react';
import { motion, useMotionValueEvent, useScroll, useTransform, type MotionStyle, type MotionValue } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './WorkflowJourney.css';

const steps = [
  {
    title: 'List & invite',
    description: 'Select a room and open applications.',
    icon: KeyRound,
    photo: '/images/step-listing.jpg',
    detail: '/images/step-listing-tour.jpg',
    shade: '#102b26',
    light: '#a9f189',
  },
  {
    title: 'Apply digitally',
    description: 'Tenants submit details and KYC in one place.',
    icon: FileText,
    photo: '/images/step-application.jpg',
    detail: '/images/step-application-documents.jpg',
    shade: '#0f2a3c',
    light: '#53dcfa',
  },
  {
    title: 'AI screening',
    description: 'Instant checks highlight low-risk applicants.',
    icon: Sparkles,
    photo: '/images/step-review.jpg',
    detail: '/images/step-review-checklist.jpg',
    shade: '#232046',
    light: '#c1a4fa',
  },
  {
    title: 'Sign & lease',
    description: 'Approve in 1 click with legally binding e-signatures.',
    icon: FilePenLine,
    photo: '/images/step-lease.jpg',
    detail: '/images/step-lease-key-handoff.jpg',
    shade: '#3d2422',
    light: '#ffb888',
  },
];

const lastStep = steps.length - 1;
const pinnedQuery = '(min-height: 36rem) and (prefers-reduced-motion: no-preference)';

function WorkflowCard({ index, position, pinned, current }: {
  index: number;
  position: MotionValue<number>;
  pinned: boolean;
  current: boolean;
}) {
  const { title, description, icon: StepIcon, photo, detail, shade, light } = steps[index];
  const offset = useTransform(position, (value) => {
    const size = steps.length;
    // Preview both neighbors while the natural page scroll still has a first and last step.
    return ((index - value + size * 1.5) % size) - size / 2;
  });

  const transform = useTransform(offset, (value) => {
    const distance = Math.abs(value);
    const tilt = Math.sign(value) * Math.min(distance * 36, 58);
    return `translate3d(calc(var(--workflow-pitch) * ${value}), ${distance * 8}px, ${-distance * 128}px) rotateY(${-tilt}deg) scale(${1 - distance * 0.1})`;
  });
  const opacity = useTransform(offset, (value) => {
    const distance = Math.abs(value);
    return Math.max(0, 1 - distance * 0.19 - Math.max(0, distance - 1) * 0.95);
  });
  const zIndex = useTransform(offset, (value) => 10 - Math.round(Math.abs(value) * 3));

  return (
    <motion.article
      className="workflow-card"
      style={{
        '--card-shade': shade,
        '--card-light': light,
        ...(pinned ? { transform, opacity, zIndex } : {}),
      } as MotionStyle}
      aria-hidden={pinned && !current ? true : undefined}
    >
      <div className="workflow-card-photo">
        <img src={photo} alt="" loading="lazy" width="1200" height="900" />
      </div>
      <div className="workflow-card-top">
        <span>Step {String(index + 1).padStart(2, '0')}</span>
        <span className="workflow-card-icon"><StepIcon size={20} aria-hidden="true" /></span>
      </div>
      <img className="workflow-card-detail" src={detail} alt="" loading="lazy" width="800" height="800" />
      <div className="workflow-card-copy">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </motion.article>
  );
}

export default function WorkflowJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const [pinned, setPinned] = useState(() => window.matchMedia(pinnedQuery).matches);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const position = useTransform(scrollYProgress, [0, 1], [0, lastStep]);

  useMotionValueEvent(position, 'change', (value) => {
    if (pinned) setActive(Math.round(value));
  });

  useEffect(() => {
    const preference = window.matchMedia(pinnedQuery);
    const update = () => setPinned(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (pinned) setActive(Math.round(position.get()));
  }, [pinned, position]);

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className="workflow-journey"
      data-pinned={pinned || undefined}
      aria-labelledby="workflow-heading"
      style={{ '--workflow-light': steps[active].light, '--workflow-length': lastStep } as CSSProperties}
    >
      <div className="workflow-frame">
        <header className="workflow-heading">
          <p>How it works</p>
          <h2 id="workflow-heading">From listing to lease,<br className="hidden sm:block" /> one step at a time</h2>
        </header>

        <div className="workflow-stage">
          {steps.map(({ title }, index) => (
            <WorkflowCard key={title} index={index} position={position} pinned={pinned} current={active === index} />
          ))}
        </div>
      </div>
    </section>
  );
}
