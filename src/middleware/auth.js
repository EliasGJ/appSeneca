export function attachAuth(req, res, next) {
  const user = req.session.user || null;
  res.locals.currentUser = user;
  res.locals.isAuthenticated = Boolean(user);
  next();
}

export function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect("/login");
  }
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user || !roles.includes(user.role)) {
      return res.status(403).render("shared/error", {
        title: "Acceso denegado",
        message: "No tienes permisos para acceder a esta seccion.",
      });
    }
    return next();
  };
}
