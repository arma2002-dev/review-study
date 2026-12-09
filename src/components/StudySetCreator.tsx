import React, { useState, useRef } from "react";
import { Upload, FileText, Image as ImageIcon, Loader2, ArrowLeft, AlertCircle, BookOpen } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface StudySetCreatorProps {
  onCancel: () => void;
  onGenerated: (studySet: any) => void;
}

const LOADING_TIPS = [
  "유인물의 핵심 내용을 요약하고 있어요...",
  "장기 기억을 위한 액티브 리콜(Active Recall) 카드를 만들고 있습니다...",
  "개념 이해도를 진단할 맞춤형 복습 문제를 출제하고 있어요...",
  "오답 노트를 채울 상세한 피드백을 작성하는 중입니다...",
  "조금만 기다려 주세요! 완벽한 복습 가이드를 생성하고 있어요..."
];

export default function StudySetCreator({ onCancel, onGenerated }: StudySetCreatorProps) {
  const [creatorTab, setCreatorTab] = useState<"text" | "upload">("text");
  const [inputText, setInputText] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isParsingDoc, setIsParsingDoc] = useState(false);
  const [parsingSuccessMessage, setParsingSuccessMessage] = useState<string | null>(null);
  const [loadingTipIndex, setLoadingTipIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tipIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startLoadingTips = () => {
    setLoadingTipIndex(0);
    tipIntervalRef.current = setInterval(() => {
      setLoadingTipIndex((prev) => (prev + 1) % LOADING_TIPS.length);
    }, 4000);
  };

  const stopLoadingTips = () => {
    if (tipIntervalRef.current) {
      clearInterval(tipIntervalRef.current);
      tipIntervalRef.current = null;
    }
  };

  const convertFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          // Extract base64 part
          const base64 = reader.result.split(",")[1];
          resolve(base64);
        } else {
          reject(new Error("Failed to read file as base64 string"));
        }
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const compressImageToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") {
          reject(new Error("Failed to read image file"));
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(reader.result!.toString().split(",")[1]);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          resolve(dataUrl.split(",")[1]);
        };
        img.onerror = () => reject(new Error("이미지 디코딩에 실패했습니다."));
        img.src = reader.result;
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await processUploadedFile(files[0]);
    }
  };

  const processUploadedFile = async (file: File) => {
    const name = file.name.toLowerCase();
    setErrorMessage(null);
    setParsingSuccessMessage(null);

    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("파일 크기는 최대 15MB를 초과할 수 없습니다.");
      return;
    }

    // 1. If it's an Image
    if (file.type.startsWith("image/") || name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png") || name.endsWith(".webp")) {
      try {
        setImageName(file.name);
        const base64 = await compressImageToBase64(file);
        setSelectedImage(base64);
        setParsingSuccessMessage("인쇄물 이미지/사진이 등록되었습니다. 인공지능이 복습 가이드 제작 시 사진의 글씨를 자동 분석합니다.");
      } catch (err) {
        console.error("Error reading image:", err);
        setErrorMessage("이미지 파일을 읽는 중 오류가 발생했습니다.");
      }
      return;
    }

    // 2. If it's a DOCX / Word file
    if (name.endsWith(".docx") || name.endsWith(".doc")) {
      setIsParsingDoc(true);
      try {
        const base64 = await convertFileToBase64(file);
        const response = await fetch("/api/parse-document", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fileBase64: base64,
            fileName: file.name,
          }),
        });

        if (!response.ok) {
          let errorMsg = "워드 문서 변환 실패";
          try {
            const textData = await response.text();
            try {
              const errData = JSON.parse(textData);
              errorMsg = errData.error || errData.details || errorMsg;
            } catch {
              if (textData.includes("<!DOCTYPE html>") || textData.includes("<html")) {
                errorMsg = "서버가 올바르지 않은 응답을 반환했습니다. 서버 연결 또는 배포 구성을 확인해 주세요.";
              } else {
                errorMsg = textData.substring(0, 150) || errorMsg;
              }
            }
          } catch (readErr: any) {
            errorMsg = readErr.message || errorMsg;
          }
          throw new Error(errorMsg);
        }

        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          throw new Error("서버로부터 올바른 응답(JSON)을 받지 못했습니다. Vercel 서버리스 API 라우팅 설정이 완전하지 않을 수 있습니다.");
        }

        const data = await response.json();

        if (data.text && data.text.trim()) {
          setInputText(data.text);
          setParsingSuccessMessage(`"${file.name}" 워드 파일에서 한글/영어 본문 텍스트를 완벽하게 추출해 붙여넣었습니다! 내용을 최종 확인해 보세요.`);
        } else {
          setErrorMessage("워드 파일에 분석할 수 있는 한글/영어 텍스트 내용이 비어 있습니다.");
        }
      } catch (err: any) {
        console.error("Error parsing Word file:", err);
        setErrorMessage(`워드 파일을 해독하는 중 오류가 발생했습니다: ${err.message || "알 수 없는 에러"}`);
      } finally {
        setIsParsingDoc(false);
      }
      return;
    }

    // 3. If it's plain text or markdown
    if (name.endsWith(".txt") || name.endsWith(".md") || file.type === "text/plain") {
      setIsParsingDoc(true);
      try {
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = e.target?.result;
          if (typeof text === "string" && text.trim()) {
            setInputText(text);
            setParsingSuccessMessage(`"${file.name}" 텍스트 파일 내용을 성공적으로 추출해 붙여넣었습니다!`);
          } else {
            setErrorMessage("텍스트 파일 내용이 비어 있습니다.");
          }
          setIsParsingDoc(false);
        };
        reader.onerror = () => {
          setErrorMessage("텍스트 파일을 읽는 도중 오류가 발생했습니다.");
          setIsParsingDoc(false);
        };
        reader.readAsText(file);
      } catch (err) {
        console.error("Error reading text file:", err);
        setErrorMessage("텍스트 파일을 읽는 중 오류가 발생했습니다.");
        setIsParsingDoc(false);
      }
      return;
    }

    // 4. HWP / HWPX Hancom Office Guidance
    if (name.endsWith(".hwp") || name.endsWith(".hwpx")) {
      setErrorMessage(
        `국내 한글 파일(.hwp, .hwpx)은 전용 포맷 특성상 직접 업로드 시 본문이 깨질 우려가 큽니다.
        
        [가장 쉽고 확실한 해결법]
        한글 프로그램에서 '다른 이름으로 저장'을 눌러 형식을 'Word 문서(*.docx)' 또는 '텍스트 문서(*.txt)'로 변경한 다음 업로드해 주세요! 완벽하게 읽고 분석해 드립니다.`
      );
      return;
    }

    // Unsupported
    setErrorMessage("지원하지 않는 파일 형식입니다. 이미지(PNG/JPG), 워드(.docx), 텍스트(.txt) 파일을 등록해 주세요.");
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await processUploadedFile(files[0]);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const removeSelectedImage = () => {
    setSelectedImage(null);
    setImageName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleGenerate = async () => {
    if (!inputText.trim() && !selectedImage) {
      setErrorMessage("복습할 인쇄물의 텍스트를 입력하거나 이미지를 업로드해 주세요.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    startLoadingTips();

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: inputText.trim() || undefined,
          image: selectedImage || undefined,
          mimeType: selectedImage ? "image/jpeg" : undefined,
        }),
      });

      if (!response.ok) {
        let errorMsg = "학습 세트 생성 실패";
        try {
          const textData = await response.text();
          try {
            const errData = JSON.parse(textData);
            errorMsg = errData.error || errData.details || errorMsg;
          } catch {
            if (textData.includes("<!DOCTYPE html>") || textData.includes("<html")) {
              errorMsg = "서버가 올바르지 않은 응답을 반환했습니다. 서버 연결 또는 배포 구성을 확인해 주세요.";
            } else {
              errorMsg = textData.substring(0, 150) || errorMsg;
            }
          }
        } catch (readErr: any) {
          errorMsg = readErr.message || errorMsg;
        }
        throw new Error(errorMsg);
      }

      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("서버로부터 올바른 응답(JSON)을 받지 못했습니다. Vercel 서버리스 API 라우팅 설정이 완전하지 않을 수 있습니다.");
      }

      const data = await response.json();

      // Automatically enrich response with IDs, custom text, and local timestamps
      const generatedSet = {
        ...data,
        id: "set_" + Date.now(),
        originalText: inputText.trim() || `[업로드된 이미지: ${imageName}]`,
        createdAt: new Date().toISOString(),
        flashcards: data.flashcards.map((f: any, i: number) => ({
          ...f,
          id: `f_${Date.now()}_${i}`
        })),
        quiz: data.quiz.map((q: any, i: number) => ({
          ...q,
          id: `q_${Date.now()}_${i}`
        }))
      };

      onGenerated(generatedSet);
    } catch (err: any) {
      console.error("Failed to generate set:", err);
      setErrorMessage(err.message || "서버 통신 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
      stopLoadingTips();
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8" id="creator-container">
      {/* Navigation */}
      <button
        onClick={onCancel}
        disabled={isLoading}
        className="flex items-center gap-2 text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 transition-colors mb-6 cursor-pointer disabled:opacity-50 font-sans text-sm"
        id="btn-back-dashboard"
      >
        <ArrowLeft className="w-4 h-4" />
        돌아가기
      </button>

      <div className="mb-8" id="creator-header">
        <h1 className="font-serif text-2xl md:text-3xl font-bold text-stone-800 dark:text-stone-100">
          새 복습 학습 세트 생성
        </h1>
        <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
          텍스트를 복사하거나, 프린트 출력물을 카메라로 찍어서 올려주세요. 맞춤형 요약 노트와 복습 퀴즈를 즉시 생성합니다.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {isLoading ? (
          <motion.div
            key="loading-state"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-12 text-center flex flex-col items-center justify-center min-h-[350px]"
            id="creator-loading"
          >
            <div className="relative mb-6">
              <div className="w-16 h-16 border-4 border-emerald-100 dark:border-emerald-950/45 border-t-emerald-600 rounded-full animate-spin"></div>
              <BookOpen className="w-6 h-6 text-emerald-600 dark:text-emerald-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>

            <h3 className="font-serif text-lg font-bold text-stone-700 dark:text-stone-200 mb-2">
              인공지능이 복습 학습지 제작 중...
            </h3>

            <div className="h-10 flex items-center justify-center">
              <motion.p
                key={loadingTipIndex}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="text-emerald-700 dark:text-emerald-400 text-sm font-medium"
              >
                {LOADING_TIPS[loadingTipIndex]}
              </motion.p>
            </div>
            
            <p className="text-stone-400 dark:text-stone-500 text-xs mt-6 max-w-sm">
              인쇄물 전체 내용을 심층적으로 분석하고 완벽한 오답 해설을 구조화하는 단계입니다. 약 10~20초 가량 소요됩니다.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="input-state"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
            id="creator-inputs"
          >
            {/* Error Message */}
            {errorMessage && (
              <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 p-4 rounded-xl flex items-start gap-3 text-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">오류 발생</p>
                  <p className="mt-1">{errorMessage}</p>
                </div>
              </div>
            )}

            {/* Touch-friendly segmented control for smart phones */}
            <div className="flex bg-stone-100 dark:bg-stone-900 p-1 rounded-xl border border-stone-200/60 dark:border-stone-800/80" id="creator-mode-tabs">
              <button
                type="button"
                onClick={() => setCreatorTab("text")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  creatorTab === "text"
                    ? "bg-white dark:bg-stone-800 text-emerald-700 dark:text-emerald-400 shadow-sm"
                    : "text-stone-500 hover:text-stone-700 dark:text-stone-400"
                }`}
              >
                <FileText className="w-4 h-4" />
                텍스트 직접 입력
              </button>
              <button
                type="button"
                onClick={() => setCreatorTab("upload")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  creatorTab === "upload"
                    ? "bg-white dark:bg-stone-800 text-emerald-700 dark:text-emerald-400 shadow-sm"
                    : "text-stone-500 hover:text-stone-700 dark:text-stone-400"
                }`}
              >
                <Upload className="w-4 h-4" />
                사진 / 파일 업로드
              </button>
            </div>

            {/* Conditional Input Rendering based on the selected mode */}
            <div>
              {creatorTab === "text" ? (
                <div className="flex flex-col h-full" id="pane-text-input">
                  <label className="font-serif font-bold text-stone-700 dark:text-stone-200 mb-2 flex items-center gap-2 text-sm">
                    <FileText className="w-4 h-4 text-stone-500" />
                    복습할 본문 텍스트 입력
                  </label>
                  <textarea
                    id="textarea-reading-material"
                    placeholder="복습하고 싶은 뉴스 기사, 강의록, 전공 요약본, 시험 범위의 텍스트 본문을 여기에 자유롭게 적어주세요..."
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    className="w-full min-h-[220px] p-4 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl font-serif text-stone-800 dark:text-stone-100 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 resize-none shadow-sm"
                  />
                  <p className="text-[11px] text-stone-400 dark:text-stone-500 mt-2">
                    텍스트가 길수록 더욱 정교한 퀴즈와 심층적인 요약 노트가 제작됩니다.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col h-full" id="pane-file-upload">
                  <label className="font-serif font-bold text-stone-700 dark:text-stone-200 mb-2 flex items-center gap-2 text-sm">
                    <Upload className="w-4 h-4 text-stone-500" />
                    인쇄물 촬영 사진 또는 문서 파일
                  </label>
                  
                  <div
                    id="dropzone"
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`min-h-[220px] border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-6 text-center transition-all shadow-sm ${
                      isDragging 
                        ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20" 
                        : selectedImage || parsingSuccessMessage
                          ? "border-stone-300 dark:border-stone-700 bg-stone-25 dark:bg-stone-900/30" 
                          : "border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300 dark:hover:border-stone-750"
                    }`}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*, .docx, .doc, .txt, .md, .hwp, .hwpx"
                      className="hidden"
                    />

                    {isParsingDoc ? (
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
                        <p className="text-sm font-medium text-stone-700 dark:text-stone-300">문서에서 텍스트 본문을 추출하고 있습니다...</p>
                        <p className="text-xs text-stone-400 dark:text-stone-500 font-sans">Word/텍스트 파일 형식을 안전하게 변환 중입니다.</p>
                      </div>
                    ) : selectedImage ? (
                      <div className="w-full h-full flex flex-col justify-between items-center space-y-4">
                        <div className="relative max-h-[140px] overflow-hidden rounded-lg border border-stone-200 dark:border-stone-800">
                          <img
                            src={`data:image/jpeg;base64,${selectedImage}`}
                            alt="업로드된 스캔 이미지"
                            referrerPolicy="no-referrer"
                            className="object-contain max-h-[140px] w-auto"
                          />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-stone-700 dark:text-stone-300 font-mono line-clamp-1">
                            {imageName}
                          </p>
                          <p className="text-stone-400 dark:text-stone-500 text-[10px] mt-1 font-sans">
                            스캔 사진이 등록되었습니다. 복습 문제 생성 시 자동 스캔(OCR)이 시작됩니다.
                          </p>
                        </div>
                        <button
                          onClick={removeSelectedImage}
                          className="text-xs text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 font-semibold transition-colors cursor-pointer"
                        >
                          사진 지우기 및 교체
                        </button>
                      </div>
                    ) : parsingSuccessMessage ? (
                      <div className="w-full h-full flex flex-col justify-center items-center space-y-4 p-4">
                        <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                          <FileText className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 line-clamp-1">
                            텍스트 본문 추출 완료
                          </p>
                          <p className="text-stone-500 dark:text-stone-400 text-[10px] mt-1 max-w-[250px] mx-auto leading-relaxed">
                            본문 텍스트가 정상 추출되었습니다. 상단의 &apos;텍스트 직접 입력&apos; 탭으로 이동하면 내용을 확인하고 수정할 수 있습니다.
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setParsingSuccessMessage(null);
                            setSelectedImage(null);
                            setImageName("");
                            if (fileInputRef.current) fileInputRef.current.value = "";
                          }}
                          className="text-xs text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 font-medium transition-colors cursor-pointer underline"
                        >
                          다른 파일 업로드하기
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center cursor-pointer" onClick={triggerFileSelect}>
                        <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-850 flex items-center justify-center text-stone-400 dark:text-stone-500 mb-4">
                          <Upload className="w-6 h-6" />
                        </div>
                        <p className="text-stone-700 dark:text-stone-300 text-sm font-semibold mb-1">
                          스캔 사진이나 문서를 터치하세요
                        </p>
                        <p className="text-stone-400 dark:text-stone-500 text-[10px] max-w-[240px] leading-relaxed mb-3">
                          전공 서적 촬영본, 프린트 스캔 사진, Word(.docx), 또는 텍스트(.txt) 문서를 올려보세요. (최대 15MB)
                        </p>
                        
                        {/* Supported Formats Pill Row */}
                        <div className="flex flex-wrap gap-1.5 justify-center">
                          <span className="text-[9px] font-mono bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-100 dark:border-emerald-900/30">DOCX</span>
                          <span className="text-[9px] font-mono bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 px-1.5 py-0.5 rounded border border-blue-100 dark:border-blue-900/30">TXT/MD</span>
                          <span className="text-[9px] font-mono bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded border border-amber-100 dark:border-amber-900/30">JPG/PNG</span>
                          <span className="text-[9px] font-mono bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-400 px-1.5 py-0.5 rounded border border-stone-200 dark:border-stone-700 font-sans font-medium">HWP 안내</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex justify-end gap-3 pt-4 border-t border-stone-100 dark:border-stone-800">
              <button
                onClick={onCancel}
                className="px-5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-850 transition-colors font-medium cursor-pointer"
              >
                취소
              </button>
              <button
                id="btn-trigger-generation"
                onClick={handleGenerate}
                disabled={!inputText.trim() && !selectedImage}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 dark:disabled:bg-stone-800 disabled:text-stone-400 dark:disabled:text-stone-600 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-sm"
              >
                복습 문제 제작하기
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
