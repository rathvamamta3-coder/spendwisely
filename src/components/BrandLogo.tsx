import React, { useState } from 'react';
import { Wallet } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  tone?: 'auto' | 'light' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, { box: string; text: string; icon: string }> = {
  sm: { box: 'w-8 h-8 rounded-lg', text: 'text-lg', icon: 'w-4 h-4' },
  md: { box: 'w-10 h-10 rounded-xl', text: 'text-xl', icon: 'w-5 h-5' },
  lg: { box: 'w-14 h-14 rounded-2xl', text: 'text-2xl', icon: 'w-7 h-7' },
  xl: { box: 'w-24 h-24 rounded-2xl', text: 'text-3xl', icon: 'w-10 h-10' },
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  showText = true,
  tone = 'auto',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const cfg = SIZE_CLASSES[size];

  const textColor =
    tone === 'light'
      ? 'text-white'
      : tone === 'dark'
        ? 'text-[#293345]'
        : 'text-[#293345] dark:text-slate-100';

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap ${className}`}>
      <span
        className={`relative overflow-hidden bg-[#293345] border border-indigo-400/20 shadow-xs shrink-0 flex items-center justify-center ${cfg.box}`}
      >
        {!imgError ? (
          <img
            src="/assets/aistudio/little-bit-gen-z_a1afee2b.png"
            alt="SpendWise logo"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="spendwise-emblem-img"
          />
        ) : (
          <Wallet className={`text-indigo-300 ${cfg.icon}`} />
        )}
      </span>
      {showText && (
        <span className={`font-bold tracking-tight font-display ${cfg.text} ${textColor}`}>
          SpendWise
        </span>
      )}
    </span>
  );
};
