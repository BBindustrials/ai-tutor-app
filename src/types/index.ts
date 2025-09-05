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


export interface ChatHistory {
  id: string;
  user_id: string;
  title: string;
  chat_type: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  session_id?: string; // Optional to resolve TS2353 errors
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  chat_type: string;
  edit_count?: number; // For edit tracking
  regenerate_count?: number; // For regenerate tracking
  current_version?: number; // For version tracking
  total_versions?: number; // For version tracking
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  chat_type: string;
  created_at: Date;
}