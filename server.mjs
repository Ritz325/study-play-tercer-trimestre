import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.mjs";
import { createSessionToken, hashPassword, hashSessionToken, isPasswordStrong, publicUser, verifyPassword } from "./auth.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";
const models = [...new Set([
  process.env.GEMINI_MODEL,
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.7-flash",
  "gemini-flash-lite-latest"
].filter(Boolean))];
const apiKey = process.env.GEMINI_API_KEY;
const maxBodyBytes = 256 * 1024;
const sessionCookieName = "study_play_session";
const sessionMaxAgeSeconds = 30 * 24 * 60 * 60;
const mentors = new Map([
  ["panda-zen", "Panda Zen"],
  ["zorro-spark", "Zorro Spark"],
  ["gata-luna", "Gata Luna"],
  ["tortuga-sage", "Tortuga Sage"]
]);
const subjectIds = new Set(["espanol", "ciencias", "matematicas"]);
const taskTrimesterSql = `COALESCE(tasks.trimester, CASE
  WHEN tasks.completed_at IS NULL THEN NULL
  WHEN to_char(tasks.completed_at, 'MM-DD') BETWEEN '01-26' AND '04-30' THEN 1
  WHEN to_char(tasks.completed_at, 'MM-DD') BETWEEN '05-04' AND '08-14' THEN 2
  WHEN to_char(tasks.completed_at, 'MM-DD') BETWEEN '08-17' AND '11-27' THEN 3
  ELSE NULL
END)`;
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function getCookie(req, name) {
  const cookies = req.headers.cookie?.split(";") || [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue;
    return decodeURIComponent(cookie.slice(separator + 1).trim());
  }
  return null;
}

function sessionCookie(req, token, maxAge = sessionMaxAgeSeconds) {
  const forwardedProto = req.headers["x-forwarded-proto"]?.split(",")[0].trim();
  const secure = forwardedProto === "https" || req.socket.encrypted;
  return `${sessionCookieName}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function requestHasAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  const forwardedProto = req.headers["x-forwarded-proto"]?.split(",")[0].trim();
  const protocol = forwardedProto || (req.socket.encrypted ? "https" : "http");
  try {
    const parsed = new URL(origin);
    if (parsed.origin === `${protocol}://${host}`) return true;
    return protocol === "http:"
      && parsed.protocol === "http:"
      && parsed.port === "5500"
      && ["localhost", "127.0.0.1"].includes(parsed.hostname)
      && ["localhost", "127.0.0.1"].includes((host || "").split(":")[0]);
  } catch {
    return false;
  }
}

async function getAuthenticatedUser(req) {
  if (!pool) return null;
  const token = getCookie(req, sessionCookieName);
  if (!token || token.length > 100) return null;
  const result = await pool.query(
    `SELECT users.*, mentors.name AS mentor_name
     FROM user_sessions
     JOIN users ON users.id = user_sessions.user_id
     LEFT JOIN (VALUES
       ('panda-zen', 'Panda Zen'),
       ('zorro-spark', 'Zorro Spark'),
       ('gata-luna', 'Gata Luna'),
       ('tortuga-sage', 'Tortuga Sage')
     ) AS mentors(id, name) ON mentors.id = users.mentor_id
     WHERE user_sessions.token_hash = $1 AND user_sessions.expires_at > now()`,
    [hashSessionToken(token)]
  );
  return result.rows[0] || null;
}

async function createDatabaseSession(client, userId) {
  const token = createSessionToken();
  await client.query(
    `INSERT INTO user_sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + ($3 * interval '1 second'))`,
    [userId, hashSessionToken(token), sessionMaxAgeSeconds]
  );
  return token;
}

async function requireRole(req, res, role) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    sendJson(res, 401, { error: "Inicia sesión para continuar." });
    return null;
  }
  if (user.role !== role) {
    sendJson(res, 403, { error: "No tienes permiso para realizar esta acción." });
    return null;
  }
  return user;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeTaskDate(value) {
  if (isValidDate(value)) return value;
  if (typeof value !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    || !Number.isFinite(Date.parse(value))) return null;
  const date = value.slice(0, 10);
  return isValidDate(date) ? date : null;
}

function formatDatabaseDate(value) {
  if (!(value instanceof Date)) return value;
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0")
  ].join("-");
}

function normalizeStudentTasks(input) {
  if (!input || typeof input !== "object" || !subjectIds.has(input.subjectId)) {
    throw Object.assign(new Error("Selecciona una materia válida."), { status: 400 });
  }
  if (!Array.isArray(input.tasks) || input.tasks.length > 200) {
    throw Object.assign(new Error("La lista de misiones no es válida."), { status: 400 });
  }
  const tasks = input.tasks.map(task => {
    if (!task || typeof task !== "object"
      || typeof task.id !== "string" || !task.id.trim() || task.id.length > 100
      || typeof task.title !== "string" || !task.title.trim() || task.title.length > 90
      || typeof task.completed !== "boolean") {
      throw Object.assign(new Error("Una misión contiene datos inválidos."), { status: 400 });
    }
    const rawDue = task.due || null;
    const due = rawDue === null ? null : normalizeTaskDate(rawDue);
    const rawCompletedAt = task.completedAt || (task.completed ? new Date().toISOString().slice(0, 10) : null);
    const completedAt = rawCompletedAt === null ? null : normalizeTaskDate(rawCompletedAt);
    const grade = task.grade === "" || task.grade === undefined ? null : task.grade;
    const trimester = task.trimester === "" || task.trimester === undefined || task.trimester === null
      ? null
      : Number(task.trimester);
    if ((rawDue !== null && due === null)
      || (rawCompletedAt !== null && completedAt === null)
      || (grade !== null && (!Number.isFinite(Number(grade)) || Number(grade) < 0 || Number(grade) > 5))
      || (trimester !== null && (!Number.isInteger(trimester) || trimester < 1 || trimester > 3))
      || (task.priority !== undefined && !["alta", "media", "baja"].includes(task.priority))
      || (task.description !== undefined && (typeof task.description !== "string" || task.description.length > 1500))
      || (task.subject !== undefined && (typeof task.subject !== "string" || task.subject.length > 100))) {
      throw Object.assign(new Error("Una misión contiene datos inválidos."), { status: 400 });
    }
    return {
      id: task.id.trim(),
      title: task.title.trim(),
      subject: typeof task.subject === "string" ? task.subject.trim() : null,
      due,
      priority: task.priority || null,
      description: typeof task.description === "string" ? task.description : null,
      completed: task.completed,
      grade: grade === null ? null : Number(grade),
      completedAt: completedAt && task.completed ? completedAt : null,
      trimester: task.completed ? trimester : null
    };
  });
  return { subjectId: input.subjectId, tasks };
}

