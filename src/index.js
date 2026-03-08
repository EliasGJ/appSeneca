import express from "express";
import session from "express-session";
import MySQLStoreFactory from "express-mysql-session";
import helmet from "helmet";
import csrf from "csurf";
import path from "path";
import { fileURLToPath } from "url";

import pool from "./config/db.js";
import { initSchema } from "./config/schema.js";
import authRoutes from "./routes/authRoutes.js";
import professorRoutes from "./routes/professorRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import { attachAuth } from "./middleware/auth.js";
import { attachFlash } from "./middleware/flash.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT || 3000);

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function initializeDatabaseWithRetry(maxRetries = 20, delayMs = 2000) {
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      await initSchema();
      return;
    } catch (error) {
      const transient = [
        "ECONNREFUSED",
        "PROTOCOL_CONNECTION_LOST",
        "ETIMEDOUT",
        "ER_CON_COUNT_ERROR",
      ];

      if (!transient.includes(error.code) || attempt === maxRetries) {
        throw error;
      }

      console.log(`Esperando a MySQL... intento ${attempt}/${maxRetries}`);
      await sleep(delayMs);
    }
  }
}

await initializeDatabaseWithRetry();

const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore(
  {
    createDatabaseTable: true,
    schema: {
      tableName: "user_sessions",
      columnNames: {
        session_id: "session_id",
        expires: "expires",
        data: "data",
      },
    },
  },
  pool,
);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "../public")));
app.use(
  session({
    key: "online_eval_session",
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 8,
    },
  }),
);

app.use(csrf());
app.use((req, res, next) => {
  res.locals.csrfToken = req.csrfToken();
  next();
});
app.use(attachAuth);
app.use(attachFlash);

app.get("/", (req, res) => {
  if (!req.session.user) {
    return res.redirect("/login");
  }

  if (req.session.user.role === "professor") {
    return res.redirect("/professor/dashboard");
  }

  if (req.session.user.role === "student") {
    return res.redirect("/student/dashboard");
  }

  return res.render("shared/home", { title: "Inicio" });
});

app.use(authRoutes);
app.use("/professor", professorRoutes);
app.use("/student", studentRoutes);

app.use((req, res) => {
  res.status(404).render("shared/error", {
    title: "Pagina no encontrada",
    message: "La ruta solicitada no existe.",
  });
});

app.use((error, req, res, _next) => {
  console.error(error);

  if (error.code === "EBADCSRFTOKEN") {
    req.session.flash = {
      type: "error",
      messages: ["Tu sesion ha expirado. Intenta de nuevo."],
    };
    return res.redirect("back");
  }

  return res.status(500).render("shared/error", {
    title: "Error interno",
    message: "Ha ocurrido un error inesperado.",
  });
});

app.listen(port, () => {
  console.log(`Servidor iniciado en http://localhost:${port}`);
});
