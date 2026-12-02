import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { PERSONAL_LOAN_CONFIG } from "../config/personal-loan";

export interface ExtractedDocumentFields {
  source: "PAN_CARD" | "AADHAAR_CARD" | "UNKNOWN";
  personalDetails?: {
    legalName?: string;
    dateOfBirth?: string;
    gender?: "MALE" | "FEMALE" | "OTHER";
    pan?: string;
    fatherOrSpouseName?: string;
  };
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pinCode?: string;
  };
  fieldsFilled: string[];
  hint?: string;
}

interface ConfidentLine {
  text: string;
  confidence: number;
}

const PAN_REGEX = /\b([A-Z]{5}[0-9]{4}[A-Z])\b/;
const PIN_REGEX = /\b([1-9][0-9]{5})\b/;

function toIsoDate(raw: string): string | undefined {
  const match = raw.match(/(\d{2})[/\-.](\d{2})[/\-.](\d{4})/);
  if (!match) return undefined;
  const [, dd, mm, yyyy] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const maxBirthYear = new Date().getFullYear() - PERSONAL_LOAN_CONFIG.minAgeYears;
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    year < 1945 ||
    year > maxBirthYear
  ) {
    return undefined;
  }
  return `${yyyy}-${mm}-${dd}`;
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) =>
      w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""
    )
    .join(" ");
}

const NOISE_PATTERNS = [
  /income\s*tax/i,
  /govt\.?\s*of\s*india/i,
  /government\s*of\s*india/i,
  /permanent\s*account/i,
  /account\s*number/i,
  /signature/i,
  /date\s*of\s*birth/i,
  /father'?s?\s*name/i,
  /^name$/i,
  /card/i,
  /department/i,
  /unique\s*identification/i,
  /authority\s*of\s*india/i,
  /aadhaar/i,
  /enrolment/i,
  /download/i,
  /issue\s*date/i,
  /mera\s*aadhaar/i,
  /address/i,
  /male|female/i,
];

/**
 * Strict Indian full-name validator so OCR gibberish (e.g. "Ach Tsa.") is never accepted.
 */
function isStrictPersonName(raw: string): boolean {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.length < 5 || trimmed.length > 55) return false;
  // Reject digits or punctuation noise
  if (!/^[A-Za-z\s]+$/.test(trimmed)) return false;
  if (NOISE_PATTERNS.some((p) => p.test(trimmed))) return false;
  const words = trimmed.split(" ");
  if (words.length < 2 || words.length > 5) return false;
  // At least two meaningful words (>= 3 chars) to filter out OCR noise pairs
  const meaningful = words.filter((w) => w.length >= 3);
  return meaningful.length >= 2;
}

/**
 * Optional Gemini Vision extractor (high accuracy for real-world Indian PAN & Aadhaar photos).
 * Activated automatically when GEMINI_API_KEY is configured in backend/.env.
 */
