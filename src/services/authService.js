import pool from "../config/db.js";

export async function findUserByEmail(email) {
  const [rows] = await pool.execute("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
  return rows[0] || null;
}

export async function findUserById(id) {
  const [rows] = await pool.execute(
    "SELECT id, full_name, email, role, created_at FROM users WHERE id = ? LIMIT 1",
    [id],
  );
  return rows[0] || null;
}

export async function createUser({ fullName, email, passwordHash, role }) {
  const [result] = await pool.execute(
    "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
    [fullName, email, passwordHash, role],
  );
  return result.insertId;
}