async function handleStudentTasks(req, res) {
  if (!pool) {
    sendJson(res, 503, { error: "La base de datos no está configurada." });
    return;
  }
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/api/student/tasks/sync") {
    const subjectId = url.searchParams.get("subject");
    if (!subjectIds.has(subjectId)) {
      sendJson(res, 400, { error: "Selecciona una materia válida." });
      return;
    }
    const user = await requireRole(req, res, "student");
    if (!user) return;
    const result = await pool.query(
      `SELECT id, title, subject, due_date, priority, description, completed, grade,
              completed_at, trimester, review_status, teacher_grade, teacher_comment, reviewed_at
       FROM tasks
       WHERE user_id = $1 AND subject_id = $2
       ORDER BY created_at ASC`,
      [user.id, subjectId]
    );
    sendJson(res, 200, {
      tasks: result.rows.map(row => ({
        id: row.id,
        title: row.title,
        subject: row.subject,
        dueDate: formatDatabaseDate(row.due_date),
        priority: row.priority,
        description: row.description,
        completed: row.completed,
        grade: row.grade === null ? null : Number(row.grade),
        completedAt: formatDatabaseDate(row.completed_at),
        trimester: row.trimester,
        reviewStatus: row.review_status,
        teacherGrade: row.teacher_grade === null ? null : Number(row.teacher_grade),
        teacherComment: row.teacher_comment,
        reviewedAt: row.reviewed_at
      }))
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/student/tasks/reviews") {
    const subjectId = url.searchParams.get("subject");
    if (!subjectIds.has(subjectId)) {
      sendJson(res, 400, { error: "Selecciona una materia válida." });
      return;
    }
    const user = await requireRole(req, res, "student");
    if (!user) return;
    const result = await pool.query(
      `SELECT id, review_status, teacher_grade, teacher_comment, reviewed_at, completed_at
       FROM tasks
       WHERE user_id = $1 AND subject_id = $2 AND completed = true`,
      [user.id, subjectId]
    );
    sendJson(res, 200, {
      tasks: result.rows.map(row => ({
        id: row.id,
        reviewStatus: row.review_status,
        teacherGrade: row.teacher_grade === null ? null : Number(row.teacher_grade),
        teacherComment: row.teacher_comment,
        reviewedAt: row.reviewed_at,
        completedAt: formatDatabaseDate(row.completed_at)
      }))
    });
    return;
  }
  if (!requestHasAllowedOrigin(req)) {
    sendJson(res, 403, { error: "Origen de solicitud no permitido." });
    return;
  }
  if (req.method !== "POST" || req.url.split("?")[0] !== "/api/student/tasks/sync") {
    res.writeHead(405, { Allow: "POST", "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Método o ruta no permitidos." }));
    return;
  }
  const user = await requireRole(req, res, "student");
  if (!user) return;
  const input = normalizeStudentTasks(await readJson(req));
  const client = await pool.connect();
  const synced = [];
  try {
    await client.query("BEGIN");
    for (const task of input.tasks) {
      const result = await client.query(
        `INSERT INTO tasks
           (user_id, id, subject_id, title, subject, due_date, priority, description,
            completed, grade, completed_at, trimester)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (user_id, id) DO UPDATE SET
           title = EXCLUDED.title,
           subject = EXCLUDED.subject,
           due_date = EXCLUDED.due_date,
           priority = EXCLUDED.priority,
           description = EXCLUDED.description,
           completed = EXCLUDED.completed,
           grade = EXCLUDED.grade,
           completed_at = EXCLUDED.completed_at,
           trimester = EXCLUDED.trimester,
           updated_at = now(),
           review_status = CASE WHEN
             (tasks.title, tasks.subject, tasks.due_date, tasks.priority, tasks.description,
              tasks.completed, tasks.completed_at, tasks.trimester)
             IS DISTINCT FROM
             (EXCLUDED.title, EXCLUDED.subject, EXCLUDED.due_date, EXCLUDED.priority, EXCLUDED.description,
              EXCLUDED.completed, EXCLUDED.completed_at, EXCLUDED.trimester)
             THEN 'pending' ELSE tasks.review_status END,
           teacher_grade = CASE WHEN
             (tasks.title, tasks.subject, tasks.due_date, tasks.priority, tasks.description,
              tasks.completed, tasks.completed_at, tasks.trimester)
             IS DISTINCT FROM
             (EXCLUDED.title, EXCLUDED.subject, EXCLUDED.due_date, EXCLUDED.priority, EXCLUDED.description,
              EXCLUDED.completed, EXCLUDED.completed_at, EXCLUDED.trimester)
             THEN NULL ELSE tasks.teacher_grade END,
           teacher_comment = CASE WHEN
             (tasks.title, tasks.subject, tasks.due_date, tasks.priority, tasks.description,
              tasks.completed, tasks.completed_at, tasks.trimester)
             IS DISTINCT FROM
             (EXCLUDED.title, EXCLUDED.subject, EXCLUDED.due_date, EXCLUDED.priority, EXCLUDED.description,
              EXCLUDED.completed, EXCLUDED.completed_at, EXCLUDED.trimester)
             THEN NULL ELSE tasks.teacher_comment END,
           reviewed_by = CASE WHEN
             (tasks.title, tasks.subject, tasks.due_date, tasks.priority, tasks.description,
              tasks.completed, tasks.completed_at, tasks.trimester)
             IS DISTINCT FROM
             (EXCLUDED.title, EXCLUDED.subject, EXCLUDED.due_date, EXCLUDED.priority, EXCLUDED.description,
              EXCLUDED.completed, EXCLUDED.completed_at, EXCLUDED.trimester)
             THEN NULL ELSE tasks.reviewed_by END,
           reviewed_at = CASE WHEN
             (tasks.title, tasks.subject, tasks.due_date, tasks.priority, tasks.description,
              tasks.completed, tasks.completed_at, tasks.trimester)
             IS DISTINCT FROM
             (EXCLUDED.title, EXCLUDED.subject, EXCLUDED.due_date, EXCLUDED.priority, EXCLUDED.description,
              EXCLUDED.completed, EXCLUDED.completed_at, EXCLUDED.trimester)
             THEN NULL ELSE tasks.reviewed_at END
         WHERE tasks.subject_id = EXCLUDED.subject_id
         RETURNING id, review_status, teacher_grade, teacher_comment, reviewed_at, completed_at, trimester`,
        [
          user.id, task.id, input.subjectId, task.title, task.subject, task.due, task.priority,
          task.description, task.completed, task.grade, task.completedAt, task.trimester
        ]
      );
      if (!result.rows[0]) {
        throw Object.assign(new Error("El identificador de una misión ya pertenece a otra materia."), { status: 409 });
      }
      const row = result.rows[0];
      synced.push({
        id: row.id,
        reviewStatus: row.review_status,
        teacherGrade: row.teacher_grade === null ? null : Number(row.teacher_grade),
        teacherComment: row.teacher_comment,
        reviewedAt: row.reviewed_at,
        completedAt: formatDatabaseDate(row.completed_at),
        trimester: row.trimester
      });
    }
    await client.query("COMMIT");
    sendJson(res, 200, { tasks: synced });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function handleTeacherApi(req, res, url) {
  if (!pool) {
    sendJson(res, 503, { error: "La base de datos no está configurada." });
    return;
  }
  if (req.method !== "GET" && !requestHasAllowedOrigin(req)) {
    sendJson(res, 403, { error: "Origen de solicitud no permitido." });
    return;
  }
  const teacher = await requireRole(req, res, "teacher");
  if (!teacher) return;

  if (url.pathname === "/api/teacher/notifications" && req.method === "GET") {
    const result = await pool.query(
      `SELECT users.id AS student_id, users.name AS student_name,
              tasks.id AS task_id, tasks.subject_id, tasks.title, tasks.subject, tasks.due_date,
              tasks.priority, tasks.description, tasks.grade AS student_grade,
              tasks.completed_at, ${taskTrimesterSql} AS trimester
       FROM tasks
       JOIN users ON users.id = tasks.user_id
       WHERE users.role = 'student'
         AND tasks.completed = true
         AND tasks.review_status = 'pending'
       ORDER BY tasks.completed_at DESC NULLS LAST, lower(users.name), tasks.title`
    );
    sendJson(res, 200, {
      deliveries: result.rows.map(row => ({
        studentId: row.student_id,
        studentName: row.student_name,
        taskId: row.task_id,
        subjectId: row.subject_id,
        title: row.title,
        subject: row.subject,
        dueDate: formatDatabaseDate(row.due_date),
        priority: row.priority,
        description: row.description,
        studentGrade: row.student_grade === null ? null : Number(row.student_grade),
        completedAt: formatDatabaseDate(row.completed_at),
        trimester: row.trimester
      }))
    });
    return;
  }

  if (url.pathname === "/api/teacher/dashboard" && req.method === "GET") {
    const subjectId = url.searchParams.get("subject");
    const trimester = Number(url.searchParams.get("trimester"));
    if (!subjectIds.has(subjectId) || !Number.isInteger(trimester) || trimester < 0 || trimester > 3) {
      sendJson(res, 400, { error: "Selecciona una materia y un trimestre válidos." });
      return;
    }
    const result = await pool.query(
      `SELECT users.id AS student_id, users.name AS student_name, users.email AS student_email,
              tasks.id AS task_id, tasks.title, tasks.subject AS topic, tasks.description,
              tasks.due_date, tasks.priority, tasks.completed_at, tasks.grade AS student_grade,
              tasks.review_status, tasks.teacher_grade, tasks.teacher_comment, tasks.reviewed_at
       FROM users
       LEFT JOIN tasks
         ON tasks.user_id = users.id
        AND tasks.subject_id = $1
        AND tasks.completed = true
        AND (($2 = 0 AND ${taskTrimesterSql} IS NULL)
          OR ($2 > 0 AND ${taskTrimesterSql} = $2))
       WHERE users.role = 'student'
       ORDER BY lower(users.name), tasks.completed_at DESC NULLS LAST, tasks.title`,
      [subjectId, trimester]
    );
    const students = new Map();
    for (const row of result.rows) {
      if (!students.has(row.student_id)) {
        students.set(row.student_id, {
          id: row.student_id,
          name: row.student_name,
          email: row.student_email,
          missions: []
        });
      }
      if (row.task_id) {
        students.get(row.student_id).missions.push({
          id: row.task_id,
          title: row.title,
          topic: row.topic,
          description: row.description,
          dueDate: formatDatabaseDate(row.due_date),
          priority: row.priority,
          completedAt: formatDatabaseDate(row.completed_at),
          studentGrade: row.student_grade === null ? null : Number(row.student_grade),
          reviewStatus: row.review_status,
          teacherGrade: row.teacher_grade === null ? null : Number(row.teacher_grade),
          teacherComment: row.teacher_comment,
          reviewedAt: row.reviewed_at
        });
      }
    }
    const studentList = [...students.values()].map(student => {
      const reviewed = student.missions.filter(mission => mission.reviewStatus !== "pending");
      const grades = reviewed.map(mission => mission.teacherGrade).filter(Number.isFinite);
      return {
        ...student,
        completedCount: student.missions.length,
        reviewedCount: reviewed.length,
        correctCount: reviewed.filter(mission => mission.reviewStatus === "correct").length,
        averageGrade: grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null
      };
    });
    const missions = studentList.flatMap(student => student.missions);
    const reviewed = missions.filter(mission => mission.reviewStatus !== "pending");
    const grades = reviewed.map(mission => mission.teacherGrade).filter(Number.isFinite);
    sendJson(res, 200, {
      subject: subjectId,
      trimester,
      students: studentList,
      summary: {
        studentCount: studentList.length,
        completedCount: missions.length,
        pendingCount: missions.filter(mission => mission.reviewStatus === "pending").length,
        reviewedCount: reviewed.length,
        correctCount: reviewed.filter(mission => mission.reviewStatus === "correct").length,
        averageGrade: grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null
      }
    });
    return;
  }

  if (url.pathname === "/api/teacher/review" && req.method === "PUT") {
    const input = await readJson(req);
    const studentId = typeof input.studentId === "string" ? input.studentId : "";
    const taskId = typeof input.taskId === "string" ? input.taskId : "";
    const verdict = input.verdict;
    const teacherGrade = typeof input.teacherGrade === "number"
      ? input.teacherGrade
      : typeof input.teacherGrade === "string" && input.teacherGrade.trim()
        ? Number(input.teacherGrade)
        : Number.NaN;
    const comment = typeof input.comment === "string" ? input.comment.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)
      || !taskId || taskId.length > 100
      || !["correct", "incorrect"].includes(verdict)
      || !Number.isFinite(teacherGrade) || teacherGrade < 0 || teacherGrade > 5
      || Math.round(teacherGrade * 10) !== teacherGrade * 10
      || comment.length > 1000) {
      sendJson(res, 400, { error: "Completa una revisión válida con una nota entre 0 y 5." });
      return;
    }
    const result = await pool.query(
      `UPDATE tasks
       SET review_status = $1, teacher_grade = $2, teacher_comment = $3,
           reviewed_by = $4, reviewed_at = now(), updated_at = now()
       FROM users AS students
       WHERE tasks.user_id = students.id
         AND students.role = 'student'
         AND tasks.user_id = $5
         AND tasks.id = $6
         AND tasks.completed = true
       RETURNING tasks.id, tasks.review_status, tasks.teacher_grade,
                 tasks.teacher_comment, tasks.reviewed_at`,
      [verdict, teacherGrade, comment || null, teacher.id, studentId, taskId]
    );
    if (!result.rows[0]) {
      sendJson(res, 404, { error: "No se encontró una misión completada para revisar." });
      return;
    }
    const row = result.rows[0];
    sendJson(res, 200, {
      task: {
        id: row.id,
        reviewStatus: row.review_status,
        teacherGrade: Number(row.teacher_grade),
        teacherComment: row.teacher_comment,
        reviewedAt: row.reviewed_at
      }
    });
    return;
  }

  if (url.pathname === "/api/teacher/summary" && req.method === "GET") {
    const result = await pool.query(
      `SELECT COUNT(DISTINCT users.id)::integer AS student_count,
              COUNT(tasks.id) FILTER (WHERE tasks.completed)::integer AS completed_count,
              COUNT(tasks.id) FILTER (WHERE tasks.completed AND tasks.review_status = 'pending')::integer AS pending_count,
              COUNT(tasks.id) FILTER (WHERE tasks.completed AND tasks.review_status <> 'pending')::integer AS reviewed_count,
              COUNT(tasks.id) FILTER (WHERE tasks.completed AND tasks.review_status = 'correct')::integer AS correct_count,
              AVG(tasks.teacher_grade) FILTER (WHERE tasks.completed AND tasks.review_status <> 'pending') AS average_grade
       FROM users
       LEFT JOIN tasks ON tasks.user_id = users.id
       WHERE users.role = 'student'`
    );
    const row = result.rows[0];
    sendJson(res, 200, {
      studentCount: row.student_count,
      completedCount: row.completed_count,
      pendingCount: row.pending_count,
      reviewedCount: row.reviewed_count,
      correctCount: row.correct_count,
      averageGrade: row.average_grade === null ? null : Number(row.average_grade)
    });
    return;
  }

  sendJson(res, 404, { error: "Ruta docente no encontrada." });
}

