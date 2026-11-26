import { Elysia, t } from "elysia";
import { Server as Engine } from "@socket.io/bun-engine";
import { Server } from "socket.io";
import { jwt } from "@elysiajs/jwt";

/* ------------------------------ shared data ------------------------------ */

interface Item {
  id: number;
  name: string;
  email: string;
  active: boolean;
  score: number;
  tags: string[];
}

interface LargeItem extends Item {
  bio: string;
}

const BIO =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. " +
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. " +
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.";

const makeItem = (i: number): Item => ({
  id: i,
  name: `user_${i}`,
  email: `user_${i}@example.com`,
  active: i % 2 === 0,
  score: i * 3.5,
  tags: ["a", "b", "c"],
});

const PAYLOAD: { items: Item[] } = {
  items: Array.from({ length: 50 }, (_, i) => makeItem(i)),
};

const LARGE_PAYLOAD: { items: LargeItem[] } = {
  items: Array.from({ length: 1000 }, (_, i) => ({
    ...makeItem(i),
    bio: BIO,
  })),
};

function fib(n: number): number {
  return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

/* ---------------------------------- JWT ---------------------------------- */

const ACCESS_SECRET = "lykosjs-bench-access-secret-key-0123456789";

const ISSUER = "lykosjs-bench";

interface AuthUser {
  id: string;
  role: string;
}

async function authenticate(
  header: string | undefined,
  verifyToken: (token: string) => Promise<unknown>,
): Promise<AuthUser | null> {
  if (!header) return null;

  const [scheme, token, ...rest] = header.trim().split(/\s+/);

  if (rest.length > 0 || !token || scheme?.toLowerCase() !== "bearer") {
    return null;
  }

  try {
    const payload = await verifyToken(token);

    if (!payload || typeof payload !== "object") return null;

    const claims = payload as Record<string, unknown>;

    if (claims.tokenType !== "access") return null;

    if (typeof claims.id !== "string" || typeof claims.role !== "string") {
      return null;
    }

    return {
      id: claims.id,
      role: claims.role,
    };
  } catch {
    return null;
  }
}

/* ------------------------------- socket.io ------------------------------- */

const io = new Server();

const engine = new Engine({
  path: "/socket.io/",
});

io.bind(engine);

io.on("connection", (socket) => {
  socket.on("echo", (payload: unknown) => {
    socket.emit("echo", payload);
  });
});

/* ---------------------------------- app ---------------------------------- */

const app = new Elysia()
  .use(
    jwt({
      name: "jwt",
      secret: ACCESS_SECRET,
      alg: "HS256",
      iss: ISSUER,
    }),
  )

  /* -------------------------------- routes -------------------------------- */

  .get("/", () => ({
    message: "Hello World",
  }))

  .get("/json", () => PAYLOAD)

  .get("/large", () => LARGE_PAYLOAD)

  .get("/compute", () => ({
    result: fib(25),
  }))

  .get("/users/:id", ({ params }) => ({
    id: params.id,
    name: `user_${params.id}`,
  }))

  // Elysia requires the same parameter name at the same position (:id).
  .get("/users/:id/posts/:postId", ({ params }) => ({
    userId: params.id,
    postId: params.postId,
  }))

  .get("/jwt", async ({ headers, set, jwt }) => {
    const user = await authenticate(headers.authorization, (token) =>
      jwt.verify(token),
    );

    if (!user) {
      set.status = 401;

      return {
        error: "Unauthorized",
      };
    }

    return {
      authenticated: true,
      id: user.id,
      role: user.role,
    };
  })

  .post(
    "/validate",
    ({ body }) => ({
      valid: true,
      name: body.name,
      email: body.email,
    }),
    {
      body: t.Object({
        name: t.String({
          minLength: 2,
          maxLength: 50,
        }),
        email: t.String({
          format: "email",
        }),
        age: t.Number({
          minimum: 18,
          maximum: 99,
        }),
        role: t.Union([
          t.Literal("user"),
          t.Literal("admin"),
          t.Literal("moderator"),
        ]),
        tags: t.Optional(
          t.Array(t.String(), {
            maxItems: 5,
          }),
        ),
      }),
    },
  )

  .get("/memory", () => ({
    rssMB: Math.round((process.memoryUsage().rss / 1048576) * 10) / 10,
  }))

  /* ------------------------------- socket.io ------------------------------- */

  .all("/socket.io/", ({ request, server }) => {
    if (!server) {
      return new Response("Server unavailable", {
        status: 500,
      });
    }

    return engine.handleRequest(request, server);
  })

  /* --------------------------------- listen -------------------------------- */

  .listen({
    port: 3000,
    idleTimeout: 30,
    websocket: engine.handler().websocket,
  });

console.log(`Elysia running at http://localhost:${app.server?.port}`);
