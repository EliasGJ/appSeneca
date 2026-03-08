import bcrypt from "bcryptjs";
import express from "express";
import { body } from "express-validator";
import { createUser, findUserByEmail } from "../services/authService.js";
import { validateRequest } from "../middleware/validation.js";

const router = express.Router();

router.get("/login", (req, res) => {
  res.render("auth/login", { title: "Iniciar sesion" });
});

router.post(
  "/login",
  body("email").isEmail().withMessage("Introduce un email valido"),
  body("password").isLength({ min: 6 }).withMessage("La contrasena debe tener al menos 6 caracteres"),
  validateRequest,
  async (req, res) => {
    const { email, password } = req.body;
    const user = await findUserByEmail(email);

    if (!user) {
      req.session.flash = { type: "error", messages: ["Credenciales invalidas"] };
      return res.redirect("/login");
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      req.session.flash = { type: "error", messages: ["Credenciales invalidas"] };
      return res.redirect("/login");
    }

    req.session.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
    };

    if (user.role === "professor") {
      return res.redirect("/professor/dashboard");
    }

    if (user.role === "student") {
      return res.redirect("/student/dashboard");
    }

    return res.redirect("/");
  },
);

router.get("/register", (req, res) => {
  res.render("auth/register", { title: "Registro" });
});

router.post(
  "/register",
  body("fullName").trim().isLength({ min: 3 }).withMessage("El nombre debe tener al menos 3 caracteres"),
  body("email").isEmail().withMessage("Introduce un email valido"),
  body("password").isLength({ min: 6 }).withMessage("La contrasena debe tener al menos 6 caracteres"),
  body("role").isIn(["professor", "student"]).withMessage("Rol no valido"),
  validateRequest,
  async (req, res) => {
    const { fullName, email, password, role } = req.body;

    const existing = await findUserByEmail(email);
    if (existing) {
      req.session.flash = { type: "error", messages: ["El email ya esta registrado"] };
      return res.redirect("/register");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await createUser({ fullName, email, passwordHash, role });

    req.session.flash = { type: "success", messages: ["Cuenta creada correctamente. Inicia sesion."] };
    return res.redirect("/login");
  },
);

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

export default router;
