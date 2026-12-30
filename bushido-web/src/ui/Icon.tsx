const PATHS = {
  day: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M5.6 18.4l2-2M16.4 7.6l2-2M12 8.6a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8',
  calendar: 'M5.5 5h13a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.5 10h17M8 3v4M16 3v4',
  week: 'M4 20V11M10 20V5M16 20v-7M21 20H3',
  right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5', edit: 'M4 20l1-4L16 5l3 3L8 19z', plus: 'M12 5v14M5 12h14',
  sheet: 'M6 3.5h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM4 9h16M4 14.5h16M10 9v11.5',
  sun: 'M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M5.300 18.700L7 17M17 7l1.700-1.700M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4',
  drop: 'M12 3c4 5 8 8.500 8 12.500a8 7 0 0 1-16 0C4 11.500 8 8 12 3z',
} as const;

export const Icon = ({ name, size = 22, weight = 2 }: { name: keyof typeof PATHS; size?: number; weight?: number }) => (
  <svg aria-hidden="true" className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);

/** The three arrows from the brand's posts. */
export const Chevrons = ({ size = 30, dim = false }: { size?: number; dim?: boolean }) => (
  <svg aria-hidden="true" className="icon" width={size * 2.4} height={size} viewBox="0 0 240 100">
    {['#f7f4f4', '#ddb765', dim ? '#7e1630' : '#c22f52'].map((c, i) => <path key={c} d={`M${i * 74} 0h38l50 50-50 50h-38l50-50z`} fill={c} />)}
  </svg>
);