async function extractWithGeminiVision(
  buffer: Buffer,
  mimeType: string,
  category: string
): Promise<ExtractedDocumentFields | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const isPan = category === "IDENTITY_PROOF";
  const prompt = isPan
    ? `Extract fields from this Indian PAN card image. Return ONLY valid JSON with keys: {"legalName": string|null, "pan": string|null, "dateOfBirth": "YYYY-MM-DD"|null, "fatherOrSpouseName": string|null}. Only include values that are clearly legible on the card; use null for anything unclear.`
    : `Extract fields from this Indian Aadhaar / Address Proof document. NEVER include any 12-digit Aadhaar number. Return ONLY valid JSON with keys: {"legalName": string|null, "dateOfBirth": "YYYY-MM-DD"|null, "gender": "MALE"|"FEMALE"|"OTHER"|null, "line1": string|null, "line2": string|null, "city": string|null, "state": string|null, "pinCode": string|null}. Only include clearly legible values; use null for anything not present or unclear.`;

  try {
    const isVertexExpressKey = apiKey.startsWith("AQ.");
    const endpoint = isVertexExpressKey
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
      : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      }),
    });

    if (!res.ok) return null;
    const payload = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText) as Record<string, string | null>;
    const personalDetails: ExtractedDocumentFields["personalDetails"] = {};
    const address: ExtractedDocumentFields["address"] = {};
    const fieldsFilled: string[] = [];

    if (parsed.legalName && isStrictPersonName(parsed.legalName)) {
      personalDetails.legalName = toTitleCase(parsed.legalName);
      fieldsFilled.push("Full Legal Name");
    }
    if (parsed.pan && PAN_REGEX.test(parsed.pan.toUpperCase())) {
      personalDetails.pan = parsed.pan.toUpperCase().trim();
      fieldsFilled.push("PAN");
    }
    if (parsed.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dateOfBirth)) {
      personalDetails.dateOfBirth = parsed.dateOfBirth;
      fieldsFilled.push("Date of Birth");
    }
    if (
      parsed.gender &&
      ["MALE", "FEMALE", "OTHER"].includes(parsed.gender.toUpperCase())
    ) {
      personalDetails.gender = parsed.gender.toUpperCase() as
        | "MALE"
        | "FEMALE"
        | "OTHER";
      fieldsFilled.push("Gender");
    }
    if (
      parsed.fatherOrSpouseName &&
      isStrictPersonName(parsed.fatherOrSpouseName)
    ) {
      personalDetails.fatherOrSpouseName = toTitleCase(
        parsed.fatherOrSpouseName
      );
      fieldsFilled.push("Father's / Spouse's Name");
    }

    if (parsed.line1 && parsed.line1.trim().length >= 4) {
      address.line1 = parsed.line1.trim().slice(0, 140);
      fieldsFilled.push("Address Line 1");
    }
    if (parsed.line2 && parsed.line2.trim().length >= 2) {
      address.line2 = parsed.line2.trim().slice(0, 140);
    }
    if (parsed.city && parsed.city.trim().length >= 2) {
      address.city = toTitleCase(parsed.city);
      fieldsFilled.push("City");
    }
    if (parsed.state) {
      const matchedState = PERSONAL_LOAN_CONFIG.states.find(
        (s) => s.toLowerCase() === parsed.state!.trim().toLowerCase()
      );
      if (matchedState) {
        address.state = matchedState;
        fieldsFilled.push("State");
      }
    }
    if (parsed.pinCode && PIN_REGEX.test(parsed.pinCode.trim())) {
      address.pinCode = parsed.pinCode.trim();
      fieldsFilled.push("PIN Code");
    }

    return {
      source: isPan ? "PAN_CARD" : "AADHAAR_CARD",
      personalDetails:
        Object.keys(personalDetails).length > 0 ? personalDetails : undefined,
      address: Object.keys(address).length > 0 ? address : undefined,
      fieldsFilled,
    };
  } catch {
    return null;
  }
}

function extractTextFromPdfBuffer(buffer: Buffer): ConfidentLine[] {
  const raw = buffer.toString("latin1");
  const matches = raw.match(/\(([^()\\]{2,120})\)/g) ?? [];
  return matches
    .map((m) => m.slice(1, -1).replace(/[^\x20-\x7E]/g, " ").trim())
    .filter(Boolean)
    .map((text) => ({ text, confidence: 90 }));
}

/**
 * Free zero-billing cloud OCR (OCR.space Engine 2 — tuned for ID cards, colored backgrounds & orientation).
 * Uses OCR_SPACE_API_KEY from backend/.env if set, otherwise the free built-in key.
 */
async function runOcrSpaceEngine(
  buffer: Buffer,
  mimeType: string
): Promise<ConfidentLine[] | null> {
  try {
    const apiKey = process.env.OCR_SPACE_API_KEY?.trim() || "helloworld";
    const form = new FormData();
    form.append("apikey", apiKey);
    form.append(
      "base64Image",
      `data:${mimeType};base64,${buffer.toString("base64")}`
    );
    form.append("OCREngine", "2");
    form.append("scale", "true");
    form.append("detectOrientation", "true");

    const res = await fetch("https://api.ocr.space/parse/image", {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      console.warn("[Ramoli OCR] OCR.space HTTP status:", res.status);
      return null;
    }

    const data = (await res.json()) as {
      IsErroredOnProcessing?: boolean;
      ErrorMessage?: string[] | string;
      ParsedResults?: { ParsedText?: string }[];
    };
    if (data.IsErroredOnProcessing) {
      console.warn("[Ramoli OCR] OCR.space error:", data.ErrorMessage);
      return null;
    }

    const rawText = data.ParsedResults?.[0]?.ParsedText || "";
    const lines = rawText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ text, confidence: 88 }));

    return lines.length > 0 ? lines : null;
  } catch {
    return null;
  }
}

async function runTesseractOcr(buffer: Buffer): Promise<ConfidentLine[]> {
  let processed = buffer;
  try {
    const meta = await sharp(buffer).metadata();
    const targetWidth = meta.width && meta.width < 1600 ? 1800 : meta.width;
    processed = await sharp(buffer)
      .rotate()
      .resize({ width: targetWidth, withoutEnlargement: false })
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toBuffer();
  } catch {
    // use raw buffer
  }

  const worker = await createWorker("eng");
  try {
    const result = await worker.recognize(processed);
    const rawLines = (result.data as unknown as {
      lines?: { text: string; confidence: number }[];
    }).lines;

    if (Array.isArray(rawLines) && rawLines.length > 0) {
      return rawLines
        .map((l) => ({
          text: (l.text || "").trim(),
          confidence: Number(l.confidence || 0),
        }))
        .filter((l) => l.text.length > 0);
    }

    const overallConf = Number(result.data.confidence || 0);
    return (result.data.text || "")
      .split(/\r?\n/)
      .map((text) => ({ text: text.trim(), confidence: overallConf }))
      .filter((l) => l.text.length > 0);
  } finally {
    await worker.terminate();
  }
}

