import React from 'react';

interface CorgiLogoProps {
  className?: string;
}

export const CorgiLogo: React.FC<CorgiLogoProps> = ({ className = 'w-9 h-9' }) => {
  return (
    <div
      className={`${className} rounded-xl bg-[#663A29] flex items-center justify-center shadow-sm overflow-hidden shrink-0`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-7 h-7"
      >
        {/* Left & Right Corgi Ears */}
        <path
          d="M14 27L10 10C9.6 8.3 11.4 7.1 12.8 8L25 16L14 27Z"
          fill="#D9945E"
        />
        <path
          d="M15.5 23.5L13 12.5L21.5 17.5L15.5 23.5Z"
          fill="#F5C6C8"
        />
        <path
          d="M50 27L54 10C54.4 8.3 52.6 7.1 51.2 8L39 16L50 27Z"
          fill="#D9945E"
        />
        <path
          d="M48.5 23.5L51 12.5L42.5 17.5L48.5 23.5Z"
          fill="#F5C6C8"
        />

        {/* Corgi Head Base */}
        <ellipse cx="32" cy="35" rx="20" ry="18" fill="#D9945E" />

        {/* Classic Corgi White Blaze & Muzzle */}
        <path
          d="M32 18C29.5 18 28.5 25 27 30C24 31 18 33 18 40C18 47.5 24 52 32 52C40 52 46 47.5 46 40C46 33 40 31 37 30C35.5 25 34.5 18 32 18Z"
          fill="#FBF5DB"
        />

        {/* Eyes */}
        <circle cx="24" cy="33" r="2.6" fill="#46261A" />
        <circle cx="23.2" cy="32.2" r="0.8" fill="#FFFDF8" />
        <circle cx="40" cy="33" r="2.6" fill="#46261A" />
        <circle cx="39.2" cy="32.2" r="0.8" fill="#FFFDF8" />

        {/* Rosy Cheeks */}
        <ellipse cx="20.5" cy="39" rx="2.8" ry="1.6" fill="#E8B4B8" opacity="0.85" />
        <ellipse cx="43.5" cy="39" rx="2.8" ry="1.6" fill="#E8B4B8" opacity="0.85" />

        {/* Nose */}
        <ellipse cx="32" cy="38.5" rx="3.4" ry="2.4" fill="#46261A" />

        {/* Happy Smile */}
        <path
          d="M28.5 43.2C29.6 44.6 31 44.6 32 43.2C33 44.6 34.4 44.6 35.5 43.2"
          stroke="#46261A"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
