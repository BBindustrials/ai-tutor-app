// src/types/theoryExamTypes.ts
import { ChatMessage as ChatMessageType } from './index';

export interface TheoryQuestion {
  id: string;
  question: string;
  type: 'short_answer' | 'long_answer' | 'essay' | 'explanation' | 'calculation';
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  expectedKeywords?: string[];
  rubric?: {
    criteria: string;
    maxMarks: number;
    description: string;
  }[];
  sampleAnswer?: string;
}

export interface TheoryAnswer {
  questionId: string;
  answer: string;
  marksAwarded?: number;
  feedback?: string;
  submittedAt: Date;
}

export interface TheoryExamState {
  id: string;
  title: string;
  questions: TheoryQuestion[];
  currentQuestion: number; // Add this missing property
  answers: TheoryAnswer[];
  isComplete: boolean;
  score: number;
  maxScore: number;
  startTime: Date;
  endTime: Date | null;
  timeLimit: number; // in minutes
  showResults: boolean;
}

export interface TheoryExamConfig {
  examLevel: 'secondary' | 'university' | 'professional';
  questionCount: number;
  duration: number;
  types: ('short_answer' | 'long_answer' | 'essay' | 'explanation' | 'calculation')[];
  difficultyDistribution: {
    easy: number;
    medium: number;
    hard: number;
  };
  
  secondary?: {
    class: string;
    subject: string;
    topics: string[];
    keywords: string[];
    examBody?: string[];
    answerFormat?: 'paragraph' | 'bullet' | 'structured';
  };
  
  university?: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
    citationStyle?: 'APA' | 'MLA' | 'Chicago' | 'Harvard';
  };
  
  professional?: {
    fieldOfStudy: string;
    professionalBody: string;
    examName: string;
    expectedAreas: string[];
    keywords: string[];
    format?: 'case_study' | 'scenario' | 'problem_solving';
  };
}

export interface TheoryExamSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  examLevel: 'secondary' | 'university' | 'professional';
  config: TheoryExamConfig;
  isTemporary?: boolean;
  exam_completed?: boolean;
  exam_results?: string;
  score_percentage?: number;
  total_marks?: number;
  obtained_marks?: number;
  time_taken_minutes?: number;
  integrity_metrics?: {
    copyAttempts: number;
    pasteAttempts: number;
    tabSwitches: number;
    aiDetectionScore?: number;
  };
}