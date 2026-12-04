import Anthropic from "@anthropic-ai/sdk";

// SceneSheet AI endpoint: POST /api/ai {prompt, tier} -> streamed plain text.
// Uses Netlify AI Gateway (credentials injected at runtime). Optional APP_PASSCODE env var locks it.
export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST only" }, { status: 405 });
  const pass = process.env.APP_PASSCODE;
  if (pass && req.headers.get("x-passcode") !== pass)
    return Response.json({ error: "Passcode required" }, { status: 401 });
  if (!process.env.ANTHROPIC_BASE_URL && !process.env.ANTHROPIC_API_KEY)
    return Response.json({ error: "AI Gateway not active yet — needs one production deploy on a credit-based plan" }, { status: 503 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad JSON" }, { status: 400 }); }
  const prompt = String(body?.prompt || "");
  if (!prompt || prompt.length > 120000) return Response.json({ error: "Prompt missing or too long" }, { status: 400 });
  const model = process.env.AI_MODEL || "claude-sonnet-5-5";

  const anthropic = new Anthropic();
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const s = anthropic.messages.stream({
          model,
          max_tokens: body?.tier === "complex" ? 16000 : 8000,
          messages: [{ role: "user", content: prompt }],
        });
        s.on("text", (t) => controller.enqueue(enc.encode(t)));
        await s.finalMessage();
      } catch (e) {
        controller.enqueue(enc.encode("\u0000ERR:" + (e?.message || String(e))));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
};

export const config = {
  path: "/api/ai",
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
