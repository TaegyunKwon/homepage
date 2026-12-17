import Link from 'next/link';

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
        <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
          {[0, 30, 60, 90, 120, 150].map((angle) => (
            <path
              key={angle}
              stroke="currentColor"
              strokeWidth="2.5"
              d="M12 0V24"
              transform={`rotate(${angle} 12 12)`}
            />
          ))}
        </svg>
        {label}
      </p>
      <h1 className="pageTitle">
        {title}
        <span>.</span>
      </h1>
      {children && <p className="introText">{children}</p>}
    </div>
  );
}

export function PageEnd({ href, label }: { href: string; label: string }) {
  return (
    <footer className="pageEnd">
      <a href="#top">Back to top ↑</a>
      <Link href={href}>
        {label}
        <span aria-hidden="true">↗</span>
      </Link>
    </footer>
  );
}
