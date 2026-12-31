/** An assembly seen from above: seats round a table, one lamp at the centre. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse
        cx="16"
        cy="17.5"
        rx="8.2"
        ry="5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="16" cy="17.5" r="1.9" fill="currentColor" />
      <g fill="currentColor">
        <path d="M12.7 9.3a3.3 3.3 0 0 1 6.6 0Z" />
        <path d="M3.1 14.6a2.9 2.9 0 0 1 5.3-2.3Z" />
        <path d="M28.9 14.6a2.9 2.9 0 0 0-5.3-2.3Z" />
        <path d="M3.9 22.2a2.9 2.9 0 0 0 5 2.9Z" />
        <path d="M28.1 22.2a2.9 2.9 0 0 1-5 2.9Z" />
      </g>
    </svg>
  );
}
