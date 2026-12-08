/** Small authored icon set: 24px grid, 2px round stroke, sized to the text (1em). */
type IconProps = { className?: string };

function Svg({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const CrossIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Svg>
);

export const ApproxIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 9.5c2.3-2.6 4.7-2.6 7 0s4.7 2.6 7 0M5 15.5c2.3-2.6 4.7-2.6 7 0s4.7 2.6 7 0" />
  </Svg>
);

export const TriangleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 6l6.5 11h-13z" fill="currentColor" />
  </Svg>
);

export const SpeakerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
);
