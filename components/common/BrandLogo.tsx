'use client';

import React from 'react';
import { motion } from 'framer-motion';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
  onClick?: () => void;
}

export function BrandLogo({
  size = 'md',
  showSubtitle = true,
  className = '',
  onClick,
}: BrandLogoProps) {
  const iconSizes = {
    sm: 'w-8 h-8 rounded-xl p-1',
    md: 'w-11 h-11 rounded-2xl p-1.5',
    lg: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-2',
  };

  const textSizes = {
    sm: 'text-base font-bold',
    md: 'text-xl font-bold',
    lg: 'text-3xl sm:text-4xl font-extrabold',
  };

  return (
    <div
      onClick={onClick}
      className={`flex items-center space-x-3 select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <motion.div
        whileHover={{ scale: 1.08, rotate: 6 }}
        whileTap={{ scale: 0.95 }}
        className={`${iconSizes[size]} bg-white border border-blue-100 flex items-center justify-center shadow-xs flex-shrink-0 overflow-hidden`}
      >
        <img
          src="/images/healthsync-logo.png"
          alt="HealthSync Logo"
          className="w-full h-full object-contain"
        />
      </motion.div>
      <div className="flex flex-col">
        <span className={`${textSizes[size]} tracking-tight text-[#16191E]`}>
          Health<span className="text-[#2563EB]">Sync</span>
        </span>
        {showSubtitle && (
          <span className="text-[9px] font-bold tracking-wider text-[#8A909D] uppercase -mt-0.5">
            CLMS Pavilion
          </span>
        )}
      </div>
    </div>
  );
}

export default BrandLogo;