function parsePanLines(lines: ConfidentLine[]): ExtractedDocumentFields {
  const fullText = lines.map((l) => l.text).join("\n");
  const personalDetails: ExtractedDocumentFields["personalDetails"] = {};
  const fieldsFilled: string[] = [];

  // 1. Strict PAN number match
  const panMatch = fullText.toUpperCase().match(PAN_REGEX);
  if (panMatch) {
    personalDetails.pan = panMatch[1];
    fieldsFilled.push("PAN");
  }

  // 2. Strict Date of Birth (valid adult birth year)
  const dobMatch = fullText.match(/\b(\d{2}[/\-.]\d{2}[/\-.]\d{4})\b/);
  if (dobMatch) {
    const iso = toIsoDate(dobMatch[1]);
    if (iso) {
      personalDetails.dateOfBirth = iso;
      fieldsFilled.push("Date of Birth");
    }
  }

  // 3. Name ONLY if strictly anchored AND high confidence (>= 60%)
  const nameLabelIdx = lines.findIndex(
    (l) => /\bname\b/i.test(l.text) && !/father/i.test(l.text)
  );
  if (nameLabelIdx >= 0) {
    const nextLine = lines[nameLabelIdx + 1];
    if (
      nextLine &&
      nextLine.confidence >= 60 &&
      isStrictPersonName(nextLine.text)
    ) {
      personalDetails.legalName = toTitleCase(nextLine.text);
      fieldsFilled.push("Full Legal Name");
    }
  }

  // Only allow unlabelled PAN name fallback if PAN itself was verified
  if (!personalDetails.legalName && personalDetails.pan) {
    const confidentUpper = lines.filter(
      (l) =>
        l.confidence >= 65 &&
        l.text === l.text.toUpperCase() &&
        isStrictPersonName(l.text)
    );
    if (confidentUpper[0]) {
      personalDetails.legalName = toTitleCase(confidentUpper[0].text);
      fieldsFilled.push("Full Legal Name");
    }
  }

  const hint =
    fieldsFilled.length === 0
      ? "PAN card text could not be read reliably from this photo (low contrast or glare). Document is attached — please enter your Name, PAN, and DOB manually below."
      : undefined;

  return {
    source: "PAN_CARD",
    personalDetails:
      Object.keys(personalDetails).length > 0 ? personalDetails : undefined,
    fieldsFilled,
    hint,
  };
}

