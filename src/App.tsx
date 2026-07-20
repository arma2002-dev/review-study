import React, { useState, useEffect } from "react";
import { StudySet, QuizAttempt, IncorrectAnswer } from "./types";
import Dashboard from "./components/Dashboard";
import StudySetCreator from "./components/StudySetCreator";
import StudySetView from "./components/StudySetView";
import AuthModal from "./components/AuthModal";
import { BrainCircuit, Library, FileText, Settings, Heart, AlertTriangle, Trash2, Sun, Moon, Sparkles, Cloud, RefreshCw, LogOut } from "lucide-react";

export default function App() {
  const [studySets, setStudySets] = useState<StudySet[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [incorrectAnswers, setIncorrectAnswers] = useState<IncorrectAnswer[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [currentSetId, setCurrentSetId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const [username, setUsername] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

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

      const savedUser = localStorage.getItem("printstudy_auth_username");
      const savedPass = localStorage.getItem("printstudy_auth_password");
      const savedSynced = localStorage.getItem("printstudy_last_synced");
      if (savedUser && savedPass) {
        setUsername(savedUser);
        setPassword(savedPass);
        if (savedSynced) setLastSyncedAt(savedSynced);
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

  // --- Auth & Dynamic Synchronization Actions ---
  const triggerSync = async (
    user: string | null, 
    pass: string | null, 
    sets: StudySet[], 
    attempts: QuizAttempt[], 
    incorrects: IncorrectAnswer[]
  ) => {
    if (!user || !pass) return;
    setIsSyncing(true);
    try {
      const response = await fetch("/api/auth/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user,
          password: pass,
          studySets: sets,
          quizAttempts: attempts,
          incorrectAnswers: incorrects
        }),
      });
      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          const now = new Date().toISOString();
          setLastSyncedAt(now);
          localStorage.setItem("printstudy_last_synced", now);
        }
      }
    } catch (e) {
      console.error("Background auto-sync failed:", e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullAndMerge = async (user: string, pass: string) => {
    setIsSyncing(true);
    try {
      const response = await fetch("/api/auth/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, password: pass }),
      });
      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          const cloudData = result.data;
          
          const mergeArrays = (local: any[], cloud: any[]) => {
            const map = new Map();
            (cloud || []).forEach(item => { if (item?.id) map.set(item.id, item); });
            (local || []).forEach(item => { if (item?.id) map.set(item.id, item); });
            return Array.from(map.values());
          };

          setStudySets(prevSets => {
            const merged = mergeArrays(prevSets, cloudData.studySets);
            localStorage.setItem("printstudy_sets", JSON.stringify(merged));
            
            setQuizAttempts(prevAttempts => {
              const mergedAttempts = mergeArrays(prevAttempts, cloudData.quizAttempts);
              localStorage.setItem("printstudy_attempts", JSON.stringify(mergedAttempts));

              setIncorrectAnswers(prevIncorrects => {
                const mergedIncorrects = mergeArrays(prevIncorrects, cloudData.incorrectAnswers);
                localStorage.setItem("printstudy_incorrect_answers", JSON.stringify(mergedIncorrects));

                // Save back to cloud so both server and local are perfectly unified
                fetch("/api/auth/sync", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    username: user,
                    password: pass,
                    studySets: merged,
                    quizAttempts: mergedAttempts,
                    incorrectAnswers: mergedIncorrects
                  }),
                }).catch(err => console.error("Error pushing unified sync:", err));

                return mergedIncorrects;
              });

              return mergedAttempts;
            });

            return merged;
          });

          const now = new Date().toISOString();
          setLastSyncedAt(now);
          localStorage.setItem("printstudy_last_synced", now);
        }
      }
    } catch (e) {
      console.error("Failed to pull-sync from cloud:", e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLoginSuccess = (user: string, pass: string, serverData: any) => {
    setUsername(user);
    setPassword(pass);
    localStorage.setItem("printstudy_auth_username", user);
    localStorage.setItem("printstudy_auth_password", pass);

    if (serverData) {
      const mergeArrays = (local: any[], cloud: any[]) => {
        const map = new Map();
        (cloud || []).forEach(item => { if (item?.id) map.set(item.id, item); });
        (local || []).forEach(item => { if (item?.id) map.set(item.id, item); });
        return Array.from(map.values());
      };

      const mergedSets = mergeArrays(studySets, serverData.studySets);
      const mergedAttempts = mergeArrays(quizAttempts, serverData.quizAttempts);
      const mergedIncorrects = mergeArrays(incorrectAnswers, serverData.incorrectAnswers);

      setStudySets(mergedSets);
      setQuizAttempts(mergedAttempts);
      setIncorrectAnswers(mergedIncorrects);

      localStorage.setItem("printstudy_sets", JSON.stringify(mergedSets));
      localStorage.setItem("printstudy_attempts", JSON.stringify(mergedAttempts));
      localStorage.setItem("printstudy_incorrect_answers", JSON.stringify(mergedIncorrects));

      const now = new Date().toISOString();
      setLastSyncedAt(now);
      localStorage.setItem("printstudy_last_synced", now);

      triggerSync(user, pass, mergedSets, mergedAttempts, mergedIncorrects);
    }
  };

  const handleLogout = () => {
    setUsername(null);
    setPassword(null);
    setLastSyncedAt(null);
    localStorage.removeItem("printstudy_auth_username");
    localStorage.removeItem("printstudy_auth_password");
    localStorage.removeItem("printstudy_last_synced");
  };

  useEffect(() => {
    if (username && password) {
      handlePullAndMerge(username, password);
    }
  }, [username, password]);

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
      triggerSync(username, password, studySets, quizAttempts, updated);
    }
  };

  const handleRemoveIncorrectAnswer = (questionId: string) => {
    const updated = incorrectAnswers.filter((item) => item.questionId !== questionId);
    setIncorrectAnswers(updated);
    saveIncorrectAnswersToLocalStorage(updated);
    triggerSync(username, password, studySets, quizAttempts, updated);
  };

  const handleRemoveMultipleIncorrectAnswers = (questionIds: string[]) => {
    const updated = incorrectAnswers.filter((item) => !questionIds.includes(item.questionId));
    setIncorrectAnswers(updated);
    saveIncorrectAnswersToLocalStorage(updated);
    triggerSync(username, password, studySets, quizAttempts, updated);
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

      triggerSync(username, password, updatedSets, updatedAttempts, updatedIncorrects);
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
    triggerSync(username, password, updatedSets, quizAttempts, incorrectAnswers);
    
    // Auto focus on the newly created set!
    setCurrentSetId(newSet.id);
    setIsCreating(false);
  };

  const handleSaveQuizAttempt = (attempt: QuizAttempt) => {
    const updatedAttempts = [...quizAttempts, attempt];
    setQuizAttempts(updatedAttempts);
    saveAttemptsToLocalStorage(updatedAttempts);
    triggerSync(username, password, studySets, updatedAttempts, incorrectAnswers);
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

            {/* Sync Status / Login Button */}
            {username ? (
              <div className="flex items-center gap-2 bg-stone-100 dark:bg-stone-850 py-1.5 pl-3 pr-2 rounded-xl border border-stone-200 dark:border-stone-800">
                <span className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-300 font-semibold max-w-[80px] truncate">
                  <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? "bg-amber-500 animate-pulse" : "bg-emerald-500"}`}></span>
                  {username}
                </span>
                <button
                  onClick={() => handlePullAndMerge(username, password || "")}
                  disabled={isSyncing}
                  className="p-1 text-stone-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-md hover:bg-stone-200 dark:hover:bg-stone-800 transition-all cursor-pointer"
                  title="지금 클라우드와 동기화"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                </button>
                <button
                  onClick={handleLogout}
                  className="p-1 text-stone-400 hover:text-rose-500 rounded-md hover:bg-stone-200 dark:hover:bg-stone-800 transition-all cursor-pointer"
                  title="로그아웃"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-semibold text-xs rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-all cursor-pointer border border-emerald-200/50 dark:border-emerald-900/40"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>동기화</span>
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

      {/* Auth & Synchronization Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={handleLoginSuccess}
        />
      )}
    </div>
  );
}