async function handleAdminApi(req, res, url) {
  if (!pool) {
    sendJson(res, 503, { error: "La base de datos no está configurada." });
    return;
  }
  if (req.method !== "GET") {
    res.writeHead(405, { Allow: "GET", "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Método no permitido." }));
    return;
  }

  const admin = await requireRole(req, res, "admin");
  if (!admin) return;
  if (url.pathname !== "/api/admin/dashboard") {
    sendJson(res, 404, { error: "Ruta de administración no encontrada." });
    return;
  }

  const [totalsResult, subjectsResult, monthsResult, distributionResult] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM users WHERE role = 'student')::integer AS student_count,
         (SELECT COUNT(*) FROM users WHERE role = 'teacher')::integer AS teacher_count,
         (SELECT COUNT(*) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed)::integer AS completed_count,
         (SELECT COUNT(*) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed AND tasks.review_status = 'pending')::integer AS pending_count,
         (SELECT COUNT(*) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed AND tasks.review_status <> 'pending')::integer AS reviewed_count,
         (SELECT COUNT(*) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed AND tasks.review_status = 'correct')::integer AS correct_count,
         (SELECT COUNT(*) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed AND tasks.review_status = 'incorrect')::integer AS incorrect_count,
         (SELECT AVG(tasks.teacher_grade) FROM tasks
          JOIN users ON users.id = tasks.user_id
          WHERE users.role = 'student' AND tasks.completed AND tasks.review_status <> 'pending') AS average_grade`
    ),
    pool.query(
      `SELECT subjects.id AS subject_id,
              COUNT(tasks.id)::integer AS completed_count,
              COUNT(tasks.id) FILTER (WHERE tasks.review_status = 'pending')::integer AS pending_count,
              COUNT(tasks.id) FILTER (WHERE tasks.review_status <> 'pending')::integer AS reviewed_count,
              AVG(tasks.teacher_grade) FILTER (WHERE tasks.review_status <> 'pending') AS average_grade
       FROM (VALUES ('espanol'), ('ciencias'), ('matematicas')) AS subjects(id)
       LEFT JOIN tasks ON tasks.subject_id = subjects.id AND tasks.completed = true
       LEFT JOIN users ON users.id = tasks.user_id AND users.role = 'student'
       WHERE tasks.id IS NULL OR users.id IS NOT NULL
       GROUP BY subjects.id
       ORDER BY subjects.id`
    ),
    pool.query(
      `WITH months AS (
         SELECT generate_series(
           date_trunc('month', CURRENT_DATE) - interval '11 months',
           date_trunc('month', CURRENT_DATE),
           interval '1 month'
         ) AS month_start
       ),
       grades AS (
         SELECT tasks.reviewed_at, tasks.teacher_grade
         FROM tasks
         JOIN users ON users.id = tasks.user_id
         WHERE users.role = 'student'
           AND tasks.completed
           AND tasks.review_status <> 'pending'
           AND tasks.reviewed_at >= date_trunc('month', CURRENT_DATE) - interval '11 months'
       )
       SELECT to_char(months.month_start, 'YYYY-MM') AS month,
              COUNT(grades.teacher_grade)::integer AS reviewed_count,
              AVG(grades.teacher_grade) AS average_grade
       FROM months
       LEFT JOIN grades
         ON grades.reviewed_at >= months.month_start
        AND grades.reviewed_at < months.month_start + interval '1 month'
       GROUP BY months.month_start
       ORDER BY months.month_start`
    ),
    pool.query(
      `WITH student_averages AS (
         SELECT users.id, AVG(tasks.teacher_grade) AS average_grade
         FROM users
         JOIN tasks ON tasks.user_id = users.id
         WHERE users.role = 'student'
           AND tasks.completed
           AND tasks.review_status <> 'pending'
         GROUP BY users.id
       )
       SELECT COUNT(*)::integer AS students_with_grades,
              COUNT(*) FILTER (WHERE average_grade < 3)::integer AS below_three,
              COUNT(*) FILTER (WHERE average_grade >= 3 AND average_grade < 4)::integer AS from_three_to_four,
              COUNT(*) FILTER (WHERE average_grade >= 4 AND average_grade < 4.5)::integer AS from_four_to_four_five,
              COUNT(*) FILTER (WHERE average_grade >= 4.5)::integer AS from_four_five
       FROM student_averages`
    )
  ]);
  const totals = totalsResult.rows[0];
  const distribution = distributionResult.rows[0];
  sendJson(res, 200, {
    generatedAt: new Date().toISOString(),
    totals: {
      studentCount: totals.student_count,
      teacherCount: totals.teacher_count,
      completedCount: totals.completed_count,
      pendingCount: totals.pending_count,
      reviewedCount: totals.reviewed_count,
      correctCount: totals.correct_count,
      incorrectCount: totals.incorrect_count,
      averageGrade: totals.average_grade === null ? null : Number(totals.average_grade)
    },
    subjects: subjectsResult.rows.map(row => ({
      subjectId: row.subject_id,
      completedCount: row.completed_count,
      pendingCount: row.pending_count,
      reviewedCount: row.reviewed_count,
      averageGrade: row.average_grade === null ? null : Number(row.average_grade)
    })),
    monthly: monthsResult.rows.map(row => ({
      month: row.month,
      reviewedCount: row.reviewed_count,
      averageGrade: row.average_grade === null ? null : Number(row.average_grade)
    })),
    distribution: {
      studentsWithGrades: distribution.students_with_grades,
      belowThree: distribution.below_three,
      fromThreeToFour: distribution.from_three_to_four,
      fromFourToFourFive: distribution.from_four_to_four_five,
      fromFourFive: distribution.from_four_five
    }
  });
}

async function handleAuth(req, res, url) {
  if (!pool) {
    sendJson(res, 503, { error: "La base de datos no está configurada." });
    return;
  }
  if (!requestHasAllowedOrigin(req)) {
    sendJson(res, 403, { error: "Origen de solicitud no permitido." });
    return;
  }
  if (url.pathname === "/api/auth/register" && req.method === "POST") {
    const input = await readJson(req);
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    const role = input.role === undefined ? "student" : input.role;
    if (!name || name.length > 32 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { error: "Escribe un nombre y un correo electrónico válidos." });
      return;
    }
    if (!["student", "teacher"].includes(role)) {
      sendJson(res, 400, { error: "Selecciona Estudiante o Docente. El administrador se crea manualmente." });
      return;
    }
    if (!isPasswordStrong(password) || Buffer.byteLength(password, "utf8") > 128) {
      sendJson(res, 400, { error: "La contraseña debe tener mínimo 8 caracteres, una mayúscula, una minúscula, un número, un carácter especial y no superar 128 bytes." });
      return;
    }
    if (input.acceptTerms !== true) {
      sendJson(res, 400, { error: "Debes aceptar los términos y la política de privacidad." });
      return;
    }

    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING *",
        [name, email, passwordHash, role]
      );
      const token = await createDatabaseSession(client, inserted.rows[0].id);
      await client.query("COMMIT");
      res.setHeader("Set-Cookie", sessionCookie(req, token));
      sendJson(res, 201, { user: publicUser(inserted.rows[0]) });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") {
        sendJson(res, 409, { error: "Ya existe una cuenta con ese correo electrónico." });
        return;
      }
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  if (url.pathname === "/api/auth/login" && req.method === "POST") {
    const input = await readJson(req);
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (!email || !password || Buffer.byteLength(password, "utf8") > 128) {
      sendJson(res, 400, { error: "Ingresa un correo y una contraseña válidos." });
      return;
    }
    const result = await pool.query(
      `SELECT users.*, mentors.name AS mentor_name
       FROM users
       LEFT JOIN (VALUES
         ('panda-zen', 'Panda Zen'),
         ('zorro-spark', 'Zorro Spark'),
         ('gata-luna', 'Gata Luna'),
         ('tortuga-sage', 'Tortuga Sage')
       ) AS mentors(id, name) ON mentors.id = users.mentor_id
       WHERE lower(users.email) = $1`,
      [email]
    );
    if (!result.rows[0] || !(await verifyPassword(password, result.rows[0].password_hash))) {
      sendJson(res, 401, { error: "Correo o contraseña incorrectos." });
      return;
    }

    const token = createSessionToken();
    await pool.query(
      `INSERT INTO user_sessions (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + ($3 * interval '1 second'))`,
      [result.rows[0].id, hashSessionToken(token), sessionMaxAgeSeconds]
    );
    res.setHeader("Set-Cookie", sessionCookie(req, token));
    sendJson(res, 200, { user: publicUser(result.rows[0]) });
    return;
  }

  if (url.pathname === "/api/auth/me" && req.method === "GET") {
    const row = await getAuthenticatedUser(req);
    sendJson(res, 200, { user: row ? publicUser(row) : null });
    return;
  }

  if (url.pathname === "/api/auth/logout" && req.method === "POST") {
    const token = getCookie(req, sessionCookieName);
    if (token) {
      await pool.query("DELETE FROM user_sessions WHERE token_hash = $1", [hashSessionToken(token)]);
    }
    res.setHeader("Set-Cookie", sessionCookie(req, "", 0));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/auth/mentor" && req.method === "PUT") {
    const input = await readJson(req);
    if (typeof input.mentorId !== "string" || !mentors.has(input.mentorId)) {
      sendJson(res, 400, { error: "Selecciona un mentor válido." });
      return;
    }
    const row = await getAuthenticatedUser(req);
    if (!row) {
      sendJson(res, 401, { error: "Inicia sesión para elegir tu mentor." });
      return;
    }
    const updated = await pool.query(
      `UPDATE users SET mentor_id = $1, updated_at = now()
       WHERE id = $2
       RETURNING users.*, $3::text AS mentor_name`,
      [input.mentorId, row.id, mentors.get(input.mentorId)]
    );
    sendJson(res, 200, { user: publicUser(updated.rows[0]) });
    return;
  }

  if (url.pathname === "/api/auth/profile" && req.method === "PUT") {
    const input = await readJson(req);
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (!name || name.length > 32 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { error: "Escribe un nombre y un correo electrónico válidos." });
      return;
    }
    const row = await getAuthenticatedUser(req);
    if (!row) {
      sendJson(res, 401, { error: "Inicia sesión para actualizar tu perfil." });
      return;
    }
    try {
      await pool.query(
        "UPDATE users SET name = $1, email = $2, updated_at = now() WHERE id = $3",
        [name, email, row.id]
      );
    } catch (error) {
      if (error.code === "23505") {
        sendJson(res, 409, { error: "Ya existe una cuenta con ese correo electrónico." });
        return;
      }
      throw error;
    }
    const updated = await getAuthenticatedUser(req);
    sendJson(res, 200, { user: publicUser(updated) });
    return;
  }

  res.writeHead(405, { Allow: "GET, POST, PUT", "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: "Método no permitido." }));
}

function allowedMentorOrigin(origin, host) {
  if (!origin) return true;
  if (origin === `http://${host}` || origin === `https://${host}`) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "http:"
      && parsed.port === "5500"
      && ["localhost", "127.0.0.1"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

function setMentorCorsHeaders(res, origin) {
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");
}

function readJson(req) {
  return new Promise((resolveBody, reject) => {
    let body = "";
    let tooLarge = false;
    req.setEncoding("utf8");
    req.on("data", chunk => {
      if (tooLarge) return;
      body += chunk;
      if (Buffer.byteLength(body) > maxBodyBytes) {
        tooLarge = true;
        reject(Object.assign(new Error("La solicitud supera el tamaño permitido."), { status: 413 }));
        req.resume();
      }
    });
    req.on("end", () => {
      if (tooLarge) return;
      try {
        resolveBody(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("El cuerpo de la solicitud debe ser JSON válido."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function cleanTask(task) {
  if (!task || typeof task !== "object") return null;
  const fields = ["id", "title", "subject", "subjectId", "due", "priority", "description", "topic", "objective", "instructions", "content"];
  const clean = Object.fromEntries(fields
    .filter(key => typeof task[key] === "string")
    .map(key => [key, task[key].slice(0, key === "id" ? 100 : 1500)]));
  clean.completed = Boolean(task.completed);
  return clean;
}

function normalizeRequest(input) {
  if (!input || typeof input !== "object" || typeof input.question !== "string") {
    throw Object.assign(new Error("La pregunta es obligatoria."), { status: 400 });
  }
  const question = input.question.trim().slice(0, 500);
  if (!question) throw Object.assign(new Error("Escribe una pregunta antes de enviarla."), { status: 400 });

  const history = Array.isArray(input.history) ? input.history.slice(-31)
    .filter(item => item && ["user", "mentor"].includes(item.role) && typeof item.text === "string")
    .filter((item, index, items) => index !== items.length - 1 || item.role !== "user" || item.text.trim() !== question)
    .slice(-30)
    .map(item => ({
      role: item.role === "user" ? "user" : "model",
      parts: [{ text: item.text.slice(0, 1500) }]
    })) : [];
  const tasks = Array.isArray(input.tasks) ? input.tasks.slice(0, 60).map(cleanTask).filter(Boolean) : [];

  return {
    question,
    language: input.language === "en" ? "en" : "es",
    mentor: typeof input.mentor === "string" ? input.mentor.slice(0, 60) : "Tu mentor",
    task: cleanTask(input.task),
    tasks,
    history
  };
}

async function answerWithGemini(payload) {
  const allowedSubjects = new Set(["espanol", "ciencias", "matematicas"]);
  const refusal = payload.language === "en"
    ? "Let's learn together! I can only help with a Spanish, Natural Science, or Mathematics task registered in STUDY PLAY. Select one of your tasks and we'll work through it step by step."
    : "¡Vamos a aprender juntos! Solo puedo ayudarte con el tema de una tarea de Español, Ciencias Naturales o Matemáticas que esté registrada en STUDY PLAY. Selecciona una de tus tareas y la revisamos paso a paso";
  if (!payload.task || !allowedSubjects.has(payload.task.subjectId)) return { reply: refusal, activity: null, assessment: "not_assessed" };
  if (!apiKey) {
    throw Object.assign(new Error("Falta configurar GEMINI_API_KEY en el servidor."), { status: 503 });
  }

  const instructions = await readFile(resolve(root, "mentor-instructions.txt"), "utf8");
  const languageInstruction = payload.language === "en"
    ? "\n\nLANGUAGE REQUIREMENT: Respond to the student in English. Keep all explanations, questions, hints, and interactive activity text in English. Preserve the educational and safety rules above."
    : "\n\nREQUISITO DE IDIOMA: Responde al estudiante en español. Mantén en español las explicaciones, preguntas, pistas y actividades interactivas. Conserva las reglas educativas y de seguridad anteriores.";
  const context = [
    `Nombre del mentor: ${payload.mentor}`,
    `Misión seleccionada: ${JSON.stringify(payload.task)}`,
    `Misiones registradas: ${JSON.stringify(payload.tasks)}`,
    `Pregunta actual: ${payload.question}`
  ].join("\n");
  const contents = [...payload.history, { role: "user", parts: [{ text: context }] }];
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: `${instructions}${languageInstruction}` }] },
    contents,
    generationConfig: {
      temperature: 0.6,
      maxOutputTokens: 700,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          reply: { type: "STRING" },
          assessment: { type: "STRING", enum: ["not_assessed", "in_progress", "understood", "needs_support"] },
          activity: {
            type: "OBJECT",
            nullable: true,
            properties: {
              type: { type: "STRING", enum: ["multiple_choice", "true_false", "short_answer"] },
              question: { type: "STRING" },
              options: { type: "ARRAY", items: { type: "STRING" } }
            },
            required: ["type", "question", "options"]
          }
        },
        required: ["reply", "activity", "assessment"]
      }
    }
  });
  const transientStatuses = new Set([429, 500, 502, 503, 504]);
  let lastError = "";
  for (const [modelIndex, candidate] of models.entries()) {
    let retryTransient = true;
    while (retryTransient) {
      retryTransient = false;
    let response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body,
          signal: AbortSignal.timeout(30000)
        }
      );
    } catch (error) {
      console.error(`No se pudo conectar con Gemini usando ${candidate}:`, error);
      lastError = "No se pudo conectar con Gemini. Comprueba tu conexión a Internet.";
      continue;
    }
    const responseText = await response.text();
    let result;
    try {
      result = JSON.parse(responseText);
    } catch {
      console.error(`Gemini respondió con un formato inesperado usando ${candidate} (HTTP ${response.status}).`);
      lastError = "Gemini devolvió una respuesta inesperada. Inténtalo de nuevo.";
      continue;
    }
    if (!response.ok) {
      const providerError = result.error || {};
      const reason = providerError.message || `HTTP ${response.status}`;
      console.error(`Gemini ${candidate}: HTTP ${response.status} ${providerError.status || ""} ${reason}`);
      lastError = transientStatuses.has(response.status)
        ? "Los modelos de Gemini están ocupados en este momento."
        : `Gemini rechazó la solicitud: ${reason}`;
      if (!transientStatuses.has(response.status)) break;
      if (response.status === 503 && modelIndex === 0) {
        await new Promise(resolveDelay => setTimeout(resolveDelay, 1200));
        retryTransient = true;
        continue;
      }
      continue;
    }

    const modelText = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();
    try {
      const parsed = JSON.parse(modelText);
      if (typeof parsed.reply !== "string" || !parsed.reply.trim()) throw new Error("Falta el texto de respuesta.");
      if (!["not_assessed", "in_progress", "understood", "needs_support"].includes(parsed.assessment)) {
        throw new Error("Falta el estado de evaluación del estudiante.");
      }
      let activity = null;
      if (parsed.activity != null) {
        const candidateActivity = parsed.activity;
        if (!["multiple_choice", "true_false", "short_answer"].includes(candidateActivity.type)
          || typeof candidateActivity.question !== "string"
          || !candidateActivity.question.trim()
          || !Array.isArray(candidateActivity.options)
          || candidateActivity.options.some(option => typeof option !== "string")) {
          throw new Error("El formato de la actividad interactiva no es válido.");
        }
        const options = candidateActivity.options.map(option => option.trim().slice(0, 180)).filter(Boolean).slice(0, 4);
        if (candidateActivity.type !== "short_answer" && options.length < 2) {
          throw new Error("La pregunta interactiva debe incluir al menos dos opciones.");
        }
        activity = {
          type: candidateActivity.type,
          question: candidateActivity.question.trim().slice(0, 500),
          options
        };
      }
      return { reply: parsed.reply.trim(), activity, assessment: parsed.assessment };
    } catch (error) {
      console.error(`Gemini devolvió una respuesta estructurada inválida usando ${candidate}:`, error);
      lastError = "Gemini no pudo preparar la actividad interactiva. Inténtalo de nuevo.";
    }
    }
  }
  throw Object.assign(new Error(`${lastError} Espera unos segundos y vuelve a intentarlo.`), { status: 503 });
}

