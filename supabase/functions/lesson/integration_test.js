// Run only against a disposable, freshly migrated local database.
import { strict as assert } from "node:assert";
import { encodeBase64 } from "@std/encoding/base64";

Deno.test({
  name: "local PostgreSQL, mocked providers and Auth",
  ignore: Deno.env.get("LESSON_TEST") !== "true",
  fn: async () => {
    assert.match(
      Deno.env.get("LESSON_DATABASE_URL"),
      /^postgres:\/\/postgres@127\.0\.0\.1:\d+\/postgres$/,
    );
    const { dispatch } = await import("./index.js");
    const { db, quota } = await import("./services.js");
    const { reward } = await import("./state.js");
    const scored = (total) => ({ result: { score: { total } } });
    for (const [best, coins] of [
      [75, 2],
      [80, 3],
      [85, 3],
      [90, 4],
      [100, 4],
    ]) {
      assert.equal(reward([scored(best), scored(55)], false), coins);
      assert.equal(reward([scored(55), scored(best)], false), coins);
    }
    const original = globalThis.fetch;
    try {
      const cls = crypto.randomUUID(),
        teacher = crypto.randomUUID(),
        student = crypto.randomUUID();
      for (const [k, v] of Object.entries({
        SUPABASE_URL: "https://local.test",
        SUPABASE_ANON_KEY: "mock",
        GROQ_FREE_VERIFIED: "true",
        GROQ_API_KEY: "mock",
        DEEPSEEK_API_KEY: "mock-apps",
        DEEP_SEEK_API_KEY: "mock-local",
        AZURE_F0_VERIFIED: "true",
        AZURE_SPEECH_REGION: "test",
        AZURE_SPEECH_KEY: "mock",
      }))
        Deno.env.set(k, v);
      const pair = await crypto.subtle.generateKey(
        {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["sign", "verify"],
      );
      Deno.env.set(
        "GOOGLE_SERVICE_ACCOUNT_JSON",
        JSON.stringify({
          client_email: "mock@test",
          private_key:
            "-----BEGIN PRIVATE KEY-----\n" +
            encodeBase64(
              await crypto.subtle.exportKey("pkcs8", pair.privateKey),
            ) +
            "\n-----END PRIVATE KEY-----",
        }),
      );
      await db`insert into apps.lesson_teachers values(${teacher},${cls})`;
      let auth = teacher,
        correct = false,
        feedbackRequests = 0,
        stt = 0,
        tts = 0;
      globalThis.fetch = async (url, options) => {
        if (url.includes("docs.google.com")) {
          if (new URL(url).searchParams.get("tq") === "select A,B,C")
            return new Response(
              [
                "클래스명,이름,비밀번호",
                cls + ",Kim,test",
                "other,Kim,second",
                cls + ",New,0012",
                cls + ",Dup,1",
                cls + ",Dup,2",
              ].join("\n"),
              { headers: { "Content-Type": "text/csv" } },
            );
          return new Response(
            [
              "클래스명,이름",
              ...names.map((n) => cls + "," + n),
              cls + ",suho",
              "other,suho",
              "other,min",
              "outside,Kim",
            ].join("\n"),
            { headers: { "Content-Type": "text/csv" } },
          );
        }
        if (url.includes("deepseek")) {
          assert.equal(options.headers.Authorization, "Bearer mock-apps");
          const payload = JSON.parse(
            JSON.parse(options.body).messages[1].content,
          );
          assert.equal(payload.first, undefined);
          assert.equal(
            payload.answer,
            correct ? "I ate rice." : "I go to the park.",
          );
        }
        if (url.includes("auth/v1/user"))
          return Response.json(typeof auth === "object" ? auth : { id: auth });
        if (url.includes("oauth2"))
          return Response.json({ access_token: "test" });
        if (url.includes("sheets.googleapis"))
          return Response.json({
            sheets: [
              {
                data: [
                  {
                    rowData: ["Where did you go?", "What did you eat?"].map(
                      (q) => ({
                        values: [cls, "t3", q].map((formattedValue) => ({
                          formattedValue,
                        })),
                      }),
                    ),
                  },
                ],
              },
            ],
          });
        if (url.includes("groq")) {
          stt++;
          return Response.json({
            text: correct ? "I ate rice." : "I go to the park.",
          });
        }
        if (url.includes("tts.speech")) {
          assert(!/[가-힣]/.test(options.body));
          assert(options.body.includes("I went to the park."));
          tts++;
          return new Response("audio");
        }
        if (url.includes("deepseek")) {
          feedbackRequests++;
          const request = JSON.parse(options.body);
          const feedback = {
            accepted: correct,
            grammar_level: correct ? 4 : 2,
            relevance_level: 4,
            detail_level: correct ? 2 : 3,
            grammar_ok: correct,
            weakness_tags: correct ? [] : ["past_tense"],
            strength_ko: "좋아요",
            feedback_ko: "과거형 가이드",
            next_goal_ko: "다음 목표",
            upgrade_ko: "점심에 밥을 먹었어요.",
            example_ko: correct ? "밥을 먹었어요." : "공원에 갔어요.",
            upgrade_en: "I ate rice for lunch.",
            example_en: correct ? "I ate rice." : "I went to the park.",
          };
          if (url.includes("/beta/")) {
            const tool = request.tools[0].function;
            assert.equal(tool.strict, true);
            assert.equal(request.tool_choice.function.name, tool.name);
            if (correct && request.stream) {
              return Response.json({ error: "unsupported schema" }, { status: 400 });
            }
            const { accepted, grammar_ok, weakness_tags, upgrade_ko, upgrade_en, ...fields } =
              feedback;
            const answer_review = { outcome: accepted ? "accepted" : "grammar_error" };
            if (grammar_ok) Object.assign(answer_review, { upgrade_en, upgrade_ko });
            if (!accepted) Object.assign(answer_review, { weakness_tags });
            return Response.json({
              usage: { total_tokens: 42 },
              choices: [{
                message: { tool_calls: [{
                  function: { name: tool.name, arguments: JSON.stringify({ ...fields, answer_review }) },
                }] },
              }],
            });
          }
          assert.equal(request.response_format.type, "json_object");
          return Response.json({
            usage: { total_tokens: 42 },
            choices: [{ message: { content: JSON.stringify(feedback) } }],
          });
        }
        throw Error("unexpected request");
      };
      let device;
      const send = (action, params = {}, emit) =>
        dispatch(
          new Request("https://mock", {
            method: "POST",
            headers: {
              authorization:
                auth === student && device ? "Bearer device." + device : "mock",
            },
            body: JSON.stringify({ action, cls, name: "Kim", ...params }),
          }),
          emit,
        );
      const names = ["Kim", "Lee", "Park", "Choi", "Han", "Jin", "Shin", "Yu"];
      const { issued } = await send("invite", { names });
      assert.equal(new Set(issued.map((x) => x.code)).size, 8);
      assert.equal((await send("invite", { names })).skipped.length, 8);
      await assert.rejects(() => send("invite", { names: ["Kim", "Kim"] }));
      const code = issued[0].code;
      assert.equal((await send("sync")).total, 2);
      auth = student;
      await assert.rejects(() => send("admin"));
      Deno.env.set("LESSON_ADMIN_EMAIL", "teacher@example.test");
      Deno.env.set("LESSON_ADMIN_CLASSES", cls + ",other");
      auth = { id: crypto.randomUUID(), email: "teacher@example.test" };
      await assert.rejects(() => send("admin"));
      auth.email_confirmed_at = new Date().toISOString();
      assert.equal((await send("admin")).classes.length, 2);
      const batch = { names: ["min", "suho", "absent"] };
      const prompt = await send("invite", batch);
      assert.equal(prompt.issued.length, 0);
      assert.deepEqual(prompt.missing, ["absent"]);
      assert.deepEqual(prompt.choices, [
        { name: "suho", index: 1, classes: [cls, "other"].sort() },
      ]);
      await assert.rejects(() =>
        send("invite", { ...batch, selections: { 1: "outside" } }),
      );
      await assert.rejects(() =>
        send("invite", { ...batch, selections: { 0: cls, 1: "other" } }),
      );
      const resolved = await send("invite", {
        ...batch,
        selections: { 1: cls },
      });
      assert.deepEqual(
        resolved.issued.map((x) => [x.name, x.cls]),
        [
          ["min", "other"],
          ["suho", cls],
        ],
      );
      assert.equal(
        (await send("invite", { names: ["suho"], selections: { 0: "other" } }))
          .issued.length,
        1,
      );
      assert.equal((await send("admin", { cls: "other" })).rows.length, 2);
      await assert.rejects(() => send("admin", { cls: "unknown" }));
      auth = teacher;
      await assert.rejects(() => send("admin"));
      Deno.env.delete("LESSON_ADMIN_EMAIL");
      auth = student;
      await assert.rejects(() => send("link", { code, name: "Lee" }));
      device = (
        await send("link", { code: code.replaceAll("-", "").toLowerCase() })
      ).device;
      await assert.rejects(() => send("admin"));
      assert.equal((await send("stats", { name: "Lee" })).relink, true);
      await assert.rejects(() => send("link", { code }));
      const start = await send("start"),
        assignment = start.assignment;
      assert.equal(start.questions.length, 2);
      let key = start.questions[0].key;
      const bytes = new Uint8Array(32044),
        v = new DataView(bytes.buffer);
      for (const [i, s] of [
        [0, "RIFF"],
        [8, "WAVEfmt "],
        [36, "data"],
      ])
        bytes.set(new TextEncoder().encode(s), i);
      for (const [i, n] of [
        [4, 32036],
        [16, 16],
        [24, 16000],
        [28, 32000],
        [40, 32000],
      ])
        v.setUint32(i, n, true);
      for (const [i, n] of [
        [20, 1],
        [22, 1],
        [32, 2],
        [34, 16],
      ])
        v.setUint16(i, n, true);
      bytes.fill(3, 44);
      const attempt = (number, emit) =>
        send("attempt", {
          number,
          key,
          assignment,
          request: crypto.randomUUID(),
          wav: encodeBase64(bytes),
        }, emit);
      await assert.rejects(() =>
        send("audio", { answer: true, key, assignment }),
      );
      const stages = [];
      await attempt(1, ({ type }) => stages.push(type));
      assert.deepEqual(stages, [
        "received", "recognizing", "saving_transcript", "transcript", "saving", "saved",
      ]);
      await attempt(1);
      assert.equal(stt, 1);
      await assert.rejects(() => send("reveal", { key, assignment }));
      const second = await attempt(2);
      assert.equal(second.scores.total.delta, 0);
      assert.equal(tts, 0);
      assert(second.questions[0].repeat);
      assert.equal(second.done.length, 0);
      await send("audio", { answer: true, key, assignment });
      await send("audio", { answer: true, key, assignment });
      assert(tts <= 1);
      assert.equal((await send("reveal", { key, assignment })).done.length, 0);
      assert.equal((await attempt(3)).done.length, 1);
      assert.equal((await attempt(3)).coins, 3);
      auth = teacher;
      const row = (await send("generate")).rows.find((x) => x.name === "Kim");
      await send("save", {
        id: row.id,
        key: row.key,
        text: "검토 완료",
        review: true,
      });
      auth = student;
      key = start.questions[1].key;
      correct = true;
      const feedbackBeforeRetry = feedbackRequests;
      const recordingsBeforeRetry = stt;
      const passed = await attempt(1, () => {});
      assert.equal(feedbackRequests - feedbackBeforeRetry, 2);
      assert.equal(stt - recordingsBeforeRetry, 1);
      assert.equal(passed.attempts.find((a) => a.question_id === key).result.score.total, 90);
      assert.equal(passed.questions[1].passed, true);
      assert.equal(passed.questions[1].repeat, false);
      assert.equal(passed.rewards[key], 4);
      assert.equal((await attempt(1)).coins, 7);
      await assert.rejects(() => attempt(2));
      await db`delete from apps.conversation_progress where assignment_id=${assignment} and question_id=${key}`;
      assert.equal((await send("start")).done.length, 2);
      assert.equal((await send("stats")).summary.done, 2);
      assert.equal((await send("start")).coins, 7);
      assert.equal((await send("stats")).summary.balance, 7);
      auth = teacher;
      const admin = (await send("admin")).rows.find((x) => x.name === "Kim");
      assert.equal(admin.parent.status, "stale");
      assert.equal(admin.summary.repeats, 1);
      assert.deepEqual(admin.summary.second, [0, 1]);
      await assert.rejects(() => send("login", { password: "wrong" }));
      await assert.rejects(() => send("login", { name: "Dup", password: "1" }));
      const fresh = await send("login", {
        name: "New",
        password: "0012",
        cls: "other",
      });
      assert.equal(fresh.cls, cls);
      assert.equal((await send("login", { password: "second" })).cls, "other");
      const existing = await send("login", { password: "test" });
      assert.equal(existing.cls, cls);
      assert.equal(
        (await send("admin")).rows.filter(
          (r) => r.name === "Kim" && r.id === admin.id,
        ).length,
        1,
      );
      device = existing.device;
      const next = (await send("invite", { id: admin.id })).issued[0].code;
      auth = student;
      assert.equal((await send("stats")).relink, true);
      device = (await send("link", { code: next })).device;
      assert.equal((await send("stats")).summary.done, 2);
      await send("unlink");
      assert.equal((await send("stats")).relink, true);
      const { remaining } = await quota("groq");
      Deno.env.set("GROQ_RPM", String(21 - remaining.GROQ_RPM));
      const results = await Promise.allSettled([
        quota("groq", 10),
        quota("groq", 10),
      ]);
      assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
    } finally {
      globalThis.fetch = original;
      await db.end();
    }
  },
});
