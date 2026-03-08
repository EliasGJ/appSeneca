import bcrypt from "bcryptjs";
import express from "express";
import PDFDocument from "pdfkit";
import { body } from "express-validator";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validation.js";
import {
  addQuestion,
  assignExam,
  createQuestionInBank,
  createClass,
  createTest,
  deleteClass,
  deleteTest,
  getProfessorResults,
  getProfessorStatistics,
  getProfessorTest,
  importBankQuestionToTest,
  listClassStudents,
  listQuestionBank,
  listProfessorClasses,
  listProfessorTests,
  listQuestions,
  listStudentsByProfessorClasses,
  registerStudentFromProfessor,
  updateTest,
} from "../services/professorService.js";

const router = express.Router();

function parseLocalDatetimeWithOffset(datetimeValue, timezoneOffsetMinutes) {
  const parsed = new Date(datetimeValue);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const offset = Number.isFinite(timezoneOffsetMinutes) ? timezoneOffsetMinutes : 0;
  return new Date(parsed.getTime() + offset * 60 * 1000);
}

router.use(requireAuth, requireRole("professor"));

router.get("/dashboard", async (req, res) => {
  const [classes, tests] = await Promise.all([
    listProfessorClasses(req.session.user.id),
    listProfessorTests(req.session.user.id),
  ]);

  res.render("professor/dashboard", {
    title: "Panel del profesor",
    classes,
    tests,
  });
});

router.post(
  "/classes",
  body("name").trim().isLength({ min: 3 }).withMessage("Nombre de clase demasiado corto"),
  validateRequest,
  async (req, res) => {
    await createClass(req.session.user.id, req.body.name);
    req.session.flash = { type: "success", messages: ["Clase creada correctamente"] };
    res.redirect("/professor/dashboard");
  },
);

router.post("/classes/:id/delete", async (req, res) => {
  const removed = await deleteClass(req.session.user.id, req.params.id);
  req.session.flash = {
    type: removed ? "success" : "error",
    messages: [removed ? "Clase eliminada" : "No se pudo eliminar la clase"],
  };
  res.redirect("/professor/dashboard");
});

router.get("/classes/:id/students", async (req, res) => {
  const students = await listClassStudents(req.session.user.id, req.params.id);
  res.render("professor/class-students", {
    title: "Alumnos de la clase",
    students,
    classId: req.params.id,
  });
});

router.post(
  "/classes/:id/students/register",
  body("fullName").trim().isLength({ min: 3 }).withMessage("Nombre demasiado corto"),
  body("email").isEmail().withMessage("Email invalido"),
  body("password").isLength({ min: 6 }).withMessage("La contrasena debe tener al menos 6 caracteres"),
  validateRequest,
  async (req, res) => {
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const result = await registerStudentFromProfessor(req.session.user.id, Number(req.params.id), {
      fullName: req.body.fullName,
      email: req.body.email,
      passwordHash,
    });

    if (!result.ok) {
      req.session.flash = {
        type: "error",
        messages: ["No se pudo registrar el alumno. Revisa el email o la clase seleccionada"],
      };
      return res.redirect(`/professor/classes/${req.params.id}/students`);
    }

    req.session.flash = { type: "success", messages: ["Alumno registrado y vinculado a la clase"] };
    return res.redirect(`/professor/classes/${req.params.id}/students`);
  },
);

router.post(
  "/tests",
  body("title").trim().isLength({ min: 4 }).withMessage("El titulo del test es demasiado corto"),
  body("durationMinutes").isInt({ min: 1, max: 240 }).withMessage("Duracion invalida"),
  validateRequest,
  async (req, res) => {
    const testId = await createTest(req.session.user.id, {
      title: req.body.title,
      description: req.body.description || "",
      durationMinutes: Number(req.body.durationMinutes),
    });

    req.session.flash = { type: "success", messages: ["Test creado. Ahora agrega preguntas."] };
    res.redirect(`/professor/tests/${testId}`);
  },
);

router.get("/tests/:id", async (req, res) => {
  const [test, questions, bankQuestions] = await Promise.all([
    getProfessorTest(req.session.user.id, req.params.id),
    listQuestions(req.session.user.id, req.params.id),
    listQuestionBank(req.session.user.id),
  ]);

  if (!test) {
    return res.status(404).render("shared/error", {
      title: "Test no encontrado",
      message: "No se encontro el test solicitado.",
    });
  }

  res.render("professor/test-detail", {
    title: "Editar test",
    testId: req.params.id,
    test,
    questions,
    bankQuestions,
  });
});

