
export interface BroadcastSegment {
  id: string;
  title: string;
  description: string;
  prompt: string;
  response: string; // Accumulated response from Gemini
  isLoading: boolean;
  isError: boolean;
  error?: string;
  timestamp: Date;
}

// You can add more shared types here
