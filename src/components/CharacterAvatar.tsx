import React from 'react';
import { CharacterMood, PlayerGender, PlayerId } from '../types/game';

interface CharacterAvatarProps {
  id: PlayerId;
  gender?: PlayerGender;
  mood?: CharacterMood;
  className?: string;
}

const OUTLINE = '#2B1F1A';

function renderEyesAndMouth(mood: CharacterMood, glasses = false, moustache = false, mouthY = 66) {
  return (
    <g>
      {/* Rosy / angry cheeks */}
      <ellipse
        cx="36"
        cy="60"
        rx="5"
        ry="3.2"
        fill={mood === 'angry' ? '#EF4444' : '#F48B82'}
        opacity={mood === 'happy' || mood === 'laugh' || mood === 'angry' ? '0.68' : '0.38'}
      />
      <ellipse
        cx="64"
        cy="60"
        rx="5"
        ry="3.2"
        fill={mood === 'angry' ? '#EF4444' : '#F48B82'}
        opacity={mood === 'happy' || mood === 'laugh' || mood === 'angry' ? '0.68' : '0.38'}
      />

      {/* Eyes */}
      <g className={mood === 'idle' ? 'anim-blink' : ''}>
        {mood === 'happy' || mood === 'laugh' ? (
          <>
            <path d="M35 53c2-3.8 6-3.8 8 0" fill="none" stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M57 53c2-3.8 6-3.8 8 0" fill="none" stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" />
            {mood === 'laugh' && (
              <>
                <circle cx="31" cy="54" r="1.8" fill="#60A5FA" />
                <circle cx="69" cy="54" r="1.8" fill="#60A5FA" />
              </>
            )}
          </>
        ) : mood === 'sad' || mood === 'cry' ? (
          <>
            <path d="M35 52c2 2.4 6 2.4 8 0" fill="none" stroke={OUTLINE} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M57 52c2 2.4 6 2.4 8 0" fill="none" stroke={OUTLINE} strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="39" cy="56" r={mood === 'cry' ? '2.1' : '1.4'} fill="#60A5FA" />
            <circle cx="61" cy="56" r={mood === 'cry' ? '2.1' : '1.4'} fill="#60A5FA" />
            {mood === 'cry' && (
              <>
                <path d="M39 56v9" stroke="#60A5FA" strokeWidth="3.2" strokeLinecap="round" opacity="0.82" />
                <path d="M61 56v9" stroke="#60A5FA" strokeWidth="3.2" strokeLinecap="round" opacity="0.82" />
              </>
            )}
          </>
        ) : mood === 'angry' ? (
          <>
            <ellipse cx="39" cy="52" rx="3.4" ry="3.8" fill={OUTLINE} />
            <ellipse cx="61" cy="52" rx="3.4" ry="3.8" fill={OUTLINE} />
            <circle cx="40" cy="51" r="1" fill="#FFFFFF" />
            <circle cx="62" cy="51" r="1" fill="#FFFFFF" />
            {/* Little steam puff */}
            <path d="M77 32c2-3 5-3 6 0" fill="none" stroke="#EF4444" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M74 37c2-2 5-1 5 2" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : mood === 'surprised' ? (
          <>
            <circle cx="39" cy="51.5" r="4.8" fill="#FFFFFF" stroke={OUTLINE} strokeWidth="2.2" />
            <circle cx="61" cy="51.5" r="4.8" fill="#FFFFFF" stroke={OUTLINE} strokeWidth="2.2" />
            <circle cx="39" cy="51.5" r="2.1" fill={OUTLINE} />
            <circle cx="61" cy="51.5" r="2.1" fill={OUTLINE} />
            <circle cx="40.2" cy="50.2" r="0.9" fill="#FFFFFF" />
            <circle cx="62.2" cy="50.2" r="0.9" fill="#FFFFFF" />
          </>
        ) : (
          <>
            <ellipse cx="39" cy="52" rx="3.4" ry="4" fill={OUTLINE} />
            <ellipse cx="61" cy="52" rx="3.4" ry="4" fill={OUTLINE} />
            <circle cx="40.2" cy={mood === 'thinking' ? '50.2' : '50.8'} r="1.2" fill="#FFFFFF" />
            <circle cx="62.2" cy={mood === 'thinking' ? '50.2' : '50.8'} r="1.2" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Eyebrows */}
      {mood === 'thinking' ? (
        <>
          <path d="M34 44.5l9 1.5" stroke={OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M56 44.5c2.5-2.5 6.5-2.5 9-.8" fill="none" stroke={OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : mood === 'surprised' ? (
        <>
          <path d="M34 42.5c2.5-2.8 7-2.8 9.5 0" fill="none" stroke={OUTLINE} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M56.5 42.5c2.5-2.8 7-2.8 9.5 0" fill="none" stroke={OUTLINE} strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : mood === 'angry' ? (
        <>
          <path d="M33.5 43.2l10 4.2" stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M66.5 43.2l-10 4.2" stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" />
        </>
      ) : mood === 'sad' || mood === 'cry' ? (
        <>
          <path d="M34 46.5l8.5-2.4" stroke={OUTLINE} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M66 46.5l-8.5-2.4" stroke={OUTLINE} strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M34.5 45.2c2.5-1.5 6.5-1.5 8.8 0" fill="none" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" />
          <path d="M56.7 45.2c2.5-1.5 6.5-1.5 8.8 0" fill="none" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {/* Round Glasses for Ratanda */}
      {glasses && (
        <g>
          <circle cx="39" cy="52" r="8.2" fill="rgba(224,242,254,0.22)" stroke={OUTLINE} strokeWidth="2.1" />
          <circle cx="61" cy="52" r="8.2" fill="rgba(224,242,254,0.22)" stroke={OUTLINE} strokeWidth="2.1" />
          <path d="M47.2 51.5h5.6" stroke={OUTLINE} strokeWidth="2" />
          <path d="M30.8 50.5l-3.5-1.5M69.2 50.5l3.5-1.5" stroke={OUTLINE} strokeWidth="1.8" />
        </g>
      )}

      {/* Cute nose */}
      <path d="M49 57.2c.8 1.5 2.2 1.5 3 0" fill="none" stroke="#B67652" strokeWidth="1.8" strokeLinecap="round" />

      {/* Moustache for Ratanda */}
      {moustache && (
        <path
          d="M40 62.2c3-2.5 8.5-2.2 10 0 1.5-2.2 7-2.5 10 0-2 3-7 3.2-10 1.2-3 2-8 1.8-10-1.2Z"
          fill="#6B7280"
          stroke={OUTLINE}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      )}

      {/* Mouth */}
      {mood === 'laugh' ? (
        <g>
          <path
            d={`M41 ${mouthY - 2.5}c2.5 8.5 15.5 8.5 18 0Z`}
            fill="#B91C1C"
            stroke={OUTLINE}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d={`M44 ${mouthY - 1}h12`} stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      ) : mood === 'happy' ? (
        <path
          d={`M43 ${mouthY - 2}c2 6 12 6 14 0Z`}
          fill="#B91C1C"
          stroke={OUTLINE}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : mood === 'cry' ? (
        <path
          d={`M42 ${mouthY + 4}c3-7.5 13-7.5 16 0Z`}
          fill="#991B1B"
          stroke={OUTLINE}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : mood === 'angry' ? (
        <path
          d={`M43.5 ${mouthY + 2.5}l3.5-2 3 2 3-2 3.5 2`}
          fill="none"
          stroke={OUTLINE}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : mood === 'sad' ? (
        <path
          d={`M43.5 ${mouthY + 3.2}c3.5-4 9.5-4 13 0`}
          fill="none"
          stroke={OUTLINE}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : mood === 'surprised' ? (
        <ellipse cx="50" cy={mouthY + 0.5} rx="4" ry="5" fill="#991B1B" stroke={OUTLINE} strokeWidth="2" />
      ) : mood === 'thinking' ? (
        <path
          d={`M45 ${mouthY}c3.2-.5 6.8-.2 9.5-1.2`}
          fill="none"
          stroke={OUTLINE}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={`M44 ${mouthY - 1}c3 3.2 9 3.2 12 0`}
          fill="none"
          stroke={OUTLINE}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  id,
  gender = 'boy',
  mood = 'idle',
  className = 'w-24 h-28',
}) => {
  const animClass = `anim-char-${mood}`;

  return (
    <svg viewBox="0 0 100 116" className={`${className} overflow-visible`} aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="50" cy="109" rx="26" ry="5.5" fill="rgba(43,31,26,0.22)" />

      <g className={animClass}>
        {/* PLAYER */}
        {id === 'player' && (
          <g>
            {/* Girl back hair */}
            {gender === 'girl' && (
              <path
                d="M22 48c-2 22 4 38 12 42h32c8-4 14-20 12-42Z"
                fill="#2C221E"
                stroke={OUTLINE}
                strokeWidth="2.6"
              />
            )}
            {/* Teal kurta body */}
            <path
              d="M24 106c0-18 8-28 26-28s26 10 26 28Z"
              fill="#0F766E"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Soft cel highlight */}
            <path d="M30 104c1-12 6-20 15-22" fill="none" stroke="#14B8A6" strokeWidth="3.5" opacity="0.45" strokeLinecap="round" />
            {/* Collar & gold placket */}
            <path d="M43 79l7 7 7-7" fill="#0D5C56" stroke={OUTLINE} strokeWidth="2" strokeLinejoin="round" />
            <path d="M50 86v15" stroke="#FCD34D" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="50" cy="90" r="1.2" fill="#FFF7D6" />
            <circle cx="50" cy="95" r="1.2" fill="#FFF7D6" />
            {/* Neck */}
            <rect x="44" y="70" width="12" height="10" fill="#F0C19A" stroke={OUTLINE} strokeWidth="2.2" />
            {/* Ears */}
            <circle cx="23.5" cy="54" r="5.5" fill="#F0C19A" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="76.5" cy="54" r="5.5" fill="#F0C19A" stroke={OUTLINE} strokeWidth="2.3" />
            {/* Girl gold earrings */}
            {gender === 'girl' && (
              <>
                <circle cx="23.5" cy="60.5" r="2.2" fill="#FACC15" stroke={OUTLINE} strokeWidth="1.4" />
                <circle cx="76.5" cy="60.5" r="2.2" fill="#FACC15" stroke={OUTLINE} strokeWidth="1.4" />
              </>
            )}
            {/* Head */}
            <ellipse cx="50" cy="49" rx="26.5" ry="25" fill="#F7CEA9" stroke={OUTLINE} strokeWidth="2.7" />
            <path d="M31 35a22 18 0 0 1 18-8" fill="none" stroke="#FFE7CE" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
            {/* Hair */}
            {gender === 'boy' ? (
              <path
                d="M23 47c0-18 12-27 27-27s27 9 27 27c-3-7-10-12-22-11-10 1-14-4-18-6-2 6-8 12-14 17Z"
                fill="#2C221E"
                stroke={OUTLINE}
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            ) : (
              <>
                <path
                  d="M23 49c-1-19 12-28 27-28s28 9 27 28c-5-8-14-14-27-14s-22 6-27 14Z"
                  fill="#2C221E"
                  stroke={OUTLINE}
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                {/* Cute hairclip & tiny bindi */}
                <circle cx="50" cy="41.5" r="1.8" fill="#DC2626" />
                <rect x="61" y="29" width="7" height="3.2" rx="1.6" fill="#F59E0B" stroke={OUTLINE} strokeWidth="1.4" transform="rotate(24 64 30)" />
              </>
            )}
            {/* Thinking hand */}
            {mood === 'thinking' && (
              <circle cx="33" cy="69" r="5" fill="#F7CEA9" stroke={OUTLINE} strokeWidth="2.2" />
            )}
            {renderEyesAndMouth(mood, false, false, 65)}
          </g>
        )}

        {/* RATANDA: Older, round glasses, white kurta, warm shawl */}
        {id === 'ratanda' && (
          <g>
            {/* White kurta */}
            <path
              d="M23 106c0-18 9-28 27-28s27 10 27 28Z"
              fill="#F8F4EC"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Draped brown/maroon shawl */}
            <path
              d="M24 91c11-9 25-6 36 2l13 13H54c-10-8-19-10-30-6Z"
              fill="#7C3F32"
              stroke={OUTLINE}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M27 89c14-12 29-12 45-3l2 7c-13-7-28-6-47 3Z" fill="#9A5342" stroke={OUTLINE} strokeWidth="2.2" />
            <path d="M35 83v10" stroke="#F4D392" strokeWidth="1.6" strokeDasharray="2 2" opacity="0.7" />
            {/* Neck */}
            <rect x="44" y="70" width="12" height="10" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.2" />
            {/* Ears */}
            <circle cx="23.5" cy="54" r="5.5" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="76.5" cy="54" r="5.5" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.3" />
            {/* Head */}
            <ellipse cx="50" cy="49" rx="26.5" ry="25" fill="#EFC09B" stroke={OUTLINE} strokeWidth="2.7" />
            {/* Salt-and-pepper side hair */}
            <path
              d="M23.5 47c0-13 6-22 14-24-3 6-6 14-14 24Z"
              fill="#6B7280"
              stroke={OUTLINE}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M76.5 47c0-13-6-22-14-24 3 6 6 14 14 24Z"
              fill="#6B7280"
              stroke={OUTLINE}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Forehead line */}
            <path d="M40 35.5c6-1.4 14-1.4 20 0" fill="none" stroke="#C7916B" strokeWidth="1.4" strokeLinecap="round" />
            {renderEyesAndMouth(mood, true, true, 67)}
          </g>
        )}

        {/* MITALI: Bright yellow sari, sharp smile, bindi, earrings */}
        {id === 'mitali' && (
          <g>
            {/* Dark hair bun behind head */}
            <circle cx="70" cy="28" r="10.5" fill="#231A16" stroke={OUTLINE} strokeWidth="2.4" />
            <circle cx="74" cy="24" r="3.2" fill="#FFF7E6" stroke={OUTLINE} strokeWidth="1.4" />
            <circle cx="77" cy="28" r="2.8" fill="#FFF7E6" stroke={OUTLINE} strokeWidth="1.4" />
            {/* Bright yellow sari & red blouse */}
            <path
              d="M23 106c0-18 9-28 27-28s27 10 27 28Z"
              fill="#B91C1C"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Yellow sari pallu draped across */}
            <path
              d="M23 106c2-16 9-24 22-27l18 27H23Z"
              fill="#FACC15"
              stroke={OUTLINE}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* Crimson/gold sari border */}
            <path d="M43 80l18 26" stroke="#B91C1C" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M45 80l18 26" stroke="#FDE68A" strokeWidth="1.2" strokeDasharray="2 3" />
            {/* Neck & necklace */}
            <rect x="44" y="70" width="12" height="10" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.2" />
            <path d="M42 79c4 4 12 4 16 0" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            {/* Ears + gold jhumkas */}
            <circle cx="23.5" cy="54" r="5.5" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="76.5" cy="54" r="5.5" fill="#E3AE88" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="23" cy="61.5" r="2.8" fill="#FACC15" stroke={OUTLINE} strokeWidth="1.5" />
            <circle cx="77" cy="61.5" r="2.8" fill="#FACC15" stroke={OUTLINE} strokeWidth="1.5" />
            {/* Head */}
            <ellipse cx="50" cy="49" rx="26" ry="24.5" fill="#F1C29B" stroke={OUTLINE} strokeWidth="2.7" />
            {/* Swept dark hair */}
            <path
              d="M23 48c0-18 12-27 27-27s27 9 27 27c-5-10-16-14-27-14-12 0-22 4-27 14Z"
              fill="#231A16"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Signature bold red bindi */}
            <circle cx="50" cy="41.5" r="2.3" fill="#DC2626" />
            {renderEyesAndMouth(mood, false, false, 65)}
          </g>
        )}

        {/* BABLU: Messy hair, red T-shirt, cap */}
        {id === 'bablu' && (
          <g>
            {/* Red T-shirt */}
            <path
              d="M23 106c0-18 9-28 27-28s27 10 27 28Z"
              fill="#DC2626"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="M40 79c3 6 17 6 20 0" fill="#991B1B" stroke={OUTLINE} strokeWidth="2" />
            <path d="M35 94l6-4 5 5 5-5 5 4" fill="none" stroke="#FDE047" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            {/* Neck */}
            <rect x="44" y="70" width="12" height="10" fill="#E6B289" stroke={OUTLINE} strokeWidth="2.2" />
            {/* Ears */}
            <circle cx="23.5" cy="54" r="5.5" fill="#E6B289" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="76.5" cy="54" r="5.5" fill="#E6B289" stroke={OUTLINE} strokeWidth="2.3" />
            {/* Head */}
            <ellipse cx="50" cy="49" rx="26.5" ry="25" fill="#F2C49A" stroke={OUTLINE} strokeWidth="2.7" />
            {/* Messy hair tufts poking below cap */}
            <path
              d="M22 48l-4-6 6-4-2-7 8 2 4-8 8 4 12-4 10 4 8-3 2 9 6 4-4 8c-6-6-15-9-27-9s-21 3-27 10Z"
              fill="#2B1F1A"
              stroke={OUTLINE}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            {/* Playful tilted cap */}
            <g transform="rotate(-7 50 28)">
              <path
                d="M26 36c0-13 11-20 24-20s24 7 24 20Z"
                fill="#1D4ED8"
                stroke={OUTLINE}
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path d="M40 18c5 3 15 3 20 0" fill="none" stroke="#60A5FA" strokeWidth="2.2" opacity="0.6" />
              <circle cx="50" cy="15.5" r="2.2" fill="#FACC15" stroke={OUTLINE} strokeWidth="1.4" />
              {/* Cap brim tilted right */}
              <path
                d="M44 33h36c2 0 2 5-3 6-12 2-25 1-35-1-3-1-2-5 2-5Z"
                fill="#1E3A8A"
                stroke={OUTLINE}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </g>
            {/* Band-aid / freckle charm */}
            <circle cx="32.5" cy="57" r="1" fill="#A06B48" opacity="0.65" />
            <circle cx="67.5" cy="57" r="1" fill="#A06B48" opacity="0.65" />
            {renderEyesAndMouth(mood, false, false, 65)}
          </g>
        )}

        {/* GOPAL: Cheerful trader, cream kurta, green vest, orange gamcha */}
        {id === 'gopal' && (
          <g>
            {/* Cream kurta base */}
            <path
              d="M22 106c0-18 9-28 28-28s28 10 28 28Z"
              fill="#FEF3C7"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Forest-green trader vest */}
            <path
              d="M25 106c0-16 6-26 17-27l8 16 8-16c11 1 17 11 17 27H58V92l-8 14-8-14v14Z"
              fill="#15803D"
              stroke={OUTLINE}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Orange/red Bengali gamcha draped over left shoulder */}
            <path
              d="M28 84c6-4 14-2 17 5l-5 17H28Z"
              fill="#EA580C"
              stroke={OUTLINE}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path d="M31 87l9 15" stroke="#FEF08A" strokeWidth="1.8" strokeDasharray="3 3" />
            {/* Neck */}
            <rect x="44" y="70" width="12" height="10" fill="#DFAA82" stroke={OUTLINE} strokeWidth="2.2" />
            {/* Ears */}
            <circle cx="23.5" cy="54" r="5.5" fill="#DFAA82" stroke={OUTLINE} strokeWidth="2.3" />
            <circle cx="76.5" cy="54" r="5.5" fill="#DFAA82" stroke={OUTLINE} strokeWidth="2.3" />
            {/* Head */}
            <ellipse cx="50" cy="49" rx="26.5" ry="25" fill="#E8B892" stroke={OUTLINE} strokeWidth="2.7" />
            {/* Neat thick wavy dark hair */}
            <path
              d="M23 47c0-19 13-28 27-28 15 0 27 9 27 28-4-7-12-12-23-13-11-1-20 4-31 13Z"
              fill="#1F1916"
              stroke={OUTLINE}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {/* Cheerful small chin tuft / trimmed stubble */}
            <path
              d="M39 67c4 5 18 5 22 0"
              fill="none"
              stroke="#5A463B"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.45"
            />
            {renderEyesAndMouth(mood, false, false, 65)}
          </g>
        )}
      </g>
    </svg>
  );
};
