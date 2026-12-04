import Anthropic from "@anthropic-ai/sdk";

// SceneSheet AI endpoint: POST /api/ai {prompt, tier} -> streamed plain text.
// 1) If GEMINI_FREE_KEY is set: Google Gemini API (free tier). Model via GEMINI_MODEL.
// 2) Otherwise: Claude through Netlify AI Gateway (uses Netlify credits). Model via AI_MODEL.
// Optional APP_PASSCODE locks the endpoint.
export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST only" }, { status: 405 });
  const pass = process.env.APP_PASSCODE;
  if (pass && req.headers.get("x-passcode") !== pass)
    return Response.json({ error: "Passcode required" }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad JSON" }, { status: 400 }); }
  const prompt = String(body?.prompt || "");
  if (!prompt || prompt.length > 120000) return Response.json({ error: "Prompt missing or too long" }, { status: 400 });
  const maxTokens = body?.tier === "complex" ? 16000 : 8000;
  const enc = new TextEncoder();
  const errChunk = (e) => enc.encode("\u0000ERR:" + (e?.message || String(e)));

  const gKey = process.env.GEMINI_FREE_KEY;
  if (gKey) {
    const model = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": gKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4 },
      }),
    });
    if (!r.ok) {
      const t = await r.text();
      const status = r.status === 429 ? 429 : 502;
      let msg = t.slice(0, 300);
      try { msg = JSON.parse(t).error.message; } catch {}
      return Response.json({ error: `Gemini (${r.status}): ${msg}` }, { status });
    }
    const dec = new TextDecoder();
    const stream = new ReadableStream({
      async start(controller) {
        let buf = "";
        try {
          const rd = r.body.getReader();
          for (;;) {
            const { done, value } = await rd.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, i).trim();
              buf = buf.slice(i + 1);
              if (!line.startsWith("data:")) continue;
              try {
                const j = JSON.parse(line.slice(5));
                const parts = j?.candidates?.[0]?.content?.parts || [];
                const text = parts.filter((p) => !p.thought).map((p) => p.text || "").join("");
                if (text) controller.enqueue(enc.encode(text));
              } catch {}
            }
          }
        } catch (e) {
          controller.enqueue(errChunk(e));
        }
        controller.close();
      },
    });
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }

  if (!process.env.ANTHROPIC_BASE_URL && !process.env.ANTHROPIC_API_KEY)
    return Response.json({ error: "AI not set up — add GEMINI_FREE_KEY in Netlify environment variables" }, { status: 503 });
  const anthropic = new Anthropic();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const s = anthropic.messages.stream({
          model: process.env.AI_MODEL || "claude-sonnet-5-5",
          max_tokens: maxTokens,
          messages: [{ role: "user", content: prompt }],
        });
        s.on("text", (t) => controller.enqueue(enc.encode(t)));
        await s.finalMessage();
      } catch (e) {
        controller.enqueue(errChunk(e));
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
