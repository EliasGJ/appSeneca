import pool from "../config/db.js";

export async function joinClassByCode(studentId, accessCode) {
  const [classes] = await pool.execute(
    "SELECT id FROM classes WHERE access_code = ? LIMIT 1",
    [accessCode],
  );

  if (!classes[0]) {
    return { ok: false, reason: "invalid_code" };
  }

  const classId = classes[0].id;

  await pool.execute(
    "INSERT IGNORE INTO class_students (class_id, student_id) VALUES (?, ?)",
    [classId, studentId],
  );

  return { ok: true, classId };
}

export async function listStudentClasses(studentId) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.name, c.access_code, u.full_name AS professor_name
     FROM class_students cs
     JOIN classes c ON c.id = cs.class_id
     JOIN users u ON u.id = c.professor_id
     WHERE cs.student_id = ?
     ORDER BY c.name`,
    [studentId],
  );
  return rows;
}

export async function listActiveAssignments(studentId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT ea.id, t.title, t.description, t.duration_minutes,
            ea.starts_at, ea.ends_at,
            IF(at.id IS NULL, 0, 1) AS already_submitted,
            at.score
     FROM exam_assignments ea
     JOIN tests t ON t.id = ea.test_id
     LEFT JOIN exam_attempts at ON at.assignment_id = ea.id AND at.student_id = ?
     LEFT JOIN class_students cs ON cs.class_id = ea.class_id AND cs.student_id = ?
     WHERE (ea.student_id = ? OR cs.student_id = ?)
     ORDER BY ea.starts_at DESC`,
    [studentId, studentId, studentId, studentId],
  );
  return rows;
}

