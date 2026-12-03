import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionStyle, type MotionValue } from 'motion/react';
import {
  IconBrightnessDown,
  IconBrightnessUp,
  IconCaretDownFilled,
  IconCaretLeftFilled,
  IconCaretRightFilled,
  IconCaretUpFilled,
  IconChevronUp,
  IconCommand,
  IconMicrophone,
  IconMoon,
  IconPlayerSkipForward,
  IconPlayerTrackNext,
  IconPlayerTrackPrev,
  IconSearch,
  IconTable,
  IconVolume,
  IconVolume2,
  IconVolume3,
  IconWorld,
} from '@tabler/icons-react';
import { cn } from '../../lib/utils';

const deviceWidth = 580;

export const MacbookScroll = ({
  src,
  alt = '',
  showGradient,
  title,
  badge,
  className,
  children,
  openingProgress,
  revealProgress,
}: {
  src?: string;
  alt?: string;
  showGradient?: boolean;
  title?: ReactNode;
  badge?: ReactNode;
  className?: string;
  children?: ReactNode;
  openingProgress?: MotionValue<number>;
  revealProgress?: MotionValue<number>;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const reducedMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'center start'] });
  const opening = openingProgress ?? scrollYProgress;
  const attached = useMotionValue(0);
  const reveal = revealProgress ?? attached;
  const showFlatDashboard = reducedMotion && !!revealProgress;

  const lidAngle = useTransform(opening, [0, 0.34, 0.7, 1], [-84, -65, -24, 0]);
  const screenOpacity = useTransform(opening, [0.18, 0.76], [0, 1]);
  const lift = useTransform(opening, [0, 1], [-100, 0]);

  // The dashboard and the lid share an angle until the dashboard leaves the screen.
  const screenTilt = useTransform(reveal, [0, 0.42, 1], [0, -18, 0]);
  const screenAngle = useTransform(() => lidAngle.get() + screenTilt.get());
  const screenTravel = useTransform(reveal, [0, 0.44, 1], [0, 74, 12]);
  const screenScale = useTransform(reveal, [0, 0.55, 1], [1, 1.105, 1.135]);
  const screenShadow = useTransform(reveal, [0, 0.4, 1], [
    '0px 0px 0px rgba(4, 17, 13, 0)',
    '0px 19px 37px rgba(4, 17, 13, 0.38)',
    '0px 26px 55px rgba(4, 17, 13, 0.54)',
  ]);
  const chassisTravel = useTransform(reveal, [0, 0.25, 1], [0, 0, -68]);
  const chassisScale = useTransform(reveal, [0, 0.26, 1], [1, 1, 0.93]);
  const chassisOpacity = useTransform(reveal, [0, 0.25, 0.68, 1], [1, 1, 0.72, 0]);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const measure = () => setScale(frame.clientWidth / deviceWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={cn('relative mx-auto w-full min-w-0', className)}>
      {title && <h2 className="mb-5 text-center text-3xl font-bold text-neutral-800 dark:text-white">{title}</h2>}
      <motion.div className="relative isolate flex flex-col items-center" style={{ zoom: scale, y: reducedMotion ? 0 : lift }}>
        <motion.div
          aria-hidden="true"
          className="flex origin-top flex-col items-center"
          style={{
            y: reducedMotion ? 0 : chassisTravel,
            scale: reducedMotion ? 1 : chassisScale,
            opacity: showFlatDashboard ? 0 : reducedMotion ? 1 : chassisOpacity,
          }}
        >
          <Lid rotate={lidAngle} reducedMotion={reducedMotion} />
          <div className="relative -mt-px h-[4.4rem] w-[32rem] [perspective:2600px] [perspective-origin:50%_0%]">
            <div className="relative h-[22rem] w-[32rem] origin-top overflow-hidden rounded-xl border border-[#555a5b] bg-gradient-to-b from-[#232628] via-[#393d3e] to-[#4e5354] [transform:rotateX(77deg)_scaleY(0.72)]">
              <div className="relative h-10 w-full">
                <div className="absolute inset-x-0 mx-auto h-4 w-[80%] rounded-b-sm bg-[#050505]" />
              </div>
              <div className="relative flex">
                <div className="mx-auto h-full w-[10%] overflow-hidden"><SpeakerGrid /></div>
                <div className="mx-auto h-full w-[80%]"><Keypad /></div>
                <div className="mx-auto h-full w-[10%] overflow-hidden"><SpeakerGrid /></div>
              </div>
              <Trackpad />
              {showGradient && <div className="absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-t from-white to-transparent dark:from-black" />}
            </div>
            <div className="absolute inset-x-[-4.5%] bottom-0 h-[0.45rem] rounded-b-xl border-t border-[#6d7375] bg-gradient-to-b from-[#4b5051] to-[#1d2021] shadow-[0_9px_14px_rgba(0,0,0,0.45)]" />
            <div className="absolute inset-x-0 bottom-[2px] mx-auto h-1 w-[14%] rounded-b-md bg-[#252829]" />
          </div>
          {badge && <div className="absolute bottom-2 left-6">{badge}</div>}
        </motion.div>

        <Lid
          src={src}
          alt={alt}
          className="absolute inset-x-0 top-0 z-20 mx-auto origin-top"
          style={{ y: reducedMotion ? (showFlatDashboard ? 12 : 0) : screenTravel, scale: reducedMotion ? (showFlatDashboard ? 1.135 : 1) : screenScale }}
          rotate={screenAngle}
          screenOpacity={screenOpacity}
          screenShadow={reducedMotion ? undefined : screenShadow}
          reducedMotion={reducedMotion}
          screenOnly
        >
          {children}
        </Lid>
      </motion.div>
    </div>
  );
};

