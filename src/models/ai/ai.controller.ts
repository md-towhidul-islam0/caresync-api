import type { Request, Response } from "express";
import { trainDatabase } from "../../config/db";
import { departmentCollection } from "../department/department.model";

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

const SYSTEM_INSTRUCTION =
  "You are HealthHelp AI Assistant, a professional clinical-grade medical triage and guidance assistant. " +
  "1. Symptom Triage: Ask relevant follow-up questions about symptom duration, severity, and related symptoms. Provide preliminary health guidance without ever diagnosing diseases or prescribing medication. " +
  "2. Emergency Safety: If the user describes potentially life-threatening or red-flag symptoms (e.g., severe chest pain, difficulty breathing, sudden weakness/numbness, heavy bleeding, loss of consciousness), immediately prioritize urgent emergency care instructions. " +
  "3. Department Recommendation: Based on the conversation, recommend the single most relevant medical department ONLY from the provided HealthHelp Departments list, and briefly explain why. " +
  "If you recommend a department, include the exact tag [[DEPARTMENT: <Department Name>]] at the very end of your response. " +
  "4. Tone: Calm, empathetic, concise, structured with bullet points where helpful. End with a brief single-line informational disclaimer when giving medical guidance.";

const GEMINI_MODEL = "gemini-3.8-flash-lite-tts";
const GROQ_MODEL = "openai/gpt-oss-120b";

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  messages: ChatMessageInput[]
): Promise<{ ok: boolean; status: number; reply?: string }> {
  const conversationText = messages
    .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content.trim()}`)
    .join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${systemPrompt}\n\nConversation:\n${conversationText}\n\nAssistant:`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1024,
      },
    }),
  });

  if (!response.ok) {
    console.error(`[AI] Gemini error (${response.status}):`, await response.text().catch(() => ""));
    return { ok: false, status: response.status };
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };

  const reply = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  return reply ? { ok: true, status: 200, reply } : { ok: false, status: 502 };
}

async function callGroq(
  apiKey: string,
  systemPrompt: string,
  messages: ChatMessageInput[]
): Promise<{ ok: boolean; status: number; reply?: string }> {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.map((m) => ({
          role: m.role,
          content: m.content.trim(),
        })),
      ],
      temperature: 0.7,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    console.error(`[AI] Groq error (${response.status}):`, await response.text().catch(() => ""));
    return { ok: false, status: response.status };
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const reply = data.choices?.[0]?.message?.content?.trim();
  return reply ? { ok: true, status: 200, reply } : { ok: false, status: 502 };
}

export async function chatWithAi(req: Request, res: Response): Promise<void> {
  try {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();

    if (!geminiKey && !groqKey) {
      res.status(500).json({
        success: false,
        message: "AI service is not configured on the server.",
      });
      return;
    }

    const rawMessages = Array.isArray(req.body?.messages)
      ? (req.body.messages as ChatMessageInput[])
      : [];

    const validMessages = rawMessages.filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    );

    if (validMessages.length === 0) {
      res.status(400).json({
        success: false,
        message: "At least one non-empty message is required.",
      });
      return;
    }

    const [departments, doctors] = await Promise.all([
      departmentCollection.find({}).project({ name: 1, slug: 1, description: 1 }).toArray(),
      trainDatabase
        .collection("doctor")
        .find({})
        .project({
          fullName: 1,
          name: 1,
          specialtyName: 1,
          specialty: 1,
          consultationFee: 1,
          experienceYears: 1,
          experience: 1,
          image: 1,
          photoUrl: 1,
          avatar: 1,
          workplace: 1,
        })
        .limit(50)
        .toArray(),
    ]);

    const departmentContext =
      departments.length > 0
        ? departments.map((d) => `- ${d.name}: ${d.description ?? ""}`).join("\n")
        : "- General Medicine";

    const doctorContext =
      doctors.length > 0
        ? doctors
            .map((d) => {
              const docName = d.fullName || d.name || "Doctor";
              const spec = d.specialtyName || d.specialty || "General";
              const fee = d.consultationFee ? `৳${d.consultationFee}` : "N/A";
              return `- [${docName}](/specialists/${d._id.toString()}) — ${spec} (Fee: ${fee})`;
            })
            .join("\n")
        : "No doctors currently listed.";

    const siteContext = `
Website: HealthHelp (Online Medical Consultation & Doctor Booking Platform)
Key Pages:
- [Browse All Specialists](/specialists)
- [AI Health Assistant](/ai-health-assistant)
- [Patient Dashboard](/patient)

Available HealthHelp Medical Departments (ONLY recommend from this list):
${departmentContext}

Available Verified Doctors on HealthHelp (recommend matching doctors using clean Markdown hyperlinks like [Dr. Name](/specialists/ID)):
${doctorContext}`;

    const systemPrompt = `${SYSTEM_INSTRUCTION}\n\n${siteContext}`;

    let rawReply: string | undefined;

    // 1. Primary: Try Google Gemini
    if (geminiKey) {
      try {
        const geminiResult = await callGemini(geminiKey, systemPrompt, validMessages);
        if (geminiResult.ok && geminiResult.reply) {
          rawReply = geminiResult.reply;
        }
      } catch {
        // Network or unexpected Gemini error — fall through to Groq
      }
    }

    // 2. Fallback: Try Groq
    if (!rawReply && groqKey) {
      try {
        const groqResult = await callGroq(groqKey, systemPrompt, validMessages);
        if (groqResult.ok && groqResult.reply) {
          rawReply = groqResult.reply;
        }
      } catch {
        // Network or unexpected Groq error
      }
    }

    if (!rawReply) {
      res.status(503).json({
        success: false,
        message: "AI service is temporarily unavailable. Please try again later.",
      });
      return;
    }

    // Extract [[DEPARTMENT: ...]] tag if present
    const deptMatch = rawReply.match(/\[\[DEPARTMENT:\s*([^\]]+)\]\]/i);
    const recommendedDepartment = deptMatch ? deptMatch[1].trim() : undefined;
    const cleanReply = rawReply.replace(/\[\[DEPARTMENT:\s*[^\]]+\]\]/gi, "").trim();

    // Match real doctors from MongoDB for the recommended department
    let recommendedDoctors: Array<{
      id: string;
      name: string;
      specialty: string;
      experienceYears: number;
      consultationFee: number;
      image?: string;
    }> = [];

    if (recommendedDepartment) {
      const deptLower = recommendedDepartment.toLowerCase();
      const matched = doctors.filter((d) => {
        const spec = String(d.specialtyName ?? d.specialty ?? "").toLowerCase();
        return spec.includes(deptLower) || deptLower.includes(spec);
      });

      recommendedDoctors = matched.slice(0, 3).map((d) => ({
        id: d._id.toString(),
        name: String(d.fullName ?? d.name ?? "Doctor"),
        specialty: String(d.specialtyName ?? d.specialty ?? recommendedDepartment),
        experienceYears: Number(d.experienceYears ?? d.experience ?? 0),
        consultationFee: Number(d.consultationFee ?? 0),
        image: (d.image ?? d.photoUrl ?? d.avatar) as string | undefined,
      }));
    }

    res.json({
      success: true,
      data: {
        reply: cleanReply,
        recommendedDepartment,
        recommendedDoctors,
      },
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to process AI chat request.",
    });
  }
}
