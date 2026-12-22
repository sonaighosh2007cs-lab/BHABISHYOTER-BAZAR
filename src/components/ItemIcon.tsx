import React from 'react';
import { BasicPowerId, EventId, ItemId, SpecialPowerId } from '../types/game';

export const CoinIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="13.5" fill="#F5B82E" stroke="#2B1F1A" strokeWidth="2.5" />
    <circle cx="16" cy="16" r="9.5" fill="#FFD966" stroke="#B87A0B" strokeWidth="1.6" />
    <path
      d="M12.5 11.5h7.2M13.2 15h5.8M15.8 11.5c1.8 0 2.8 1 2.8 2.3 0 1.4-1.2 2.4-3.1 2.4h-1.2l3.4 4.8"
      fill="none"
      stroke="#8A5700"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M9.5 10.2a8 8 0 0 1 6-3.4" fill="none" stroke="#FFF7D1" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
  </svg>
);

export const ItemIcon: React.FC<{ itemId: ItemId; className?: string }> = ({
  itemId,
  className = 'w-8 h-8',
}) => {
  switch (itemId) {
    case 'mishti':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="34" rx="18" ry="6.5" fill="#D97A5A" stroke="#2B1F1A" strokeWidth="2.5" />
          <ellipse cx="24" cy="32.5" rx="14" ry="4" fill="#F7C6AD" stroke="#A64B31" strokeWidth="1.2" />
          <circle cx="16.5" cy="27.5" r="7" fill="#FFF8EE" stroke="#2B1F1A" strokeWidth="2.3" />
          <circle cx="31.5" cy="27.5" r="7" fill="#FCD685" stroke="#2B1F1A" strokeWidth="2.3" />
          <circle cx="24" cy="19.5" r="7.5" fill="#FFFDF8" stroke="#2B1F1A" strokeWidth="2.3" />
          <circle cx="24" cy="15.5" r="1.8" fill="#E14D2A" />
          <circle cx="16.5" cy="24" r="1.4" fill="#4D9B51" />
          <circle cx="31.5" cy="24" r="1.4" fill="#E14D2A" />
          <path d="M20.5 17.5a3.5 3.5 0 0 1 2.2-1.8" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'phul':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 30v12" stroke="#3D7A43" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M24 36c-5-2-9-1-10 3 4 2 8 1 10-3Z" fill="#5CA45E" stroke="#2B1F1A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 34c5-2 9-1 10 3-4 2-8 1-10-3Z" fill="#4D8B55" stroke="#2B1F1A" strokeWidth="2" strokeLinejoin="round" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <circle
              key={deg}
              cx={24 + Math.cos((deg * Math.PI) / 180) * 10}
              cy={20 + Math.sin((deg * Math.PI) / 180) * 10}
              r="5.6"
              fill={deg % 90 === 0 ? '#F59E0B' : '#FB923C'}
              stroke="#2B1F1A"
              strokeWidth="2"
            />
          ))}
          <circle cx="24" cy="20" r="8.2" fill="#FBBF24" stroke="#C26A06" strokeWidth="1.5" />
          <circle cx="24" cy="20" r="4" fill="#D9482B" stroke="#2B1F1A" strokeWidth="1.8" />
        </svg>
      );
    case 'khelna':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 6 40 21 24 37 8 21Z"
            fill="#3B82F6"
            stroke="#2B1F1A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M24 6 40 21 24 21Z" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M24 21 8 21 24 37Z" fill="#EF4444" stroke="#2B1F1A" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M10 21c7-5 21-5 28 0" fill="none" stroke="#2B1F1A" strokeWidth="2" />
          <path d="M24 37l-4.5 6.5h9Z" fill="#FACC15" stroke="#2B1F1A" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="24" cy="21" r="2.6" fill="#FFF7EA" stroke="#2B1F1A" strokeWidth="1.8" />
        </svg>
      );
    case 'mudi':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M17 14l-2.5-6h19L31 14"
            fill="#C79E6B"
            stroke="#2B1F1A"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M15 15c-5 5-7 13-6 21 1 5 6 7 15 7s14-2 15-7c1-8-1-16-6-21H15Z"
            fill="#E3BC88"
            stroke="#2B1F1A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M14.5 16h19" stroke="#7A4924" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="17" y="23" width="14" height="10" rx="3" fill="#4D8B55" stroke="#2B1F1A" strokeWidth="2" />
          <path d="M20 28h8M24 25v6" stroke="#EFF7EE" strokeWidth="2" strokeLinecap="round" />
          <path d="M13 24c0-3 1-5 3-6.5" fill="none" stroke="#FFF2DC" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'cha':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M19 16c-1.5-2.5 1.5-4.5 0-7" fill="none" stroke="#9C7A62" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M26 15c-1.5-2.5 1.5-4.5 0-7.5" fill="none" stroke="#9C7A62" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M32 16.5c-1.2-2 1.2-3.5 0-5.5" fill="none" stroke="#9C7A62" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M12 20h24l-3.8 18.5c-.4 2-2.2 3.5-4.2 3.5h-8c-2 0-3.8-1.5-4.2-3.5L12 20Z"
            fill="#C97343"
            stroke="#2B1F1A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <ellipse cx="24" cy="20" rx="12" ry="4" fill="#E3976B" stroke="#2B1F1A" strokeWidth="2.3" />
          <ellipse cx="24" cy="20.4" rx="9" ry="2.4" fill="#6F3C1E" />
          <path d="M14.5 29h19" stroke="#944722" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <path d="M16 33.5h16" stroke="#944722" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
        </svg>
      );
  }
};

