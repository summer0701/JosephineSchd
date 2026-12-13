import { strict as assert } from "node:assert";
import { completion, streamResponse } from "./stream.js";
Deno.test(
  "Korean previews survive split UTF-8 and exclude example and scoring fields",
  async () => {
    const parts = [
      '{"strength_ko":"어제',
      ' 일을 말했어요","feedback_ko":"과거',
      '형을 써요","example_en":"private","detail_level":4}',
    ];
    const body =
      parts
        .map(
          (content) =>
            "data: " +
            JSON.stringify({ choices: [{ delta: { content } }] }) +
            "\r\n\r\n",
        )
        .join("") + 'data: {"usage":{"total_tokens":42}}\n\ndata: [DONE]\n\n';
    const events = [];
    const r = new Response(
      new ReadableStream({
        start(c) {
          for (const b of new TextEncoder().encode(body))
            c.enqueue(Uint8Array.of(b));
          c.close();
        },
      }),
    );
    const result = await completion(r, (e) => events.push(e));
    assert.equal(events.length, 3);
    assert.deepEqual(events.at(-1), {
      type: "feedback",
      strength_ko: "어제 일을 말했어요",
      feedback_ko: "과거형을 써요",
    });
    assert.equal(result.choices[0].message.content, parts.join(""));
    await assert.rejects(() =>
      completion(new Response(body.split("[DONE]")[0]), () => {}),
    );
  },
);
Deno.test("Completion stops at DONE even if the connection stays open", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(
        'data: {"usage":{"total_tokens":42}}\n\ndata: [DONE]\n\n',
      ));
    },
  });
  const result = await completion(new Response(body), () => {});
  assert.equal(result.usage.total_tokens, 42);
});
Deno.test("Structured tool results stream feedback without exposing example fields", async () => {
  const parts = [
    '{"strength_ko":"좋아요","feedback_ko":"좋은',
    ' 표현이에요","example_en":"Hidden example."}',
  ];
  const body = parts.map((args) =>
    "data: " + JSON.stringify({
      choices: [{ delta: { tool_calls: [{ function: { arguments: args } }] } }],
    }) + "\n\n"
  ).join("") + 'data: {"usage":{"total_tokens":42}}\n\ndata: [DONE]\n\n';
  const events = [];
  const result = await completion(
    new Response(body),
    (event) => events.push(event),
    (delta) => delta?.tool_calls?.[0]?.function?.arguments,
  );
  assert.deepEqual(events.at(-1), {
    type: "feedback",
    strength_ko: "좋아요",
    feedback_ko: "좋은 표현이에요",
  });
  assert.equal(result.choices[0].message.content, parts.join(""));
});
Deno.test("Transcript precedes feedback and final result", async () => {
  const response = streamResponse(
    (emit) => {
      emit({ type: "transcript" });
      emit({ type: "feedback" });
      return Promise.resolve({ coins: 4 });
    },
    {},
    String,
  );
  assert.deepEqual(
    (await response.text())
      .trim()
      .split("\n")
      .map((x) => JSON.parse(x).type),
    ["transcript", "feedback", "done"],
  );
});