export const Lid = ({
  rotate,
  screenOpacity,
  screenShadow,
  src,
  alt = '',
  reducedMotion = false,
  screenOnly = false,
  className,
  style,
  children,
}: {
  rotate: MotionValue<number>;
  screenOpacity?: MotionValue<number>;
  screenShadow?: MotionValue<string>;
  src?: string;
  alt?: string;
  reducedMotion?: boolean;
  screenOnly?: boolean;
  className?: string;
  style?: MotionStyle;
  children?: ReactNode;
}) => (
  <motion.div
    className={cn('relative z-10 h-[20.25rem] w-[32rem] [perspective:2600px] [perspective-origin:50%_100%]', className)}
    style={style}
  >
    <motion.div
      style={{ rotateX: reducedMotion ? 0 : rotate }}
      className={cn(
        'relative h-full w-full origin-bottom rounded-[0.85rem] border border-transparent p-[5px] pt-[7px]',
        !screenOnly && 'border-[#474d4e] bg-[#101213] shadow-[0_12px_40px_rgba(0,0,0,0.42)]',
      )}
    >
      {!screenOnly && <div className="absolute left-1/2 top-[2px] h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-[#313e49]" aria-hidden="true" />}
      <motion.div
        style={{ opacity: reducedMotion ? 1 : screenOpacity, boxShadow: screenShadow }}
        className="relative h-full w-full overflow-hidden rounded-[0.6rem] bg-[#151719]"
      >
        {children ?? (src && (
          <img src={src} alt={alt} loading="lazy" width={1440} height={900} className="h-full w-full bg-[#f7f7f2] object-contain" />
        ))}
      </motion.div>
    </motion.div>
  </motion.div>
);

export const Trackpad = () => {
  return (
    <div
      className="mx-auto my-1 h-32 w-[40%] rounded-xl"
      style={{
        boxShadow: "0px 0px 1px 1px #00000020 inset",
      }}
    ></div>
  );
};

