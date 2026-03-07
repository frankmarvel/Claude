export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

export interface AppSettings {
  apiKey: string;
  model: string;
  systemPrompt: string;
}

export type ViewMode = "edit" | "preview" | "split";
