export function BrandLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="var(--primary)"
        stroke="var(--border)"
        strokeWidth="3.5"
      />
      <path
        d="M16 25c0-2 1.8-3.5 4-3.5h8c2.2 0 4 1.8 4 4v20c0-1.6-1.8-3-4-3h-8c-2.2 0-4 1.2-4 2.5V25z"
        fill="#fff8ec"
        stroke="var(--border)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M48 25c0-2-1.8-3.5-4-3.5h-8c-2.2 0-4 1.8-4 4v20c0-1.6 1.8-3 4-3h8c2.2 0 4 1.2 4 2.5V25z"
        fill="var(--accent-soft)"
        stroke="var(--border)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 9l2.4 6 6 2.3-6 2.2L32 25.5l-2.4-6-6-2.2 6-2.3L32 9z"
        fill="#fbbf24"
        stroke="var(--border)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
