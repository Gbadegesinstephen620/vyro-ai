const ALLOWED_ORIGIN = "https://gbadegesinstephen620.github.io";
const MODEL = "gemini-3.5-flash-lite";

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (origin !== ALLOWED_ORIGIN) return Response.json({ error: "Origin not allowed." }, { status: 403, headers: cors });
    if (url.pathname !== "/api/generate" || request.method !== "POST") return Response.json({ error: "Not found." }, { status: 404, headers: cors });
    if (!env.GEMINI_API_KEY) return Response.json({ error: "Gemini API key is not configured on the backend." }, { status: 503, headers: cors });
    let body;
    try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON request." }, { status: 400, headers: cors }); }
    const task = String(body.task || "");
    const prompt = String(body.prompt || "").trim();
    if (!["script", "prompt", "storyboard", "production_pack"].includes(task)) return Response.json({ error: "Unsupported assistant task." }, { status: 400, headers: cors });
    if (!prompt || prompt.length > 3000) return Response.json({ error: "Enter an idea between 1 and 3,000 characters." }, { status: 400, headers: cors });
    const instructions = {
      script: "You are VYRO AI's professional video scriptwriter. Create an engaging, production-ready video script from the user's idea. Include a strong opening hook, visual direction, narration/dialogue, and a clear ending. Keep it practical and format it with clear headings.",
      prompt: "You are VYRO AI's expert text-to-video prompt engineer. Rewrite the user's idea into one detailed, model-ready video-generation prompt. Include subject, action, setting, camera movement, composition, lighting, visual style, mood, and temporal consistency. Do not claim to generate a video.",
      storyboard: "You are VYRO AI's storyboard director. Turn the user's idea into a concise scene-by-scene storyboard. For each scene include approximate duration, visuals/action, camera direction, lighting, and narration or sound notes. Finish with a total estimated duration.",
      production_pack: "You are VYRO AI's complete video production planner. Create a practical production pack from the user's idea and settings. Include a title and creative concept; target format and total duration; timed scenes whose durations add up to the requested total; for every scene provide visual action, a detailed standalone text-to-video prompt, camera movement, composition, lighting, transition, voice-over/dialogue, captions, and sound design; then provide a consistent visual style guide, negative prompt, music direction, and final editing checklist. Make prompts specific and usable with free/open video tools. Do not claim to render an MP4."
    };
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instructions[task] }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 1800 }
        })
      });
      const result = await response.json();
      if (!response.ok) {
        const message = result && result.error && result.error.message ? result.error.message : "Google Gemini request failed.";
        return Response.json({ error: message }, { status: response.status === 429 ? 429 : 502, headers: cors });
      }
      const text = (result.candidates || []).flatMap(c => c.content && c.content.parts ? c.content.parts : []).map(p => p.text || "").join("\n").trim();
      if (!text) return Response.json({ error: "Gemini returned no text. Try a different prompt." }, { status: 502, headers: cors });
      return Response.json({ text: text, model: MODEL }, { headers: { ...cors, "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "Could not reach Google Gemini. Please try again." }, { status: 502, headers: cors });
    }
  }
};