router.post(
  "/tests/:id/update",
  body("title").trim().isLength({ min: 4 }).withMessage("El titulo del test es demasiado corto"),
  body("durationMinutes").isInt({ min: 1, max: 240 }).withMessage("Duracion invalida"),
  validateRequest,
  async (req, res) => {
    const updated = await updateTest(req.session.user.id, req.params.id, {
      title: req.body.title,
      description: req.body.description || "",
      durationMinutes: Number(req.body.durationMinutes),
    });

    req.session.flash = {
      type: updated ? "success" : "error",
      messages: [updated ? "Test actualizado" : "No se pudo actualizar el test"],
    };
    res.redirect("/professor/dashboard");
  },
);

router.post("/tests/:id/delete", async (req, res) => {
  const removed = await deleteTest(req.session.user.id, req.params.id);
  req.session.flash = {
    type: removed ? "success" : "error",
    messages: [removed ? "Test eliminado" : "No se pudo eliminar el test"],
  };
  res.redirect("/professor/dashboard");
});

router.post(
  "/tests/:id/questions",
  body("statement").trim().isLength({ min: 6 }).withMessage("La pregunta es demasiado corta"),
  body("optionA").trim().notEmpty().withMessage("La opcion A es obligatoria"),
  body("optionB").trim().notEmpty().withMessage("La opcion B es obligatoria"),
  body("optionC").trim().notEmpty().withMessage("La opcion C es obligatoria"),
  body("optionD").trim().notEmpty().withMessage("La opcion D es obligatoria"),
  body("correctOption").isIn(["A", "B", "C", "D"]).withMessage("Respuesta correcta invalida"),
  validateRequest,
  async (req, res) => {
    const created = await addQuestion(req.session.user.id, req.params.id, req.body);
    req.session.flash = {
      type: created ? "success" : "error",
      messages: [created ? "Pregunta creada" : "No se pudo crear la pregunta"],
    };
    res.redirect(`/professor/tests/${req.params.id}`);
  },
);

router.post(
  "/question-bank",
  body("statement").trim().isLength({ min: 6 }).withMessage("La pregunta es demasiado corta"),
  body("optionA").trim().notEmpty().withMessage("La opcion A es obligatoria"),
  body("optionB").trim().notEmpty().withMessage("La opcion B es obligatoria"),
  body("optionC").trim().notEmpty().withMessage("La opcion C es obligatoria"),
  body("optionD").trim().notEmpty().withMessage("La opcion D es obligatoria"),
  body("correctOption").isIn(["A", "B", "C", "D"]).withMessage("Respuesta correcta invalida"),
  validateRequest,
  async (req, res) => {
    await createQuestionInBank(req.session.user.id, req.body);
    req.session.flash = { type: "success", messages: ["Pregunta guardada en banco reutilizable"] };
    res.redirect("/professor/dashboard");
  },
);

router.post(
  "/tests/:id/import-bank",
  body("bankQuestionId").isInt({ min: 1 }).withMessage("Pregunta de banco invalida"),
  validateRequest,
  async (req, res) => {
    const imported = await importBankQuestionToTest(
      req.session.user.id,
      Number(req.params.id),
      Number(req.body.bankQuestionId),
    );

    req.session.flash = {
      type: imported ? "success" : "error",
      messages: [imported ? "Pregunta importada al test" : "No se pudo importar la pregunta"],
    };

    res.redirect(`/professor/tests/${req.params.id}`);
  },
);

router.get("/assignments", async (req, res) => {
  const [classes, tests, students] = await Promise.all([
    listProfessorClasses(req.session.user.id),
    listProfessorTests(req.session.user.id),
    listStudentsByProfessorClasses(req.session.user.id),
  ]);

  res.render("professor/assignments", {
    title: "Asignar examenes",
    classes,
    tests,
    students,
  });
});

