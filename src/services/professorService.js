import crypto from "crypto";
import pool from "../config/db.js";

function generateClassCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

export async function listProfessorClasses(professorId) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.name, c.access_code,
            COUNT(cs.student_id) AS total_students
     FROM classes c
     LEFT JOIN class_students cs ON cs.class_id = c.id
     WHERE c.professor_id = ?
     GROUP BY c.id
     ORDER BY c.created_at DESC`,
    [professorId],
  );
  return rows;
}

export async function createClass(professorId, name) {
  let accessCode = generateClassCode();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const [result] = await pool.execute(
        "INSERT INTO classes (professor_id, name, access_code) VALUES (?, ?, ?)",
        [professorId, name, accessCode],
      );
      return result.insertId;
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") {
        throw error;
      }
      accessCode = generateClassCode();
    }
  }

  throw new Error("No se pudo generar codigo unico para la clase");
}

export async function deleteClass(professorId, classId) {
  const [result] = await pool.execute(
    "DELETE FROM classes WHERE id = ? AND professor_id = ?",
    [classId, professorId],
  );
  return result.affectedRows > 0;
}

export async function listClassStudents(professorId, classId) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, cs.joined_at
     FROM class_students cs
     JOIN users u ON u.id = cs.student_id
     JOIN classes c ON c.id = cs.class_id
     WHERE c.professor_id = ? AND c.id = ?
     ORDER BY u.full_name ASC`,
    [professorId, classId],
  );
  return rows;
}

export async function listProfessorTests(professorId) {
  const [rows] = await pool.execute(
    `SELECT t.id, t.title, t.duration_minutes, COUNT(q.id) AS total_questions
     FROM tests t
     LEFT JOIN questions q ON q.test_id = t.id
     WHERE t.professor_id = ?
     GROUP BY t.id
     ORDER BY t.created_at DESC`,
    [professorId],
  );
  return rows;
}

export async function getProfessorTest(professorId, testId) {
  const [rows] = await pool.execute(
    "SELECT id, title, description, duration_minutes FROM tests WHERE id = ? AND professor_id = ? LIMIT 1",
    [testId, professorId],
  );
  return rows[0] || null;
}

export async function createTest(professorId, { title, description, durationMinutes }) {
  const [result] = await pool.execute(
    "INSERT INTO tests (professor_id, title, description, duration_minutes) VALUES (?, ?, ?, ?)",
    [professorId, title, description, durationMinutes],
  );
  return result.insertId;
}

export async function updateTest(professorId, testId, { title, description, durationMinutes }) {
  const [result] = await pool.execute(
    `UPDATE tests
     SET title = ?, description = ?, duration_minutes = ?
     WHERE id = ? AND professor_id = ?`,
    [title, description, durationMinutes, testId, professorId],
  );
  return result.affectedRows > 0;
}

export async function deleteTest(professorId, testId) {
  const [result] = await pool.execute(
    "DELETE FROM tests WHERE id = ? AND professor_id = ?",
    [testId, professorId],
  );
  return result.affectedRows > 0;
}

