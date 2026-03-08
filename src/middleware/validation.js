import { validationResult } from "express-validator";

export function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  const mappedErrors = errors.array().map((error) => error.msg);
  req.session.flash = {
    type: "error",
    messages: mappedErrors,
  };

  return res.redirect(req.get("referer") || "/");
}
