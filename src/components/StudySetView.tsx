import React, { useState } from "react";
import { StudySet, QuizAttempt, QuizQuestion, IncorrectAnswer } from "../types";
import { 
  ArrowLeft, FileText, BookOpen, CheckSquare, Printer, ChevronRight, ChevronLeft, 
  RotateCcw, ThumbsUp, ThumbsDown, CheckCircle, AlertCircle, RefreshCw, Eye, Award, Check, X, ShieldAlert
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface StudySetViewProps {
  studySet: StudySet;
  onBack: () => void;
  onSaveQuizAttempt: (attempt: QuizAttempt) => void;
  quizAttempts: QuizAttempt[];
  incorrectAnswers: IncorrectAnswer[];
  onAddIncorrectAnswer: (newIncorrect: Omit<IncorrectAnswer, "id" | "addedAt">) => void;
  onRemoveIncorrectAnswer: (questionId: string) => void;
  onRemoveMultipleIncorrectAnswers: (questionIds: string[]) => void;
}

type ActiveTab = "summary" | "flashcards" | "quiz" | "incorrect";

export default function StudySetView({
  studySet,
  onBack,
  onSaveQuizAttempt,
  quizAttempts,
  incorrectAnswers,
  onAddIncorrectAnswer,
  onRemoveIncorrectAnswer,
  onRemoveMultipleIncorrectAnswers,
}: StudySetViewProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("summary");

  // Flashcards state
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [cardFeedback, setCardFeedback] = useState<{ [index: number]: "known" | "practice" }>({});

  // Interactive Quiz state
  const [quizStarted, setQuizStarted] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [isAnswerSubmitted, setIsAnswerSubmitted] = useState(false);
  const [userAnswers, setUserAnswers] = useState<{ [questionId: string]: string }>({});
  const [quizScore, setQuizScore] = useState(0);
  const [quizCompleted, setQuizCompleted] = useState(false);

  // Incorrect Answer Note Tab state (다시 풀기 세션)
  const [incorrectRetries, setIncorrectRetries] = useState<{ [questionId: string]: string }>({});
  const [incorrectFeedback, setIncorrectFeedback] = useState<{ [questionId: string]: { solved: boolean; error: boolean } }>({});

  // Filter incorrect answers for this study set
  const setIncorrects = incorrectAnswers.filter((item) => item.setId === studySet.id);

  // Print Preview state
  const [showPrintModeAlert, setShowPrintModeAlert] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printConfig, setPrintConfig] = useState({
    includeSummary: true,
    includeFlashcards: true,
    includeQuiz: true,
    includeAnswers: true,
    includeIncorrect: true,
  });

  const handleOpenPrintModal = () => {
    setShowPrintModal(true);
  };

  const handleExecutePrint = () => {
    setShowPrintModal(false);
    setShowPrintModeAlert(true);
    setTimeout(() => {
      window.print();
      setShowPrintModeAlert(false);
    }, 1200);
  };

  // Flashcard Actions
  const handleCardFlip = () => {
    setIsFlipped(!isFlipped);
  };

  const handleCardFeedback = (status: "known" | "practice") => {
    setCardFeedback((prev) => ({ ...prev, [currentCardIndex]: status }));
    // Move to next card after a brief delay for smoothness
    setTimeout(() => {
      if (currentCardIndex < studySet.flashcards.length - 1) {
        setIsFlipped(false);
        setCurrentCardIndex((prev) => prev + 1);
      }
    }, 300);
  };

  const resetFlashcards = () => {
    setCurrentCardIndex(0);
    setIsFlipped(false);
    setCardFeedback({});
  };

  const totalKnownCards = Object.values(cardFeedback).filter((v) => v === "known").length;

  // Quiz Actions
  const startQuiz = () => {
    setQuizStarted(true);
    setCurrentQuestionIndex(0);
    setSelectedAnswer(null);
    setIsAnswerSubmitted(false);
    setUserAnswers({});
    setQuizScore(0);
    setQuizCompleted(false);
  };

  const handleSelectAnswer = (ans: string) => {
    if (isAnswerSubmitted) return;
    setSelectedAnswer(ans);
  };

  const handleSubmitAnswer = () => {
    if (!selectedAnswer || isAnswerSubmitted) return;

    const currentQuestion = studySet.quiz[currentQuestionIndex];
    setUserAnswers((prev) => ({ ...prev, [currentQuestion.id]: selectedAnswer }));
    setIsAnswerSubmitted(true);

    const isCorrect = selectedAnswer.trim().toLowerCase() === currentQuestion.correctAnswer.trim().toLowerCase();
    if (isCorrect) {
      setQuizScore((prev) => prev + 1);
    } else {
      // It's incorrect! Save it to the incorrect answers notebook.
      onAddIncorrectAnswer({
        setId: studySet.id,
        questionId: currentQuestion.id,
        questionText: currentQuestion.question,
        type: currentQuestion.type,
        options: currentQuestion.options,
        correctAnswer: currentQuestion.correctAnswer,
        explanation: currentQuestion.explanation,
        userAnswer: selectedAnswer
      });
    }
  };

  const handleNextQuestion = () => {
    if (currentQuestionIndex < studySet.quiz.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
      setSelectedAnswer(null);
      setIsAnswerSubmitted(false);
    } else {
      // Complete quiz
      const finalAnswers = { ...userAnswers };
      if (selectedAnswer) {
        finalAnswers[studySet.quiz[currentQuestionIndex].id] = selectedAnswer;
      }
      
      const lastQuestion = studySet.quiz[currentQuestionIndex];
      const isLastCorrect = selectedAnswer?.trim().toLowerCase() === lastQuestion.correctAnswer.trim().toLowerCase();
      
      if (!isLastCorrect && selectedAnswer) {
        onAddIncorrectAnswer({
          setId: studySet.id,
          questionId: lastQuestion.id,
          questionText: lastQuestion.question,
          type: lastQuestion.type,
          options: lastQuestion.options,
          correctAnswer: lastQuestion.correctAnswer,
          explanation: lastQuestion.explanation,
          userAnswer: selectedAnswer
        });
      }

      const attempt: QuizAttempt = {
        id: "att_" + Date.now(),
        setId: studySet.id,
        score: quizScore + (isLastCorrect ? 1 : 0),
        total: studySet.quiz.length,
        answers: finalAnswers,
        completedAt: new Date().toISOString(),
      };
      
      const finalScore = quizScore + (isLastCorrect ? 1 : 0);
      setQuizScore(finalScore);
      onSaveQuizAttempt(attempt);
      setQuizCompleted(true);
    }
  };

  const getRecentScore = () => {
    const attempts = quizAttempts.filter((a) => a.setId === studySet.id);
    if (attempts.length === 0) return null;
    // Get latest attempt
    const latest = attempts[attempts.length - 1];
    return Math.round((latest.score / latest.total) * 100);
  };

  const recentScore = getRecentScore();

  // Retry solving an incorrect answer inside "오답 노트" tab
  const handleSelectRetryAnswer = (questionId: string, ans: string) => {
    if (incorrectFeedback[questionId]?.solved) return;
    setIncorrectRetries((prev) => ({ ...prev, [questionId]: ans }));
    setIncorrectFeedback((prev) => ({
      ...prev,
      [questionId]: { solved: false, error: false }
    }));
  };

  const handleVerifyRetry = (questionId: string, correctAnswer: string) => {
    const userAnswer = incorrectRetries[questionId];
    if (!userAnswer) return;

    const isCorrect = userAnswer.trim().toLowerCase() === correctAnswer.trim().toLowerCase();

    if (isCorrect) {
      setIncorrectFeedback((prev) => ({
        ...prev,
        [questionId]: { solved: true, error: false }
      }));
      
      // Congratulate and auto-remove from incorrect note list after a pleasant delay
      setTimeout(() => {
        onRemoveIncorrectAnswer(questionId);
      }, 1500);
    } else {
      setIncorrectFeedback((prev) => ({
        ...prev,
        [questionId]: { solved: false, error: true }
      }));
    }
  };

  const handleManualRemoveIncorrect = (questionId: string) => {
    onRemoveIncorrectAnswer(questionId);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8" id="study-set-viewer">
      {/* 1. INTERACTIVE SCREEN (Hidden in print) */}
      <div className="no-print">
        {/* Navigation Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 transition-colors cursor-pointer w-fit font-sans text-sm"
            id="btn-back-to-list"
          >
            <ArrowLeft className="w-4 h-4" />
            보관함 목록으로 돌아가기
          </button>

          {/* Quick Info Box */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenPrintModal}
              id="btn-print-action"
              className="flex items-center gap-2 text-xs bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-700 dark:text-stone-200 px-4 py-2 rounded-xl transition-all cursor-pointer font-medium border border-stone-200 dark:border-stone-700"
            >
              <Printer className="w-4 h-4 text-stone-500 dark:text-stone-400" />
              인쇄물로 출력하기 (PDF)
            </button>
          </div>
        </div>

        {/* Study Set Header Banner */}
        <div className="bg-gradient-to-br from-stone-50 to-stone-100 dark:from-stone-900 dark:to-stone-900/60 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-8 mb-8 shadow-sm">
          <h1 className="font-serif text-2xl md:text-3xl font-bold text-stone-800 dark:text-stone-100 leading-tight mb-3">
            {studySet.title}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs font-sans text-stone-500 dark:text-stone-400">
            <span className="bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-3 py-1 rounded-full">
              카드 {studySet.flashcards.length}장
            </span>
            <span className="bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-3 py-1 rounded-full">
              평가 문제 {studySet.quiz.length}개
            </span>
            {recentScore !== null && (
              <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30 px-3 py-1 rounded-full font-semibold">
                최근 평가: {recentScore}점
              </span>
            )}
            {setIncorrects.length > 0 && (
              <span className="bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border border-rose-100 dark:border-rose-900/30 px-3 py-1 rounded-full font-bold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                복습할 오답 {setIncorrects.length}개
              </span>
            )}
          </div>
        </div>

        {/* Tab Controls */}
        <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-0 sm:border-b sm:border-stone-200 sm:dark:border-stone-800 mb-6 sm:mb-8" id="view-tabs">
          <button
            id="tab-summary"
            onClick={() => setActiveTab("summary")}
            className={`flex items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer py-2.5 px-3 sm:py-3 sm:px-6 rounded-xl sm:rounded-none sm:border-b-2 shrink-0 ${
              activeTab === "summary"
                ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 sm:bg-transparent sm:dark:bg-transparent sm:border-emerald-600 sm:font-bold"
                : "bg-white dark:bg-stone-900 text-stone-500 hover:text-stone-700 dark:text-stone-400 border border-stone-200 dark:border-stone-800 sm:border-transparent sm:bg-transparent sm:dark:bg-transparent"
            }`}
          >
            <FileText className="w-4 h-4" />
            요약 정리
          </button>
          <button
            id="tab-flashcards"
            onClick={() => setActiveTab("flashcards")}
            className={`flex items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer py-2.5 px-3 sm:py-3 sm:px-6 rounded-xl sm:rounded-none sm:border-b-2 shrink-0 ${
              activeTab === "flashcards"
                ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 sm:bg-transparent sm:dark:bg-transparent sm:border-emerald-600 sm:font-bold"
                : "bg-white dark:bg-stone-900 text-stone-500 hover:text-stone-700 dark:text-stone-400 border border-stone-200 dark:border-stone-800 sm:border-transparent sm:bg-transparent sm:dark:bg-transparent"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            플래시카드
          </button>
          <button
            id="tab-quiz"
            onClick={() => setActiveTab("quiz")}
            className={`flex items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer py-2.5 px-3 sm:py-3 sm:px-6 rounded-xl sm:rounded-none sm:border-b-2 shrink-0 ${
              activeTab === "quiz"
                ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 sm:bg-transparent sm:dark:bg-transparent sm:border-emerald-600 sm:font-bold"
                : "bg-white dark:bg-stone-900 text-stone-500 hover:text-stone-700 dark:text-stone-400 border border-stone-200 dark:border-stone-800 sm:border-transparent sm:bg-transparent sm:dark:bg-transparent"
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            복습 퀴즈
          </button>
          <button
            id="tab-incorrect"
            onClick={() => setActiveTab("incorrect")}
            className={`flex items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer py-2.5 px-3 sm:py-3 sm:px-6 rounded-xl sm:rounded-none sm:border-b-2 shrink-0 ${
              activeTab === "incorrect"
                ? "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 sm:bg-transparent sm:dark:bg-transparent sm:border-rose-500 sm:font-bold"
                : "bg-white dark:bg-stone-900 text-stone-500 hover:text-stone-700 dark:text-stone-400 border border-stone-200 dark:border-stone-800 sm:border-transparent sm:bg-transparent sm:dark:bg-transparent"
            }`}
          >
            <AlertCircle className={`w-4 h-4 ${setIncorrects.length > 0 ? "text-rose-500 animate-pulse" : "text-stone-400"}`} />
            오답 노트
            {setIncorrects.length > 0 && (
              <span className="text-[10px] bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold px-1.5 py-0.5 rounded-full ml-1">
                {setIncorrects.length}
              </span>
            )}
          </button>
        </div>

        {/* Content Box */}
        <div className="min-h-[400px]">
          {/* TAB 1: SUMMARY */}
          {activeTab === "summary" && (
            <motion.div
              id="tab-summary-content"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-10 shadow-sm font-serif"
            >
              <div className="flex justify-between items-center mb-6 pb-4 border-b border-stone-100 dark:border-stone-800">
                <h3 className="text-xl font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  핵심 요약 노트
                </h3>
                <span className="text-stone-400 dark:text-stone-500 font-sans text-xs">AI 추출 고효율 키포인트</span>
              </div>

              <ul className="space-y-6 text-stone-700 dark:text-stone-200 text-base leading-relaxed list-none pl-0">
                {studySet.summary.map((point, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 flex items-center justify-center font-mono text-xs font-bold mt-0.5">
                      {i + 1}
                    </span>
                    <p className="flex-grow pt-0.5">{point}</p>
                  </li>
                ))}
              </ul>

              {/* Extra Print Cue Info */}
              <div className="bg-stone-50 dark:bg-stone-950/40 border border-stone-200 dark:border-stone-850 rounded-2xl p-4 mt-10 font-sans text-xs text-stone-500 dark:text-stone-400 leading-relaxed flex items-center gap-3">
                <Printer className="w-8 h-8 text-stone-400 dark:text-stone-500 flex-shrink-0" />
                <p>
                  <strong>프린트 마니아 추천!</strong> 우측 상단의 <strong>&apos;인쇄물로 출력하기&apos;</strong> 버튼을 누르거나 키보드의 <code>Ctrl + P</code>를 누르면, 이 화면 전체가 오프라인 학습지 모양으로 깔끔하게 프린터 용지 규격에 맞춰 출력됩니다.
                </p>
              </div>
            </motion.div>
          )}

          {/* TAB 2: FLASHCARDS */}
          {activeTab === "flashcards" && (
            <motion.div
              id="tab-flashcards-content"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center"
            >
              {/* Card Indicator */}
              <div className="mb-6 flex justify-between items-center w-full max-w-xl font-sans text-sm text-stone-500 dark:text-stone-400">
                <span>카드 {currentCardIndex + 1} / {studySet.flashcards.length}</span>
                <span className="text-xs bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-100/50 dark:border-emerald-900/30">
                  완벽 암기: {totalKnownCards}개
                </span>
              </div>

              {/* Flashcard Box */}
              <div 
                id="flashcard-box"
                onClick={handleCardFlip}
                className="w-full max-w-xl h-[280px] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-sm cursor-pointer p-8 relative flex flex-col justify-between overflow-hidden group hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors select-none"
              >
                {/* Visual Hint Indicator */}
                <span className="absolute top-4 right-4 text-[10px] text-stone-400 dark:text-stone-500 uppercase tracking-widest font-mono font-medium bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  클릭해서 뒤집기
                </span>

                <AnimatePresence mode="wait">
                  {!isFlipped ? (
                    <motion.div
                      key="card-front"
                      initial={{ opacity: 0, rotateY: -15 }}
                      animate={{ opacity: 1, rotateY: 0 }}
                      exit={{ opacity: 0, rotateY: 15 }}
                      transition={{ duration: 0.2 }}
                      className="flex-grow flex flex-col justify-center items-center text-center p-4"
                    >
                      <p className="text-xs text-stone-400 dark:text-stone-500 font-mono tracking-wider uppercase mb-2">QUESTION</p>
                      <h4 className="font-serif text-lg md:text-xl font-semibold text-stone-800 dark:text-stone-100 leading-relaxed max-w-md">
                        {studySet.flashcards[currentCardIndex].question}
                      </h4>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="card-back"
                      initial={{ opacity: 0, rotateY: 15 }}
                      animate={{ opacity: 1, rotateY: 0 }}
                      exit={{ opacity: 0, rotateY: -15 }}
                      transition={{ duration: 0.2 }}
                      className="flex-grow flex flex-col justify-center items-center text-center p-4"
                    >
                      <p className="text-xs text-emerald-500 dark:text-emerald-400 font-mono tracking-wider uppercase mb-2">ANSWER</p>
                      <h4 className="font-serif text-lg md:text-xl font-medium text-emerald-800 dark:text-emerald-300 leading-relaxed max-w-md">
                        {studySet.flashcards[currentCardIndex].answer}
                      </h4>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Card footer controls */}
                <div className="flex justify-between items-center font-sans text-xs text-stone-400 dark:text-stone-500 pt-4 border-t border-stone-100 dark:border-stone-800">
                  <span>질문을 소리내어 대답해 보고 뒤집어 보세요.</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium font-serif">나의 복습 메이트</span>
                </div>
              </div>

              {/* Memory Retention Buttons */}
              <div className="mt-8 flex gap-4 w-full max-w-xl">
                <button
                  id="btn-mark-practice"
                  onClick={() => handleCardFeedback("practice")}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-stone-200 dark:border-stone-800 transition-all font-medium cursor-pointer text-sm ${
                    cardFeedback[currentCardIndex] === "practice"
                      ? "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-900 text-amber-700 dark:text-amber-400 font-semibold"
                      : "bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
                  }`}
                >
                  <ThumbsDown className="w-4 h-4 text-amber-500" />
                  헷갈려요 (복습 필요)
                </button>
                <button
                  id="btn-mark-known"
                  onClick={() => handleCardFeedback("known")}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-stone-200 dark:border-stone-800 transition-all font-medium cursor-pointer text-sm ${
                    cardFeedback[currentCardIndex] === "known"
                      ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 font-semibold"
                      : "bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
                  }`}
                >
                  <ThumbsUp className="w-4 h-4 text-emerald-500" />
                  알겠어요 (암기 완료)
                </button>
              </div>

              {/* Navigation Controls */}
              <div className="mt-8 flex items-center justify-center gap-6 w-full max-w-xl">
                <button
                  id="btn-prev-card"
                  onClick={() => {
                    if (currentCardIndex > 0) {
                      setIsFlipped(false);
                      setCurrentCardIndex((prev) => prev - 1);
                    }
                  }}
                  disabled={currentCardIndex === 0}
                  className="p-2.5 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors text-stone-600 dark:text-stone-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                
                <button
                  id="btn-reset-cards"
                  onClick={resetFlashcards}
                  className="text-xs font-sans text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:hover:text-stone-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  전체 학습 초기화
                </button>

                <button
                  id="btn-next-card"
                  onClick={() => {
                    if (currentCardIndex < studySet.flashcards.length - 1) {
                      setIsFlipped(false);
                      setCurrentCardIndex((prev) => prev + 1);
                    }
                  }}
                  disabled={currentCardIndex === studySet.flashcards.length - 1}
                  className="p-2.5 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors text-stone-600 dark:text-stone-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB 3: QUIZ */}
          {activeTab === "quiz" && (
            <motion.div id="tab-quiz-content" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {!quizStarted ? (
                /* Quiz Intro Card */
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-sm">
                  <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400 mx-auto mb-6">
                    <CheckSquare className="w-8 h-8" />
                  </div>
                  <h3 className="font-serif text-xl font-bold text-stone-800 dark:text-stone-100 mb-2">복습 진단 테스트</h3>
                  <p className="text-stone-500 dark:text-stone-400 font-sans text-sm max-w-md mx-auto mb-8 leading-relaxed">
                    인쇄물의 핵심 부분만 골라 AI가 맞춤 제작한 진단 퀴즈입니다. 
                    객관식, 참/거짓, 빈칸 채우기 등 다양한 질문으로 여러분의 기억을 탄탄하게 잡아 드립니다.
                  </p>
                  
                  <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto mb-8 text-left text-xs font-mono bg-stone-50 dark:bg-stone-950/50 p-4 border border-stone-200 dark:border-stone-800 rounded-xl">
                    <div>
                      <p className="text-stone-400 dark:text-stone-500">문항 수</p>
                      <p className="font-bold text-stone-700 dark:text-stone-300 text-sm">{studySet.quiz.length} 문제</p>
                    </div>
                    <div>
                      <p className="text-stone-400 dark:text-stone-500">학습 목적</p>
                      <p className="font-bold text-stone-700 dark:text-stone-300 text-sm">개념 진단 & 장기 기억</p>
                    </div>
                  </div>

                  <button
                    id="btn-start-quiz"
                    onClick={startQuiz}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-3 rounded-xl font-medium shadow-sm hover:shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                  >
                    퀴즈 시작하기
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ) : quizCompleted ? (
                /* Quiz Complete Result Sheet */
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-sm">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle className="w-8 h-8" />
                  </div>
                  <h3 className="font-serif text-2xl font-bold text-stone-800 dark:text-stone-100 mb-2">평가 완료!</h3>
                  <p className="text-stone-500 dark:text-stone-400 text-sm mb-6">모든 복습 문제를 풀어보았습니다. 성적은 보관함에 즉시 동기화됩니다.</p>
                  
                  {/* Score Board */}
                  <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-2xl p-6 max-w-xs mx-auto mb-8">
                    <p className="text-stone-500 dark:text-stone-400 text-xs font-mono uppercase tracking-wider">최종 맞춘 점수</p>
                    <p className="text-4xl font-bold text-emerald-800 dark:text-emerald-400 font-serif my-2">
                      {quizScore} <span className="text-stone-400 text-lg font-sans">/ {studySet.quiz.length}</span>
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      정답률 {Math.round((quizScore / studySet.quiz.length) * 100)}%
                    </p>
                  </div>

                  {setIncorrects.length > 0 && (
                    <div className="mb-8 p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-150 dark:border-rose-900/40 rounded-2xl text-rose-800 dark:text-rose-400 text-sm max-w-md mx-auto leading-relaxed flex items-center gap-3">
                      <AlertCircle className="w-5 h-5 flex-shrink-0" />
                      <p className="text-left font-sans">
                        틀린 <strong>오답 문제 {setIncorrects.length}개</strong>가 오답 노트 탭에 임시 등록되었습니다. 오답 노트를 활용해 집중 복습해보세요!
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                      onClick={startQuiz}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm text-sm font-sans"
                    >
                      <RefreshCw className="w-4 h-4" />
                      다시 풀기
                    </button>
                    <button
                      onClick={() => {
                        setQuizStarted(false);
                        setActiveTab("incorrect");
                      }}
                      className="px-6 py-2.5 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 font-medium rounded-xl transition-colors cursor-pointer text-sm font-sans"
                    >
                      오답 노트 바로가기 ({setIncorrects.length})
                    </button>
                  </div>
                </div>
              ) : (
                /* Active Quiz Step */
                <div className="max-w-2xl mx-auto">
                  {/* Progress Line */}
                  <div className="flex justify-between items-center font-sans text-xs text-stone-400 dark:text-stone-500 mb-4">
                    <span>문제 {currentQuestionIndex + 1} of {studySet.quiz.length}</span>
                    <span className="font-mono">진행률 {Math.round(((currentQuestionIndex + 1) / studySet.quiz.length) * 100)}%</span>
                  </div>
                  
                  <div className="w-full bg-stone-100 dark:bg-stone-800 h-1.5 rounded-full mb-8 overflow-hidden">
                    <div 
                      className="bg-emerald-600 h-1.5 transition-all duration-300" 
                      style={{ width: `${((currentQuestionIndex + 1) / studySet.quiz.length) * 100}%` }}
                    ></div>
                  </div>

                  {/* Question Box */}
                  <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-8 shadow-sm">
                    {/* Question Type Tag */}
                    <span className="inline-block text-[10px] uppercase font-mono font-bold tracking-wider bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 px-2 py-0.5 rounded-md mb-4">
                      {studySet.quiz[currentQuestionIndex].type === "multiple-choice" && "객관식 선택"}
                      {studySet.quiz[currentQuestionIndex].type === "true-false" && "참 / 거짓 진단"}
                      {studySet.quiz[currentQuestionIndex].type === "fill-blank" && "빈칸 채우기"}
                    </span>

                    <h4 className="font-serif text-lg font-bold text-stone-800 dark:text-stone-100 leading-relaxed mb-6">
                      {studySet.quiz[currentQuestionIndex].question}
                    </h4>

                    {/* Question input areas based on type */}
                    {studySet.quiz[currentQuestionIndex].type === "multiple-choice" && (
                      <div className="space-y-3" id="quiz-options-group">
                        {studySet.quiz[currentQuestionIndex].options?.map((option, idx) => {
                          const isSelected = selectedAnswer === option;
                          const isCorrectAns = option.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase();
                          
                          let btnClass = "w-full text-left p-4 rounded-xl border font-sans text-sm transition-all cursor-pointer flex justify-between items-center ";
                          
                          if (isAnswerSubmitted) {
                            if (isCorrectAns) {
                              btnClass += "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-900 text-green-800 dark:text-green-300 font-medium";
                            } else if (isSelected) {
                              btnClass += "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300";
                            } else {
                              btnClass += "bg-stone-25 dark:bg-stone-900 border-stone-100 dark:border-stone-850 text-stone-400 dark:text-stone-600 opacity-60";
                            }
                          } else {
                            if (isSelected) {
                              btnClass += "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-600 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-medium";
                            } else {
                              btnClass += "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 hover:border-stone-300 dark:hover:border-stone-700 text-stone-700 dark:text-stone-300";
                            }
                          }

                          return (
                            <button
                              key={idx}
                              id={`option-btn-${idx}`}
                              onClick={() => handleSelectAnswer(option)}
                              disabled={isAnswerSubmitted}
                              className={btnClass}
                            >
                              <span>{idx + 1}. {option}</span>
                              {isAnswerSubmitted && isCorrectAns && (
                                <span className="text-green-600 dark:text-green-400 text-xs font-bold font-sans">정답</span>
                              )}
                              {isAnswerSubmitted && isSelected && !isCorrectAns && (
                                <span className="text-red-600 dark:text-red-400 text-xs font-bold font-sans">오답</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {studySet.quiz[currentQuestionIndex].type === "true-false" && (
                      <div className="grid grid-cols-2 gap-4" id="quiz-tf-group">
                        {["True", "False"].map((tfValue, idx) => {
                          const koTf = tfValue === "True" ? "참 (그렇다)" : "거짓 (아니다)";
                          const isSelected = selectedAnswer === tfValue;
                          const isCorrectAns = tfValue.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase();
                          
                          let btnClass = "p-5 rounded-xl border text-center font-sans font-bold text-sm transition-all cursor-pointer ";
                          
                          if (isAnswerSubmitted) {
                            if (isCorrectAns) {
                              btnClass += "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-900 text-green-800 dark:text-green-300";
                            } else if (isSelected) {
                              btnClass += "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300";
                            } else {
                              btnClass += "bg-stone-25 dark:bg-stone-900 border-stone-100 dark:border-stone-850 text-stone-400 dark:text-stone-600 opacity-60";
                            }
                          } else {
                            if (isSelected) {
                              btnClass += "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-600 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300";
                            } else {
                              btnClass += "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 hover:border-stone-300 dark:hover:border-stone-700 text-stone-700 dark:text-stone-300";
                            }
                          }

                          return (
                            <button
                              key={idx}
                              id={`tf-btn-${tfValue}`}
                              onClick={() => handleSelectAnswer(tfValue)}
                              disabled={isAnswerSubmitted}
                              className={btnClass}
                            >
                              <p className="text-base">{koTf}</p>
                              {isAnswerSubmitted && isCorrectAns && <span className="text-xs text-green-600 dark:text-green-400 font-bold font-sans block mt-1">정답</span>}
                              {isAnswerSubmitted && isSelected && !isCorrectAns && <span className="text-xs text-red-600 dark:text-red-400 font-bold font-sans block mt-1">오답</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {studySet.quiz[currentQuestionIndex].type === "fill-blank" && (
                      <div className="space-y-4" id="quiz-fill-group">
                        <div className="relative">
                          <input
                            type="text"
                            placeholder="이곳에 정답 키워드를 적어주세요..."
                            value={selectedAnswer || ""}
                            onChange={(e) => handleSelectAnswer(e.target.value)}
                            disabled={isAnswerSubmitted}
                            className={`w-full p-4 border rounded-xl font-sans text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                              isAnswerSubmitted
                                ? selectedAnswer?.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase()
                                  ? "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-900 text-green-800 dark:text-green-300 font-semibold"
                                  : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300 font-semibold"
                                : "bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 focus:border-emerald-600 text-stone-800 dark:text-stone-100"
                            }`}
                          />
                        </div>

                        {isAnswerSubmitted && (
                          <div className="p-3 bg-stone-50 dark:bg-stone-950/50 border border-stone-100 dark:border-stone-800 rounded-xl text-xs flex justify-between">
                            <span className="text-stone-500 dark:text-stone-400">모범 답안:</span>
                            <span className="font-bold text-stone-800 dark:text-stone-200 font-mono">{studySet.quiz[currentQuestionIndex].correctAnswer}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Submit / Action button inside card */}
                    <div className="mt-8 pt-6 border-t border-stone-100 dark:border-stone-800 flex justify-end">
                      {!isAnswerSubmitted ? (
                        <button
                          id="btn-submit-answer"
                          onClick={handleSubmitAnswer}
                          disabled={!selectedAnswer}
                          className="bg-stone-850 hover:bg-stone-950 dark:bg-stone-200 dark:hover:bg-stone-100 dark:text-stone-950 disabled:bg-stone-200 dark:disabled:bg-stone-800 disabled:text-stone-400 dark:disabled:text-stone-600 disabled:cursor-not-allowed text-white font-medium text-xs px-5 py-2.5 rounded-xl transition-all cursor-pointer shadow-sm font-sans"
                        >
                          정답 제출하기
                        </button>
                      ) : (
                        <button
                          id="btn-next-question"
                          onClick={handleNextQuestion}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-5 py-2.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 shadow-sm animate-pulse font-sans"
                        >
                          {currentQuestionIndex === studySet.quiz.length - 1 ? "최종 채점 확인" : "다음 문제로"}
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Feedback Explanation Sheet */}
                  <AnimatePresence>
                    {isAnswerSubmitted && (
                      <motion.div
                        id="quiz-explanation-panel"
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 15 }}
                        className={`mt-6 border p-6 rounded-3xl ${
                          selectedAnswer?.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase()
                            ? "bg-green-50/50 dark:bg-green-950/20 border-green-200 dark:border-green-900/40 text-green-900 dark:text-green-300"
                            : "bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-900 dark:text-red-300"
                        }`}
                      >
                        <div className="flex gap-2.5 items-start mb-2">
                          {selectedAnswer?.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase() ? (
                            <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                          )}
                          <p className="font-serif font-bold text-sm">
                            {selectedAnswer?.trim().toLowerCase() === studySet.quiz[currentQuestionIndex].correctAnswer.trim().toLowerCase()
                              ? "탁월합니다! 정답입니다."
                              : "아쉽지만 틀렸습니다. 다시 기억해봅시다."}
                          </p>
                        </div>
                        <p className="text-xs leading-relaxed opacity-90 pl-7 font-sans">
                          {studySet.quiz[currentQuestionIndex].explanation}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 4: INCORRECT ANSWERS NOTEBOOK */}
          {activeTab === "incorrect" && (
            <motion.div
              id="tab-incorrect-content"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-3xl mx-auto space-y-6"
            >
              <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-serif font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-rose-500" />
                    나의 오답노트
                  </h3>
                  <p className="text-stone-500 dark:text-stone-400 text-xs mt-1 font-sans">
                    틀렸던 개념 진단 퀴즈 문제들만 따로 보관하여 완벽해질 때까지 재학습하는 특별 오답 공간입니다.
                  </p>
                </div>
                <span className="text-xs font-mono px-3 py-1 bg-stone-100 dark:bg-stone-800 rounded-full text-stone-600 dark:text-stone-400 font-bold">
                  미완료 오답: {setIncorrects.length}개
                </span>
              </div>

              {setIncorrects.length === 0 ? (
                <div className="border border-stone-200 dark:border-stone-800 rounded-3xl p-12 text-center bg-white dark:bg-stone-900/50">
                  <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8" />
                  </div>
                  <h4 className="font-serif text-lg font-bold text-stone-800 dark:text-stone-200 mb-2">
                    틀린 문제가 없습니다!
                  </h4>
                  <p className="text-stone-500 dark:text-stone-400 text-sm max-w-sm mx-auto leading-relaxed">
                    복습 진단 퀴즈에서 완벽하게 전 문항을 통과하셨거나, 오답을 모두 훌륭하게 해결하셨습니다. 아주 멋진 성과입니다! 🌟
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {setIncorrects.map((item, index) => {
                    const hasSelected = !!incorrectRetries[item.questionId];
                    const selectedValue = incorrectRetries[item.questionId];
                    const isSolved = incorrectFeedback[item.questionId]?.solved;
                    const isError = incorrectFeedback[item.questionId]?.error;

                    return (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.25, delay: index * 0.05 }}
                        className={`border rounded-2xl p-6 bg-white dark:bg-stone-900 transition-all ${
                          isSolved
                            ? "border-green-300 dark:border-green-800 bg-green-25/10"
                            : isError
                            ? "border-red-300 dark:border-red-950 bg-red-25/10"
                            : "border-stone-200 dark:border-stone-800"
                        }`}
                      >
                        {/* Title and Top Actions */}
                        <div className="flex justify-between items-start gap-4 mb-4">
                          <span className="text-[10px] uppercase font-mono font-bold tracking-wider px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-stone-700">
                            오답 문항 {index + 1}
                          </span>
                          <button
                            onClick={() => handleManualRemoveIncorrect(item.questionId)}
                            className="text-stone-400 hover:text-stone-600 dark:text-stone-500 dark:hover:text-stone-300 text-xs flex items-center gap-1 cursor-pointer underline decoration-dotted font-sans"
                            title="다 외웠거나 보관함에서 삭제하고 싶을 때"
                          >
                            <X className="w-3.5 h-3.5" />
                            오답 제외
                          </button>
                        </div>

                        {/* Question Text */}
                        <h4 className="font-serif text-base font-bold text-stone-800 dark:text-stone-100 leading-relaxed mb-4">
                          {item.questionText}
                        </h4>

                        {/* Mistakes History Alert Row */}
                        <div className="mb-5 p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-400 text-xs flex items-center gap-2 border border-rose-100/50 dark:border-rose-950/30">
                          <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                          <span className="font-sans leading-relaxed">
                            이전 퀴즈에서 내가 제출한 오답: <strong>{item.userAnswer}</strong>
                          </span>
                        </div>

                        {/* Options Input retry rendering based on question properties */}
                        {item.options && item.options.length > 0 ? (
                          /* Multiple Choice retry */
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
                            {item.options.map((opt, oIdx) => {
                              const isChecked = selectedValue === opt;
                              const isCorrect = opt.trim().toLowerCase() === item.correctAnswer.trim().toLowerCase();

                              let optClass = "p-3 rounded-lg text-left text-xs font-sans border transition-colors cursor-pointer flex justify-between items-center ";
                              if (isSolved) {
                                if (isCorrect) {
                                  optClass += "bg-green-50 dark:bg-green-950/40 border-green-300 text-green-800 dark:text-green-300 font-bold";
                                } else {
                                  optClass += "bg-stone-50 dark:bg-stone-900 border-stone-100 text-stone-400 opacity-50";
                                }
                              } else {
                                if (isChecked) {
                                  optClass += "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-medium";
                                } else {
                                  optClass += "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:bg-stone-50 text-stone-700 dark:text-stone-300";
                                }
                              }

                              return (
                                <button
                                  key={oIdx}
                                  disabled={isSolved}
                                  onClick={() => handleSelectRetryAnswer(item.questionId, opt)}
                                  className={optClass}
                                >
                                  <span>{oIdx + 1}. {opt}</span>
                                  {isSolved && isCorrect && <Check className="w-4 h-4 text-green-600 dark:text-green-400" />}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          /* Short Answer / Blank / TF text field retry */
                          <div className="mb-5 space-y-3">
                            <input
                              type="text"
                              disabled={isSolved}
                              placeholder="알맞은 복습 정답을 적어보세요..."
                              value={selectedValue || ""}
                              onChange={(e) => handleSelectRetryAnswer(item.questionId, e.target.value)}
                              className={`w-full p-3 text-xs border rounded-xl font-sans focus:outline-none ${
                                isSolved
                                  ? "bg-green-50 dark:bg-green-950/40 border-green-300 text-green-800 dark:text-green-300 font-bold"
                                  : "bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-100 focus:border-emerald-500"
                              }`}
                            />
                            {isSolved && (
                              <div className="text-[11px] text-green-700 dark:text-green-400 flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" />
                                정답입니다! 이 질문은 오답노트 보관함에서 정비 완료되어 자동 제외됩니다.
                              </div>
                            )}
                          </div>
                        )}

                        {/* Interactive Solve Buttons */}
                        <div className="flex items-center justify-between gap-4 pt-4 border-t border-stone-100 dark:border-stone-800 flex-wrap">
                          <p className="text-[10px] text-stone-400 dark:text-stone-500 max-w-sm leading-relaxed">
                            💡 오답을 해결하고 다시 풀어보기 통과 시, 이 오답 문항은 완벽 학습 처리되어 보관함에서 지워집니다.
                          </p>

                          {!isSolved && (
                            <button
                              disabled={!selectedValue}
                              onClick={() => handleVerifyRetry(item.questionId, item.correctAnswer)}
                              className="px-4 py-2 text-xs font-semibold bg-stone-800 hover:bg-stone-900 dark:bg-stone-200 dark:hover:bg-stone-100 text-white dark:text-stone-900 disabled:bg-stone-200 dark:disabled:bg-stone-800 disabled:text-stone-400 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer font-sans"
                            >
                              <RefreshCw className="w-3 h-3" />
                              다시 풀기 검사
                            </button>
                          )}
                        </div>

                        {/* Interactive incorrect retry error alerts */}
                        {isError && (
                          <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-400 rounded-xl text-xs flex items-center gap-2 border border-red-100 dark:border-red-900/30 animate-shake">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>아직 기억이 완벽하지 않아요! 정답이 아니니 다시 생각해보거나 아래 AI 해설을 정독해보세요.</span>
                          </div>
                        )}

                        {/* AI Explanation Accordion inside incorrect notebook cards */}
                        <div className="mt-4 p-4 bg-stone-50 dark:bg-stone-950/40 border border-stone-100 dark:border-stone-800 rounded-xl text-xs text-stone-600 dark:text-stone-300">
                          <p className="font-semibold text-stone-700 dark:text-stone-200 mb-1 flex items-center gap-1">
                            <span>💡</span> AI 맞춤형 복습 가이드 해설
                          </p>
                          <p className="leading-relaxed leading-relaxed mt-1 font-sans opacity-95">
                            {item.explanation}
                          </p>
                          <p className="mt-2 text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                            * 올바른 정답: {item.correctAnswer}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* 2. PRINT-READY PREVIEW ALERT */}
      {showPrintModeAlert && (
        <div className="no-print fixed top-5 left-1/2 -translate-x-1/2 bg-stone-950 text-stone-100 text-xs px-5 py-3 rounded-xl shadow-2xl z-50 flex items-center gap-2 border border-stone-800">
          <Printer className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span>브라우저 인쇄 모드를 열고 있습니다. 최적화된 학습지 서식으로 자동 로드됩니다!</span>
        </div>
      )}

      {/* 3. PRINT-ONLY COMPONENT (1 A4 page per tab section) */}
      {(() => {
        const summaryCharCount = studySet.summary.join("").length;
        const isDenseSummary = studySet.summary.length > 7 || summaryCharCount > 950;

        const flashcardCharCount = studySet.flashcards.reduce(
          (acc, fc) => acc + fc.question.length + fc.answer.length,
          0
        );
        const isDenseFlashcards = studySet.flashcards.length > 8 || flashcardCharCount > 950;

        const quizCharCount = studySet.quiz.reduce(
          (acc, q) => acc + q.question.length + (q.options?.join("").length || 0),
          0
        );
        const isDenseQuiz = studySet.quiz.length > 6 || quizCharCount > 850;
        const useTwoColQuiz = studySet.quiz.length > 8 || quizCharCount > 1350;

        const answersCharCount = studySet.quiz.reduce(
          (acc, q) => acc + q.correctAnswer.length + q.explanation.length + q.question.length,
          0
        );
        const useTwoColAnswers = studySet.quiz.length > 5 || answersCharCount > 950;

        const incorrectCharCount = setIncorrects.reduce(
          (acc, item) => acc + item.questionText.length + item.explanation.length + item.correctAnswer.length,
          0
        );
        const useTwoColIncorrect = setIncorrects.length > 4 || incorrectCharCount > 850;

        const formattedDate = new Date(studySet.createdAt).toLocaleDateString();

        return (
          <div className="print-only hidden font-serif bg-white text-stone-900" id="print-sheet">
            {/* PAGE 1: Summary */}
            {printConfig.includeSummary && (
              <section className="print-a4-page p-2">
                <div className="border-b-2 border-stone-900 pb-2 mb-3 flex items-end justify-between gap-4 shrink-0">
                  <div>
                    <p className="text-[8.5pt] font-mono uppercase tracking-wider text-stone-500">
                      나의 복습 메이트 • A4 학습 워크시트
                    </p>
                    <h1 className="text-[15pt] font-extrabold tracking-tight leading-tight text-stone-900">
                      I. 핵심 요약 정리
                    </h1>
                    <p className="text-[10pt] font-semibold text-stone-600 mt-0.5 truncate max-w-[130mm]">
                      {studySet.title}
                    </p>
                  </div>
                  <div className="text-[8.5pt] font-mono text-stone-600 text-right shrink-0 border border-stone-300 px-2.5 py-1 rounded">
                    <div>작성일: {formattedDate}</div>
                    <div>항목 수: {studySet.summary.length}개</div>
                  </div>
                </div>

                <div className="print-card border border-stone-300 rounded-xl p-4 flex-1 flex flex-col justify-between overflow-hidden">
                  <ol
                    className={`list-decimal pl-5 flex-1 ${
                      isDenseSummary
                        ? "space-y-2 text-[9.5pt] leading-snug"
                        : "space-y-3 text-[10.5pt] leading-relaxed"
                    }`}
                  >
                    {studySet.summary.map((pt, idx) => {
                      const hasColon = pt.includes(":");
                      return (
                        <li key={idx} className="pl-1">
                          {hasColon ? (
                            <>
                              <strong>{pt.split(":")[0]}:</strong> {pt.split(":").slice(1).join(":")}
                            </>
                          ) : (
                            pt
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="pt-2 mt-2 border-t border-stone-200 flex justify-between text-[8pt] font-sans text-stone-400 shrink-0">
                    <span>핵심 개념을 소리 내어 설명해 보며 기억을 점검하세요.</span>
                    <span>1 / Summary</span>
                  </div>
                </div>
              </section>
            )}

            {/* PAGE 2: Flashcards (Pocket printable design, 1 A4 sheet) */}
            {printConfig.includeFlashcards && (
              <section className="print-a4-page p-2">
                <div className="border-b-2 border-stone-900 pb-2 mb-2.5 flex items-end justify-between gap-4 shrink-0">
                  <div>
                    <p className="text-[8.5pt] font-mono uppercase tracking-wider text-stone-500">
                      나의 복습 메이트 • 휴대용 암기 카드
                    </p>
                    <h1 className="text-[15pt] font-extrabold tracking-tight leading-tight text-stone-900">
                      II. 액티브 리콜 플래시카드
                    </h1>
                    <p className="text-[9pt] text-stone-500 mt-0.5">
                      ※ 점선을 따라 오려 앞면(Q)과 뒷면(A)을 접어 사용하세요. ({studySet.title})
                    </p>
                  </div>
                  <div className="text-[8.5pt] font-mono text-stone-600 text-right shrink-0 border border-stone-300 px-2.5 py-1 rounded">
                    <div>작성일: {formattedDate}</div>
                    <div>카드: {studySet.flashcards.length}장</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 flex-1 auto-rows-fr overflow-hidden">
                  {studySet.flashcards.map((fc, idx) => (
                    <div
                      key={idx}
                      className={`border border-dashed border-stone-400 rounded-lg flex flex-col justify-between bg-stone-50/10 overflow-hidden ${
                        isDenseFlashcards ? "p-2.5" : "p-3"
                      }`}
                    >
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[7.5pt] font-mono text-stone-400 font-bold uppercase tracking-wider">
                            CARD {idx + 1}
                          </span>
                          <span className="text-[7.5pt] text-stone-400">✂️ 자르기</span>
                        </div>
                        <p
                          className={`font-bold text-stone-900 leading-snug ${
                            isDenseFlashcards ? "text-[8.5pt]" : "text-[9.5pt]"
                          }`}
                        >
                          Q. {fc.question}
                        </p>
                      </div>
                      <div className="mt-1.5 pt-1.5 border-t border-dotted border-stone-300">
                        <p
                          className={`text-stone-700 font-medium leading-snug ${
                            isDenseFlashcards ? "text-[8pt]" : "text-[9pt]"
                          }`}
                        >
                          <span className="text-emerald-700 font-extrabold mr-1">A.</span>
                          {fc.answer}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* PAGE 3: Quiz Paper (1 A4 sheet) */}
            {printConfig.includeQuiz && (
              <section className="print-a4-page p-2">
                <div className="border-b-2 border-stone-900 pb-2 mb-2.5 flex items-end justify-between gap-4 shrink-0">
                  <div>
                    <p className="text-[8.5pt] font-mono uppercase tracking-wider text-stone-500">
                      나의 복습 메이트 • 성취도 진단 평가지
                    </p>
                    <h1 className="text-[15pt] font-extrabold tracking-tight leading-tight text-stone-900">
                      III. 복습 진단 퀴즈
                    </h1>
                    <p className="text-[9.5pt] font-semibold text-stone-600 mt-0.5 truncate max-w-[115mm]">
                      {studySet.title}
                    </p>
                  </div>
                  <div className="text-[8pt] font-mono text-stone-600 shrink-0 border border-stone-300 px-2.5 py-1 rounded space-y-0.5">
                    <div>작성일: {formattedDate}</div>
                    <div>성명: ______________ | 점수: ____ / {studySet.quiz.length}</div>
                  </div>
                </div>

                <div className="print-card border border-stone-300 rounded-xl p-3.5 flex-1 flex flex-col justify-between overflow-hidden">
                  <div
                    className={
                      useTwoColQuiz
                        ? "grid grid-cols-2 gap-x-5 gap-y-2.5 text-[8.5pt] leading-snug"
                        : isDenseQuiz
                        ? "space-y-2.5 text-[9pt] leading-snug"
                        : "space-y-3.5 text-[10pt] leading-normal"
                    }
                  >
                    {studySet.quiz.map((q: QuizQuestion, i: number) => (
                      <div key={q.id} className="break-inside-avoid">
                        <p className="font-bold mb-1 text-stone-900">
                          {i + 1}. {q.question}
                        </p>

                        {q.type === "multiple-choice" && (
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 pl-3 text-[0.92em]">
                            {q.options?.map((opt, oIdx) => (
                              <span key={oIdx} className="flex items-start gap-1.5">
                                <span className="w-2.5 h-2.5 border border-stone-600 inline-block mt-1 shrink-0"></span>
                                <span>
                                  {oIdx + 1}) {opt}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}

                        {q.type === "true-false" && (
                          <div className="flex gap-5 pl-3 text-[0.92em]">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 border border-stone-600 inline-block"></span>
                              참 (True)
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 border border-stone-600 inline-block"></span>
                              거짓 (False)
                            </span>
                          </div>
                        )}

                        {q.type === "fill-blank" && (
                          <div className="pl-3 mt-1 text-[0.92em]">
                            <span className="text-stone-500">
                              정답: ________________________________________
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 mt-2 border-t border-stone-200 flex justify-between text-[8pt] font-sans text-stone-400 shrink-0">
                    <span>※ 각 문항의 빈칸을 채우거나 알맞은 보기를 선택하세요.</span>
                    <span>Quiz Sheet</span>
                  </div>
                </div>
              </section>
            )}

            {/* PAGE 4: Answer Key (1 A4 sheet) */}
            {printConfig.includeAnswers && (
              <section className="print-a4-page p-2">
                <div className="border-b-2 border-stone-900 pb-2 mb-2.5 flex items-end justify-between gap-4 shrink-0">
                  <div>
                    <p className="text-[8.5pt] font-mono uppercase tracking-wider text-emerald-700">
                      나의 복습 메이트 • 채점 및 해설지
                    </p>
                    <h1 className="text-[15pt] font-extrabold tracking-tight leading-tight text-emerald-900">
                      IV. 정답 가이드 & 상세 해설
                    </h1>
                    <p className="text-[9.5pt] font-semibold text-stone-600 mt-0.5 truncate max-w-[125mm]">
                      {studySet.title}
                    </p>
                  </div>
                  <div className="text-[8.5pt] font-mono text-stone-600 text-right shrink-0 border border-stone-300 px-2.5 py-1 rounded">
                    <div>작성일: {formattedDate}</div>
                    <div>총 {studySet.quiz.length}문항</div>
                  </div>
                </div>

                <div className="print-card border border-stone-300 rounded-xl p-3.5 flex-1 overflow-hidden">
                  <div
                    className={
                      useTwoColAnswers
                        ? "grid grid-cols-2 gap-x-4 gap-y-2.5 text-[8.5pt] leading-snug"
                        : "space-y-3 text-[9.5pt] leading-snug"
                    }
                  >
                    {studySet.quiz.map((q: QuizQuestion, i: number) => (
                      <div
                        key={q.id}
                        className="border-b border-stone-200 pb-2 last:border-0 break-inside-avoid"
                      >
                        <p className="font-bold text-stone-900">
                          {i + 1}번 정답:{" "}
                          <span className="text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-mono font-bold">
                            {q.correctAnswer}
                          </span>
                        </p>
                        <p className="text-stone-500 italic mt-0.5 text-[0.9em] line-clamp-2">
                          문제: {q.question}
                        </p>
                        <p className="text-stone-700 mt-0.5">
                          <strong>해설:</strong> {q.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* PAGE 5: Incorrect Answer Notebook (Optional, 1 A4 sheet) */}
            {printConfig.includeIncorrect && setIncorrects.length > 0 && (
              <section className="print-a4-page p-2">
                <div className="border-b-2 border-stone-900 pb-2 mb-2.5 flex items-end justify-between gap-4 shrink-0">
                  <div>
                    <p className="text-[8.5pt] font-mono uppercase tracking-wider text-rose-600">
                      나의 복습 메이트 • 집중 복습 노트
                    </p>
                    <h1 className="text-[15pt] font-extrabold tracking-tight leading-tight text-rose-900">
                      V. 나의 오답 노트
                    </h1>
                    <p className="text-[9.5pt] font-semibold text-stone-600 mt-0.5 truncate max-w-[125mm]">
                      {studySet.title}
                    </p>
                  </div>
                  <div className="text-[8.5pt] font-mono text-stone-600 text-right shrink-0 border border-stone-300 px-2.5 py-1 rounded">
                    <div>작성일: {formattedDate}</div>
                    <div>오답: {setIncorrects.length}문항</div>
                  </div>
                </div>

                <div className="print-card border border-stone-300 rounded-xl p-3.5 flex-1 overflow-hidden">
                  <div
                    className={
                      useTwoColIncorrect
                        ? "grid grid-cols-2 gap-x-4 gap-y-2.5 text-[8.5pt] leading-snug"
                        : "space-y-3 text-[9.5pt] leading-snug"
                    }
                  >
                    {setIncorrects.map((item, idx) => (
                      <div
                        key={item.id}
                        className="border border-stone-200 rounded-lg p-2.5 break-inside-avoid bg-stone-50/30"
                      >
                        <p className="font-bold text-stone-900 mb-1">
                          오답 {idx + 1}. {item.questionText}
                        </p>
                        <p className="text-rose-700 text-[0.9em]">
                          • 내가 쓴 답: <span className="line-through">{item.userAnswer}</span>
                        </p>
                        <p className="text-emerald-800 font-bold text-[0.9em]">
                          • 정답: {item.correctAnswer}
                        </p>
                        <p className="text-stone-700 mt-1 text-[0.9em]">
                          <strong>해설:</strong> {item.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* 4. PRINT CUSTOMIZATION DIALOG MODAL */}
      <AnimatePresence>
        {showPrintModal && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPrintModal(false)}
              className="absolute inset-0 bg-stone-950/40 backdrop-blur-xs"
            ></motion.div>

            {/* Modal Body */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative z-10 space-y-6 overflow-hidden"
              id="print-config-modal"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-xl">
                    <Printer className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-bold text-stone-800 dark:text-stone-100">
                      PDF 인쇄 / 파일 내보내기 설정
                    </h3>
                    <p className="text-stone-400 dark:text-stone-500 text-[11px] font-sans mt-0.5">
                      선택한 각 탭의 내용이 깔끔하게 A4 용지 1장씩에 맞춰 출력됩니다.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-400 hover:text-stone-750 dark:hover:text-stone-200 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Checkbox Config Options */}
              <div className="space-y-3 py-1">
                {/* 1. Summary */}
                <label className="flex items-start gap-3 p-3 rounded-2xl border border-stone-150 dark:border-stone-850 hover:bg-stone-50/50 dark:hover:bg-stone-950/20 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={printConfig.includeSummary}
                    onChange={(e) => setPrintConfig({ ...printConfig, includeSummary: e.target.checked })}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-stone-750 dark:text-stone-200 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                      핵심 요약노트 정리집 포함 (A4 1장)
                    </span>
                    <p className="text-[10px] text-stone-400 dark:text-stone-500 mt-0.5">
                      공부한 내용의 핵심 요점과 키워드를 A4 1장 분량으로 깔끔하게 출력합니다.
                    </p>
                  </div>
                </label>

                {/* 2. Flashcards */}
                <label className="flex items-start gap-3 p-3 rounded-2xl border border-stone-150 dark:border-stone-850 hover:bg-stone-50/50 dark:hover:bg-stone-950/20 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={printConfig.includeFlashcards}
                    onChange={(e) => setPrintConfig({ ...printConfig, includeFlashcards: e.target.checked })}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-stone-750 dark:text-stone-200 flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                      휴대용 플래시카드 단어장 포함 (A4 1장)
                    </span>
                    <p className="text-[10px] text-stone-400 dark:text-stone-500 mt-0.5">
                      오려서 접을 수 있는 절취선 디자인으로 A4 1장에 맞춰 출력합니다.
                    </p>
                  </div>
                </label>

                {/* 3. Quiz */}
                <label className="flex items-start gap-3 p-3 rounded-2xl border border-stone-150 dark:border-stone-850 hover:bg-stone-50/50 dark:hover:bg-stone-950/20 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={printConfig.includeQuiz}
                    onChange={(e) => setPrintConfig({ ...printConfig, includeQuiz: e.target.checked })}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-stone-750 dark:text-stone-200 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      복습 진단 퀴즈 평가지 포함 (A4 1장)
                    </span>
                    <p className="text-[10px] text-stone-400 dark:text-stone-500 mt-0.5">
                      오프라인에서 시험을 볼 수 있도록 문항과 답안란을 A4 1장에 맞춰 출력합니다.
                    </p>
                  </div>
                </label>

                {/* 4. Answers */}
                <label className="flex items-start gap-3 p-3 rounded-2xl border border-stone-150 dark:border-stone-850 hover:bg-stone-50/50 dark:hover:bg-stone-950/20 cursor-pointer transition-all">
                  <input
                    type="checkbox"
                    checked={printConfig.includeAnswers}
                    onChange={(e) => setPrintConfig({ ...printConfig, includeAnswers: e.target.checked })}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-stone-750 dark:text-stone-200 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-emerald-600" />
                      정답지 및 AI 해설 가이드 포함 (A4 1장)
                    </span>
                    <p className="text-[10px] text-stone-400 dark:text-stone-500 mt-0.5">
                      채점하고 복습할 수 있는 정답 해설지를 별도 A4 1장 페이지로 포함합니다.
                    </p>
                  </div>
                </label>

                {/* 5. Incorrect Notes (only when there are incorrect items) */}
                {setIncorrects.length > 0 && (
                  <label className="flex items-start gap-3 p-3 rounded-2xl border border-rose-100 dark:border-rose-900/40 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 cursor-pointer transition-all">
                    <input
                      type="checkbox"
                      checked={printConfig.includeIncorrect}
                      onChange={(e) => setPrintConfig({ ...printConfig, includeIncorrect: e.target.checked })}
                      className="w-4 h-4 mt-0.5 accent-rose-600 rounded cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                        오답 노트 포함 (A4 1장 • {setIncorrects.length}문항)
                      </span>
                      <p className="text-[10px] text-stone-400 dark:text-stone-500 mt-0.5">
                        틀린 문제와 나의 오답, 해설을 모아 별도 A4 1장 페이지로 출력합니다.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {/* Actions Footer */}
              <div className="flex gap-3 justify-end pt-4 border-t border-stone-100 dark:border-stone-800">
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium cursor-pointer"
                >
                  취소하기
                </button>
                <button
                  onClick={handleExecutePrint}
                  disabled={
                    !printConfig.includeSummary &&
                    !printConfig.includeFlashcards &&
                    !printConfig.includeQuiz &&
                    !printConfig.includeAnswers &&
                    !(printConfig.includeIncorrect && setIncorrects.length > 0)
                  }
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 dark:disabled:bg-stone-800 disabled:text-stone-400 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md transition-all animate-pulse"
                >
                  <Printer className="w-4 h-4" />
                  PDF 인쇄/저장 실행
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