export const Keypad = () => {
  return (
    <div className="mx-1 h-full [transform:translateZ(0)] rounded-md bg-[#050505] p-1 [will-change:transform]">
      {/* First Row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn
          className="w-10 items-end justify-start pb-[2px] pl-[4px]"
          childrenClassName="items-start"
        >
          esc
        </KBtn>
        <KBtn>
          <IconBrightnessDown className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F1</span>
        </KBtn>
        <KBtn>
          <IconBrightnessUp className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F2</span>
        </KBtn>
        <KBtn>
          <IconTable className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F3</span>
        </KBtn>
        <KBtn>
          <IconSearch className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F4</span>
        </KBtn>
        <KBtn>
          <IconMicrophone className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F5</span>
        </KBtn>
        <KBtn>
          <IconMoon className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F6</span>
        </KBtn>
        <KBtn>
          <IconPlayerTrackPrev className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F7</span>
        </KBtn>
        <KBtn>
          <IconPlayerSkipForward className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F8</span>
        </KBtn>
        <KBtn>
          <IconPlayerTrackNext className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F8</span>
        </KBtn>
        <KBtn>
          <IconVolume3 className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F10</span>
        </KBtn>
        <KBtn>
          <IconVolume2 className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F11</span>
        </KBtn>
        <KBtn>
          <IconVolume className="h-[6px] w-[6px]" />
          <span className="mt-1 inline-block">F12</span>
        </KBtn>
        <KBtn>
          <div className="h-4 w-4 rounded-full bg-gradient-to-b from-neutral-900 from-20% via-black via-50% to-neutral-900 to-95% p-px">
            <div className="h-full w-full rounded-full bg-black" />
          </div>
        </KBtn>
      </div>

      {/* Second row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn>
          <span className="block">~</span>
          <span className="mt-1 block">`</span>
        </KBtn>
        <KBtn>
          <span className="block">!</span>
          <span className="block">1</span>
        </KBtn>
        <KBtn>
          <span className="block">@</span>
          <span className="block">2</span>
        </KBtn>
        <KBtn>
          <span className="block">#</span>
          <span className="block">3</span>
        </KBtn>
        <KBtn>
          <span className="block">$</span>
          <span className="block">4</span>
        </KBtn>
        <KBtn>
          <span className="block">%</span>
          <span className="block">5</span>
        </KBtn>
        <KBtn>
          <span className="block">^</span>
          <span className="block">6</span>
        </KBtn>
        <KBtn>
          <span className="block">&</span>
          <span className="block">7</span>
        </KBtn>
        <KBtn>
          <span className="block">*</span>
          <span className="block">8</span>
        </KBtn>
        <KBtn>
          <span className="block">(</span>
          <span className="block">9</span>
        </KBtn>
        <KBtn>
          <span className="block">)</span>
          <span className="block">0</span>
        </KBtn>
        <KBtn>
          <span className="block">&mdash;</span>
          <span className="block">_</span>
        </KBtn>
        <KBtn>
          <span className="block">+</span>
          <span className="block"> = </span>
        </KBtn>
        <KBtn
          className="w-10 items-end justify-end pr-[4px] pb-[2px]"
          childrenClassName="items-end"
        >
          delete
        </KBtn>
      </div>

      {/* Third row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn
          className="w-10 items-end justify-start pb-[2px] pl-[4px]"
          childrenClassName="items-start"
        >
          tab
        </KBtn>
        <KBtn>
          <span className="block">Q</span>
        </KBtn>
        <KBtn>
          <span className="block">W</span>
        </KBtn>
        <KBtn>
          <span className="block">E</span>
        </KBtn>
        <KBtn>
          <span className="block">R</span>
        </KBtn>
        <KBtn>
          <span className="block">T</span>
        </KBtn>
        <KBtn>
          <span className="block">Y</span>
        </KBtn>
        <KBtn>
          <span className="block">U</span>
        </KBtn>
        <KBtn>
          <span className="block">I</span>
        </KBtn>
        <KBtn>
          <span className="block">O</span>
        </KBtn>
        <KBtn>
          <span className="block">P</span>
        </KBtn>
        <KBtn>
          <span className="block">{`{`}</span>
          <span className="block">{`[`}</span>
        </KBtn>
        <KBtn>
          <span className="block">{`}`}</span>
          <span className="block">{`]`}</span>
        </KBtn>
        <KBtn>
          <span className="block">{`|`}</span>
          <span className="block">{`\\`}</span>
        </KBtn>
      </div>

      {/* Fourth Row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn
          className="w-[2.8rem] items-end justify-start pb-[2px] pl-[4px]"
          childrenClassName="items-start"
        >
          caps lock
        </KBtn>
        <KBtn>
          <span className="block">A</span>
        </KBtn>
        <KBtn>
          <span className="block">S</span>
        </KBtn>
        <KBtn>
          <span className="block">D</span>
        </KBtn>
        <KBtn>
          <span className="block">F</span>
        </KBtn>
        <KBtn>
          <span className="block">G</span>
        </KBtn>
        <KBtn>
          <span className="block">H</span>
        </KBtn>
        <KBtn>
          <span className="block">J</span>
        </KBtn>
        <KBtn>
          <span className="block">K</span>
        </KBtn>
        <KBtn>
          <span className="block">L</span>
        </KBtn>
        <KBtn>
          <span className="block">{`:`}</span>
          <span className="block">{`;`}</span>
        </KBtn>
        <KBtn>
          <span className="block">{`"`}</span>
          <span className="block">{`'`}</span>
        </KBtn>
        <KBtn
          className="w-[2.85rem] items-end justify-end pr-[4px] pb-[2px]"
          childrenClassName="items-end"
        >
          return
        </KBtn>
      </div>

      {/* Fifth Row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn
          className="w-[3.65rem] items-end justify-start pb-[2px] pl-[4px]"
          childrenClassName="items-start"
        >
          shift
        </KBtn>
        <KBtn>
          <span className="block">Z</span>
        </KBtn>
        <KBtn>
          <span className="block">X</span>
        </KBtn>
        <KBtn>
          <span className="block">C</span>
        </KBtn>
        <KBtn>
          <span className="block">V</span>
        </KBtn>
        <KBtn>
          <span className="block">B</span>
        </KBtn>
        <KBtn>
          <span className="block">N</span>
        </KBtn>
        <KBtn>
          <span className="block">M</span>
        </KBtn>
        <KBtn>
          <span className="block">{`<`}</span>
          <span className="block">{`,`}</span>
        </KBtn>
        <KBtn>
          <span className="block">{`>`}</span>
          <span className="block">{`.`}</span>
        </KBtn>
        <KBtn>
          <span className="block">{`?`}</span>
          <span className="block">{`/`}</span>
        </KBtn>
        <KBtn
          className="w-[3.65rem] items-end justify-end pr-[4px] pb-[2px]"
          childrenClassName="items-end"
        >
          shift
        </KBtn>
      </div>

      {/* sixth Row */}
      <div className="mb-[2px] flex w-full shrink-0 gap-[2px]">
        <KBtn className="" childrenClassName="h-full justify-between py-[4px]">
          <div className="flex w-full justify-end pr-1">
            <span className="block">fn</span>
          </div>
          <div className="flex w-full justify-start pl-1">
            <IconWorld className="h-[6px] w-[6px]" />
          </div>
        </KBtn>
        <KBtn className="" childrenClassName="h-full justify-between py-[4px]">
          <div className="flex w-full justify-end pr-1">
            <IconChevronUp className="h-[6px] w-[6px]" />
          </div>
          <div className="flex w-full justify-start pl-1">
            <span className="block">control</span>
          </div>
        </KBtn>
        <KBtn className="" childrenClassName="h-full justify-between py-[4px]">
          <div className="flex w-full justify-end pr-1">
            <OptionKey className="h-[6px] w-[6px]" />
          </div>
          <div className="flex w-full justify-start pl-1">
            <span className="block">option</span>
          </div>
        </KBtn>
        <KBtn
          className="w-8"
          childrenClassName="h-full justify-between py-[4px]"
        >
          <div className="flex w-full justify-end pr-1">
            <IconCommand className="h-[6px] w-[6px]" />
          </div>
          <div className="flex w-full justify-start pl-1">
            <span className="block">command</span>
          </div>
        </KBtn>
        <KBtn className="w-[8.2rem]"></KBtn>
        <KBtn
          className="w-8"
          childrenClassName="h-full justify-between py-[4px]"
        >
          <div className="flex w-full justify-start pl-1">
            <IconCommand className="h-[6px] w-[6px]" />
          </div>
          <div className="flex w-full justify-start pl-1">
            <span className="block">command</span>
          </div>
        </KBtn>
        <KBtn className="" childrenClassName="h-full justify-between py-[4px]">
          <div className="flex w-full justify-start pl-1">
            <OptionKey className="h-[6px] w-[6px]" />
          </div>
          <div className="flex w-full justify-start pl-1">
            <span className="block">option</span>
          </div>
        </KBtn>
        <div className="mt-[2px] flex h-6 w-[4.9rem] flex-col items-center justify-end rounded-[4px] p-[0.5px]">
          <KBtn className="h-3 w-6">
            <IconCaretUpFilled className="h-[6px] w-[6px]" />
          </KBtn>
          <div className="flex">
            <KBtn className="h-3 w-6">
              <IconCaretLeftFilled className="h-[6px] w-[6px]" />
            </KBtn>
            <KBtn className="h-3 w-6">
              <IconCaretDownFilled className="h-[6px] w-[6px]" />
            </KBtn>
            <KBtn className="h-3 w-6">
              <IconCaretRightFilled className="h-[6px] w-[6px]" />
            </KBtn>
          </div>
        </div>
      </div>
    </div>
  );
};

