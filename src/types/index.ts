// src/types/index.ts
export interface UserProfile {
  id: string;
  name: string;
  level: 'secondary' | 'undergraduate' | 'postgraduate' | 'researcher' | 'professional';
  area_of_study: string;
  country: string;
  state: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  chat_type: 'confusion-solver' | 'socratic-tutor' | 'adaptive-tutor' | 'math-explainer' | 'idd-guide';
}

export interface ChatHistory {
  id: string;
  user_id: string;
  title: string;
  chat_type: string;
  created_at: string;
  updated_at: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  chat_type: ChatMessage['chat_type'];
  created_at: string;
  updated_at: string;
}