function parseAadhaarLines(lines: ConfidentLine[]): ExtractedDocumentFields {
  const fullText = lines.map((l) => l.text).join("\n");
  const personalDetails: ExtractedDocumentFields["personalDetails"] = {};
  const address: ExtractedDocumentFields["address"] = {};
  const fieldsFilled: string[] = [];

  // 1. DOB
  const dobMatch =
    fullText.match(
      /(?:DOB|Date\s*of\s*Birth)\s*[:\-]?\s*(\d{2}[/\-.]\d{2}[/\-.]\d{4})/i
    ) || fullText.match(/\b(\d{2}[/\-.]\d{2}[/\-.]\d{4})\b/);
  if (dobMatch) {
    const iso = toIsoDate(dobMatch[1]);
    if (iso) {
      personalDetails.dateOfBirth = iso;
      fieldsFilled.push("Date of Birth");
    }
  }

  // 2. Gender
  if (/\bfemale\b/i.test(fullText)) {
    personalDetails.gender = "FEMALE";
    fieldsFilled.push("Gender");
  } else if (/\bmale\b/i.test(fullText)) {
    personalDetails.gender = "MALE";
    fieldsFilled.push("Gender");
  }

  // 3. Name (strictly anchored above DOB with >= 60% confidence)
  const dobLineIdx = lines.findIndex((l) =>
    /(?:DOB|Date\s*of\s*Birth|\d{2}[/\-.]\d{2}[/\-.]\d{4})/i.test(l.text)
  );
  if (dobLineIdx > 0) {
    for (let i = dobLineIdx - 1; i >= Math.max(0, dobLineIdx - 3); i--) {
      if (lines[i].confidence >= 60 && isStrictPersonName(lines[i].text)) {
        personalDetails.legalName = toTitleCase(lines[i].text);
        fieldsFilled.push("Full Legal Name");
        break;
      }
    }
  }

  // 4. PIN Code & State (strip 12-digit Aadhaar numbers first)
  const sanitized = fullText.replace(/\b\d{4}[\s\-]\d{4}[\s\-]\d{4}\b/g, " ");
  const pinMatch = sanitized.match(PIN_REGEX);
  if (pinMatch) {
    address.pinCode = pinMatch[1];
    fieldsFilled.push("PIN Code");
  }

  const lower = sanitized.toLowerCase();
  const matchedState = PERSONAL_LOAN_CONFIG.states.find((st) =>
    lower.includes(st.toLowerCase())
  );
  if (matchedState) {
    address.state = matchedState;
    fieldsFilled.push("State");
  }

  // 5. Address block (strictly anchored to Address: / S/O / D/O / W/O / C/O)
  const addrStartIdx = lines.findIndex((l) =>
    /(?:address\b|(?:S|D|W|C)\s*[/|1l]\s*[O0]\b)/i.test(l.text)
  );
  if (addrStartIdx >= 0) {
    const addrLines: string[] = [];
    for (
      let i = addrStartIdx;
      i < Math.min(lines.length, addrStartIdx + 6);
      i++
    ) {
      if (lines[i].confidence < 45) continue;
      const cleaned = lines[i].text
        .replace(/^address\s*[:\-]?\s*/i, "")
        .replace(/\b\d{4}[\s\-]\d{4}[\s\-]\d{4}\b/g, "")
        .trim();
      if (!cleaned) continue;
      addrLines.push(cleaned);
      if (address.pinCode && cleaned.includes(address.pinCode)) break;
    }

    const parts = addrLines
      .join(", ")
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p.length > 1);

    if (parts.length > 0) {
      address.line1 = parts.slice(0, 2).join(", ").slice(0, 140);
      fieldsFilled.push("Address Line 1");
    }
    if (parts.length > 2) {
      address.line2 = parts
        .slice(2, Math.max(3, parts.length - 2))
        .join(", ")
        .slice(0, 140);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const candidate = parts[i]
        .replace(address.pinCode ?? "", "")
        .replace(new RegExp(address.state ?? "$^", "i"), "")
        .replace(/\b(?:dist|po|vtc|pin)\b/gi, "")
        .replace(/[^A-Za-z\s]/g, "")
        .trim();
      if (candidate.length >= 3 && candidate.length <= 40) {
        address.city = toTitleCase(candidate);
        fieldsFilled.push("City");
        break;
      }
    }
  }

  const hasAddress = Object.keys(address).length > 0;
  const hasPersonal = Object.keys(personalDetails).length > 0;

  let hint: string | undefined;
  if (!hasAddress && hasPersonal) {
    hint =
      "Read Personal Details from front of Aadhaar. To auto-fill Address, upload the back side of your Aadhaar card (or full e-Aadhaar).";
  } else if (!hasAddress && !hasPersonal) {
    hint =
      "Aadhaar text could not be read reliably from this photo. Document is attached — please enter your address manually below.";
  }

  return {
    source: "AADHAAR_CARD",
    personalDetails: hasPersonal ? personalDetails : undefined,
    address: hasAddress ? address : undefined,
    fieldsFilled,
    hint,
  };
}

export async function extractFieldsFromDocument(
  buffer: Buffer,
  mimeType: string,
  category: string
): Promise<ExtractedDocumentFields> {
  try {
    // 1. Prefer Gemini Vision when GEMINI_API_KEY is configured (handles Indian PAN/Aadhaar photos accurately)
    if (mimeType === "image/jpeg" || mimeType === "image/png") {
      const geminiResult = await extractWithGeminiVision(
        buffer,
        mimeType,
        category
      );
      if (geminiResult) {
        return geminiResult;
      }
    }

    // 2. Free zero-billing OCR.space Engine 2 (natively supports JPG, PNG, and scanned/text PDFs)
    let lines: ConfidentLine[] = [];
    if (mimeType === "application/pdf") {
      lines =
        (await runOcrSpaceEngine(buffer, mimeType)) ??
        extractTextFromPdfBuffer(buffer);
    } else if (mimeType === "image/jpeg" || mimeType === "image/png") {
      lines =
        (await runOcrSpaceEngine(buffer, mimeType)) ??
        (await runTesseractOcr(buffer));
    }

    if (lines.length === 0) {
      return {
        source: "UNKNOWN",
        fieldsFilled: [],
        hint: "Could not read clear text from this file. Document is attached — please enter details manually below.",
      };
    }

    if (category === "IDENTITY_PROOF") {
      return parsePanLines(lines);
    }
    if (category === "ADDRESS_PROOF") {
      return parseAadhaarLines(lines);
    }
    return { source: "UNKNOWN", fieldsFilled: [] };
  } catch (err) {
    console.warn("[Ramoli OCR] Extraction skipped:", (err as Error).message);
    return {
      source: "UNKNOWN",
      fieldsFilled: [],
      hint: "Automatic text scan was unavailable for this file. Document is attached — please enter details manually.",
    };
  }
}
