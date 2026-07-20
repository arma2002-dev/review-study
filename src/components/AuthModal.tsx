import React, { useState } from "react";
import { LogIn, UserPlus, Cloud, ShieldAlert, CheckCircle, X, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AuthModalProps {
  onClose: () => void;
  onLoginSuccess: (username: string, password: string, serverData: any) => void;
}

export default function AuthModal({ onClose, onLoginSuccess }: AuthModalProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showVercelTip, setShowVercelTip] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!username.trim() || !password) {
      setError("아이디와 비밀번호를 모두 입력해주세요.");
      return;
    }

    if (username.length < 3) {
      setError("아이디는 최소 3글자 이상이어야 합니다.");
      return;
    }

    if (password.length < 4) {
      setError("비밀번호는 최소 4글자 이상이어야 합니다.");
      return;
    }

    setLoading(true);
    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "처리 중 오류가 발생했습니다.");
      }

      if (isLogin) {
        // Log in success
        setSuccessMsg("로그인 성공! 데이터를 연동합니다.");
        setTimeout(() => {
          onLoginSuccess(username.trim().toLowerCase(), password, data.data);
          onClose();
        }, 1000);
      } else {
        // Register success
        setSuccessMsg("회원가입이 완료되었습니다! 이제 로그인해 주세요.");
        setIsLogin(true);
        setPassword("");
      }
    } catch (err: any) {
      setError(err.message || "서버 통신 중 에러가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in" id="auth-modal-overlay">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-800 relative"
        id="auth-modal-content"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1.5 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors cursor-pointer"
          title="닫기"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Cloud className="w-6 h-6 animate-pulse" />
          </div>
          <h3 className="font-serif text-xl font-bold text-stone-850 dark:text-stone-100">
            실시간 클라우드 동기화
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-xs mx-auto leading-relaxed">
            컴퓨터와 스마트폰에서 로그인 시 학습한 퀴즈 점수, 오답 노트, 자료 보관함이 실시간으로 안전하게 동기화됩니다.
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex bg-stone-100 dark:bg-stone-950 p-1 rounded-xl mb-6 border border-stone-200/40 dark:border-stone-800/60">
          <button
            onClick={() => { setIsLogin(true); setError(null); setSuccessMsg(null); }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              isLogin 
                ? "bg-white dark:bg-stone-850 text-emerald-600 dark:text-emerald-400 shadow-sm" 
                : "text-stone-500 hover:text-stone-700 dark:hover:text-stone-300"
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            로그인
          </button>
          <button
            onClick={() => { setIsLogin(false); setError(null); setSuccessMsg(null); }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              !isLogin 
                ? "bg-white dark:bg-stone-850 text-emerald-600 dark:text-emerald-400 shadow-sm" 
                : "text-stone-500 hover:text-stone-700 dark:hover:text-stone-300"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            회원가입
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs flex items-start gap-2">
            <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
              사용자 아이디 (영문/숫자 3자 이상)
            </label>
            <input
              type="text"
              placeholder="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              className="w-full px-4 py-2.5 text-sm bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-stone-800 dark:text-stone-100"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
              비밀번호 (4자 이상)
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="w-full px-4 py-2.5 text-sm bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-stone-800 dark:text-stone-100"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 dark:disabled:bg-stone-800 text-white font-semibold rounded-xl shadow-sm hover:shadow transition-all text-sm cursor-pointer flex items-center justify-center gap-2 mt-2"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : isLogin ? (
              <>
                <LogIn className="w-4 h-4" />
                로그인 및 동기화 시작
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                새로운 계정 만들기
              </>
            )}
          </button>
        </form>

        {/* Sync Tip Button */}
        <div className="mt-6 pt-4 border-t border-stone-100 dark:border-stone-800 text-center">
          <button
            onClick={() => setShowVercelTip(!showVercelTip)}
            className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 font-sans cursor-pointer transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Vercel 환경에서의 동기화 안내 및 팁
          </button>

          <AnimatePresence>
            {showVercelTip && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 text-[11px] text-stone-500 dark:text-stone-400 text-left bg-stone-50 dark:bg-stone-950 p-3 rounded-xl border border-stone-200/50 dark:border-stone-800/80 leading-relaxed space-y-1.5 overflow-hidden"
              >
                <p>
                  📌 <strong>안전한 로컬 퍼스트 보장:</strong> 모든 학습 데이터는 우선 브라우저의 안전한 로컬 저장소(LocalStorage)에 실시간 보관되므로, 절대 데이터가 소실되지 않습니다.
                </p>
                <p>
                  ☁️ <strong>인스턴스 동기화:</strong> Vercel과 같은 서버리스 배포 환경에서는 백엔드 파일이 가끔 초기화될 수 있습니다. 하지만 언제나 기기 간의 실시간 연동 및 즉시 사용이 지원되며, 백엔드 연동을 통해 컴퓨터와 폰에서 동시에 안전하게 이용할 수 있습니다.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
