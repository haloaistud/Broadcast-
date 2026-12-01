
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { BroadcastSegment } from './types';
import { generateStreamedCodeSegment } from './services/geminiService';
import PromptInput from './components/PromptInput';
import StreamSegment from './components/StreamSegment';
import SparklesIcon from './components/icons/SparklesIcon';
import { motion, AnimatePresence } from 'motion/react';
// LoadingIcon is used by PromptInput and StreamSegment, App itself doesn't need a global one for initial load anymore.

// Helper to generate unique IDs
const generateId = () => Math.random().toString(36).substr(2, 9);

const App: React.FC = () => {
  const [segments, setSegments] = useState<BroadcastSegment[]>([]);
  const [currentGlobalLoading, setCurrentGlobalLoading] = useState<boolean>(false); // For the main submit button
  const streamDisplayRef = useRef<HTMLDivElement>(null);

  // FIX: Update function signature to accept the data object from PromptInput
  const handleNewBroadcast = useCallback(async (data: { title: string; description: string; prompt: string }) => {
    setCurrentGlobalLoading(true);
    const newSegmentId = generateId();

    // Add new segment to the top for more traditional chat/feed like appearance
    setSegments(prev => [
      {
        id: newSegmentId,
        // FIX: Use title, description, and prompt from the data object
        title: data.title,
        description: data.description,
        prompt: data.prompt,
        response: '',
        isLoading: true,
        isError: false,
        timestamp: new Date(),
      },
      ...prev, 
    ]);

    await generateStreamedCodeSegment(
      data.prompt,
      (chunkText) => {
        setSegments(prev =>
          prev.map(seg =>
            seg.id === newSegmentId ? { ...seg, response: seg.response + chunkText } : seg
          )
        );
      },
      (error) => {
        setSegments(prev =>
          prev.map(seg =>
            seg.id === newSegmentId
              ? { ...seg, isLoading: false, isError: true, error: error.message }
              : seg
          )
        );
      },
      () => { // onDone
        setSegments(prev =>
          prev.map(seg =>
            seg.id === newSegmentId ? { ...seg, isLoading: false } : seg
          )
        );
        setCurrentGlobalLoading(false);
      }
    );
  }, []);

  useEffect(() => {
    // Scroll to new content if it's added at the bottom.
    // If segments are added to top, this might not be desired, or scroll to top.
    // For now, let's assume if new segment is processing, we want its container visible.
    if (streamDisplayRef.current && currentGlobalLoading) { // Check if loading a new segment
        // If segments are prepended, scroll to top
         streamDisplayRef.current.scrollTop = 0;
    } else if (streamDisplayRef.current) {
        // If not loading new, but content might be streaming into last segment (if segments were appended)
        // This behavior might need adjustment based on prepend vs append.
        // With prepending, this auto-scroll to bottom is less relevant for new segments.
    }
  }, [segments, currentGlobalLoading]);


  return (
    // Adjusted className for better embedding: removed min-h-screen, uses w-full and max-w-3xl for content column.
    // Added bg-gray-800 and text-gray-100 here to give the codestreamer its own themed box within the new UI.
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="flex flex-col max-w-3xl w-full mx-auto px-4 py-6 bg-gray-800 rounded-xl shadow-2xl text-gray-100 my-4"
    >
      <header className="mb-6 text-center">
        {/* Title is now part of the parent HTML, but keeping a smaller one for context if needed, or remove */}
        {/* <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-500 flex items-center justify-center">
          <SparklesIcon className="w-8 h-8 mr-2 text-yellow-300" />
          Live Code Feed
        </h1> */}
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-gray-400 mt-1 text-sm"
        >
          Enter a topic below and watch CodeBot 3000 generate a live coding segment!
        </motion.p>
      </header>

      <PromptInput onSubmit={handleNewBroadcast} isLoading={currentGlobalLoading} />

      {segments.length === 0 && !currentGlobalLoading && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="text-center text-gray-500 py-10"
        >
          <p className="mb-2 text-lg">No stream segments yet.</p>
          <p>Enter a topic above to start!</p>
        </motion.div>
      )}
      
      {/* Scrollable area for stream segments */}
      <div 
        ref={streamDisplayRef} 
        className="mt-2 space-y-6 flex-grow overflow-y-auto pr-2" 
        style={{ maxHeight: 'calc(100vh - 350px)', minHeight: '300px' }} // Adjust height as needed
      >
        <AnimatePresence>
          {segments.map(segment => (
            <StreamSegment key={segment.id} segment={segment} />
          ))}
        </AnimatePresence>
      </div>
      {segments.length > 0 && (
         <motion.p 
           initial={{ opacity: 0 }}
           animate={{ opacity: 1 }}
           className="text-xs text-gray-500 mt-4 text-center"
         >
           End of stream.
         </motion.p>
      )}
    </motion.div>
  );
};

export default App;
