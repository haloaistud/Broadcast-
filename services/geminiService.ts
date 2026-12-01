export async function generateStreamedCodeSegment(
  userPrompt: string,
  onChunk: (chunkText: string) => void,
  onError: (error: Error) => void,
  onDone: () => void
): Promise<void> {
  try {
    const response = await fetch('/api/broadcast/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt: userPrompt }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Server error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Could not get response reader.');
    }

    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      const chunkText = decoder.decode(value);
      if (chunkText.includes('[STREAM_ERROR]')) {
         throw new Error('An error occurred on the server during generation.');
      }
      onChunk(chunkText);
    }

    onDone();
  } catch (error) {
    console.error("Error fetching streamed response:", error);
    if (error instanceof Error) {
        onError(error);
    } else {
        onError(new Error(String(error)));
    }
  }
}
