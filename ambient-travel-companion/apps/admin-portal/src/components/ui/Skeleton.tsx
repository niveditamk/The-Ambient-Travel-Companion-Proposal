import clsx from 'clsx';

export function Skeleton({ className }: Readonly<{ className?: string }>) {
  return <div className={clsx('animate-pulse rounded-md bg-[#EAF4FF]', className)} />;
}

export function SkeletonCard({ rows = 3 }: Readonly<{ rows?: number }>) {
  return (
    <div className="rounded-xl border border-[#D8E5F2] bg-white p-5 space-y-3">
      <Skeleton className="h-4 w-40" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  );
}
