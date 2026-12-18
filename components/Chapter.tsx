import Link from 'next/link';

export function TriadMark() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" fill="none" opacity=".48" />
      <path stroke="currentColor" fill="none" d="M2 12 L17 3.34 L20.66 17 Z" />
      <g fill="currentColor">
        <circle cx="2" cy="12" r="1.75" />
        <circle cx="17" cy="3.34" r="1.75" />
        <circle cx="20.66" cy="17" r="1.75" />
      </g>
    </svg>
  );
}

export function Chapter({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <p className="kicker">
        <TriadMark />
        {label}
      </p>
      <h1 className="pageTitle">{title}</h1>
      {children && <p className="introText">{children}</p>}
    </div>
  );
}

export function PageEnd({ href, label }: { href: string; label: string }) {
  return (
    <footer className="pageEnd">
      <Link href="#top">Back to top ↑</Link>
      <Link href={href}>
        {label}
        <span aria-hidden="true">↗</span>
      </Link>
    </footer>
  );
}
