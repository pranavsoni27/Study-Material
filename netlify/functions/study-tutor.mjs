const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

export default async function studyTutor(request) {
  if (request.method !== "POST") {
    return Response.json({ error: "Use POST to send a study question." }, { status: 405 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json({
      error: "AI study help needs a Gemini API key. Add GEMINI_API_KEY in Netlify environment variables (or your local environment) to enable it.",
    }, { status: 503 });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "The study question could not be read." }, { status: 400 });
  }

  const messages = Array.isArray(payload.messages) ? payload.messages.slice(-10) : [];
  const contents = messages
    .filter((message) => ["user", "assistant"].includes(message.role) && typeof message.text === "string")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.text.trim().slice(0, 2000) }],
    }))
    .filter((message) => message.parts[0].text);

  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return Response.json({ error: "Enter a study question before sending." }, { status: 400 });
  }

  const context = payload.context && typeof payload.context === "object" ? payload.context : {};
  const contextDetails = [
    context.courseTitle && `Course: ${String(context.courseTitle).slice(0, 200)}`,
    context.sectionTitle && `Section: ${String(context.sectionTitle).slice(0, 200)}`,
    context.lessonTitle && `Lesson: ${String(context.lessonTitle).slice(0, 200)}`,
    context.lessonType && `Lesson type: ${String(context.lessonType).slice(0, 30)}`,
  ].filter(Boolean).join("\n");
  const systemText = [
    "You are a patient study tutor. Explain concepts clearly, encourage understanding, and ask helpful follow-up questions.",
    "Do not claim to have seen course content that was not provided. If a learner asks about a specific lesson's unseen details, ask them to paste the relevant excerpt.",
    contextDetails && `The learner is currently studying:\n${contextDetails}`,
  ].filter(Boolean).join("\n\n");

  let upstream;
  try {
    upstream = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: request.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: { maxOutputTokens: 900, temperature: 0.4 },
      }),
    });
  } catch (error) {
    console.error("Could not reach the configured AI study provider.", error);
    return Response.json({ error: "The AI study service could not be reached. Try again shortly." }, { status: 502 });
  }

  if (!upstream.ok) {
    console.error(`The AI study provider returned HTTP ${upstream.status}.`);
    return Response.json({
      error: upstream.status === 429
        ? "The free AI quota is temporarily unavailable. Try again later."
        : "The AI provider could not answer this question. Check the Gemini key and try again.",
    }, { status: upstream.status === 429 ? 429 : 502 });
  }

  const result = await upstream.json();
  const reply = result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!reply) {
    return Response.json({ error: "The AI provider returned an empty answer. Please try asking another way." }, { status: 502 });
  }
  return Response.json({ reply });
}