export async function getAssignmentForStudent(assignmentId, studentId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT ea.id, t.title, t.description, t.duration_minutes,
            ea.starts_at, ea.ends_at
     FROM exam_assignments ea
     JOIN tests t ON t.id = ea.test_id
     LEFT JOIN class_students cs ON cs.class_id = ea.class_id AND cs.student_id = ?
     WHERE ea.id = ? AND (ea.student_id = ? OR cs.student_id = ?)
     LIMIT 1`,
    [studentId, assignmentId, studentId, studentId],
  );
  return rows[0] || null;
}

function computeEffectiveEndDate(assignment, attemptStartedAt) {
  const assignmentEnd = new Date(assignment.ends_at);
  const startedAt = new Date(attemptStartedAt);
  const durationEnd = new Date(startedAt.getTime() + Number(assignment.duration_minutes) * 60 * 1000);
  return assignmentEnd < durationEnd ? assignmentEnd : durationEnd;
}

export async function ensureAttemptStarted(assignmentId, studentId) {
  const assignment = await getAssignmentForStudent(assignmentId, studentId);
  if (!assignment) {
    return { ok: false, reason: "not_allowed" };
  }

  const now = new Date();
  const start = new Date(assignment.starts_at);
  const end = new Date(assignment.ends_at);

  if (now < start || now > end) {
    return { ok: false, reason: "window_closed" };
  }

  let attempt = await getAttempt(assignmentId, studentId);
  if (attempt?.submitted_at) {
    return { ok: false, reason: "already_submitted" };
  }

  if (!attempt) {
    const [insert] = await pool.execute(
      "INSERT INTO exam_attempts (assignment_id, student_id, started_at) VALUES (?, ?, ?)",
      [assignmentId, studentId, now],
    );
    attempt = {
      id: insert.insertId,
      assignment_id: assignmentId,
      student_id: studentId,
      started_at: now,
      submitted_at: null,
    };
  }

  const effectiveEndAt = computeEffectiveEndDate(assignment, attempt.started_at);
  if (now > effectiveEndAt) {
    return { ok: false, reason: "time_limit_exceeded" };
  }

  return {
    ok: true,
    assignment,
    attempt,
    effectiveEndAt,
  };
}

export async function getQuestionsForAssignment(assignmentId) {
  const [rows] = await pool.execute(
    `SELECT q.id, q.statement, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.feedback
     FROM exam_assignments ea
     JOIN questions q ON q.test_id = ea.test_id
     WHERE ea.id = ?
     ORDER BY q.id ASC`,
    [assignmentId],
  );
  return rows;
}

export async function getAttempt(assignmentId, studentId) {
  const [rows] = await pool.execute(
    "SELECT * FROM exam_attempts WHERE assignment_id = ? AND student_id = ? LIMIT 1",
    [assignmentId, studentId],
  );
  return rows[0] || null;
}

export async function submitAttempt({ assignmentId, studentId, answers }) {
  const startInfo = await ensureAttemptStarted(assignmentId, studentId);
  if (!startInfo.ok) {
    return startInfo;
  }

  const { assignment, attempt: previous, effectiveEndAt } = startInfo;
  const now = new Date();

  if (now > effectiveEndAt) {
    return { ok: false, reason: "time_limit_exceeded" };
  }

  const questions = await getQuestionsForAssignment(assignmentId);
  if (questions.length === 0) {
    return { ok: false, reason: "no_questions" };
  }

  const answerMap = new Map(answers.map((entry) => [Number(entry.questionId), entry.selectedOption]));
  let correct = 0;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const attemptId = previous.id;

    await connection.execute("DELETE FROM exam_answers WHERE attempt_id = ?", [attemptId]);

    for (const question of questions) {
      const selectedOption = answerMap.get(question.id) || "A";
      const isCorrect = selectedOption === question.correct_option ? 1 : 0;
      if (isCorrect) {
        correct += 1;
      }

      await connection.execute(
        `INSERT INTO exam_answers (attempt_id, question_id, selected_option, is_correct)
         VALUES (?, ?, ?, ?)`,
        [attemptId, question.id, selectedOption, isCorrect],
      );
    }

    const total = questions.length;
    const score = Number(((correct / total) * 10).toFixed(2));

    await connection.execute(
      `UPDATE exam_attempts
       SET submitted_at = ?, score = ?, total_questions = ?, correct_answers = ?
       WHERE id = ?`,
      [now, score, total, correct, attemptId],
    );

    await connection.commit();

    return { ok: true, score, total, correct };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getStudentResults(studentId) {
  const [rows] = await pool.execute(
    `SELECT ea.id AS assignment_id, t.title, at.score, at.correct_answers, at.total_questions,
            at.submitted_at
     FROM exam_attempts at
     JOIN exam_assignments ea ON ea.id = at.assignment_id
     JOIN tests t ON t.id = ea.test_id
     WHERE at.student_id = ? AND at.submitted_at IS NOT NULL
     ORDER BY at.submitted_at DESC`,
    [studentId],
  );
  return rows;
}

export async function getResultDetail(studentId, assignmentId) {
  const [attemptRows] = await pool.execute(
    `SELECT at.id, at.score, at.correct_answers, at.total_questions, at.submitted_at,
            t.title
     FROM exam_attempts at
     JOIN exam_assignments ea ON ea.id = at.assignment_id
     JOIN tests t ON t.id = ea.test_id
     WHERE at.student_id = ? AND at.assignment_id = ? AND at.submitted_at IS NOT NULL
     LIMIT 1`,
    [studentId, assignmentId],
  );

  const attempt = attemptRows[0];
  if (!attempt) {
    return null;
  }

  const [answers] = await pool.execute(
    `SELECT q.statement, q.option_a, q.option_b, q.option_c, q.option_d,
            q.correct_option, q.feedback, ans.selected_option, ans.is_correct
     FROM exam_answers ans
     JOIN questions q ON q.id = ans.question_id
     WHERE ans.attempt_id = ?
     ORDER BY q.id`,
    [attempt.id],
  );

  const autoFeedbackAnswers = answers.map((answer) => {
    const baseFeedback = answer.feedback?.trim();
    const autoFeedback = answer.is_correct
      ? "Respuesta correcta. Buen trabajo."
      : `Respuesta incorrecta. La opcion correcta era ${answer.correct_option}. Repasa este concepto e intentalo de nuevo.`;

    return {
      ...answer,
      resolved_feedback: baseFeedback || autoFeedback,
    };
  });

  return { attempt, answers: autoFeedbackAnswers };
}

export async function listStudentNotifications(studentId) {
  const [rows] = await pool.execute(
    `SELECT id, title, body, is_read, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 20`,
    [studentId],
  );
  return rows;
}

export async function markStudentNotificationAsRead(studentId, notificationId) {
  const [result] = await pool.execute(
    "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
    [notificationId, studentId],
  );
  return result.affectedRows > 0;
}