export async function addQuestion(professorId, testId, payload) {
  const [owned] = await pool.execute(
    "SELECT id FROM tests WHERE id = ? AND professor_id = ? LIMIT 1",
    [testId, professorId],
  );
  if (!owned[0]) {
    return false;
  }

  await pool.execute(
    `INSERT INTO questions
      (test_id, statement, option_a, option_b, option_c, option_d, correct_option, feedback)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      testId,
      payload.statement,
      payload.optionA,
      payload.optionB,
      payload.optionC,
      payload.optionD,
      payload.correctOption,
      payload.feedback,
    ],
  );

  return true;
}

export async function listQuestions(professorId, testId) {
  const [rows] = await pool.execute(
    `SELECT q.*
     FROM questions q
     JOIN tests t ON t.id = q.test_id
     WHERE t.professor_id = ? AND t.id = ?
     ORDER BY q.id ASC`,
    [professorId, testId],
  );
  return rows;
}

export async function assignExam(professorId, payload) {
  const [ownedTest] = await pool.execute(
    "SELECT id FROM tests WHERE id = ? AND professor_id = ? LIMIT 1",
    [payload.testId, professorId],
  );

  if (!ownedTest[0]) {
    return false;
  }

  if (payload.classId) {
    const [ownedClass] = await pool.execute(
      "SELECT id FROM classes WHERE id = ? AND professor_id = ? LIMIT 1",
      [payload.classId, professorId],
    );
    if (!ownedClass[0]) {
      return false;
    }
  }

  if (payload.studentId) {
    const [student] = await pool.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'student' LIMIT 1",
      [payload.studentId],
    );
    if (!student[0]) {
      return false;
    }
  }

  const [assignmentInsert] = await pool.execute(
    `INSERT INTO exam_assignments (test_id, class_id, student_id, starts_at, ends_at)
     VALUES (?, ?, ?, ?, ?)`,
    [
      payload.testId,
      payload.classId || null,
      payload.studentId || null,
      payload.startsAt,
      payload.endsAt,
    ],
  );

  await createAssignmentNotifications(professorId, {
    assignmentId: assignmentInsert.insertId,
    testId: payload.testId,
    classId: payload.classId,
    studentId: payload.studentId,
    startsAt: payload.startsAt,
    endsAt: payload.endsAt,
  });

  return true;
}

async function createAssignmentNotifications(professorId, assignment) {
  const [tests] = await pool.execute(
    "SELECT title FROM tests WHERE id = ? AND professor_id = ? LIMIT 1",
    [assignment.testId, professorId],
  );

  const testTitle = tests[0]?.title || "Nuevo examen";
  let targetStudentIds = [];

  if (assignment.studentId) {
    targetStudentIds = [assignment.studentId];
  }

  if (assignment.classId) {
    const [rows] = await pool.execute(
      "SELECT student_id FROM class_students WHERE class_id = ?",
      [assignment.classId],
    );
    targetStudentIds = rows.map((item) => item.student_id);
  }

  if (targetStudentIds.length === 0) {
    return;
  }

  const title = "Nuevo examen asignado";
  const body = `Se te ha asignado "${testTitle}". Disponible desde ${new Date(assignment.startsAt).toLocaleString()} hasta ${new Date(assignment.endsAt).toLocaleString()}.`;

  const values = targetStudentIds.map((studentId) => [studentId, title, body]);
  await pool.query(
    "INSERT INTO notifications (user_id, title, body) VALUES ?",
    [values],
  );
}

export async function getProfessorResults(professorId) {
  const [rows] = await pool.execute(
    `SELECT ea.id AS assignment_id, t.title AS test_title,
            COALESCE(c.name, CONCAT('Alumno ID ', ea.student_id)) AS target,
            u.full_name AS student_name, u.email AS student_email,
            at.score, at.correct_answers, at.total_questions, at.submitted_at
     FROM exam_assignments ea
     JOIN tests t ON t.id = ea.test_id
     LEFT JOIN classes c ON c.id = ea.class_id
     LEFT JOIN exam_attempts at ON at.assignment_id = ea.id
     LEFT JOIN users u ON u.id = at.student_id
     WHERE t.professor_id = ?
     ORDER BY ea.created_at DESC, at.submitted_at DESC`,
    [professorId],
  );
  return rows;
}

export async function listStudentsByProfessorClasses(professorId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT u.id, u.full_name, u.email
     FROM users u
     JOIN class_students cs ON cs.student_id = u.id
     JOIN classes c ON c.id = cs.class_id
     WHERE c.professor_id = ? AND u.role = 'student'
     ORDER BY u.full_name`,
    [professorId],
  );
  return rows;
}

export async function registerStudentFromProfessor(professorId, classId, payload) {
  const [ownedClass] = await pool.execute(
    "SELECT id FROM classes WHERE id = ? AND professor_id = ? LIMIT 1",
    [classId, professorId],
  );

  if (!ownedClass[0]) {
    return { ok: false, reason: "class_not_found" };
  }

  const [existing] = await pool.execute(
    "SELECT id, role FROM users WHERE email = ? LIMIT 1",
    [payload.email],
  );

  let studentId = null;
  if (existing[0]) {
    if (existing[0].role !== "student") {
      return { ok: false, reason: "email_role_conflict" };
    }
    studentId = existing[0].id;
  } else {
    const [insertUser] = await pool.execute(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'student')",
      [payload.fullName, payload.email, payload.passwordHash],
    );
    studentId = insertUser.insertId;
  }

  await pool.execute(
    "INSERT IGNORE INTO class_students (class_id, student_id) VALUES (?, ?)",
    [classId, studentId],
  );

  return { ok: true, studentId };
}