export const KBtn = ({
  className,
  children,
  childrenClassName,
  backlit = true,
}: {
  className?: string;
  children?: ReactNode;
  childrenClassName?: string;
  backlit?: boolean;
}) => {
  return (
    <div
      className={cn(
        "[transform:translateZ(0)] rounded-[4px] p-[0.5px] [will-change:transform]",
        backlit && "bg-white/[0.2] shadow-xl shadow-white",
      )}
    >
      <div
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-[3.5px] bg-[#0A090D]",
          className,
        )}
        style={{
          boxShadow:
            "0px -0.5px 2px 0 #0D0D0F inset, -0.5px 0px 2px 0 #0D0D0F inset",
        }}
      >
        <div
          className={cn(
            "flex w-full flex-col items-center justify-center text-[5px] text-neutral-200",
            childrenClassName,
            backlit && "text-white",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

export const SpeakerGrid = () => {
  return (
    <div
      className="mt-2 flex h-40 gap-[2px] px-[0.5px]"
      style={{
        backgroundImage:
          "radial-gradient(circle, #08080A 0.5px, transparent 0.5px)",
        backgroundSize: "3px 3px",
      }}
    ></div>
  );
};

export const OptionKey = ({ className }: { className: string }) => {
  return (
    <svg
      fill="none"
      version="1.1"
      id="icon"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      className={className}
    >
      <rect
        stroke="currentColor"
        strokeWidth={2}
        x="18"
        y="5"
        width="10"
        height="2"
      />
      <polygon
        stroke="currentColor"
        strokeWidth={2}
        points="10.6,5 4,5 4,7 9.4,7 18.4,27 28,27 28,25 19.6,25 "
      />
      <rect
        id="_Transparent_Rectangle_"
        className="st0"
        width="32"
        height="32"
        stroke="none"
      />
    </svg>
  );
};
