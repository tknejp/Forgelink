const PATHS = {
  day: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 9h8M8 13h5',
  calendar: 'M6 5h12a2.500 2.500 0 0 1 2.500 2.500V18a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18V7.500A2.500 2.500 0 0 1 6 5zM3.500 10h17M8 3v4M16 3v4',
  week: 'M5 20v-8M12 20V5M19 20v-5',
  right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  sheet: 'M6.500 3.500h11A2.500 2.500 0 0 1 20 6v12a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 18V6a2.500 2.500 0 0 1 2.500-2.500zM4 9h16M4 14.500h16M10 9v11.500',
  search: 'M11 4.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M16 16l4.500 4.500',
  people: 'M9 4.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500',
  done: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M8 12.300l2.800 2.800L16 9.500',
  erase: 'M8 5l-6 7 6 7h13V5zM12 9.500l5 5M17 9.500l-5 5',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4',
  drop: 'M12 3c4 5 7 8 7 12a7 7 0 0 1-14 0c0-4 3-7 7-12z',
  note: 'M4 5h16v11H11l-5 4v-4H4z',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20, weight = 2 }: { name: IconName; size?: number; weight?: number }) => (
  <svg aria-hidden="true" className="icon" width={size} height={size} viewBox="0 0 24 24" fill={name === 'drop' ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);
