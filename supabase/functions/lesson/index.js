import { streamResponse } from "./stream.js";
import {
  db,
  env,
  ensure,
  hash,
  sheet,
  loginRoster,
  quota,
  Notice,
} from "./services.js";
import { monday, cards, summarize, report } from "./rules.js";
import { latest, sync, load, student } from "./state.js";

async function teacher(user, b, w) {
  const uid = user.id;
  let classes = env("LESSON_ADMIN_EMAIL")
    ? []
    : (
        await db`select class_id from apps.lesson_teachers where auth_user_id=${uid} order by class_id`
      ).map((x) => x.class_id);
  if (
    user.email_confirmed_at &&
    user.email &&
    user.email.toLowerCase() === env("LESSON_ADMIN_EMAIL")?.trim().toLowerCase()
  ) {
    const managed = (env("LESSON_ADMIN_CLASSES") || "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    classes = [...new Set([...classes, ...managed])].sort();
  }
  ensure(classes.length);
  const c = b.cls || classes[0];
  ensure(classes.includes(c));
  if (b.action === "sync") return sync(c, w);
  if (b.action === "usage") {
    const [tokens] =
      await db`select coalesce(sum(units),0)::int total from apps.provider_usage where provider='deepseek' and created_at>now()-interval '30 days'`;
    return {
      groq: await quota("groq"),
      azure: await quota("azure"),
      tokens: tokens.total,
    };
  }
  if (b.action === "invite") {
    const rawNames = b.id ? [b.name] : (b.names ?? [b.name]);
    ensure(
      Array.isArray(rawNames) &&
        rawNames.length > 0 &&
        rawNames.length <= 100 &&
        rawNames.every(
          (n) => typeof n === "string" && n.trim() && n.length <= 60,
        ),
      "학생 이름을 1~100개 입력해 주세요.",
    );
    const names = rawNames.map((n) => n.trim());
    const entries = [],
      missing = [],
      choices = [];
    if (b.id) entries.push({ name: names[0], cls: c });
    else {
      const roster = await loginRoster();
      for (const [index, name] of names.entries()) {
        const matches = classes.filter((cls) =>
          roster.some((row) => row.name === name && row.cls === cls),
        );
        if (!matches.length) {
          missing.push(name);
          continue;
        }
        const selected = b.selections?.[index];
        if (selected)
          ensure(
            matches.includes(selected),
            "명단이 변경됐어요. 아이디를 다시 확인해 주세요.",
          );
        if (matches.length > 1 && !selected) {
          choices.push({ name, index, classes: matches });
          continue;
        }
        entries.push({ name, cls: selected || matches[0] });
      }
      if (choices.length) return { choices, missing, issued: [], skipped: [] };
      ensure(
        new Set(entries.map((x) => JSON.stringify(x))).size === entries.length,
        "같은 반의 아이디를 중복 입력했어요. 한 번만 입력해 주세요.",
      );
    }
    return db.begin(async (sql) => {
      for (const cls of [...new Set(entries.map((x) => x.cls))].sort())
        await sql`select pg_advisory_xact_lock(hashtext(${"invite:" + cls}))`;
      const issued = [],
        skipped = [];
      for (const { name, cls: target } of entries) {
        const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const code = Array.from(
          crypto.getRandomValues(new Uint8Array(12)),
          (b) => alphabet[b & 31],
        ).join("");
        const key = await hash(code);
        if (b.id) {
          const rows =
            await sql`update apps.student_memberships set invite_hash=${key},expires_at=now()+interval '24 hours',auth_user_id=null,device_hash=null where student_id=${b.id} and class_id=${c} and name=${name} and active returning name`;
          ensure(rows.length);
        } else {
          const rows =
            await sql`insert into apps.student_memberships(class_id,name,invite_hash,expires_at) select ${target},${name},${key},now()+interval '24 hours' where not exists(select 1 from apps.student_memberships where class_id=${target} and name=${name} and active) returning name`;
          if (!rows.length) {
            skipped.push(name + " (" + target + ")");
            continue;
          }
        }
        issued.push({ name, cls: target, code: code.match(/.{4}/g).join("-") });
      }
      return { issued, skipped, missing };
    });
  }
  const a = await latest(db, c, w);
  const people =
    await db`select m.student_id id,m.name,m.device_hash is not null as connected,m.expires_at>now() as invited,e.assignment_id from apps.student_memberships m left join apps.lesson_enrollments e on e.student_id=m.student_id and e.week_start=${w} where m.class_id=${c} and m.active order by m.name,m.student_id`;
  const rows = [];
  for (const p of people) {
    if (b.id && b.id !== p.id) continue;
    const assigned = p.assignment_id || a?.id;
    const row = await db.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtext(${p.id + w}))`;
      const { questions, attempts, done } = await load(sql, p.id, assigned);
      const summary = summarize(questions, attempts, done.length);
      const key = await hash([assigned, summary]);
      const [analysis] = p.assignment_id
        ? await sql`select teacher_edit_ko from apps.student_assignment_analysis where student_id=${p.id} and assignment_id=${assigned}`
        : [];
      if (b.action === "generate") {
        const draft = report(p.name, w, summary);
        await sql`insert into apps.weekly_parent_reports as old(student_id,week_start,source_hash,summary_json,draft_ko,status) values(${p.id},${w},${key},${sql.json(summary)},${draft},'draft') on conflict(student_id,week_start) do update set source_hash=excluded.source_hash,summary_json=excluded.summary_json,draft_ko=excluded.draft_ko,status=case when old.edited_ko is null then 'draft' else 'stale' end,reviewed_by=null,reviewed_at=null,updated_at=now() where old.source_hash<>excluded.source_hash`;
      }
      if (b.action === "save") {
        ensure(
          p.id === b.id &&
            b.key === key &&
            typeof b.text === "string" &&
            b.text.trim() &&
            b.text.length <= 3000,
          "자료가 변경됐거나 내용이 비어 있어요. 다시 확인해 주세요.",
        );
        if (b.type === "student") {
          ensure(analysis);
          await sql`update apps.student_assignment_analysis set teacher_edit_ko=${b.text} where student_id=${p.id} and assignment_id=${assigned}`;
        } else {
          const changed =
            await sql`update apps.weekly_parent_reports set edited_ko=${b.text},status=${b.review ? "reviewed" : "draft"},reviewed_by=${b.review ? uid : null},reviewed_at=${b.review ? new Date() : null},updated_at=now() where student_id=${p.id} and week_start=${w} and source_hash=${key} returning student_id`;
          ensure(changed.length, "최신 초안을 만들어 주세요.");
        }
      }
      const [parent] =
        await sql`select draft_ko,edited_ko,status,source_hash from apps.weekly_parent_reports where student_id=${p.id} and week_start=${w}`;
      if (parent && parent.source_hash !== key) parent.status = "stale";
      return {
        ...p,
        summary,
        key,
        parent,
        edit: analysis?.teacher_edit_ko,
        questions,
        attempts,
      };
    });
    rows.push(row);
  }
  return { classes, cls: c, rows };
}

async function login({ name, password }) {
  const invalid = "아이디 또는 비밀번호가 올바르지 않습니다.";
  ensure(
    typeof name === "string" &&
      name.trim() &&
      typeof password === "string" &&
      password.trim(),
    invalid,
  );
  const roster = await loginRoster(true);
  const matches = roster.filter(
    (row) => row.cls && row.name === name && row.password === password,
  );
  ensure(matches.length, invalid);
  const { cls } = matches[0];
  ensure(
    matches.length === 1 &&
      roster.filter((row) => row.name === name && row.cls === cls).length === 1,
    "로그인 명단에 중복된 아이디가 있어요. 선생님께 알려 주세요.",
  );
  const device = crypto.randomUUID() + crypto.randomUUID();
  const digest = await hash(device);
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(hashtext(${"invite:" + cls}))`;
    const rows =
      await sql`select student_id, active from apps.student_memberships where class_id=${cls} and name=${name} for update`;
    const active = rows.filter((row) => row.active);
    ensure(
      !rows.length || active.length === 1,
      "학생 등록 상태를 선생님께 확인해 주세요.",
    );
    if (active.length)
      await sql`update apps.student_memberships set device_hash=${digest}, invite_hash=null, expires_at=null where student_id=${active[0].student_id}`;
    else
      await sql`insert into apps.student_memberships(class_id,name,device_hash) values(${cls},${name},${digest})`;
  });
  return { name, cls, device };
}

