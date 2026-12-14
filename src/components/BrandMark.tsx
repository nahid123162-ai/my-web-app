import React, { useState } from 'react';
import type { BrandingSetting } from '../types';
import { ATTACHED_AUTHORIZED_LOGO_PATH } from '../utils/domainRules';

interface BrandMarkProps {
  branding: BrandingSetting;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  surface?: 'light' | 'dark';
}

const HEIGHT_CLASS_LIGHT: Record<NonNullable<BrandMarkProps['size']>, string> = {
  xs: 'h-6 sm:h-7',
  sm: 'h-7 sm:h-8',
  md: 'h-9 sm:h-10',
  lg: 'h-12 sm:h-14',
  xl: 'h-16 sm:h-20',
};

const HEIGHT_CLASS_DARK: Record<NonNullable<BrandMarkProps['size']>, string> = {
  xs: 'h-6',
  sm: 'h-7',
  md: 'h-8',
  lg: 'h-10',
  xl: 'h-12',
};

export const BrandMark: React.FC<BrandMarkProps> = ({
  branding,
  size = 'md',
  surface = 'light',
}) => {
  const [imgError, setImgError] = useState(false);

  const resolvedUrl =
    branding.logoMode === 'none'
      ? ''
      : branding.authorizedLogoUrl || ATTACHED_AUTHORIZED_LOGO_PATH;

  const showImage = Boolean(resolvedUrl) && !imgError;

  if (showImage) {
    if (surface === 'dark') {
      return (
        <div className="inline-flex items-center justify-center rounded-lg bg-white px-2 py-1 shrink-0">
          <img
            src={resolvedUrl}
            alt="Dutch-Bangla Bank Official Logo"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`${HEIGHT_CLASS_DARK[size]} w-auto max-w-full object-contain block`}
          />
        </div>
      );
    }

    return (
      <div className="inline-flex items-center justify-center bg-transparent shrink-0">
        <img
          src={resolvedUrl}
          alt="Dutch-Bangla Bank Official Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${HEIGHT_CLASS_LIGHT[size]} w-auto max-w-full object-contain block`}
        />
      </div>
    );
  }

  const fallbackSize =
    size === 'xs'
      ? 'h-7 w-7'
      : size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
      ? 'h-12 w-12'
      : size === 'xl'
      ? 'h-16 w-16'
      : 'h-9 w-9';

  return (
    <div
      className={`${fallbackSize} rounded-lg bg-[#003B70] text-white flex items-center justify-center font-display font-bold tracking-tight shrink-0 relative overflow-hidden`}
      aria-hidden="true"
    >
      <span className="text-sm">AP</span>
      <span className="absolute bottom-0 inset-x-0 h-1 bg-[#E31E24]" />
    </div>
  );
};
