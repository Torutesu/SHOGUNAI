import OpenAI from "openai";

// Embedding generation using user's own API key (BYOK)
// Falls back to system key for agent operations
export async function generateEmbedding(
  text: string,
  apiKey?: string,
): Promise<number[]> {
  const openai = new OpenAI({
    apiKey: apiKey || process.env.OPENAI_API_KEY,
  });

  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text.slice(0, 8000), // Token limit safety
  });

  return response.data[0].embedding;
}

export async function generateEmbeddingBatch(
  texts: string[],
  apiKey?: string,
): Promise<number[][]> {
  const openai = new OpenAI({
    apiKey: apiKey || process.env.OPENAI_API_KEY,
  });

  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts.map((t) => t.slice(0, 8000)),
  });

  return response.data.map((d) => d.embedding);
}
