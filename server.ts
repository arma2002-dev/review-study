import express, { Request, Response } from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import mammoth from "mammoth";

dotenv.config();

const app = express();
const PORT = 3000;

// Enable JSON body parsing with a generous limit for images
app.use(express.json({ limit: "20mb" }));

// Helper function to lazily initialize GoogleGenAI client
function getGeminiClient(): { ai: GoogleGenAI; key: string } {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("Gemini API key is not configured. Please add GEMINI_API_KEY in the environment variables.");
  }
  const ai = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return { ai, key };
}

// Health check
app.get("/api/health", (req: Request, res: Response) => {
  res.json({ status: "ok", hasApiKey: !!process.env.GEMINI_API_KEY });
});

// --- Auth & Data Synchronization APIs ---
import fs from "fs";
import crypto from "crypto";

const DATA_DIR = path.join(process.cwd(), "data");

// Create data directory if not exists
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error("Failed to create data directory", err);
  }
}

const USERS_FILE = path.join(DATA_DIR, "users.json");

// Local users db cache
let localUsers: { [username: string]: string } = {};
try {
  if (fs.existsSync(USERS_FILE)) {
    localUsers = JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
  }
} catch (err) {
  console.error("Error reading users.json:", err);
}

function saveUsersFile() {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(localUsers, null, 2));
  } catch (err) {
    console.error("Error writing users.json:", err);
  }
}

function getUserFilePath(username: string): string {
  const safeName = username.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(DATA_DIR, `data_${safeName}.json`);
}

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password + "my_review_mate_salt_2026").digest("hex");
}

// 1. Register User
app.post("/api/auth/register", (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "아이디와 비밀번호를 모두 입력해주세요." });
    }
    
    const trimmedUser = username.trim().toLowerCase();
    if (trimmedUser.length < 3) {
      return res.status(400).json({ error: "아이디는 최소 3글자 이상이어야 합니다." });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: "비밀번호는 최소 4글자 이상이어야 합니다." });
    }

    if (localUsers[trimmedUser]) {
      return res.status(400).json({ error: "이미 존재하는 아이디입니다." });
    }

    localUsers[trimmedUser] = hashPassword(password);
    saveUsersFile();

    res.json({ success: true, message: "회원가입이 성공적으로 완료되었습니다!" });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "회원가입 중 에러가 발생했습니다." });
  }
});

// 2. Login User
app.post("/api/auth/login", (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "아이디와 비밀번호를 모두 입력해주세요." });
    }

    const trimmedUser = username.trim().toLowerCase();
    const hashed = hashPassword(password);

    if (!localUsers[trimmedUser] || localUsers[trimmedUser] !== hashed) {
      return res.status(400).json({ error: "아이디 또는 비밀번호가 일치하지 않습니다." });
    }

    // Load saved user data if exists
    let userData = { studySets: [], quizAttempts: [], incorrectAnswers: [] };
    const userFile = getUserFilePath(trimmedUser);
    if (fs.existsSync(userFile)) {
      try {
        userData = JSON.parse(fs.readFileSync(userFile, "utf-8"));
      } catch (e) {
        console.error("Error reading user file:", e);
      }
    }

    res.json({ 
      success: true, 
      username: trimmedUser,
      data: userData 
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "로그인 중 에러가 발생했습니다." });
  }
});

// 3. Sync local data to Cloud
app.post("/api/auth/sync", (req: Request, res: Response) => {
  try {
    const { username, password, studySets, quizAttempts, incorrectAnswers } = req.body;
    if (!username) {
      return res.status(400).json({ error: "사용자 아이디가 누락되었습니다." });
    }

    const trimmedUser = username.trim().toLowerCase();
    
    if (password) {
      const hashed = hashPassword(password);
      if (!localUsers[trimmedUser] || localUsers[trimmedUser] !== hashed) {
        return res.status(401).json({ error: "인증 정보가 만료되었거나 올바르지 않습니다." });
      }
    }

    const userFile = getUserFilePath(trimmedUser);
    const payload = {
      studySets: studySets || [],
      quizAttempts: quizAttempts || [],
      incorrectAnswers: incorrectAnswers || [],
      syncedAt: new Date().toISOString()
    };

    fs.writeFileSync(userFile, JSON.stringify(payload, null, 2));

    res.json({ 
      success: true, 
      message: "클라우드 동기화가 성공적으로 완료되었습니다.", 
      syncedAt: payload.syncedAt 
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "동기화 중 에러가 발생했습니다." });
  }
});

