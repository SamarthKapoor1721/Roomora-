import type { ButtonHTMLAttributes, ElementType, ReactElement } from 'react';

type StarBorderProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  as?: ElementType;
  color?: string;
  trailColor?: string;
  duration?: number;
  direction?: 'clockwise' | 'counterclockwise';
  stars?: number;
  trailLength?: number;
  thickness?: number;
  radius?: number;
  glow?: number;
  sparkle?: boolean;
  hover?: 'lap' | 'brighten' | 'reveal' | 'none';
  clickPulse?: boolean;
  theme?: 'dark' | 'light';
  backgroundColor?: string;
  textColor?: string;
  borderColor?: string;
};

export default function StarBorder(props: StarBorderProps): ReactElement;
