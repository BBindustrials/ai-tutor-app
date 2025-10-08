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

export interface ProfessionalProfile {
  name: string;
  workplace: string;
  background: string;
  department: string;
  position: string;
  professionalBody: string;
  mode: string;
  problem: string;
  careerGoals?: string;        // Optional: Specific career aspirations
  challenges?: string;         // Optional: Current workplace challenges
  strengths?: string;          // Optional: Professional strengths
  developmentAreas?: string;   // Optional: Areas for improvement
}

export interface MentorChatMessage extends ChatMessage {
  chat_type: 'pro-mentor';
}

export interface BusinessProfile {
  businessIdea: string;
  currentStage: string;
  industryFocus: string;
  targetAudience: string;
  uniqueValue?: string;        // Optional: Unique value proposition
  budgetRange?: string;        // Optional: Estimated budget range
  teamSize?: string;           // Optional: Current team size
  experienceLevel?: string;    // Optional: Entrepreneur experience level
  goals?: string;              // Optional: Business goals and objectives
  mode: string;                // Focus mode from the 10 modes
}

export interface PreneurChatMessage extends ChatMessage {
  chat_type: 'bb-preneur';
}

// Dropdown option arrays for consistent usage across components
export const currentStageOptions = [
  'Just an Idea',
  'Problem Validation',
  'Solution Development',
  'MVP Building',
  'Early Customers',
  'Scaling Phase',
  'Established Business',
  'Other (Specify)'
];

export const industryFocusOptions = [
  'Technology & SaaS',
  'E-commerce & Retail',
  'Education & EdTech',
  'Healthcare & Wellness',
  'Food & Beverage',
  'Creative Services',
  'Professional Services',
  'Real Estate',
  'Finance & FinTech',
  'Sustainability & Green Tech',
  'Manufacturing',
  'Agriculture',
  'Other (Specify)'
];

export const experienceLevelOptions = [
  'First-time Entrepreneur',
  'Some Business Experience',
  'Serial Entrepreneur',
  'Corporate Background',
  'Student Entrepreneur',
  'Other (Specify)'
];

export const modeOptions = [
  'Idea Validation',
  'Strategy & Decision Design',
  'Marketing Strategy & Deployment Plan',
  'Product or Service Definition',
  'Daily Tasks & Automation',
  'Creative Support & Copywriting Edge',
  'Analytical & Insight Metrics',
  'Mentorship & Personal Growth',
  'Innovation & Early Adoption',
  'Organization, Productivity & Scaling Up'
];

export const teamSizeOptions = [
  'Solo founder',
  '2-5 people',
  '6-10 people',
  '11+ people'
];

export const budgetRangeOptions = [
  'Under $1,000',
  '$1,000 - $5,000',
  '$5,000 - $20,000',
  '$20,000 - $100,000',
  'Over $100,000'
];