// 4. Pull data from Cloud
app.post("/api/auth/pull", (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username) {
      return res.status(400).json({ error: "사용자 아이디가 누락되었습니다." });
    }

    const trimmedUser = username.trim().toLowerCase();
    
    if (password) {
      const hashed = hashPassword(password);
      if (!localUsers[trimmedUser] || localUsers[trimmedUser] !== hashed) {
        return res.status(401).json({ error: "인증 정보가 만료되었거나 올바르지 않습니다." });
      }
    }

    const userFile = getUserFilePath(trimmedUser);
    let userData = { studySets: [], quizAttempts: [], incorrectAnswers: [] };
    if (fs.existsSync(userFile)) {
      try {
        userData = JSON.parse(fs.readFileSync(userFile, "utf-8"));
      } catch (e) {
        console.error("Error reading user data file during pull:", e);
      }
    }

    res.json({ 
      success: true, 
      data: userData 
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "데이터 동기화 다운로드 중 에러가 발생했습니다." });
  }
});

// Endpoint: Generate Study Set
app.post("/api/generate", async (req: Request, res: Response) => {
  try {
    const { ai, key } = getGeminiClient();
    
    const { text, image, mimeType } = req.body;

    if (!text && !image) {
      return res.status(400).json({ error: "Either text or image content is required." });
    }

    // Construct the contents parameter
    const contentsParts: any[] = [];

    if (image) {
      contentsParts.push({
        inlineData: {
          mimeType: mimeType || "image/jpeg",
          data: image, // base64 encoded string
        },
      });
    }

    const userPrompt = text 
      ? `Below is the reading material/printed text. Please read it thoroughly, extract the key concepts, and generate a structured study review guide.
      
Reading Material:
${text}

Requirements:
1. Provide a concise, clear title.
2. Provide a 5-8 bullet point summary of key takeaways/concepts.
3. Provide 5-10 flashcards for active recall practice.
4. Provide 5-8 high-quality quiz questions (mix of multiple-choice, true-false, and fill-blank) with exact correct answers and helpful explanations.
5. Generate all text (title, summary, questions, answers, explanations) in the SAME language as the reading material (if it is Korean, output Korean; if English, output English).`
      : `The image provided is a photo or scan of reading material (printed document). Please read/OCR the text inside the image thoroughly, extract all key concepts, and generate a structured study review guide from it.

Requirements:
1. Provide a concise, clear title.
2. Provide a 5-8 bullet point summary of key takeaways/concepts.
3. Provide 5-10 flashcards for active recall practice.
4. Provide 5-8 high-quality quiz questions (mix of multiple-choice, true-false, and fill-blank) with exact correct answers and helpful explanations.
5. Generate all text (title, summary, questions, answers, explanations) in the SAME language as the reading material in the image (if it is Korean, output Korean; if English, output English).`;

    contentsParts.push({ text: userPrompt });

    // Define response schema
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "A concise, clear title summarizing the content.",
        },
        summary: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of 5-8 key takeaways/bullet-point summaries from the text.",
        },
        flashcards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING, description: "Active recall question or concept term." },
              answer: { type: Type.STRING, description: "Short, clear answer or definition." },
            },
            required: ["question", "answer"],
          },
          description: "List of 5-10 flashcards for active recall practice.",
        },
        quiz: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: {
                type: Type.STRING,
                description: "Must be 'multiple-choice', 'true-false', or 'fill-blank'."
              },
              question: { type: Type.STRING, description: "The quiz question. If fill-blank, use ___ to represent the blank." },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of 4 choices. Required ONLY for 'multiple-choice'. Leave empty or omit otherwise."
              },
              correctAnswer: { type: Type.STRING, description: "The exact correct answer (must match one of the options for multiple-choice, 'True' or 'False' for true-false, or the correct word for fill-blank)." },
              explanation: { type: Type.STRING, description: "Brief explanation explaining why this answer is correct." }
            },
            required: ["type", "question", "correctAnswer", "explanation"]
          },
          description: "List of 5-8 high-quality quiz questions to verify understanding."
        }
      },
      required: ["title", "summary", "flashcards", "quiz"]
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: contentsParts },
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        systemInstruction: "You are an expert educator, tutor, and cognitive scientist. Your job is to help users master printed material by extracting high-yield summaries, generating active recall cards, and building effective quizzes with rich explanations. Ensure high accuracy and do not hallucinate.",
      },
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("No response returned from Gemini.");
    }

    const parsedData = JSON.parse(textOutput.trim());
    return res.json(parsedData);

  } catch (error: any) {
    console.error("Error generating study set:", error);
    return res.status(500).json({
      error: "Failed to generate study set. Please try again.",
      details: error.message || error,
    });
  }
});

