import React, { useId } from 'react';
import type { AppId } from '../../types/workspace';

export type SoulLogoId = AppId | 'soul';

interface SoulAppLogoProps {
  id: SoulLogoId;
  size?: number;
  className?: string;
}

export function SoulAppLogo({ id, size = 28, className = '' }: SoulAppLogoProps) {
  const uid = useId().replace(/:/g, '');

  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    className: `shrink-0 ${className}`,
    'aria-hidden': true as const,
  };

  switch (id) {
    case 'soul':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-s1`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#0078D4" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
            <linearGradient id={`${uid}-s2`} x1="12" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.88" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="40" height="40" rx="11" fill={`url(#${uid}-s1)`} />
          <path d="M16 18C16 14.686 18.686 12 22 12H32L27 20H21C19.343 20 18 21.343 18 23C18 24.657 19.343 26 21 26H27C31.418 26 35 29.582 35 34C35 35.105 34.105 36 33 36H16L21 28H26.5C27.881 28 29 26.881 29 25.5C29 24.119 27.881 23 26.5 23H21C18.239 23 16 20.761 16 18Z" fill={`url(#${uid}-s2)`} />
          <circle cx="33.5" cy="14.5" r="3" fill="#7DD3FC" />
        </svg>
      );

    case 'ai':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-ai1`} x1="6" y1="38" x2="26" y2="8" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
            <linearGradient id={`${uid}-ai2`} x1="42" y1="10" x2="22" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A855F7" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M11 33C8 27 9.5 16 17.5 11.5C23.5 8 30 9.5 32.5 15C34 18.5 30 23.5 25 23.5C19.5 23.5 17 28 19.5 33.5C21 37 14 39 11 33Z"
            fill={`url(#${uid}-ai1)`}
          />
          <path
            d="M37 15C40 21 38.5 32 30.5 36.5C24.5 40 18 38.5 15.5 33C14 29.5 18 24.5 23 24.5C28.5 24.5 31 20 28.5 14.5C27 11 34 9 37 15Z"
            fill={`url(#${uid}-ai2)`}
            opacity="0.92"
          />
          <circle cx="24" cy="24" r="4.5" fill="#FFFFFF" fillOpacity="0.9" />
        </svg>
      );

    case 'writer':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-w1`} x1="16" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#41A5EE" />
              <stop offset="100%" stopColor="#185ABD" />
            </linearGradient>
            <linearGradient id={`${uid}-w2`} x1="4" y1="14" x2="26" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E6FD9" />
              <stop offset="100%" stopColor="#0D3B82" />
            </linearGradient>
          </defs>
          <rect x="14" y="6" width="28" height="36" rx="4" fill="#103F91" />
          <rect x="14" y="6" width="28" height="9" rx="3" fill="#41A5EE" />
          <rect x="14" y="15" width="28" height="9" fill="#2B7CD3" />
          <rect x="14" y="24" width="28" height="9" fill="#185ABD" />
          <rect x="24" y="10" width="14" height="2" rx="1" fill="white" fillOpacity="0.55" />
          <rect x="24" y="19" width="14" height="2" rx="1" fill="white" fillOpacity="0.45" />
          <rect x="24" y="28" width="12" height="2" rx="1" fill="white" fillOpacity="0.4" />
          <rect x="4" y="13" width="22" height="22" rx="4.5" fill={`url(#${uid}-w2)`} />
          <path d="M9.5 18.5H11.8L13.4 26.8L15.4 19.2H17.3L19.3 26.8L20.9 18.5H23.1L20.4 30H18.4L16.35 22.3L14.3 30H12.2L9.5 18.5Z" fill="white" />
        </svg>
      );

    case 'sheets':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-sh1`} x1="4" y1="13" x2="26" y2="35" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#21A366" />
              <stop offset="100%" stopColor="#0E5A32" />
            </linearGradient>
          </defs>
          <rect x="14" y="6" width="28" height="36" rx="4" fill="#185C37" />
          <rect x="14" y="6" width="14" height="12" rx="2" fill="#21A366" />
          <rect x="28" y="6" width="14" height="12" rx="2" fill="#33C481" />
          <rect x="14" y="18" width="14" height="12" fill="#107C41" />
          <rect x="28" y="18" width="14" height="12" fill="#21A366" />
          <rect x="28" y="30" width="14" height="12" rx="2" fill="#107C41" />
          <rect x="4" y="13" width="22" height="22" rx="4.5" fill={`url(#${uid}-sh1)`} />
          <path d="M10.5 19H13.1L15.2 22.6L17.3 19H19.8L16.5 24.4L20 30H17.4L15.1 26.1L12.8 30H10.3L13.8 24.3L10.5 19Z" fill="white" />
        </svg>
      );

    case 'slides':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-sl1`} x1="4" y1="13" x2="26" y2="35" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EB6A46" />
              <stop offset="100%" stopColor="#B83316" />
            </linearGradient>
          </defs>
          <circle cx="28" cy="24" r="16" fill="#D24726" />
          <path d="M28 8C36.837 8 44 15.163 44 24H28V8Z" fill="#FF8F6B" />
          <path d="M12 24C12 15.163 19.163 8 28 8V24H12Z" fill="#F36E4A" />
          <rect x="4" y="13" width="22" height="22" rx="4.5" fill={`url(#${uid}-sl1)`} />
          <path d="M11 18.5H15.5C18.1 18.5 19.7 19.9 19.7 22.2C19.7 24.5 18.1 25.9 15.5 25.9H13.3V30H11V18.5ZM13.3 24H15.2C16.6 24 17.4 23.3 17.4 22.2C17.4 21.1 16.6 20.4 15.2 20.4H13.3V24Z" fill="white" />
        </svg>
      );

    case 'mail':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-m1`} x1="12" y1="18" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#28A8EA" />
              <stop offset="100%" stopColor="#0078D4" />
            </linearGradient>
          </defs>
          <rect x="14" y="6" width="24" height="22" rx="3" fill="#1490DF" />
          <rect x="17" y="10" width="18" height="2.2" rx="1" fill="white" fillOpacity="0.8" />
          <rect x="17" y="14.5" width="13" height="2.2" rx="1" fill="white" fillOpacity="0.6" />
          <rect x="10" y="19" width="32" height="22" rx="4" fill={`url(#${uid}-m1)`} />
          <path d="M10 21L26 32L42 21V24L26 35L10 24V21Z" fill="#50E6FF" fillOpacity="0.55" />
          <rect x="4" y="14" width="18" height="18" rx="4" fill="#0358A7" />
          <circle cx="13" cy="23" r="4.5" stroke="white" strokeWidth="2.2" />
        </svg>
      );

    case 'drive':
      return (
        <svg {...svgProps}>
          <defs>
            <linearGradient id={`${uid}-dr1`} x1="6" y1="12" x2="42" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="60%" stopColor="#0078D4" />
              <stop offset="100%" stopColor="#004578" />
            </linearGradient>
          </defs>
          <path d="M17 15C21.5 11 28.5 11.5 32.2 16.5C33.4 16.1 34.7 16 36 16.2C40.5 16.8 44 20.6 44 25.3C44 30.4 39.9 34.5 34.8 34.5H13.5C8.8 34.5 5 30.7 5 26C5 21.8 8 18.2 12.1 17.6C13.4 16.2 15 15.3 17 15Z" fill="#0364B8" />
          <path d="M16 19C19.8 15.8 25.6 16.3 28.8 20.5C32.8 20 36.5 23.1 36.5 27.3C36.5 31.3 33.3 34.5 29.3 34.5H12.5C8.9 34.5 6 31.6 6 28C6 24.8 8.3 22.1 11.4 21.6C12.7 20.4 14.3 19.5 16 19Z" fill={`url(#${uid}-dr1)`} />
          <path d="M23 23.5C25.8 23.5 28.1 25.3 28.8 27.8C31.5 28 33.5 30.2 33.5 32.8C33.5 33.4 33.4 34 33.1 34.5H14.5C12.3 34.5 10.5 32.7 10.5 30.5C10.5 28.5 12 26.8 14 26.5C15.5 24.7 19.1 23.5 23 23.5Z" fill="#50E6FF" fillOpacity="0.7" />
        </svg>
      );

    case 'connect':
      return (
        <svg {...svgProps}>
          <rect x="23" y="13" width="18" height="22" rx="4" fill="#5059C9" />
          <circle cx="35" cy="14" r="4.5" fill="#7B83EB" />
          <rect x="14" y="11" width="21" height="26" rx="5" fill="#7B83EB" />
          <circle cx="24.5" cy="14" r="4" fill="white" fillOpacity="0.85" />
          <rect x="4" y="14" width="20" height="20" rx="4.5" fill="#3B42A3" />
          <path d="M9.5 19.5H18.5V21.7H15.2V29.5H12.8V21.7H9.5V19.5Z" fill="white" />
        </svg>
      );

    case 'notes':
      return (
        <svg {...svgProps}>
          <rect x="14" y="7" width="28" height="34" rx="4" fill="#7719AA" />
          <rect x="36" y="9" width="6" height="7" rx="1" fill="#CA64EA" />
          <rect x="36" y="17" width="6" height="7" rx="1" fill="#AE4BD5" />
          <rect x="36" y="25" width="6" height="7" rx="1" fill="#9332BF" />
          <rect x="36" y="33" width="6" height="6" rx="1" fill="#5E108A" />
          <rect x="14" y="7" width="22" height="34" rx="3" fill="#9A42C8" />
          <rect x="4" y="13" width="22" height="22" rx="4.5" fill="#681494" />
          <path d="M10.5 30V18.5H12.8L17.4 25.8V18.5H19.6V30H17.4L12.7 22.6V30H10.5Z" fill="white" />
        </svg>
      );

    case 'calendar':
      return (
        <svg {...svgProps}>
          <rect x="7" y="8" width="34" height="33" rx="5" fill="#0078D4" />
          <rect x="7" y="16" width="34" height="25" rx="4" fill="#E0F2FE" />
          <rect x="14" y="5" width="4" height="7" rx="2" fill="#004578" />
          <rect x="30" y="5" width="4" height="7" rx="2" fill="#004578" />
          <rect x="12" y="21" width="6" height="5" rx="1.2" fill="#38BDF8" />
          <rect x="21" y="21" width="6" height="5" rx="1.2" fill="#0078D4" />
          <rect x="30" y="21" width="6" height="5" rx="1.2" fill="#38BDF8" />
          <rect x="12" y="29" width="6" height="5" rx="1.2" fill="#0284C7" />
          <rect x="21" y="29" width="6" height="5" rx="1.2" fill="#38BDF8" />
          <rect x="30" y="29" width="6" height="5" rx="1.2" fill="#005A9E" />
        </svg>
      );

    case 'database':
      return (
        <svg {...svgProps}>
          <ellipse cx="28" cy="34" rx="14" ry="5" fill="#881D2B" />
          <rect x="14" y="12" width="28" height="22" fill="#A4373A" />
          <ellipse cx="28" cy="23" rx="14" ry="4.5" fill="#C94A54" />
          <ellipse cx="28" cy="12" rx="14" ry="5" fill="#EA7581" />
          <rect x="4" y="14" width="21" height="21" rx="4.5" fill="#881D2B" />
          <path d="M10.5 19H14.5C17.4 19 19.3 20.9 19.3 24.4C19.3 27.9 17.4 29.8 14.5 29.8H10.5V19ZM12.8 27.9H14.4C16.1 27.9 17 26.7 17 24.4C17 22.1 16.1 20.9 14.4 20.9H12.8V27.9Z" fill="white" />
        </svg>
      );

    case 'forms':
      return (
        <svg {...svgProps}>
          <rect x="14" y="7" width="28" height="34" rx="4" fill="#025F63" />
          <rect x="14" y="7" width="28" height="11" rx="3" fill="#2CC5C0" />
          <rect x="23" y="23" width="14" height="3" rx="1.5" fill="#99F6E4" />
          <rect x="23" y="30" width="11" height="3" rx="1.5" fill="#5EEAD4" />
          <rect x="4" y="13" width="22" height="22" rx="4.5" fill="#038387" />
          <path d="M11 19H19V21.1H13.4V23.7H18.1V25.7H13.4V30H11V19Z" fill="white" />
        </svg>
      );

    case 'tasks':
      return (
        <svg {...svgProps}>
          <rect x="16" y="19" width="24" height="10" rx="3" transform="rotate(-45 16 19)" fill="#0078D4" />
          <rect x="7" y="23" width="16" height="10" rx="3" transform="rotate(45 7 23)" fill="#50E6FF" />
          <circle cx="34" cy="34" r="6" fill="#10B981" />
          <path d="M31.2 34L33.2 36L37 32" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'pdf':
      return (
        <svg {...svgProps}>
          <path d="M10 7C10 5.343 11.343 4 13 4H29L39 14V41C39 42.657 37.657 44 36 44H13C11.343 44 10 42.657 10 41V7Z" fill="#D83B01" />
          <path d="M29 4L39 14H31C29.895 14 29 13.105 29 12V4Z" fill="#FF8F6B" />
          <rect x="15" y="21" width="19" height="13" rx="3" fill="white" fillOpacity="0.95" />
          <text x="24.5" y="30" textAnchor="middle" fill="#B82A00" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">PDF</text>
        </svg>
      );

    case 'contacts':
      return (
        <svg {...svgProps}>
          <rect x="8" y="8" width="32" height="32" rx="6" fill="#0284C7" />
          <rect x="33" y="12" width="7" height="6" rx="1" fill="#7DD3FC" />
          <rect x="33" y="21" width="7" height="6" rx="1" fill="#38BDF8" />
          <rect x="33" y="30" width="7" height="6" rx="1" fill="#0369A1" />
          <circle cx="20.5" cy="19" r="5" fill="white" />
          <path d="M12.5 33C12.5 28.8 16.1 26 20.5 26C24.9 26 28.5 28.8 28.5 33" fill="white" />
        </svg>
      );

    case 'whiteboard':
      return (
        <svg {...svgProps}>
          <rect x="6" y="9" width="36" height="30" rx="5" fill="#1E293B" />
          <rect x="9" y="12" width="30" height="24" rx="3" fill="#F8FAFC" />
          <path d="M14 28C18 19 23 19 26 26C28 31 32 22 35 19" stroke="#0078D4" strokeWidth="3" strokeLinecap="round" fill="none" />
          <rect x="13" y="15" width="8" height="6" rx="1.5" fill="#F59E0B" />
        </svg>
      );

    case 'home':
      return (
        <svg {...svgProps}>
          <rect x="6" y="6" width="16" height="16" rx="4" fill="#38BDF8" />
          <rect x="26" y="6" width="16" height="16" rx="4" fill="#0078D4" />
          <rect x="6" y="26" width="16" height="16" rx="4" fill="#185ABD" />
          <rect x="26" y="26" width="16" height="16" rx="4" fill="#6366F1" />
        </svg>
      );

    case 'admin':
    case 'settings':
    default:
      return (
        <svg {...svgProps}>
          <path d="M24 5L39 11V23C39 32.5 32.5 40 24 43C15.5 40 9 32.5 9 23V11L24 5Z" fill="#1E293B" />
          <path d="M24 8.5L35.5 13V22.5C35.5 30 30.5 36.2 24 38.8V8.5Z" fill="#0078D4" />
          <path d="M18.5 24L22.2 27.7L30 19.5" stroke="white" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
