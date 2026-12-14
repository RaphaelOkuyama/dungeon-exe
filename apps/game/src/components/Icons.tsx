const p = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': true } as const;
export const Play = () => (
  <svg {...p}>
    <path d="M4 2.5v11l9-5.5z" />
  </svg>
);
export const Pause = () => (
  <svg {...p}>
    <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" />
  </svg>
);
export const Stop = () => (
  <svg {...p}>
    <rect x="3" y="3" width="10" height="10" rx="1" />
  </svg>
);
export const Step = () => (
  <svg {...p}>
    <path d="M3 2.5v11l7-5.5zM11.5 2.5h2v11h-2z" />
  </svg>
);
export const Coin = () => <span className="icon-coin" aria-hidden />;
export const Jelly = () => <span className="icon-jelly" aria-hidden />;

const paths = {
  info: 'M12 3A9 9 0 1 1 11.99 3M12 7V8M10 11H12V17M10 17H14',
  minimize: 'M4 16H20',
  resize: 'M6 19L19 6M13 19L19 13',
  grip: 'M9 6V7M15 6V7M9 12V13M15 12V13M9 18V19M15 18V19',
  focus: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15M9 12H15M12 9V15',
  hero: 'M5 17V8L12 3L19 8V17L15 20V13H9V20ZM5 10L12 12L19 10',
  lock: 'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',
  check: 'M4 13L10 19L20 5',
  grid: 'M3 3H21V21H3ZM3 12H21M12 3V21',
  play: 'M6 4L19 12L6 20Z',
  folder: 'M3 6V4H10L12 7H21V10M3 6V20H19L22 10H6L3 20',
  settings: 'M3 6H7M11 6H21M3 12H14M18 12H21M3 18H7M11 18H21M7 4H11V8H7ZM14 10H18V14H14ZM7 16H11V20H7Z',
  tree: 'M9 3H15V9H9ZM3 15H9V21H3ZM15 15H21V21H15ZM12 9V12M6 15V12H18V15',
  book: 'M12 6L8 4H2V19H8L12 21L16 19H22V4H16L12 6V21',
  skull: 'M7 16H4L2 13V8L6 3H18L22 8V13L20 16H17V21H7ZM7 10H9V12H7ZM15 10H17V12H15ZM10 19V21M14 19V21',
  portal: 'M3 21H21M5 21V8L9 3H15L19 8V21M9 21V10L12 7L15 10V21',
  save: 'M3 3H17L21 7V21H3ZM8 3V9H16V3M8 21V14H16V21',
  menu: 'M3 5H21M3 12H21M3 19H21',
  flag: 'M5 21V3M5 4H14V6H21V15H14V13H5',
  code: 'M7 6L2 12L7 18M17 6L22 12L17 18M14 3L10 21',
  console: 'M3 5L10 12L3 19M12 19H21',
  clock: 'M9 2H15M12 2V5M12 9V14L15 15M5 7L3 5M12 5A8 8 0 1 1 11.99 5',
  down: 'M5 9L12 16L19 9',
  close: 'M5 5L19 19M5 19L19 5',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
