import React, { useState, useEffect } from "react";
import { StudySet, QuizAttempt, IncorrectAnswer } from "./types";
import Dashboard from "./components/Dashboard";
import StudySetCreator from "./components/StudySetCreator";
import StudySetView from "./components/StudySetView";
import { BrainCircuit, Library, FileText, Settings, Heart, AlertTriangle, Trash2, Sun, Moon, Sparkles, Plus } from "lucide-react";

export default function App() {
  const [studySets, setStudySets] = useState<StudySet[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [incorrectAnswers, setIncorrectAnswers] = useState<IncorrectAnswer[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [currentSetId, setCurrentSetId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const deleteTargetSet = studySets.find(s => s.id === deleteTargetId);

  // Initial load from local storage
  useEffect(() => {
    try {
      const storedSets = localStorage.getItem("printstudy_sets");
      if (storedSets) {
        setStudySets(JSON.parse(storedSets));
      }
      
      const storedAttempts = localStorage.getItem("printstudy_attempts");
      if (storedAttempts) {
        setQuizAttempts(JSON.parse(storedAttempts));
      }

      const storedIncorrects = localStorage.getItem("printstudy_incorrect_answers");
      if (storedIncorrects) {
        setIncorrectAnswers(JSON.parse(storedIncorrects));
      }

      const savedTheme = localStorage.getItem("printstudy_dark_mode");
      if (savedTheme === "true") {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      } else {
        setDarkMode(false);
        document.documentElement.classList.remove("dark");
      }

    } catch (e) {
      console.error("Failed to load data from localStorage:", e);
    }
  }, []);

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      localStorage.setItem("printstudy_dark_mode", String(next));
      if (next) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      return next;
    });
  };

  // Save changes to local storage whenever state updates
  const saveStudySetsToLocalStorage = (sets: StudySet[]) => {
    try {
      localStorage.setItem("printstudy_sets", JSON.stringify(sets));
    } catch (e) {
      console.error("Failed to save sets to localStorage:", e);
    }
  };

  const saveAttemptsToLocalStorage = (attempts: QuizAttempt[]) => {
    try {
      localStorage.setItem("printstudy_attempts", JSON.stringify(attempts));
    } catch (e) {
      console.error("Failed to save attempts to localStorage:", e);
    }
  };

  const saveIncorrectAnswersToLocalStorage = (list: IncorrectAnswer[]) => {
    try {
      localStorage.setItem("printstudy_incorrect_answers", JSON.stringify(list));
    } catch (e) {
      console.error("Failed to save incorrect answers to localStorage:", e);
    }
  };

  // Incorrect Answer Handlers
  const handleAddIncorrectAnswer = (newIncorrect: Omit<IncorrectAnswer, "id" | "addedAt">) => {
    const isDuplicate = incorrectAnswers.some(
      (item) => item.setId === newIncorrect.setId && item.questionId === newIncorrect.questionId
    );
    if (!isDuplicate) {
      const addedItem: IncorrectAnswer = {
        ...newIncorrect,
        id: "err_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
        addedAt: new Date().toISOString(),
      };
      const updated = [...incorrectAnswers, addedItem];
      setIncorrectAnswers(updated);
      saveIncorrectAnswersToLocalStorage(updated);
    }
  };

  const handleRemoveIncorrectAnswer = (questionId: string) => {
    const updated = incorrectAnswers.filter((item) => item.questionId !== questionId);
    setIncorrectAnswers(updated);
    saveIncorrectAnswersToLocalStorage(updated);
  };

  const handleRemoveMultipleIncorrectAnswers = (questionIds: string[]) => {
    const updated = incorrectAnswers.filter((item) => !questionIds.includes(item.questionId));
    setIncorrectAnswers(updated);
    saveIncorrectAnswersToLocalStorage(updated);
  };

  const handleSelectSet = (id: string) => {
    setCurrentSetId(id);
    setIsCreating(false);
  };

  const handleDeleteSet = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteSet = () => {
    if (deleteTargetId) {
      const updatedSets = studySets.filter((s) => s.id !== deleteTargetId);
      setStudySets(updatedSets);
      saveStudySetsToLocalStorage(updatedSets);

      const updatedAttempts = quizAttempts.filter((a) => a.setId !== deleteTargetId);
      setQuizAttempts(updatedAttempts);
      saveAttemptsToLocalStorage(updatedAttempts);

      const updatedIncorrects = incorrectAnswers.filter((i) => i.setId !== deleteTargetId);
      setIncorrectAnswers(updatedIncorrects);
      saveIncorrectAnswersToLocalStorage(updatedIncorrects);

      if (currentSetId === deleteTargetId) {
        setCurrentSetId(null);
      }
      setDeleteTargetId(null);
    }
  };

  const handleStartCreate = () => {
    setIsCreating(true);
    setCurrentSetId(null);
  };

  const handleCancelCreate = () => {
    setIsCreating(false);
  };

  const handleGenerated = (newSet: StudySet) => {
    const updatedSets = [newSet, ...studySets];
    setStudySets(updatedSets);
    saveStudySetsToLocalStorage(updatedSets);
    
    // Auto focus on the newly created set!
    setCurrentSetId(newSet.id);
    setIsCreating(false);
  };

  const handleSaveQuizAttempt = (attempt: QuizAttempt) => {
    const updatedAttempts = [...quizAttempts, attempt];
    setQuizAttempts(updatedAttempts);
    saveAttemptsToLocalStorage(updatedAttempts);
  };

  const currentSet = studySets.find((s) => s.id === currentSetId);

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100 flex flex-col font-sans transition-colors duration-200" id="app-root">
      {/* Universal Global Header (Hidden during active browser printing) */}
      <header className="no-print bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 sticky top-0 z-30 shadow-sm" id="main-header">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div 
            onClick={() => {
              setCurrentSetId(null);
              setIsCreating(false);
            }}
            className="flex items-center gap-2 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm group-hover:bg-emerald-700 transition-colors">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <span className="font-serif font-bold text-lg text-stone-800 dark:text-stone-100 tracking-tight">
              나의 복습 메이트
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium text-stone-500 dark:text-stone-400 font-sans">
            <span className="hidden sm:flex items-center gap-1">
              <Library className="w-4 h-4 text-stone-400 dark:text-stone-500" />
              자료 {studySets.length}개
            </span>
            {incorrectAnswers.length > 0 && (
              <span className="hidden sm:flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold bg-rose-50 dark:bg-rose-950/40 px-2 py-1 rounded-md">
                오답 {incorrectAnswers.length}개
              </span>
            )}

            {/* Mobile-only header shortcut to create a new set */}
            {!isCreating && !currentSetId && (
              <button
                onClick={handleStartCreate}
                className="flex sm:hidden items-center justify-center p-2 rounded-xl bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 transition-colors cursor-pointer border border-emerald-500"
                title="새로운 학습 세트 생성"
                id="header-mobile-add-btn"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}

            {/* Dark Mode Toggle Button */}
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors cursor-pointer border border-stone-200 dark:border-stone-700"
              title={darkMode ? "라이트 모드로 전환" : "다크 모드로 전환"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow py-6" id="main-content">
        {isCreating ? (
          <StudySetCreator onCancel={handleCancelCreate} onGenerated={handleGenerated} />
        ) : currentSet ? (
          <StudySetView
            studySet={currentSet}
            onBack={() => setCurrentSetId(null)}
            onSaveQuizAttempt={handleSaveQuizAttempt}
            quizAttempts={quizAttempts}
            incorrectAnswers={incorrectAnswers}
            onAddIncorrectAnswer={handleAddIncorrectAnswer}
            onRemoveIncorrectAnswer={handleRemoveIncorrectAnswer}
            onRemoveMultipleIncorrectAnswers={handleRemoveMultipleIncorrectAnswers}
          />
        ) : (
          <Dashboard
            studySets={studySets}
            quizAttempts={quizAttempts}
            incorrectAnswers={incorrectAnswers}
            onSelectSet={handleSelectSet}
            onDeleteSet={handleDeleteSet}
            onStartCreate={handleStartCreate}
          />
        )}
      </main>

      {/* Universal Footer (Hidden during active browser printing) */}
      <footer className="no-print bg-stone-100 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 py-8 text-center text-xs text-stone-400 dark:text-stone-500 font-sans" id="main-footer">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="flex items-center justify-center gap-1">
            인쇄물 맞춤형 복습 진단 가이드 • 제작에 <Heart className="w-3 h-3 text-red-400 fill-red-400" />을 다했습니다
          </p>
          <p className="font-mono text-[10px]">
            Powered by Google Gemini 3.5 & AI Studio Fullstack
          </p>
        </div>
      </footer>

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 dark:border-stone-800 transform scale-100 transition-all duration-300">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-grow">
                <h3 className="font-serif text-lg font-bold text-stone-800 dark:text-stone-100 mb-2">
                  학습 세트 삭제
                </h3>
                <p className="text-sm text-stone-500 dark:text-stone-400 mb-4 leading-relaxed">
                  정말로 <span className="font-semibold text-stone-700 dark:text-stone-300">"{deleteTargetSet?.title}"</span> 학습 세트를 삭제하시겠습니까? 
                  이 작업은 되돌릴 수 없으며, 모든 퀴즈 학습 기록과 플래시 카드가 영구적으로 삭제됩니다.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setDeleteTargetId(null)}
                className="px-4 py-2 text-sm font-medium text-stone-500 dark:text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 rounded-lg transition-colors cursor-pointer"
              >
                취소
              </button>
              <button
                onClick={confirmDeleteSet}
                className="px-4 py-2 text-sm font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                삭제하기
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
