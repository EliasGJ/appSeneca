import express from "express";
import { body } from "express-validator";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validation.js";
import {
  ensureAttemptStarted,
  getQuestionsForAssignment,
  getResultDetail,
  getStudentResults,
  joinClassByCode,
  listActiveAssignments,
  listStudentNotifications,
  listStudentClasses,
  markStudentNotificationAsRead,
  submitAttempt,
} from "../services/studentService.js";

const router = express.Router();

router.use(requireAuth, requireRole("student"));

router.get("/dashboard", async (req, res) => {
  const [classes, assignments, results, notifications] = await Promise.all([
    listStudentClasses(req.session.user.id),
    listActiveAssignments(req.session.user.id),
    getStudentResults(req.session.user.id),
    listStudentNotifications(req.session.user.id),
  ]);

  res.render("student/dashboard", {
    title: "Panel del alumno",
    classes,
    assignments,
    results,
    notifications,
  });
});

router.post("/notifications/:id/read", async (req, res) => {
  await markStudentNotificationAsRead(req.session.user.id, Number(req.params.id));
  return res.redirect("/student/dashboard");
});

router.post(
  "/join-class",
  body("accessCode").trim().isLength({ min: 4 }).withMessage("Codigo invalido"),
  validateRequest,
  async (req, res) => {
    const result = await joinClassByCode(req.session.user.id, req.body.accessCode.toUpperCase());
    req.session.flash = {
      type: result.ok ? "success" : "error",
      messages: [result.ok ? "Te has unido a la clase" : "Codigo no valido"],
    };
    res.redirect("/student/dashboard");
  },
);

router.get("/assignments/:id/start", async (req, res) => {
  const startInfo = await ensureAttemptStarted(Number(req.params.id), req.session.user.id);
  if (!startInfo.ok) {
    const messagesByReason = {
      not_allowed: "No tienes acceso a este examen.",
      window_closed: "El examen no esta activo en este momento.",
      already_submitted: "Ya has entregado este examen.",
      time_limit_exceeded: "Se ha agotado el tiempo maximo para este intento.",
    };

    return res.status(404).render("shared/error", {
      title: "No se puede iniciar el examen",
      message: messagesByReason[startInfo.reason] || "No se pudo iniciar el examen.",
    });
  }

  const { assignment, effectiveEndAt } = startInfo;

  const questions = await getQuestionsForAssignment(req.params.id);

  return res.render("student/take-exam", {
    title: "Realizar examen",
    assignment,
    effectiveEndAt,
    questions,
  });
});

router.post("/assignments/:id/submit", async (req, res) => {
  const answers = Object.entries(req.body)
    .filter(([key]) => key.startsWith("question_"))
    .map(([key, value]) => ({
      questionId: key.replace("question_", ""),
      selectedOption: value,
    }));

  const result = await submitAttempt({
    assignmentId: Number(req.params.id),
    studentId: req.session.user.id,
    answers,
  });

  if (!result.ok) {
    const messagesByReason = {
      not_allowed: "No tienes acceso a este examen.",
      window_closed: "La ventana del examen esta cerrada.",
      already_submitted: "Este examen ya fue enviado.",
      no_questions: "Este examen no tiene preguntas.",
      time_limit_exceeded: "Se agoto el tiempo del examen y no puede enviarse.",
    };
    req.session.flash = { type: "error", messages: [messagesByReason[result.reason] || "No se pudo enviar el examen"] };
    return res.redirect("/student/dashboard");
  }

  req.session.flash = {
    type: "success",
    messages: [`Examen enviado. Nota: ${result.score}/10 (${result.correct}/${result.total})`],
  };

  return res.redirect("/student/results");
});

router.get("/results", async (req, res) => {
  const results = await getStudentResults(req.session.user.id);
  res.render("student/results", {
    title: "Mis resultados",
    results,
  });
});

router.get("/results/:assignmentId", async (req, res) => {
  const detail = await getResultDetail(req.session.user.id, Number(req.params.assignmentId));
  if (!detail) {
    return res.status(404).render("shared/error", {
      title: "Resultado no encontrado",
      message: "No se encontro el resultado solicitado.",
    });
  }

  return res.render("student/result-detail", {
    title: "Detalle del resultado",
    detail,
  });
});

export default router;
