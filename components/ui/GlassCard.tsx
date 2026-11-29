'use client';

import type { ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

export interface GlassCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  delay?: number;
  glow?: boolean;
  hoverEffect?: boolean;
}

/**
 * Restrained atmospheric surface container.
 * Uses subtle 1px borders and clean elevation without decorative neon blurs.
 */
export function GlassCard({
  children,
  className = '',
  contentClassName = '',
  delay = 0,
  glow: _glow = false,
  hoverEffect = false,
  ...props
}: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`relative overflow-hidden rounded-2xl border border-border bg-card backdrop-blur-md shadow-elev-2 transition-colors duration-200 ${
        hoverEffect ? 'hover:border-white/15' : ''
      } ${className}`}
      {...props}
    >
      <div
        className={`relative z-10 ${
          contentClassName || (className.includes('flex') ? 'flex flex-col h-full min-h-0' : '')
        }`}
      >
        {children}
      </div>
    </motion.div>
  );
}

export default GlassCard;
