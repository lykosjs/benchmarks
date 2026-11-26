import { AuthMiddleware, Lykos, Validator, defineSchema } from 'lykosjs';
import { JwtManager } from '@lykosjs/jwt';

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
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ' +
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. ' +
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.';

const makeItem = (i: number): Item => ({
  id: i,
  name: `user_${i}`,
  email: `user_${i}@example.com`,
  active: i % 2 === 0,
  score: i * 3.5,
  tags: ['a', 'b', 'c'],
});

const PAYLOAD: { items: Item[] } = {
  items: Array.from({ length: 50 }, (_, i) => makeItem(i)),
};

const LARGE_PAYLOAD: { items: LargeItem[] } = {
  items: Array.from({ length: 1000 }, (_, i) => ({ ...makeItem(i), bio: BIO })),
};

function fib(n: number): number {
  return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

/* ---------------------------------- JWT ---------------------------------- */

interface BenchPayload extends Record<string, unknown> {
  id: string;
  role: string;
}

const jwt = new JwtManager<BenchPayload>({
  accessToken: {
    secret: 'lykosjs-bench-access-secret-key-0123456789',
    expiresIn: '6h',
  },
  refreshToken: {
    secret: 'lykosjs-bench-refresh-secret-key-9876543210',
    expiresIn: '30d',
  },
  issuer: 'lykosjs-bench',
});

const auth = new AuthMiddleware(
  (token: string) => jwt.verifyAccessToken(token),
  {
    mode: 'bearer',
  },
);

/* ------------------------------- validation ------------------------------ */

const validateSchema = defineSchema({
  name: Validator.string(2, 50).required(),
  email: Validator.text().email().required(),
  age: Validator.number(18, 99).required(),
  role: Validator.enum(['user', 'admin', 'moderator']).required(),
  tags: Validator.array(1, 5).nullable(),
});

/* ---------------------------------- app ---------------------------------- */

async function bootstrap(): Promise<void> {
  const app = new Lykos();

  app.GET('/', async (_ctx, reply) => {
    return reply.json({ message: 'Hello World' });
  });

  app.GET('/json', async (_ctx, reply) => {
    return reply.json(PAYLOAD);
  });

  app.GET('/large', async (_ctx, reply) => {
    return reply.json(LARGE_PAYLOAD);
  });

  app.GET('/compute', async (_ctx, reply) => {
    return reply.json({ result: fib(25) });
  });

  app.GET('/users/:id', async (ctx, reply) => {
    const id = ctx.params.id ?? '';
    return reply.json({ id, name: `user_${id}` });
  });

  app.GET('/users/:userId/posts/:postId', async (ctx, reply) => {
    return reply.json({
      userId: ctx.params.userId ?? '',
      postId: ctx.params.postId ?? '',
    });
  });

  app.GET(
    '/jwt',
    async (ctx, reply) => {
      const user = ctx.user;
      return reply.json({
        authenticated: true,
        id: user?.id ?? '',
        role: user?.role ?? '',
      });
    },
    auth.middleware,
  );

  app.POST('/validate', async (ctx, reply) => {
    const body = await ctx.json<Record<string, unknown>>();
    const result = Validator.validate(body, validateSchema);

    if (!result.valid) {
      return reply.status(422).json({ errors: result.errors });
    }
    return reply.json({
      valid: true,
      name: result.data.name,
      email: result.data.email,
    });
  });

  app.GET('/memory', async (_ctx, reply) => {
    return reply.json({
      rssMB: Math.round((process.memoryUsage().rss / 1048576) * 10) / 10,
    });
  });

  // Socket.IO must be registered before spongListen.
  const io = app.socketIO();
  io.on('connection', (socket) => {
    socket.on('echo', (payload: unknown) => {
      socket.emit('echo', payload);
    });
  });

  app.listen(4000, () => {
    console.log('🐺 LykosJS is running at http://localhost:4000');
  });
}

bootstrap().catch((error: unknown) => {
  console.error('[LykosJS] Failed to start application:', error);
  process.exit(1);
});
