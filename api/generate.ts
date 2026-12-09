import { GoogleGenAI, Type } from "@google/genai";

async function parseJsonBody(req: any): Promise<any> {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req.body === "string") {
    return JSON.parse(req.body);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf-8");
  return raw ? JSON.parse(raw) : {};
}

function getGeminiClient(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY 환경 변수가 설정되지 않았습니다. Vercel 설정(Environment Variables)에 GEMINI_API_KEY를 추가한 후 다시 배포해 주세요."
    );
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const ai = getGeminiClient();
    const body = await parseJsonBody(req);
    const { text, image, mimeType } = body || {};

    if (!text && !image) {
      return res.status(400).json({ error: "Either text or image content is required." });
    }

    const contentsParts: any[] = [];

    if (image) {
      contentsParts.push({
        inlineData: {
          mimeType: mimeType || "image/jpeg",
          data: image,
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
                description: "Must be 'multiple-choice', 'true-false', or 'fill-blank'.",
              },
              question: {
                type: Type.STRING,
                description: "The quiz question. If fill-blank, use ___ to represent the blank.",
              },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "List of 4 choices. Required ONLY for 'multiple-choice'. Leave empty or omit otherwise.",
              },
              correctAnswer: {
                type: Type.STRING,
                description:
                  "The exact correct answer (must match one of the options for multiple-choice, 'True' or 'False' for true-false, or the correct word for fill-blank).",
              },
              explanation: {
                type: Type.STRING,
                description: "Brief explanation explaining why this answer is correct.",
              },
            },
            required: ["type", "question", "correctAnswer", "explanation"],
          },
          description: "List of 5-8 high-quality quiz questions to verify understanding.",
        },
      },
      required: ["title", "summary", "flashcards", "quiz"],
    };

    const requestPayload = {
      contents: { parts: contentsParts },
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        systemInstruction:
          "You are an expert educator, tutor, and cognitive scientist. Your job is to help users master printed material by extracting high-yield summaries, generating active recall cards, and building effective quizzes with rich explanations. Ensure high accuracy and do not hallucinate.",
      },
    };

    let response;
    try {
      response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        ...requestPayload,
      });
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || primaryErr || "");
      const status = primaryErr?.status || primaryErr?.code;
      if (
        status === 404 ||
        msg.includes("not found") ||
        msg.includes("not supported") ||
        msg.includes("404")
      ) {
        response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          ...requestPayload,
        });
      } else {
        throw primaryErr;
      }
    }

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("No response returned from Gemini.");
    }

    let cleanedText = textOutput.trim();
    if (cleanedText.startsWith("```")) {
      cleanedText = cleanedText.replace(/^```[a-zA-Z0-9]*\n?/, "");
      cleanedText = cleanedText.replace(/\n?```$/, "");
      cleanedText = cleanedText.trim();
    }

    const parsedData = JSON.parse(cleanedText);
    return res.status(200).json(parsedData);
  } catch (error: any) {
    console.error("Error generating study set:", error);
    return res.status(500).json({
      error: error?.message || "Failed to generate study set. Please try again.",
      details: error?.message || String(error),
    });
  }
}