export async function dispatch(req, emit, raw) {
  raw ??= await req.text();
  ensure(raw.length < 1400000);
  const b = JSON.parse(raw);
  if (b.action === "attempt") emit?.({ type: "received" });
  if (b.action === "login") return login(b);
  if (b.action === "cards") return { csv: cards(await sheet()) };
  if (b.action === "link") {
    ensure(typeof b.code === "string");
    const key = await hash(b.code.replace(/[\s-]/g, "").toUpperCase());
    const device = crypto.randomUUID() + crypto.randomUUID();
    const deviceHash = await hash(device);
    const linked =
      await db`update apps.student_memberships set device_hash=${deviceHash},invite_hash=null,expires_at=null where invite_hash=${key} and expires_at>now() and active and device_hash is null and name=${b.name} and class_id=${b.cls} returning student_id`;
    ensure(
      linked.length,
      "코드와 로그인 이름, 반을 확인해 주세요. 사용했거나 만료된 코드는 선생님께 다시 받아 주세요.",
    );
    return { device };
  }
  const authorization = req.headers.get("authorization");
  ensure(authorization, "로그인이 필요해요.");
  const w =
    ["stats", "admin", "sync", "save", "generate"].includes(b.action) && b.week
      ? b.week
      : monday();
  ensure(/^\d{4}-\d\d-\d\d$/.test(w) && monday(Date.parse(w)) === w);
  if (authorization.startsWith("Bearer device.")) {
    ensure(
      ["start", "stats", "audio", "attempt", "reveal", "unlink"].includes(
        b.action,
      ),
    );
    const digest = await hash(authorization.slice("Bearer device.".length));
    const [s] =
      await db`select student_id,name,class_id from apps.student_memberships where device_hash=${digest} and active`;
    if (!s || s.name !== b.name || s.class_id !== b.cls)
      return { relink: true };
    if (b.action === "unlink") {
      await db`update apps.student_memberships set device_hash=null where device_hash=${digest}`;
      return { disconnected: true };
    }
    return student(s, w, b, emit);
  }
  ensure(
    ["admin", "sync", "save", "generate", "invite", "usage"].includes(b.action),
  );
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: { authorization, apikey: env("SUPABASE_ANON_KEY") },
  });
  ensure(r.ok, "다시 로그인해 주세요.");
  const user = await r.json();
  const { id } = user;
  ensure(id);
  return teacher(user, b, w);
}
export async function handleRequest(req) {
  const headers = {
    "Access-Control-Allow-Origin": env("LESSON_ORIGIN") ||
      "https://summer0701.github.io",
    "Access-Control-Allow-Headers": "authorization,apikey,content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    ensure(req.method === "POST");
    if (req.headers.get("accept") === "application/x-ndjson") {
      // Finish reading the upload before Edge Runtime starts the response stream.
      const raw = await req.text();
      return streamResponse(
        (emit) => dispatch(req, emit, raw),
        headers,
        (e) =>
          e instanceof Notice ? e.message : "회화 숙제를 다시 열어 주세요.",
      );
    }
    return Response.json(await dispatch(req), { headers });
  } catch (e) {
    return Response.json(
      {
        error: e instanceof Notice
          ? e.message
          : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.",
      },
      { headers, status: 400 },
    );
  }
}

if (Deno.env.get("LESSON_TEST") !== "true") Deno.serve(handleRequest);
