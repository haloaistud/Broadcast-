
import React, { useState } from 'react';
import SendIcon from './icons/SendIcon';
import LoadingIcon from './LoadingIcon';
import { motion } from 'motion/react';

interface PromptInputProps {
  onSubmit: (data: { title: string; description: string; prompt: string }) => void;
  isLoading: boolean;
}

const PromptInput: React.FC<PromptInputProps> = ({ onSubmit, isLoading }) => {
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [prompt, setPrompt] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim() && description.trim() && prompt.trim() && !isLoading) {
      onSubmit({ title: title.trim(), description: description.trim(), prompt: prompt.trim() });
      setTitle('');
      setDescription('');
      setPrompt('');
    }
  };

  const isFormInvalid = !title.trim() || !description.trim() || !prompt.trim();

  return (
    <motion.form 
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      onSubmit={handleSubmit} 
      className="mt-6 mb-8 p-4 bg-gray-800 rounded-lg shadow-xl space-y-4"
    >
      <div>
        <label htmlFor="stream-title" className="block text-sm font-medium text-purple-300 mb-1">
          Stream Title
        </label>
        <input
          id="stream-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., 'Mastering React State'"
          className="w-full p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-gray-100 placeholder-gray-400 transition-shadow duration-150 shadow-sm"
          disabled={isLoading}
        />
      </div>
      <div>
        <label htmlFor="stream-description" className="block text-sm font-medium text-purple-300 mb-1">
          Stream Description
        </label>
        <textarea
          id="stream-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="A deep dive into useState, useReducer, and Context API."
          rows={2}
          className="w-full p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-gray-100 placeholder-gray-400 resize-none transition-shadow duration-150 shadow-sm"
          disabled={isLoading}
        />
      </div>
      <div>
        <label htmlFor="prompt-input" className="block text-sm font-medium text-purple-300 mb-1">
          Initial Topic/Prompt for CodeBot 3000
        </label>
        <div className="flex items-start space-x-3">
          <textarea
            id="prompt-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., 'Start by explaining the useState hook with a simple counter example.'"
            rows={3}
            className="flex-grow p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-gray-100 placeholder-gray-400 resize-none transition-shadow duration-150 shadow-sm"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || isFormInvalid}
            className="px-6 py-3 h-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-500 text-white font-semibold rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-gray-800 transition-colors duration-150 shadow-md flex items-center justify-center space-x-2 relative overflow-hidden"
            style={{minHeight: 'calc(3 * 1.5rem + 2 * 0.75rem + 2px)'}} // Match textarea height approx.
          >
            <motion.div
              initial={false}
              animate={{ 
                scale: isLoading ? 0.9 : 1,
                opacity: isLoading ? 0.8 : 1
              }}
              className="flex items-center space-x-2"
            >
              {isLoading ? <LoadingIcon className="w-5 h-5" /> : <SendIcon className="w-5 h-5" />}
              <span>{isLoading ? 'Streaming...' : 'Go Live'}</span>
            </motion.div>
          </button>
        </div>
      </div>
    </motion.form>
  );
};

export default PromptInput;