// Endpoint: Parse Document (extract text from .docx files)
app.post("/api/parse-document", async (req: Request, res: Response) => {
  try {
    const { fileBase64, fileName } = req.body;

    if (!fileBase64) {
      return res.status(400).json({ error: "File base64 data is required." });
    }

    const buffer = Buffer.from(fileBase64, "base64");

    if (fileName && (fileName.endsWith(".docx") || fileName.endsWith(".doc"))) {
      const result = await mammoth.extractRawText({ buffer });
      const text = result.value;
      const warnings = result.messages;
      
      return res.json({ text, warnings });
    } else {
      return res.status(400).json({ error: "Unsupported document format on server. Only .docx files are processed here." });
    }
  } catch (error: any) {
    console.error("Error parsing document:", error);
    return res.status(500).json({
      error: "Failed to parse document file.",
      details: error.message || error,
    });
  }
});

// Helper function to extract and strip HTML text safely
function cleanHtmlContent(html: string): { title: string; text: string } {
  // Extract Title
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = "";
  if (titleMatch && titleMatch[1]) {
    title = titleMatch[1].trim()
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ");
  }

  // Remove script, style, nav, footer, header, and comments
  let cleanHtml = html
    .replace(/<!--[\s\S]*?-->/g, "") // Comments
    .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, "")
    .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, "")
    .replace(/<header[^>]*>([\s\S]*?)<\/header>/gi, "")
    .replace(/<footer[^>]*>([\s\S]*?)<\/footer>/gi, "")
    .replace(/<nav[^>]*>([\s\S]*?)<\/nav>/gi, "")
    .replace(/<aside[^>]*>([\s\S]*?)<\/aside>/gi, "");

  // Convert block element tags to line breaks/spaces to preserve readability
  cleanHtml = cleanHtml
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n");

  // Strip remaining HTML tags
  let text = cleanHtml.replace(/<[^>]*>/g, " ");

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rsquo;/g, '’');

  // Normalize spaces and line breaks
  const lines = text.split("\n")
    .map(line => line.trim())
    .filter(line => line.length > 0);
  
  text = lines.join("\n");

  return { title, text };
}

// Endpoint: Fetch and parse web URL
app.post("/api/fetch-url", async (req: Request, res: Response) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: "URL is required." });
    }

    // Basic URL validation
    let formattedUrl = url.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = "https://" + formattedUrl;
    }

    try {
      new URL(formattedUrl);
    } catch {
      return res.status(400).json({ error: "유효한 웹사이트 주소(URL) 형식이 아닙니다." });
    }

    const response = await fetch(formattedUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `웹페이지를 가져오는데 실패했습니다. (응답 코드: ${response.status})`
      });
    }

    const html = await response.text();
    const { title, text } = cleanHtmlContent(html);

    if (!text || text.trim().length === 0) {
      return res.status(422).json({
        error: "웹페이지에서 읽을 수 있는 텍스트 본문을 찾지 못했습니다. 뉴스 기사나 블로그와 같은 글이 포함된 페이지인지 확인해 주세요."
      });
    }

    // Limit text size to prevent token overflow on client/LLM side
    const trimmedText = text.length > 30000 ? text.substring(0, 30000) + "\n\n[...내용이 너무 길어 일부 생략되었습니다...]" : text;

    return res.json({
      title: title || "웹페이지 분석 학습",
      text: trimmedText
    });

  } catch (error: any) {
    console.error("Error fetching URL:", error);
    return res.status(500).json({
      error: "웹페이지 데이터를 가져오는 중 서버 연결 오류가 발생했습니다.",
      details: error.message || error,
    });
  }
});

export default app;

// Only start the standalone Express server if we are NOT running in Vercel
if (!process.env.VERCEL) {
  async function startServer() {
    // Vite middleware for development
    if (process.env.NODE_ENV !== "production") {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), "dist");
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  }

  startServer();
}
