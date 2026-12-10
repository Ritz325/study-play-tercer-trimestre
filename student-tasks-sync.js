const mergeTeacherReviews = (tasks, serverTasks) => {
  const synced = new Map(serverTasks.map(task => [task.id, task]));
  return tasks.map(task => {
    const serverTask = synced.get(task.id);
    if (!serverTask) return task;
    return {
      ...task,
      reviewStatus: serverTask.reviewStatus,
      teacherGrade: serverTask.teacherGrade,
      teacherComment: serverTask.teacherComment,
      reviewedAt: serverTask.reviewedAt,
      completedAt: serverTask.completedAt,
      trimester: serverTask.trimester ?? task.trimester,
      deliveryConfirmed: task.completed && Boolean(serverTask.completedAt)
    };
  });
};

async function readTaskResponse(response, errorMessage) {
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("El servidor no devolvió una respuesta válida al sincronizar tus misiones.");
  }
  if (!response.ok) throw new Error(result.error || errorMessage);
  return result;
}

const mapDatabaseTask = task => ({
  id: task.id,
  title: task.title,
  subject: task.subject,
  due: task.dueDate,
  priority: task.priority,
  description: task.description,
  completed: task.completed,
  grade: task.grade,
  completedAt: task.completedAt,
  trimester: task.trimester,
  reviewStatus: task.reviewStatus,
  teacherGrade: task.teacherGrade,
  teacherComment: task.teacherComment,
  reviewedAt: task.reviewedAt
});

function isStudent() {
  let user;
  try {
    user = JSON.parse(localStorage.getItem("studyPlayUser") || "null");
  } catch {
    return false;
  }
  return user?.role === "student";
}

window.StudyPlayTaskSync = async (subjectId, tasks) => {
  if (!isStudent()) return null;

  const response = await fetch("/api/student/tasks/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subjectId, tasks })
  });
  const result = await readTaskResponse(response, "No se pudieron sincronizar tus misiones.");
  return mergeTeacherReviews(tasks, result.tasks);
};

window.StudyPlayTaskLoad = async subjectId => {
  if (!isStudent()) return null;
  const response = await fetch(`/api/student/tasks/sync?subject=${encodeURIComponent(subjectId)}`);
  const result = await readTaskResponse(response, "No se pudieron cargar tus misiones.");
  return Array.isArray(result.tasks) ? result.tasks.map(mapDatabaseTask) : null;
};

window.StudyPlayTaskRefreshReviews = async (subjectId, tasks) => {
  if (!isStudent()) return null;
  const response = await fetch(`/api/student/tasks/reviews?subject=${encodeURIComponent(subjectId)}`);
  const result = await readTaskResponse(response, "No se pudo actualizar la revisión docente.");
  return mergeTeacherReviews(tasks, result.tasks);
};
