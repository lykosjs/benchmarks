import http from "node:http";
import express from "express";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { z } from "zod";

/* ------------------------------ shared data ------------------------------ */

const BIO =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. " +
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. " +
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.";

const makeItem = (i) => ({
  id: i,
  name: `user_${i}`,
  email: `user_${i}@example.com`,
  active: i % 2 === 0,
  score: i * 3.5,
  tags: ["a", "b", "c"],
});

const PAYLOAD = {
  items: Array.from({ length: 50 }, (_, i) => makeItem(i)),
};

const LARGE_PAYLOAD = {
  items: Array.from({ length: 1000 }, (_, i) => ({ ...makeItem(i), bio: BIO })),
};

function fib(n) {
  return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

/* ---------------------------------- JWT ---------------------------------- */

const ACCESS_SECRET = "lykosjs-bench-access-secret-key-0123456789";
const ISSUER = "lykosjs-bench";

function authenticate(header) {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (rest.length > 0 || !token || scheme?.toLowerCase() !== "bearer") {
    return null;
  }

  try {
    const payload = jwt.verify(token, ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: ISSUER,
    });
    if (typeof payload === "string" || payload.tokenType !== "access") {
      return null;
    }
    if (typeof payload.id !== "string" || typeof payload.role !== "string") {
      return null;
    }
    return { id: payload.id, role: payload.role };
  } catch {
    return null;
  }
}

/* ------------------------------- validation ------------------------------ */

const validateSchema = z.object({
  name: z.string().min(2).max(50),
  email: z.string().email(),
  age: z.number().min(18).max(99),
  role: z.enum(["user", "admin", "moderator"]),
  tags: z.array(z.string()).max(5).optional(),
});

/* ---------------------------------- app ---------------------------------- */

const app = express();
app.disable("x-powered-by");

app.get("/", (req, res) => {
  res.json({ message: "Hello World" });
});

app.get("/json", (req, res) => {
  res.json(PAYLOAD);
});

app.get("/large", (req, res) => {
  res.json(LARGE_PAYLOAD);
});

app.get("/compute", (req, res) => {
  res.json({ result: fib(25) });
});

app.get("/users/:id", (req, res) => {
  const { id } = req.params;
  res.json({ id, name: `user_${id}` });
});

app.get("/users/:userId/posts/:postId", (req, res) => {
  res.json({ userId: req.params.userId, postId: req.params.postId });
});

app.get("/jwt", (req, res) => {
  const user = authenticate(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.json({ authenticated: true, id: user.id, role: user.role });
});

app.post("/validate", express.json({ limit: "1mb" }), (req, res) => {
  const result = validateSchema.safeParse(req.body);
  if (!result.success) {
    res.status(422).json({ errors: result.error.issues });
    return;
  }
  res.json({
    valid: true,
    name: result.data.name,
    email: result.data.email,
  });
});

app.get("/memory", (req, res) => {
  res.json({
    rssMB: Math.round((process.memoryUsage().rss / 1048576) * 10) / 10,
  });
});

/* ------------------------------- socket.io ------------------------------- */

const server = http.createServer(app);
const io = new Server(server);

io.on("connection", (socket) => {
  socket.on("echo", (payload) => {
    socket.emit("echo", payload);
  });
});

server.listen(5500, () =>
  console.log("Express running on http://localhost:5500"),
);
