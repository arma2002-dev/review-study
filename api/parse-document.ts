import mammoth from "mammoth";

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

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = await parseJsonBody(req);
    const { fileBase64, fileName } = body || {};

    if (!fileBase64) {
      return res.status(400).json({ error: "File base64 data is required." });
    }

    const buffer = Buffer.from(fileBase64, "base64");

    if (fileName && (fileName.toLowerCase().endsWith(".docx") || fileName.toLowerCase().endsWith(".doc"))) {
      const extractRawText = mammoth.extractRawText || (mammoth as any).default?.extractRawText;
      const result = await extractRawText({ buffer });
      return res.status(200).json({ text: result.value, warnings: result.messages });
    } else {
      return res.status(400).json({
        error: "Unsupported document format on server. Only .docx files are processed here.",
      });
    }
  } catch (error: any) {
    console.error("Error parsing document:", error);
    return res.status(500).json({
      error: error?.message || "Failed to parse document file.",
      details: error?.message || String(error),
    });
  }
}
