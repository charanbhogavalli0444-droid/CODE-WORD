export function HeroCornerBrackets() {
  return (
    <>
      <svg
        className="absolute -top-1 -left-1 w-8 h-8 text-tangerine pointer-events-none"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2 22V4L20 2"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="5" r="2.5" fill="currentColor" />
      </svg>
      <svg
        className="absolute -top-2 -right-1 w-8 h-8 text-tangerine pointer-events-none"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 3H28V21"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="6" cy="24" r="3" fill="currentColor" />
      </svg>
      <svg
        className="absolute -bottom-2 -left-1 w-9 h-9 text-tangerine pointer-events-none"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 12V31L22 33"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="29" cy="30" r="3.5" fill="currentColor" />
      </svg>
      <svg
        className="absolute -bottom-1 -right-1 w-8 h-8 text-tangerine pointer-events-none"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M29 10V28L12 29"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
}

export function CardCornerBrackets() {
  return (
    <>
      <svg
        className="absolute -top-2 -left-2 w-7 h-7 text-tangerine pointer-events-none"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <path d="M2 20V2H20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <svg
        className="absolute -bottom-2 -right-2 w-7 h-7 text-tangerine pointer-events-none"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <path d="M26 8V26H8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="4" cy="24" r="2.5" fill="currentColor" />
      </svg>
    </>
  );
}

export function SplitCornerBrackets() {
  return (
    <>
      <svg
        className="absolute -top-1 -left-1 w-8 h-8 text-tangerine pointer-events-none"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <path d="M2 22V4L20 2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="26" cy="5" r="2.5" fill="currentColor" />
      </svg>
      <svg
        className="absolute -bottom-2 -right-1 w-8 h-8 text-tangerine pointer-events-none"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <path d="M29 10V28L12 29" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="6" cy="26" r="3" fill="currentColor" />
      </svg>
    </>
  );
}
