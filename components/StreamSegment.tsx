
import React from 'react';
import { BroadcastSegment } from '../types';
import LoadingIcon from './LoadingIcon';
import { motion } from 'motion/react';

interface StreamSegmentProps {
  segment: BroadcastSegment;
}

const StreamSegment: React.FC<StreamSegmentProps> = ({ segment }) => {
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderContent = (content: string) => {
    // A more robust way to handle streaming content with code blocks.
    // This splits the content by code block delimiters (```) and processes each part.
    const parts = content.split(/(```[\w-]*\n[\s\S]*?\n```)/g);
    
    return parts.map((part, index) => {
      if (!part) return null;

      if (part.startsWith('```')) {
        const lines = part.split('\n');
        const language = lines[0].substring(3).trim();
        const code = lines.slice(1, -1).join('\n');
        return (
          <div key={index} className="my-4 rounded-md overflow-hidden bg-black shadow-inner border border-gray-700">
            <div className="text-xs text-gray-400 bg-gray-900 px-4 py-2">
              {language || 'Code'}
            </div>
            <pre className="p-4 m-0 text-sm overflow-x-auto">
              <code className={`language-${language} whitespace-pre-wrap`}>
                {code}
              </code>
            </pre>
          </div>
        );
      } else {
        // Render normal text, splitting by newlines to create paragraphs
        return part.split('\n').map((line, i) => (
          line ? <p key={`${index}-${i}`} className="my-2 leading-relaxed">{line}</p> : <div key={`${index}-${i}`} className="h-4"></div>
        ));
      }
    });
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.4 }}
      className="mb-6 p-5 bg-gray-800 rounded-lg shadow-lg"
    >
      <div className="border-b border-gray-700 pb-3 mb-4 flex justify-between items-start">
        <div>
          <h2 className="font-bold text-xl text-purple-300">{segment.title || 'Live Segment'}</h2>
          <p className="text-sm text-gray-400 mt-1">{segment.description || ''}</p>
        </div>
        <div className="text-xs text-gray-500 flex-shrink-0 ml-4 mt-1">{formatTime(segment.timestamp)}</div>
      </div>
      
      <div className="mt-2">
          <p className="text-xs text-gray-400 font-semibold mb-1">Prompt:</p>
          <p className="font-mono text-sm bg-gray-900 p-3 rounded-md text-gray-300">{segment.prompt}</p>
      </div>

      <div className="mt-4 text-gray-200 stream-content">
        {segment.isError && (
          <div className="text-red-400 bg-red-900/20 p-3 rounded-md">
            <p className="font-bold">An error occurred:</p>
            <p>{segment.error}</p>
          </div>
        )}
        
        {renderContent(segment.response)}
        
        {segment.isLoading && (
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center text-sm text-gray-400 mt-4"
            >
                <LoadingIcon className="w-4 h-4 mr-2" />
                <span>Streaming response...</span>
            </motion.div>
        )}
      </div>
    </motion.div>
  );
};

export default StreamSegment;
