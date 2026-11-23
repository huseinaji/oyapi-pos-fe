type SectionCardProps = {
  title: string;
  description?: string;
  action?: React.ReactNode;
  actionStackOnMobile?: boolean;
  flush?: boolean;
  children: React.ReactNode;
};

export function SectionCard({
  title,
  description,
  action,
  actionStackOnMobile = false,
  flush = false,
  children,
}: SectionCardProps) {
  const headerLayout =
    action && actionStackOnMobile
      ? 'flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between'
      : 'flex items-start justify-between gap-4';

  return (
    <div
      data-slot="section-card"
      className={`border border-[var(--border)] bg-[var(--card)] shadow-sm ${
        flush ? 'overflow-hidden rounded-[12px] p-0' : 'rounded-[24px] p-5'
      }`}
    >
      <div
        className={`${headerLayout} ${
          flush ? 'px-5 pt-5 pb-3' : 'mb-4'
        }`}
      >
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && (
            <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
