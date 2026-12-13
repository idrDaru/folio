type Message = { role: "user" | "assistant"; content: string };

export async function POST(request: Request) {
  let messages: Message[];
  try {
    const body = await request.json();
    if (
      !Array.isArray(body.messages) ||
      body.messages.length === 0 ||
      body.messages.length > 100 ||
      !body.messages.every(
        (item: Message) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          item.content.trim().length > 0 &&
          item.content.length <= 12000,
      )
    ) {
      return Response.json(
        { error: "Please send a valid conversation of up to 100 messages." },
        { status: 400 },
      );
    }
    messages = body.messages.map(({ role, content }: Message) => ({
      role,
      content,
    }));
  } catch {
    return Response.json(
      { error: "The message couldn’t be read. Please try again." },
      { status: 400 },
    );
  }
  const endpoint = process.env.CHAT_API_URL;
  if (!endpoint)
    return Response.json(
      {
        error:
          "The assistant isn’t connected yet. Your administrator needs to connect a chat service before you can receive answers.",
      },
      { status: 503 },
    );
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.CHAT_API_KEY
          ? { Authorization: `Bearer ${process.env.CHAT_API_KEY}` }
          : {}),
      },
      body: JSON.stringify({ messages }),
      signal: AbortSignal.any([AbortSignal.timeout(60000), request.signal]),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Upstream service failed");
    const result = await response.json();
    if (typeof result.message !== "string" || !result.message.trim())
      throw new Error("Invalid response");
    return Response.json({ message: result.message });
  } catch {
    return Response.json(
      {
        error:
          "The assistant is unavailable right now. Please try again in a moment.",
      },
      { status: 502 },
    );
  }
}
