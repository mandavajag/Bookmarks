interface LogoProps {
  size?: 'sm' | 'md';
  className?: string;
}

export function Logo({ size = 'md', className = '' }: LogoProps) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const type = size === 'sm' ? 'text-lg' : 'text-xl';
  const icon = size === 'sm' ? 16 : 18;
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className={`inline-flex ${box} items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm`}>
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.54.54l1.42-1.42a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M14 11a5 5 0 0 0-7.54-.54L5.04 11.9a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
      <span className={`${type} font-semibold tracking-tight text-slate-900`}>Marks</span>
    </div>
  );
}
