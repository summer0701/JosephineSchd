import { db, env, ensure, hash, sheet, quota, Notice } from "./services.js";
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
    ensure(typeof b.name === "string" && b.name.trim() && b.name.length <= 60);
    const code = crypto.randomUUID();
    const key = await hash(code);
    if (b.id) {
      const rows =
        await db`update apps.student_memberships set invite_hash=${key},expires_at=now()+interval '24 hours',auth_user_id=null where student_id=${b.id} and class_id=${c} and active returning name`;
      ensure(rows.length);
    } else
      await db`insert into apps.student_memberships(class_id,name,invite_hash,expires_at) values(${c},${b.name.trim()},${key},now()+interval '24 hours')`;
    return { code };
  }
  const a = await latest(db, c, w);
  const people =
    await db`select m.student_id id,m.name,e.assignment_id from apps.student_memberships m left join apps.lesson_enrollments e on e.student_id=m.student_id and e.week_start=${w} where m.class_id=${c} and m.active order by m.name,m.student_id`;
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

export async function dispatch(req) {
  const raw = await req.text();
  ensure(raw.length < 1400000);
  const b = JSON.parse(raw);
  if (b.action === "cards") return { csv: cards(await sheet()) };
  const authorization = req.headers.get("authorization");
  ensure(authorization, "로그인이 필요해요.");
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: { authorization, apikey: env("SUPABASE_ANON_KEY") },
  });
  ensure(r.ok, "다시 로그인해 주세요.");
  const user = await r.json();
  const { id } = user;
  ensure(id);
  const w =
    ["stats", "admin", "sync", "save", "generate"].includes(b.action) && b.week
      ? b.week
      : monday();
  ensure(/^\d{4}-\d\d-\d\d$/.test(w) && monday(Date.parse(w)) === w);
  if (
    ["admin", "sync", "save", "generate", "invite", "usage"].includes(b.action)
  )
    return teacher(user, b, w);
  if (b.action === "link") {
    ensure(typeof b.code === "string");
    const key = await hash(b.code.trim());
    const linked =
      await db`update apps.student_memberships set auth_user_id=${id},invite_hash=null,expires_at=null where invite_hash=${key} and expires_at>now() and active and auth_user_id is null and name=${b.name} and class_id=${b.cls} returning student_id`;
    ensure(linked.length, "초대 코드와 반, 이름을 확인해 주세요.");
    return { linked: true };
  }
  const [s] =
    await db`select student_id,name,class_id from apps.student_memberships where auth_user_id=${id} and active`;
  ensure(
    s && s.name === b.name && s.class_id === b.cls,
    "선생님이 발급한 초대 코드로 계정을 연결해 주세요.",
  );
  return student(s, w, b);
}
if (Deno.env.get("LESSON_TEST") !== "true")
  Deno.serve(async (req) => {
    const headers = {
      "Access-Control-Allow-Origin":
        env("LESSON_ORIGIN") || "https://summer0701.github.io",
      "Access-Control-Allow-Headers": "authorization,apikey,content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers });
    try {
      ensure(req.method === "POST");
      return Response.json(await dispatch(req), { headers });
    } catch (e) {
      return Response.json(
        {
          error:
            e instanceof Notice
              ? e.message
              : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.",
        },
        { headers, status: 400 },
      );
    }
  });
