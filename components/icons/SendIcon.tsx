
import React from 'react';

interface IconProps {
  className?: string;
}

const SendIcon: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 20 20" 
    fill="currentColor" 
    className={className}
  >
    <path d="M3.105 3.105a1.5 1.5 0 012.122-.001L19.43 14.29a1.515 1.515 0 01.405 1.258 1.5 1.5 0 01-1.688 1.346L3.105 9.495A1.5 1.5 0 013.105 3.105zM4.952 8.355L14.29 16.895 9.495 4.952 4.952 8.355z" />
  </svg>
);

export default SendIcon;
