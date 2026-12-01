
import React from 'react';

interface LoadingIconProps {
  className?: string;
}

const LoadingIcon: React.FC<LoadingIconProps> = ({ className = "w-6 h-6" }) => {
  return (
    <svg 
      className={`animate-spin ${className}`} 
      xmlns="http://www.w3.org/2000/svg" 
      fill="none" 
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path 
        strokeLinecap="round" 
        strokeLinejoin="round" 
        strokeWidth="2" 
        d="M12 3v3m0 12v3m-9-9h3m12 0h3m-6.364-6.364l2.122 2.122m-10.606 0l2.122-2.122m10.606 10.606l-2.122-2.122m-10.606 0l-2.122 2.122" 
      />
    </svg>
  );
};

export default LoadingIcon;