export const BasicPowerIcon: React.FC<{ powerId: BasicPowerId; className?: string }> = ({
  powerId,
  className = 'w-6 h-6',
}) => {
  switch (powerId) {
    case 'goyenda':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M19.5 19.5 27 27" stroke="#2B1F1A" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M19.5 19.5 27 27" stroke="#9A5B2E" strokeWidth="2" strokeLinecap="round" />
          <circle cx="13.5" cy="13.5" r="8.5" fill="#BFDBFE" stroke="#2B1F1A" strokeWidth="2.5" />
          <path d="M9.5 10.5a4.5 4.5 0 0 1 4.5-1.8" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'chor':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect x="3" y="10" width="26" height="12" rx="6" fill="#334155" stroke="#2B1F1A" strokeWidth="2.4" />
          <ellipse cx="11" cy="16" rx="3.2" ry="2.2" fill="#FFF7EA" />
          <ellipse cx="21" cy="16" rx="3.2" ry="2.2" fill="#FFF7EA" />
          <circle cx="11.5" cy="16" r="1.2" fill="#2B1F1A" />
          <circle cx="20.5" cy="16" r="1.2" fill="#2B1F1A" />
          <path d="M6 10c4-4 16-4 20 0" fill="none" stroke="#DC2626" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'ghoshok':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M11 20v6.5a1.5 1.5 0 0 1-3 0V19" fill="#9A5B2E" stroke="#2B1F1A" strokeWidth="2" />
          <path
            d="M6 13.5h5l12.5-6v17L11 18.5H6a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2Z"
            fill="#F97316"
            stroke="#2B1F1A"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M26 12l3-2M26.5 16H30M26 20l3 2" stroke="#2B1F1A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'dalal':
      // Twin swap arrows icon for Broker (দালাল)
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#EDE9FE" stroke="#2B1F1A" strokeWidth="2.3" />
          <path
            d="M9 12.5h12.5M18 8.8l4.5 3.7-4.5 3.7"
            fill="none"
            stroke="#6D28D9"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M23 19.5H10.5M14 15.8l-4.5 3.7 4.5 3.7"
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

export const SpecialPowerIcon: React.FC<{ powerId: SpecialPowerId; className?: string }> = ({
  powerId,
  className = 'w-6 h-6',
}) => {
  switch (powerId) {
    case 'deceiver':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M4.5 11.5C8 8.5 12 9 16 11.5C20 9 24 8.5 27.5 11.5L25.5 20C24 23 20.5 24 17.5 21.5L16 20L14.5 21.5C11.5 24 8 23 6.5 20Z"
            fill="#6D28D9"
            stroke="#2B1F1A"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <ellipse cx="11.2" cy="15.8" rx="2.6" ry="1.6" fill="#FDE047" stroke="#2B1F1A" strokeWidth="1.4" />
          <ellipse cx="20.8" cy="15.8" rx="2.6" ry="1.6" fill="#FDE047" stroke="#2B1F1A" strokeWidth="1.4" />
          <circle cx="16" cy="26.5" r="2.7" fill="#F59E0B" stroke="#2B1F1A" strokeWidth="1.6" />
          <path d="M16 5.5v3.5M14.2 7.2L16 9l1.8-1.8" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'tala':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M10.5 14v-3.5a5.5 5.5 0 0 1 11 0V14" fill="none" stroke="#2B1F1A" strokeWidth="3" strokeLinecap="round" />
          <rect x="6.5" y="13.5" width="19" height="14" rx="3.5" fill="#F59E0B" stroke="#2B1F1A" strokeWidth="2.4" />
          <circle cx="16" cy="19.5" r="2.2" fill="#2B1F1A" />
          <path d="M16 21v3.2" stroke="#2B1F1A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'akarshon':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8 7v9a8 8 0 0 0 16 0V7h-5v9a3 3 0 0 1-6 0V7Z"
            fill="#0F766E"
            stroke="#2B1F1A"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <rect x="8" y="6" width="5" height="4.5" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
          <rect x="19" y="6" width="5" height="4.5" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
          <path d="M5 10l-2-2M27 10l2-2M16 3v2" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="27" r="1.8" fill="#FDE047" />
        </svg>
      );
    case 'paka_kan':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M11 13a6 6 0 1 1 11.4 2.5c-1 2.2-2.4 3.4-2.8 5.5-.4 2.4-2 4.5-4.6 4.5a3.5 3.5 0 0 1-3.3-2.5"
            fill="#FDE68A"
            stroke="#2B1F1A"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M14.5 13.5a2.5 2.5 0 1 1 4.2 1.8c-.7.8-1.4 1.6-1.5 2.7" fill="none" stroke="#B45309" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M25 8.5l2.5-1.5M26.5 13H29" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
  }
};

export const EventIcon: React.FC<{ eventId: EventId; className?: string }> = ({
  eventId,
  className = 'w-6 h-6',
}) => {
  switch (eventId) {
    case 'loadshedding':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M18.5 3.5 8 18h7l-1.5 10.5L24 14h-7l1.5-10.5Z" fill="#94A3B8" stroke="#2B1F1A" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M5 5l22 22" stroke="#EF4444" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'pujo':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M16 4c-2.5 4.5-6 7.5-6 12.5a6 6 0 0 0 12 0C22 11.5 18.5 8.5 16 4Z" fill="#F97316" stroke="#2B1F1A" strokeWidth="2" />
          <path d="M16 9c-1.5 2.5-3.2 4.5-3.2 7a3.2 3.2 0 0 0 6.4 0c0-2.5-1.7-4.5-3.2-7Z" fill="#FDE047" />
          <path d="M7 22h18l-2.5 5h-13L7 22Z" fill="#D45B38" stroke="#2B1F1A" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'roadblock':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M8 26v-5M24 26v-5" stroke="#2B1F1A" strokeWidth="3" strokeLinecap="round" />
          <rect x="4" y="10" width="24" height="10" rx="2" fill="#FACC15" stroke="#2B1F1A" strokeWidth="2.2" />
          <path d="M8 20l5-10M15 20l5-10M22 20l4-8" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="#FBBF24" stroke="#2B1F1A" strokeWidth="2.2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => (
            <line
              key={d}
              x1={16 + Math.cos((d * Math.PI) / 180) * 10}
              y1={16 + Math.sin((d * Math.PI) / 180) * 10}
              x2={16 + Math.cos((d * Math.PI) / 180) * 13}
              y2={16 + Math.sin((d * Math.PI) / 180) * 13}
              stroke="#2B1F1A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
  }
};
