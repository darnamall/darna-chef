import React from 'react';

export const OFFICIAL_LOGO_URL = '/assets/aistudio/file_0000000026989210b281feb4912bf610_b2d44cb7.png';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  rounded?: 'full' | 'xl' | '2xl';
  alt?: string;
}

const sizeMap = {
  xs: 'w-8 h-8',
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
  xl: 'w-32 h-32',
};

const radiusMap = {
  full: 'rounded-full',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  className = '',
  rounded = 'full',
  alt = 'DARNA CHEF',
}) => {
  return (
    <img
      src={OFFICIAL_LOGO_URL}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`${sizeMap[size]} ${radiusMap[rounded]} object-cover object-top bg-[#0A3D2E] shrink-0 select-none ${className}`}
    />
  );
};
