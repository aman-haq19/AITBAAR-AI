import React from 'react';

interface BrandLogoProps {
  variant?: 'icon' | 'full' | 'loader';
  size?: number;
  tone?: 'light' | 'dark';
  className?: string;
}

/**
 * Custom vector logo for AITBAAR AI:
 * Geometric shield + abstract letter A + connected evidence nodes + checkmark.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'icon',
  size = 34,
  tone = 'dark',
  className = '',
}) => {
  const isLoader = variant === 'loader';
  const strokePrimary = tone === 'dark' ? '#2DD4BF' : '#0F766E';
  const strokeAccent = tone === 'dark' ? '#F0F7F5' : '#0B3B3A';
  const shieldFill = tone === 'dark' ? 'rgba(20, 184, 166, 0.16)' : 'rgba(15, 118, 110, 0.10)';
  const nodeColor = tone === 'dark' ? '#5EEAD4' : '#0F766E';

  const shieldSvg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={isLoader ? 'aitbaar-logo-loader' : ''}
      aria-hidden="true"
    >
      <path
        className={isLoader ? 'aitbaar-shield-draw' : ''}
        d="M24 5.5L39 11.6V22.8C39 32.1 32.5 39.4 24 42.8C15.5 39.4 9 32.1 9 22.8V11.6L24 5.5Z"
        stroke={strokePrimary}
        strokeWidth="2.8"
        strokeLinejoin="round"
        fill={shieldFill}
      />
      <path
        className={isLoader ? 'aitbaar-a-draw' : ''}
        d="M17.4 31.4L24 15.2L30.6 31.4"
        stroke={strokeAccent}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className={isLoader ? 'aitbaar-check-draw' : ''}
        d="M19.2 26.2L22.6 29.4L29.6 21.8"
        stroke={strokePrimary}
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className={isLoader ? 'aitbaar-node-pop' : ''} cx="24" cy="14.5" r="2.3" fill={nodeColor} />
      <circle className={isLoader ? 'aitbaar-node-pop-2' : ''} cx="17.2" cy="31.5" r="2.1" fill={strokeAccent} />
      <circle className={isLoader ? 'aitbaar-node-pop-3' : ''} cx="30.8" cy="31.5" r="2.1" fill={strokeAccent} />
    </svg>
  );

  if (variant === 'full') {
    return (
      <span className={`inline-flex items-center gap-2.5 ${className}`}>
        {shieldSvg}
        <span className="flex flex-col leading-none">
          <span
            className="text-sm font-extrabold tracking-[0.14em]"
            style={{ color: tone === 'dark' ? '#FFFFFF' : '#0B3B3A' }}
          >
            AITBAAR AI
          </span>
        </span>
      </span>
    );
  }

  return <span className={`inline-flex shrink-0 ${className}`}>{shieldSvg}</span>;
};
