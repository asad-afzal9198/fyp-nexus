// Lets the demo assistant answer any question with Google's Gemini model.
// It runs on the Next.js server, so the API key never reaches the browser.
// Without GEMINI_API_KEY in .env.local, the demo uses its sample answers instead.

const MODELS = [process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.5-flash-lite"]; // the second one is the backup
// Sends an answer with a status code
const reply = (status, body) => Response.json(body, { status });

const RULES = `You are the FYP assistant of a university's final year project portal.
Answer every question: about the FYP rules, the user's own project, programming, studies or any general topic.
- For FYP rules, dates, formats and marks use only the HANDBOOK below. If it doesn't say, say so and suggest asking the coordinator.
- For the user's own project use the USER DATA below.
- For everything else use your general knowledge. Say so when you are not sure.
- Reply in the language the user writes in, including Roman Urdu. Be friendly, clear and short.
- Write plain text without Markdown symbols such as ** or #. Put code between triple backticks.
- If you used the handbook, end with a last line like SOURCES: 1, 3 with the numbers of the sections you used. Otherwise leave this line out.`;

// Calls one Gemini model; it stops waiting after 30 seconds
async function askGemini(model, body) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY.trim() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
}

// Runs when the app sends a question to /api/assistant
export async function POST(request) {
  if (process.env.NEXT_PUBLIC_USE_MOCK === "false") return reply(404, { message: "Only used in demo mode" });
  if (!process.env.GEMINI_API_KEY?.trim()) return reply(501, { message: "No API key" });

  const { message, history = [], context = {}, handbook = [] } = await request.json();
  // The handbook, numbered so the model can name its sources
  const sections = handbook.slice(0, 40).map((h, i) => `[${i + 1}] ${h.source}\n${h.content}`).join("\n\n");
  const turns = [...history.slice(-10), { role: "user", content: message }];
  const body = {
    systemInstruction: { parts: [{ text: `${RULES}\n\nTODAY: ${new Date().toDateString()}\n\nUSER DATA:\n${JSON.stringify(context)}\n\nHANDBOOK:\n${sections}` }] },
    contents: turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: String(t.content).slice(0, 4000) }] })),
  };

  // Tries the first model, then the backup model
  let problem = "The AI model could not be reached. Check your internet connection.";
  for (const model of MODELS) {
    try {
      const res = await askGemini(model, body);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn(`Gemini (${model}) answered ${res.status}: ${data.error?.message || ""}`);
        // A wrong key fails for every model, so stop at once
        const badKey = res.status === 401 || res.status === 403 || /api key/i.test(data.error?.message || "");
        if (badKey) return reply(502, { message: "The Gemini API key was not accepted. Check GEMINI_API_KEY in .env.local and restart." });
        problem = res.status === 429 ? "The free limit of the AI model is used up for now. Try again in a minute." : "The AI model has a problem right now. Try again in a minute.";
        continue;
      }
      const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
      if (!text) {
        problem = "The AI model gave no answer to this question. Try asking it in another way.";
        continue;
      }
      const used = text.match(/\n?\s*SOURCES:\s*([\d,\s]+)\s*$/i);
      const sources = [...new Set((used?.[1].match(/\d+/g) || []).map((n) => handbook[n - 1]).filter(Boolean))];
      return reply(200, { answer: text.replace(/\n?\s*SOURCES:[^\n]*$/i, "").replace(/\*\*(.+?)\*\*/g, "$1").trim(), sources: sources.map((s) => ({ source: s.source, snippet: s.content })) });
    } catch (err) {
      console.warn(`Gemini (${model}) failed: ${err.message}`);
    }
  }
  return reply(502, { message: problem });
}
