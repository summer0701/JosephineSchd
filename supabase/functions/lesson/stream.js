// Only show the two Korean fields while the JSON object is incomplete.
export async function completion(response, emit, readDelta = (delta) => delta?.content) {
  let buffer = "",
    content = "",
    usage,
    finished = false,
    last = "";
  const preview = { type: "feedback" };
  chunks: for await (const chunk of response.body.pipeThrough(
    new TextDecoderStream(),
  )) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") {
        finished = true;
        break chunks;
      }
      if (!data) continue;
      const frame = JSON.parse(data);
      if (frame.error) throw Error();
      if (frame.usage) usage = frame.usage;
      const part = readDelta(frame.choices?.[0]?.delta);
      if (!part) continue;
      content += part;
      for (const m of content.matchAll(
        /"(strength_ko|feedback_ko)"\s*:\s*"((?:[^"\\]|\\.)*)/g,
      )) {
        let value;
        try {
          value = JSON.parse('"' + m[2] + '"');
        } catch {
          continue;
        }
        if (
          /[가-힣]/.test(value) &&
          value.length <= 160 &&
          !/[a-z]+(?:\s+[a-z]+){2}/i.test(value)
        )
          preview[m[1]] = value;
      }
      const next = JSON.stringify(preview);
      if (next !== last && (preview.strength_ko || preview.feedback_ko))
        emit({ ...preview });
      last = next;
    }
  }
  if (!finished || !usage?.total_tokens) throw Error("Incomplete completion");
  return { usage, choices: [{ message: { content } }] };
}

export function streamResponse(run, headers, message) {
  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream({
    start(controller) {
      const emit = (event) => {
        if (!closed)
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      run(emit)
        .then((data) => emit({ type: "done", data }))
        .catch((e) => emit({ type: "error", error: message(e) }))
        .finally(() => {
          if (!closed) controller.close();
        });
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
    },
  });
}
