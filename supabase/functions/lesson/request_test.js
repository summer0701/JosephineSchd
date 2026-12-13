import { strict as assert } from "node:assert";

Deno.test({
  name: "the response stream waits for the complete recording upload",
  ignore: Deno.env.get("LESSON_TEST") !== "true",
  fn: async () => {
    const { handleRequest } = await import("./index.js");
    const upload = new TransformStream();
    const writer = upload.writable.getWriter();
    const request = new Request("https://local.test", {
      method: "POST",
      headers: { accept: "application/x-ndjson" },
      body: upload.readable,
    });
    const response = handleRequest(request);
    let responseStarted = false;
    response.then(() => {
      responseStarted = true;
    });
    const encoder = new TextEncoder();
    await writer.write(encoder.encode('{"action":"attempt","wav":"'));
    const startedBeforeUploadFinished = responseStarted;
    await writer.write(encoder.encode("A".repeat(1_280_060) + '"}'));
    await writer.close();

    const result = await response;
    const events = (await result.text()).trim().split("\n").map(JSON.parse);
    assert.equal(startedBeforeUploadFinished, false);
    assert.deepEqual(events, [
      { type: "received" },
      { type: "error", error: "로그인이 필요해요." },
    ]);
  },
});
