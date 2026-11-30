import clsx from 'clsx';

const BTN = {
  primary: 'bg-ink text-white hover:bg-[#2a2a2a] border border-ink',
  secondary: 'bg-white text-ink border border-line-strong hover:bg-subtle',
  ghost: 'text-body hover:bg-subtle hover:text-ink',
  danger: 'bg-white text-[#d93036] border border-line-strong hover:border-[#f4c7c8] hover:bg-[#fff5f5]',
  success: 'bg-[#0a7d4b] text-white border border-[#0a7d4b] hover:bg-[#086b40]',
} as const;
export type BtnVariant = keyof typeof BTN;

export const btnClass = (variant: BtnVariant = 'primary', size: 'sm' | 'md' = 'md') =>
  clsx('inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:opacity-50 whitespace-nowrap select-none',
    size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-9 px-3.5 text-[14px]', BTN[variant]);
