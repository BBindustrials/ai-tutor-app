// src/types/index.ts
export interface UserProfile {
  [x: string]: string;
  subscription_tier: string;
  subjectsOfInterest: any;
  firstName: any;
  lastName: any;
  educationLevel: any;
  interests: any;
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
  careerGoals?: string;        // Optional: Specific career aspirations
  strengths?: string;          // Optional: Professional strengths
  developmentAreas?: string;   // Optional: Areas for improvement
}

export interface MentorChatMessage extends ChatMessage {
  chat_type: 'pro-mentor';
}

// Mode options for dropdown
export const modeOptions = [
  'Exam Prep',
  'Career Growth',
  'How to Go About It',
  'Improve My Office',
  'Leadership Reinvention',
  'Innovation Lab',
  'Digital Transformation',
  'Emotional Intelligence',
  'Sustainability & Organizational Impact'
];

// Add this to your types.ts file
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  userAnswer?: number;
  isCorrect?: boolean;
}

export interface BusinessProfile {
  businessIdea: string;
  currentStage: string;
  industryFocus: string;
  industrySubFocus: string;
  targetAudience: string;
  businessLocation: string;
  deploymentType: string[];
  budgetRange?: string;
  teamSize?: string;
  experienceLevel?: string;
  assistanceType: string;
  mode: string;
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

export const assistanceTypeOptions = [
  'Idea Validation',
  'Strategy & Decision Design',
  'Marketing Strategy & Deployment Plan',
  'Product or Service Definition',
  'Task Automation',
  'Creative Support & Copywriting Edge',
  'Analytical & Insight Metrics',
  'Mentorship & Personal Growth',
  'Innovation & Early Adoption',
  'Organization, Productivity & Scaling',
  'Other (Specify)'
];

export const deploymentTypeOptions = [
  'Physical',
  'Digital',
  'Online',
  'Onsite'
];

export const teamSizeOptions = [
  'Solo founder',
  '2-5 people',
  '6-10 people',
  '11+ people'
];

export const budgetRangeOptions = [
  '$50 - $1,000',
  '$1,000 - $5,000',
  '$5,000 - $20,000',
  '$20,000 - $100,000',
  'Over $100,000'
];

// In your types file
export interface BaseExamConfig {
  examLevel: 'secondary' | 'university' | 'professional';
  questionCount: number;
  duration: number;
}

export interface MCQExamConfig extends BaseExamConfig {
  secondary?: {
    class: string;
    subject: string;
    topics: string[];
    keywords: string[];
    examBody?: string[];
  };
  university?: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
  };
  professional?: {
    fieldOfStudy: string;
    professionalBody: string;
    examName: string;
    expectedAreas: string[];
    keywords: string[];
  };
}

export interface TheoryExamConfig extends BaseExamConfig {
  secondary?: {
    class: string;
    subject: string;
    topics: string[];
    keywords: string[];
    examBody?: string[];
    questionTypes: string[];
  };
  university?: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
    questionTypes: string[];
  };
  professional?: {
    fieldOfStudy: string;
    professionalBody: string;
    examName: string;
    expectedAreas: string[];
    keywords: string[];
    questionTypes: string[];
  };
}

export type ExamConfig = MCQExamConfig | TheoryExamConfig;