async function serveStatic(req, res, pathname) {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400).end("Ruta inválida");
    return;
  }
  const segments = decoded.split("/").filter(Boolean);
  if (segments.some(segment => segment.startsWith("."))) {
    res.writeHead(404).end("No encontrado");
    return;
  }
  const filePath = resolve(root, `.${decoded === "/" ? "/index.html" : decoded}`);
  if (!filePath.startsWith(root + sep)) {
    res.writeHead(404).end("No encontrado");
    return;
  }
  try {
    if (!(await stat(filePath)).isFile()) throw new Error("No es un archivo");
    const data = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache"
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado");
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/student/")) {
    try {
      await handleStudentTasks(req, res);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error("Error al sincronizar misiones del estudiante:", error.message);
      sendJson(res, status, { error: status === 500 ? "No se pudieron sincronizar las misiones." : error.message });
    }
    return;
  }
  if (url.pathname.startsWith("/api/teacher/")) {
    try {
      await handleTeacherApi(req, res, url);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error("Error en el servicio docente:", error.message);
      sendJson(res, status, { error: status === 500 ? "No se pudo completar la operación docente." : error.message });
    }
    return;
  }
  if (url.pathname.startsWith("/api/admin/")) {
    try {
      await handleAdminApi(req, res, url);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error("Error en el servicio de administración:", error.message);
      sendJson(res, status, { error: status === 500 ? "No se pudo cargar el informe administrativo." : error.message });
    }
    return;
  }
  if (url.pathname.startsWith("/api/auth/")) {
    try {
      await handleAuth(req, res, url);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error("Error en el servicio de autenticación:", error.message);
      sendJson(res, status, { error: status === 500 ? "No se pudo completar la operación. Inténtalo de nuevo." : error.message });
    }
    return;
  }
  if (url.pathname === "/healthz") {
    if (pool) {
      try {
        await pool.query("SELECT 1");
      } catch (error) {
        console.error("La comprobación de PostgreSQL falló:", error.message);
        sendJson(res, 503, { status: "error", database: "disconnected" });
        return;
      }
      sendJson(res, 200, { status: "ok", database: "connected" });
      return;
    }
    sendJson(res, 200, { status: "ok", database: "not_configured" });
    return;
  }
  if (url.pathname === "/api/mentor") {
    const origin = req.headers.origin;
    const host = req.headers.host || `127.0.0.1:${port}`;
    if (!allowedMentorOrigin(origin, host)) {
      sendJson(res, 403, { error: "Origen de solicitud no permitido." });
      return;
    }
    if (origin) setMentorCorsHeaders(res, origin);
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405, { Allow: "POST", "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Usa POST para enviar una pregunta." }));
      return;
    }
    try {
      const payload = normalizeRequest(await readJson(req));
      sendJson(res, 200, await answerWithGemini(payload));
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 502;
      if (status >= 500) console.error("No se pudo responder al chat:", error);
      sendJson(res, status, { error: error.message });
    }
    return;
  }
  await serveStatic(req, res, url.pathname);
});

async function startServer() {
  if (pool) {
    await pool.query("SELECT 1");
    console.log("Conexión a PostgreSQL establecida.");
  }

  server.listen(port, host, () => {
    const browserHost = host === "0.0.0.0" ? "127.0.0.1" : host;
    console.log(`Study Play disponible en http://${browserHost}:${port}`);
    if (!apiKey) console.warn("Configura GEMINI_API_KEY para habilitar las respuestas de Gemini.");
  });
}

startServer().catch(async error => {
  console.error("No se pudo iniciar el servidor:", error.message);
  if (pool) await pool.end();
  process.exitCode = 1;
});