export async function createQuestionInBank(professorId, payload) {
  await pool.execute(
    `INSERT INTO question_bank
      (professor_id, statement, option_a, option_b, option_c, option_d, correct_option, feedback)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      professorId,
      payload.statement,
      payload.optionA,
      payload.optionB,
      payload.optionC,
      payload.optionD,
      payload.correctOption,
      payload.feedback,
    ],
  );
}

export async function listQuestionBank(professorId) {
  const [rows] = await pool.execute(
    `SELECT id, statement, option_a, option_b, option_c, option_d, correct_option, feedback
     FROM question_bank
     WHERE professor_id = ?
     ORDER BY created_at DESC`,
    [professorId],
  );
  return rows;
}

export async function importBankQuestionToTest(professorId, testId, bankQuestionId) {
  const [testRows] = await pool.execute(
    "SELECT id FROM tests WHERE id = ? AND professor_id = ? LIMIT 1",
    [testId, professorId],
  );
  if (!testRows[0]) {
    return false;
  }

  const [bankRows] = await pool.execute(
    "SELECT * FROM question_bank WHERE id = ? AND professor_id = ? LIMIT 1",
    [bankQuestionId, professorId],
  );

  const bankQuestion = bankRows[0];
  if (!bankQuestion) {
    return false;
  }

  await pool.execute(
    `INSERT INTO questions
      (test_id, statement, option_a, option_b, option_c, option_d, correct_option, feedback)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      testId,
      bankQuestion.statement,
      bankQuestion.option_a,
      bankQuestion.option_b,
      bankQuestion.option_c,
      bankQuestion.option_d,
      bankQuestion.correct_option,
      bankQuestion.feedback,
    ],
  );

  return true;
}

export async function getProfessorStatistics(professorId) {
  const [globalRows] = await pool.execute(
    `SELECT
      COUNT(*) AS submitted_attempts,
      COALESCE(ROUND(AVG(at.score), 2), 0) AS mean_score,
      COALESCE(ROUND(STDDEV_SAMP(at.score), 2), 0) AS stddev_score
     FROM exam_attempts at
     JOIN exam_assignments ea ON ea.id = at.assignment_id
     JOIN tests t ON t.id = ea.test_id
     WHERE t.professor_id = ? AND at.submitted_at IS NOT NULL`,
    [professorId],
  );

  const [byTestRows] = await pool.execute(
    `SELECT t.id, t.title,
            COUNT(at.id) AS submitted_attempts,
            COALESCE(ROUND(AVG(at.score), 2), 0) AS mean_score,
            COALESCE(ROUND(STDDEV_SAMP(at.score), 2), 0) AS stddev_score
     FROM tests t
     LEFT JOIN exam_assignments ea ON ea.test_id = t.id
     LEFT JOIN exam_attempts at ON at.assignment_id = ea.id AND at.submitted_at IS NOT NULL
     WHERE t.professor_id = ?
     GROUP BY t.id
     ORDER BY t.created_at DESC`,
    [professorId],
  );

  const [hardestRows] = await pool.execute(
    `SELECT t.title AS test_title, q.statement,
            COUNT(ans.question_id) AS total_answers,
            SUM(CASE WHEN ans.is_correct = 0 THEN 1 ELSE 0 END) AS failed_answers,
            ROUND((SUM(CASE WHEN ans.is_correct = 0 THEN 1 ELSE 0 END) / COUNT(ans.question_id)) * 100, 2) AS fail_rate
     FROM questions q
     JOIN tests t ON t.id = q.test_id
     JOIN exam_answers ans ON ans.question_id = q.id
     JOIN exam_attempts at ON at.id = ans.attempt_id
     WHERE t.professor_id = ? AND at.submitted_at IS NOT NULL
     GROUP BY q.id
     HAVING COUNT(ans.question_id) > 0
     ORDER BY fail_rate DESC
     LIMIT 10`,
    [professorId],
  );

  return {
    global: globalRows[0] || { submitted_attempts: 0, mean_score: 0, stddev_score: 0 },
    byTest: byTestRows,
    hardestQuestions: hardestRows,
  };
}
