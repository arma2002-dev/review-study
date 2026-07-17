export interface Flashcard {
  id: string;
  question: string;
  answer: string;
}

export type QuizQuestionType = 'multiple-choice' | 'true-false' | 'fill-blank';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  question: string;
  options?: string[]; // for multiple-choice
  correctAnswer: string;
  explanation: string;
}

export interface StudySet {
  id: string;
  title: string;
  originalText: string;
  summary: string[];
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  setId: string;
  score: number;
  total: number;
  answers: { [questionId: string]: string };
  completedAt: string;
}

export interface IncorrectAnswer {
  id: string;
  setId: string;
  questionId: string;
  questionText: string;
  type: QuizQuestionType;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  userAnswer: string;
  addedAt: string;
}