router.post(
  "/assignments",
  body("testId").isInt({ min: 1 }).withMessage("Test invalido"),
  body("startsAt").isISO8601().withMessage("Fecha de inicio invalida"),
  body("endsAt").isISO8601().withMessage("Fecha de fin invalida"),
  body("targetType").isIn(["class", "student"]).withMessage("Tipo de destino invalido"),
  validateRequest,
  async (req, res) => {
    const classIdValue = req.body.classId ? Number(req.body.classId) : null;
    const studentIdValue = req.body.studentId ? Number(req.body.studentId) : null;
    const timezoneOffsetMinutes = Number(req.body.timezoneOffsetMinutes || 0);

    const startsAt = parseLocalDatetimeWithOffset(req.body.startsAt, timezoneOffsetMinutes);
    const endsAt = parseLocalDatetimeWithOffset(req.body.endsAt, timezoneOffsetMinutes);

    if (!startsAt || !endsAt) {
      req.session.flash = { type: "error", messages: ["Formato de fecha/hora invalido"] };
      return res.redirect("/professor/assignments");
    }

    const payload = {
      testId: Number(req.body.testId),
      classId: req.body.targetType === "class" ? classIdValue : null,
      studentId: req.body.targetType === "student" ? studentIdValue : null,
      startsAt,
      endsAt,
    };

    if (req.body.targetType === "class" && !payload.classId) {
      req.session.flash = { type: "error", messages: ["Selecciona una clase para asignar el examen"] };
      return res.redirect("/professor/assignments");
    }

    if (req.body.targetType === "student" && !payload.studentId) {
      req.session.flash = { type: "error", messages: ["Selecciona un alumno para asignar el examen"] };
      return res.redirect("/professor/assignments");
    }

    if (payload.endsAt <= payload.startsAt) {
      req.session.flash = { type: "error", messages: ["La fecha de fin debe ser mayor que la de inicio"] };
      return res.redirect("/professor/assignments");
    }

    try {
      const created = await assignExam(req.session.user.id, payload);
      req.session.flash = {
        type: created ? "success" : "error",
        messages: [created ? "Examen asignado correctamente" : "No se pudo asignar el examen"],
      };
    } catch (_error) {
      req.session.flash = {
        type: "error",
        messages: ["No se pudo asignar el examen. Revisa clase/alumno y vuelve a intentarlo"],
      };
    }

    return res.redirect("/professor/assignments");
  },
);

router.get("/results", async (req, res) => {
  const results = await getProfessorResults(req.session.user.id);
  res.render("professor/results", {
    title: "Resultados",
    results,
  });
});

router.get("/statistics", async (req, res) => {
  const stats = await getProfessorStatistics(req.session.user.id);
  res.render("professor/statistics", {
    title: "Estadisticas",
    stats,
  });
});

router.get("/results/export.csv", async (req, res) => {
  const rows = await getProfessorResults(req.session.user.id);
  const headers = ["test", "destino", "alumno", "email", "nota", "aciertos", "total", "fecha_envio"];
  const escapeCsv = (value) => {
    const text = value == null ? "" : String(value);
    if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
      return `"${text.replaceAll("\"", "\"\"")}"`;
    }
    return text;
  };

  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.test_title,
        row.target,
        row.student_name || "",
        row.student_email || "",
        row.score ?? "",
        row.correct_answers ?? "",
        row.total_questions ?? "",
        row.submitted_at ? new Date(row.submitted_at).toISOString() : "",
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=resultados.csv");
  return res.send(lines.join("\n"));
});

router.get("/results/export.pdf", async (req, res) => {
  const rows = await getProfessorResults(req.session.user.id);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=resultados.pdf");

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  doc.pipe(res);
  doc.fontSize(18).text("Resultados de evaluaciones", { underline: true });
  doc.moveDown();

  rows.forEach((row, index) => {
    doc
      .fontSize(11)
      .text(`${index + 1}. Test: ${row.test_title}`)
      .text(`Destino: ${row.target}`)
      .text(`Alumno: ${row.student_name || "-"} (${row.student_email || "-"})`)
      .text(`Nota: ${row.score ?? "-"}/10 | Aciertos: ${row.correct_answers ?? "-"}/${row.total_questions ?? "-"}`)
      .text(`Fecha: ${row.submitted_at ? new Date(row.submitted_at).toLocaleString() : "-"}`);
    doc.moveDown(0.8);
  });

  doc.end();
  return undefined;
});

export default router;
