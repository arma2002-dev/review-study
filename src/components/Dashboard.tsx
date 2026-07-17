import React from "react";
import { StudySet, QuizAttempt, IncorrectAnswer } from "../types";
import { 
  BookOpen, BrainCircuit, Plus, Trash2, Calendar, 
  Award, AlertCircle 
} from "lucide-react";
import { motion } from "motion/react";

interface DashboardProps {
  studySets: StudySet[];
  quizAttempts: QuizAttempt[];
  incorrectAnswers: IncorrectAnswer[];
  onSelectSet: (id: string) => void;
  onDeleteSet: (id: string) => void;
  onStartCreate: () => void;
}

export default function Dashboard({
  studySets,
  quizAttempts,
  incorrectAnswers,
  onSelectSet,
  onDeleteSet,
  onStartCreate,
}: DashboardProps) {
  
  // Calculate statistics
  const totalSets = studySets.length;
  
  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
    } catch {
      return dateStr;
    }
  };

  const getBestScoreForSet = (setId: string) => {
    const attempts = quizAttempts.filter(a => a.setId === setId);
    if (attempts.length === 0) return null;
    const maxScore = Math.max(...attempts.map(a => (a.score / a.total) * 100));
    return Math.round(maxScore);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8" id="dashboard-container">
      {/* Header Stat Board */}
      <div className="mb-10 text-center md:text-left md:flex md:items-center md:justify-between" id="dashboard-header">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl font-bold text-stone-800 dark:text-stone-100 tracking-tight flex items-center justify-center md:justify-start gap-3">
            <BrainCircuit className="w-9 h-9 text-emerald-600 animate-pulse" />
            나의 복습 메이트
          </h1>
          <p className="text-stone-500 dark:text-stone-400 font-sans mt-2 text-sm md:text-base">
            인쇄해서 읽은 유인물, 전공 서적, 학습 자료를 스캔하거나 붙여넣어 완벽하게 복습해보세요.
          </p>
        </div>
        
        <button
          id="btn-create-new-set"
          onClick={onStartCreate}
          className="mt-6 md:mt-0 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl font-medium shadow-md transition-all cursor-pointer hover:shadow-lg w-full md:w-auto"
        >
          <Plus className="w-5 h-5" />
          새로운 학습 세트 생성
        </button>
      </div>

      {/* Main Catalog View */}
      <div className="space-y-6" id="catalog-section">
        <h2 className="font-serif text-xl font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
          내 학습 보관함
          <span className="text-xs font-sans font-normal text-stone-400 dark:text-stone-500 bg-stone-100 dark:bg-stone-900 px-2.5 py-0.5 rounded-full border border-stone-200/50 dark:border-stone-800/80">
            {totalSets}
          </span>
        </h2>

        {studySets.length === 0 ? (
          <div 
            id="empty-library-state"
            className="border-2 border-dashed border-stone-200 dark:border-stone-800 rounded-3xl p-12 text-center bg-stone-25 dark:bg-stone-900/20"
          >
            <div className="w-16 h-16 bg-stone-100 dark:bg-stone-900 rounded-full flex items-center justify-center mx-auto mb-4">
              <BookOpen className="w-8 h-8 text-stone-400 dark:text-stone-500" />
            </div>
            <h3 className="font-serif text-lg font-semibold text-stone-700 dark:text-stone-300 mb-2">보관함이 비어있습니다</h3>
            <p className="text-stone-500 dark:text-stone-400 max-w-md mx-auto text-sm mb-2 leading-relaxed">
              프린트물 텍스트를 복사해 붙여넣거나, 카메라로 찍어 업로드해 보세요. AI가 똑똑한 맞춤형 복습 문제와 요약 노트를 즉시 제작해 드립니다.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="study-sets-list">
            {studySets.map((set, index) => {
              const bestScore = getBestScoreForSet(set.id);
              const setIncorrects = incorrectAnswers.filter(item => item.setId === set.id);
              return (
                <motion.div
                  key={set.id}
                  id={`study-set-${set.id}`}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                  onClick={() => onSelectSet(set.id)}
                  className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-850 transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <span className="text-xs font-medium text-stone-400 dark:text-stone-500 flex items-center gap-1 font-mono">
                        <Calendar className="w-3 h-3" />
                        {formatDate(set.createdAt)}
                      </span>
                      
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSet(set.id);
                        }}
                        className="text-stone-400 dark:text-stone-500 hover:text-red-500 p-1.5 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                        title="학습 세트 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <h3 
                      className="font-serif text-lg font-bold text-stone-800 dark:text-stone-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors line-clamp-1 mb-2"
                    >
                      {set.title}
                    </h3>
                    
                    <p className="text-stone-500 dark:text-stone-400 text-xs line-clamp-2 mb-4 font-sans leading-relaxed">
                      {set.originalText.substring(0, 150)}...
                    </p>
                  </div>

                  <div className="pt-4 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between mt-2 flex-wrap gap-2">
                    <div className="flex gap-3 text-stone-500 dark:text-stone-400 text-xs font-mono">
                      <span>카드 {set.flashcards.length}장</span>
                      <span>•</span>
                      <span>문제 {set.quiz.length}개</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {setIncorrects.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1 rounded-full border border-rose-100 dark:border-rose-900/30">
                          <AlertCircle className="w-3 h-3" />
                          오답 {setIncorrects.length}개
                        </span>
                      )}

                      {bestScore !== null ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 rounded-full border border-emerald-100 dark:border-emerald-900/30">
                          <Award className="w-3 h-3" />
                          최고 {bestScore}점
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-full border border-amber-100 dark:border-amber-900/30 font-medium">
                          미학습
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
