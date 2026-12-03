import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import { Icon, type IconName } from './Icon';
import { MacbookScroll } from './ui/macbook-scroll';
import './WorkspaceJourney.css';

interface RoleConfig {
  icon: IconName;
  title: string;
  accent: string;
  action: string;
  summary: string;
  highlights: { icon: IconName; text: string }[];
  metric: {
    label: string;
    value: string;
    badge: string;
  };
  dashboard: { src: string; alt: string };
}

const roles: RoleConfig[] = [
  {
    icon: 'key',
    title: 'Owner',
    accent: '#b6ee94',
    action: 'A clear view of every property.',
    summary: 'Screen applicants, approve leases in seconds, and track rent with zero friction.',
    highlights: [
      { icon: 'sparkles', text: 'AI screening with instant risk scoring' },
      { icon: 'file', text: '1-click digital lease drafting & signing' },
      { icon: 'wallet', text: 'Real-time rent ledger & payment alerts' },
    ],
    metric: {
      label: 'Portfolio Occupancy',
      value: '96%',
      badge: '24 / 25 Units Active',
    },
    dashboard: {
      src: '/images/workspace-owner.jpg',
      alt: 'Roomora owner dashboard showing applications, overdue rent, property occupancy, and revenue',
    },
  },
  {
    icon: 'home',
    title: 'Tenant',
    accent: '#9de5d1',
    action: 'Everything about your home, together.',
    summary: 'Find verified rooms, sign leases digitally, set autopay, and request quick fixes.',
    highlights: [
      { icon: 'wallet', text: 'Seamless UPI autopay & instant receipts' },
      { icon: 'file', text: 'Verified digital lease & deposit escrow' },
      { icon: 'wrench', text: '1-tap photo repair requests & live updates' },
    ],
    metric: {
      label: 'Upcoming Rent',
      value: '₹15,000',
      badge: 'Due in 5 days · Autopay ON',
    },
    dashboard: {
      src: '/images/workspace-tenant.jpg',
      alt: 'Roomora tenant dashboard showing the next rent payment, tenancy details, and roommates',
    },
  },
  {
    icon: 'users',
    title: 'Staff',
    accent: '#d3e99a',
    action: 'The day’s work, easy to follow.',
    summary: 'Auto-routed work orders, photo proof uploads, and live resolution tracking.',
    highlights: [
      { icon: 'wrench', text: 'Prioritized dispatch feed with urgency tags' },
      { icon: 'camera', text: 'Before & after photo proof verification' },
      { icon: 'check', text: 'Clear resolution timers & tenant alerts' },
    ],
    metric: {
      label: 'Tasks Resolved',
      value: '18 / 20',
      badge: '98% on-time SLA',
    },
    dashboard: {
      src: '/images/workspace-staff.jpg',
      alt: 'Roomora staff dashboard showing maintenance and cleaning workloads, overdue tasks, and completed work',
    },
  },
];

const pinQuery = '(min-width: 56rem) and (min-height: 36rem), (min-height: 42rem)';

function roleAt(progress: number) {
  if (progress < 0.59) return 0;
  return progress < 0.8 ? 1 : 2;
}

export default function WorkspaceJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(() => window.matchMedia(pinQuery).matches);
  const visualRef = useRef<HTMLDivElement>(null);
  const roleRefs = useRef<(HTMLDivElement | null)[]>([]);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const opening = useTransform(scrollYProgress, [0.02, 0.29], [0, 1]);
  const reveal = useTransform(scrollYProgress, [0.32, 0.53], [0, 1]);

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    if (pinned) setActive(roleAt(value));
  });

  useEffect(() => {
    const viewport = window.matchMedia(pinQuery);
    const update = () => setPinned(viewport.matches);
    viewport.addEventListener('change', update);
    return () => viewport.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (pinned) {
      setActive(roleAt(scrollYProgress.get()));
      return;
    }

    const desktop = window.matchMedia('(min-width: 56rem)');
    let frame = 0;

    const update = () => {
      frame = 0;
      const height = document.documentElement.clientHeight;
      const visualBottom = visualRef.current?.getBoundingClientRect().bottom ?? 0;
      const cue = desktop.matches ? height * 0.56 : Math.min(height * 0.68, visualBottom + 58);
      // Change the screen as the next role's copy reaches the viewing area.
      let next = 0;
      roleRefs.current.forEach((role, index) => {
        if (role && role.getBoundingClientRect().top <= cue) next = index;
      });
      setActive(next);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const resize = new ResizeObserver(schedule);
    if (visualRef.current) resize.observe(visualRef.current);
    roleRefs.current.forEach((role) => { if (role) resize.observe(role); });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();

    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [pinned, scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      className="landing-roles workspace-journey"
      data-pinned={pinned || undefined}
      aria-labelledby="workspace-heading"
      style={{ '--workspace-light': roles[active].accent } as CSSProperties}
    >
      <div className="workspace-frame">
        <div className="workspace-layout">
          <header className="workspace-intro">
            <p>Made for every role</p>
            <h2 id="workspace-heading">A workspace that fits your day.</h2>
          </header>

          <div className="workspace-stages">
            <div ref={visualRef} className="workspace-visual">
              <MacbookScroll className="workspace-laptop" openingProgress={opening} revealProgress={pinned ? reveal : undefined}>
                {roles.map(({ title, dashboard }, index) => (
                  <img
                    key={title}
                    className="workspace-screen"
                    src={dashboard.src}
                    alt={dashboard.alt}
                    width={1440}
                    height={900}
                    loading="lazy"
                    aria-hidden={index !== active}
                  />
                ))}
              </MacbookScroll>
            </div>

            <div className="workspace-roles">
              {roles.map(({ title, icon, accent, action, summary, highlights, metric }, index) => (
                <article
                  key={title}
                  className="workspace-role"
                  aria-hidden={pinned ? index !== active : undefined}
                  style={{ '--role-accent': accent } as CSSProperties}
                >
                  <div ref={(node) => { roleRefs.current[index] = node; }} className="workspace-role-copy">
                    <p className="workspace-role-name"><Icon name={icon} size={17} /> {title}</p>
                    <h3>{action}</h3>
                    <p className="workspace-role-summary">{summary}</p>

                    <ul className="workspace-features">
                      {highlights.map((item) => (
                        <li key={item.text}><Icon name={item.icon} size={16} /> {item.text}</li>
                      ))}
                    </ul>

                    <div className="workspace-metric">
                      <span className="workspace-metric-value">{metric.value}</span>
                      <div>
                        <p>{metric.label}</p>
                        <p className="workspace-metric-detail">{metric.badge}</p>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

