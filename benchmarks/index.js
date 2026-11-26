import autocannon from "autocannon";
import jwt from "jsonwebtoken";
import { io as connect } from "socket.io-client";
import os from "node:os";
import fs from "node:fs";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = "true"] = a.replace(/^--/, "").split("=");
    return [k, v];
  }),
);

const QUICK = args.quick === "true";
// Defaults are lighter than a "maximum" benchmark so an 8GB machine stays responsive.
const DURATION = Number(args.duration) || (QUICK ? 5 : 10);
const WARMUP = Number(args.warmup) || (QUICK ? 2 : 3);
const ROUNDS = Number(args.rounds) || (QUICK ? 1 : 2);
const WORKERS =
  Number(args.workers) ||
  Math.min(4, Math.max(1, Math.floor(os.cpus().length / 2)));
const COOLDOWN_MS = 2500;
const MIN_FREE_MEM_MB = 512;
const WS_CLIENTS = Number(args.wsClients) || (QUICK ? 20 : 50);
const WS_MSG_SIZE = 64;
const HOST = "127.0.0.1";

// These must stay identical to the constants used inside every server.
const ACCESS_SECRET = "lykosjs-bench-access-secret-key-0123456789";
const ISSUER = "lykosjs-bench";

const TOKEN = jwt.sign(
  { id: "1", role: "user", tokenType: "access" },
  ACCESS_SECRET,
  { algorithm: "HS256", issuer: ISSUER, expiresIn: "6h" },
);

const FRAMEWORKS = [
  { name: "LykosJS (Bun)", port: 4000 },
  { name: "Gin (Go)", port: 7000 },
  { name: "Express (Node)", port: 5500 },
  { name: "NestJS (Node)", port: 2000 },
  { name: "Elysia (Bun)", port: 3000 },
];

const JSON_HEADERS = { "content-type": "application/json" };
const VALID_BODY = JSON.stringify({
  name: "Zen Allaham",
  email: "zen@example.com",
  age: 25,
  role: "admin",
  tags: ["a", "b", "c"],
});
const INVALID_BODY = JSON.stringify({
  name: "Z",
  email: "not-an-email",
  age: 5,
  role: "hacker",
});

const DYNAMIC_PATHS = Array.from({ length: 10 }, (_, i) =>
  i % 2 === 0 ? `/users/${i + 1}` : `/users/${i + 1}/posts/${(i + 1) * 3}`,
);

const SCENARIOS = [
  {
    name: "hello",
    title: "Hello World (256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 1,
    requests: [{ method: "GET", path: "/" }],
  },
  {
    name: "json",
    title: "JSON 50 items (256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 1,
    requests: [{ method: "GET", path: "/json" }],
  },
  {
    name: "large",
    title: "Large payload ~400KB (64 conn)",
    kind: "http",
    connections: 64,
    pipelining: 1,
    requests: [{ method: "GET", path: "/large" }],
  },
  {
    name: "cpu",
    title: "CPU-bound fib(25) (100 conn)",
    kind: "http",
    connections: 100,
    pipelining: 1,
    requests: [{ method: "GET", path: "/compute" }],
  },
  {
    name: "dynamic",
    title: "Dynamic routes /users/:id/posts/:postId (256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 1,
    requests: DYNAMIC_PATHS.map((path) => ({ method: "GET", path })),
  },
  {
    name: "jwt",
    title: "JWT verify (HS256, 256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 1,
    requests: [
      {
        method: "GET",
        path: "/jwt",
        headers: { authorization: `Bearer ${TOKEN}` },
      },
    ],
  },
  {
    name: "validation",
    title: "POST body validation (256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 1,
    requests: [
      {
        method: "POST",
        path: "/validate",
        headers: JSON_HEADERS,
        body: VALID_BODY,
      },
    ],
  },
  {
    name: "pipeline",
    title: "Pipelining x10 (256 conn)",
    kind: "http",
    connections: 256,
    pipelining: 10,
    requests: [{ method: "GET", path: "/json" }],
  },
  {
    name: "websocket",
    title: `Socket.IO echo (${WS_CLIENTS} clients)`,
    kind: "ws",
    clients: WS_CLIENTS,
  },
  {
    name: "stress",
    title: "STRESS JSON (1000 conn)",
    kind: "http",
    connections: 1000,
    pipelining: 1,
    requests: [{ method: "GET", path: "/json" }],
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n) =>
  Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sum = (arr) => arr.reduce((a, b) => a + b, 0);

const baseUrl = (fw) => `http://${HOST}:${fw.port}`;

async function ensureFreeMemory() {
  for (let i = 0; i < 15; i += 1) {
    if (os.freemem() / 1024 / 1024 >= MIN_FREE_MEM_MB) return;
    if (i === 0) {
      console.log(
        `\n  ⚠️  Free RAM is below ${MIN_FREE_MEM_MB}MB, waiting for it to recover...`,
      );
    }
    await sleep(1000);
  }
}

async function readRss(fw) {
  try {
    const res = await fetch(`${baseUrl(fw)}/memory`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return 0;
    const body = await res.json();
    return Number(body.rssMB) || 0;
  } catch {
    return 0;
  }
}

function startMemorySampler(fw) {
  let peak = 0;
  const tick = async () => {
    const mb = await readRss(fw);
    if (mb > peak) peak = mb;
  };
  const timer = setInterval(() => {
    void tick();
  }, 500);
  return async () => {
    clearInterval(timer);
    await tick();
    return peak;
  };
}

/* ------------------------------------------------------------------ */
/* HTTP runner (autocannon)                                            */
/* ------------------------------------------------------------------ */

function runHttp(fw, { connections, pipelining, duration, requests }) {
  return new Promise((resolve, reject) => {
    autocannon(
      {
        url: baseUrl(fw),
        connections,
        pipelining,
        duration,
        workers: WORKERS,
        timeout: 10,
        requests,
      },
      (err, res) => (err ? reject(err) : resolve(res)),
    );
  });
}

/* ------------------------------------------------------------------ */
/* Socket.IO runner (worker threads, round-trip echo)                  */
/* ------------------------------------------------------------------ */

function runWsClients({ url, clients, seconds, size }) {
  return new Promise((resolve) => {
    const text = "x".repeat(size);
    const CAP = 100000;
    const lat = new Float64Array(CAP);
    const stats = { n: 0, count: 0, sum: 0, max: 0, errors: 0, timeouts: 0 };
    const sockets = [];
    const starters = [];
    let settled = 0;
    let finished = 0;
    let deadline = 0;

    const finishOne = () => {
      finished += 1;
      if (finished < clients) return;
      for (const s of sockets) s.disconnect();
      resolve({ ...stats, latencies: lat.slice(0, stats.n) });
    };

    const settleOne = () => {
      settled += 1;
      if (settled < clients) return;
      deadline = performance.now() + seconds * 1000;
      for (const start of starters) start();
    };

    for (let i = 0; i < clients; i += 1) {
      const socket = connect(url, {
        transports: ["websocket"],
        reconnection: false,
        timeout: 10000,
      });
      sockets.push(socket);

      let sentAt = 0;
      let timer;
      let closed = false;

      const end = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        finishOne();
      };

      const send = () => {
        sentAt = performance.now();
        socket.emit("echo", { seq: stats.count, text });
        timer = setTimeout(() => {
          stats.timeouts += 1;
          end();
        }, 5000);
      };

      socket.on("echo", () => {
        if (closed) return;
        clearTimeout(timer);
        const now = performance.now();
        const d = now - sentAt;
        stats.count += 1;
        stats.sum += d;
        if (d > stats.max) stats.max = d;
        if (stats.n < CAP) {
          lat[stats.n] = d;
          stats.n += 1;
        }
        if (now >= deadline) end();
        else send();
      });

      socket.on("connect", () => {
        starters.push(send);
        settleOne();
      });

      socket.on("connect_error", () => {
        stats.errors += 1;
        end();
        settleOne();
      });

      socket.on("disconnect", () => {
        if (closed) return;
        stats.errors += 1;
        end();
      });
    }
  });
}

async function runWs(fw, { clients, seconds }) {
  const url = baseUrl(fw);
  const threads = Math.max(1, Math.min(WORKERS, Math.ceil(clients / 10)));
  const per = Math.ceil(clients / threads);
  const jobs = [];
  let left = clients;

  for (let t = 0; t < threads; t += 1) {
    const c = Math.min(per, left);
    left -= c;
    if (c <= 0) break;
    jobs.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { url, clients: c, seconds, size: WS_MSG_SIZE },
        });
        worker.once("message", (msg) => {
          void worker.terminate();
          resolve(msg);
        });
        worker.once("error", reject);
      }),
    );
  }

  const parts = await Promise.all(jobs);
  const count = sum(parts.map((p) => p.count));
  const all = parts.flatMap((p) => Array.from(p.latencies));
  all.sort((a, b) => a - b);
  const p99 = all.length ? all[Math.floor(0.99 * (all.length - 1))] : 0;

  return {
    rps: count / seconds,
    avgLat: count ? sum(parts.map((p) => p.sum)) / count : 0,
    p99,
    maxLat: Math.max(0, ...parts.map((p) => p.max)),
    mbps: (count * WS_MSG_SIZE * 2) / 1024 / 1024 / seconds,
    errors: sum(parts.map((p) => p.errors)),
    timeouts: sum(parts.map((p) => p.timeouts)),
    non2xx: 0,
  };
}

/* ------------------------------------------------------------------ */
/* One measured run (warmup + sampled run)                             */
/* ------------------------------------------------------------------ */

async function measure(fw, scenario) {
  await ensureFreeMemory();

  if (scenario.kind === "ws") {
    await runWs(fw, {
      clients: Math.min(scenario.clients, 20),
      seconds: WARMUP,
    });
    const stop = startMemorySampler(fw);
    const r = await runWs(fw, {
      clients: scenario.clients,
      seconds: DURATION,
    });
    return { ...r, peakRss: await stop() };
  }

  await runHttp(fw, {
    connections: Math.min(scenario.connections, 100),
    pipelining: scenario.pipelining,
    duration: WARMUP,
    requests: scenario.requests,
  });
  const stop = startMemorySampler(fw);
  const r = await runHttp(fw, {
    connections: scenario.connections,
    pipelining: scenario.pipelining,
    duration: DURATION,
    requests: scenario.requests,
  });
  const peakRss = await stop();

  return {
    // Count only 2xx responses so errors can never inflate the throughput.
    rps: r["2xx"] / DURATION,
    avgLat: r.latency.average,
    p99: r.latency.p99,
    maxLat: r.latency.max,
    mbps: r.throughput.average / 1024 / 1024,
    errors: r.errors,
    timeouts: r.timeouts,
    non2xx: r.non2xx,
    peakRss,
  };
}

/* ------------------------------------------------------------------ */
/* Validation: every server must behave identically                    */
/* ------------------------------------------------------------------ */

const CHECKS = [
  { key: "hello", path: "/" },
  { key: "json", path: "/json" },
  { key: "compute", path: "/compute" },
  { key: "large", path: "/large" },
  { key: "dynamic-1", path: "/users/42" },
  { key: "dynamic-2", path: "/users/7/posts/3" },
  {
    key: "jwt-ok",
    path: "/jwt",
    headers: { authorization: `Bearer ${TOKEN}` },
  },
  { key: "jwt-missing", path: "/jwt", status: 401 },
  {
    key: "jwt-invalid",
    path: "/jwt",
    headers: { authorization: "Bearer abc.def.ghi" },
    status: 401,
  },
  {
    key: "validation-ok",
    method: "POST",
    path: "/validate",
    headers: JSON_HEADERS,
    body: VALID_BODY,
  },
  {
    key: "validation-invalid",
    method: "POST",
    path: "/validate",
    headers: JSON_HEADERS,
    body: INVALID_BODY,
    status: 422,
  },
];

async function checkWebSocket(fw) {
  return new Promise((resolve) => {
    const socket = connect(baseUrl(fw), {
      transports: ["websocket"],
      reconnection: false,
      timeout: 5000,
    });
    const finish = (ok) => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 5000);
    socket.on("connect", () => socket.emit("echo", { seq: 1, text: "ping" }));
    socket.on("echo", (msg) => finish(msg?.text === "ping"));
    socket.on("connect_error", () => finish(false));
  });
}


function normalizeJSON(value) {
  if (Array.isArray(value)) {
    return value.map(normalizeJSON);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, normalizeJSON(value[key])]),
    );
  }

  return value;
}

function sameJSON(a, b) {
  return JSON.stringify(normalizeJSON(a)) ===
    JSON.stringify(normalizeJSON(b));
}


async function validate() {
  console.log("\n🔎 Checking servers and verifying response consistency...");
  const only = args.only ? args.only.toLowerCase().split(",") : null;
  const candidates = FRAMEWORKS.filter(
    (fw) => !only || only.some((o) => fw.name.toLowerCase().includes(o)),
  );
  const alive = [];
  const reference = {};

  for (const fw of candidates) {
    let ok = true;
    let match = true;

    for (const check of CHECKS) {
      const expected = check.status ?? 200;
      try {
        const res = await fetch(`${baseUrl(fw)}${check.path}`, {
          method: check.method ?? "GET",
          headers: check.headers,
          body: check.body,
          signal: AbortSignal.timeout(5000),
        });
        if (res.status !== expected) {
          throw new Error(`status ${res.status} (expected ${expected})`);
        }
        if (expected !== 200) {
          await res.arrayBuffer();
          continue;
        }
      const body = await res.json();

if (reference[check.key] === undefined) {
  reference[check.key] = body;
} else if (!sameJSON(reference[check.key], body)) {
          console.log(
            `  ⚠️  ${fw.name} ${check.key}: response is different from other servers`,
          );
          match = false;
        }
      } catch (e) {
        console.log(`  ❌ ${fw.name} ${check.key}: ${e.message}`);
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    if (!(await checkWebSocket(fw))) {
      console.log(`  ❌ ${fw.name} websocket: Socket.IO echo failed`);
      continue;
    }
    if ((await readRss(fw)) <= 0) {
      console.log(`  ❌ ${fw.name} /memory: did not return a valid rssMB`);
      continue;
    }

    if (!match && args.force !== "true") continue;
    console.log(`  ✅ ${fw.name}`);
    alive.push(fw);
  }
  return alive;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

async function main() {
  console.log("\n========================================");
  console.log("       EXTREME FRAMEWORK BENCHMARK");
  console.log("========================================");
  console.log(`CPU cores      : ${os.cpus().length} (${os.cpus()[0].model})`);
  console.log(
    `RAM            : ${(os.totalmem() / 1024 ** 3).toFixed(1)}GB total, ${(os.freemem() / 1024 ** 3).toFixed(1)}GB free`,
  );
  console.log(`Client workers : ${WORKERS}`);
  console.log(`Duration/Warmup: ${DURATION}s / ${WARMUP}s`);
  console.log(
    `Rounds         : ${ROUNDS} (Server order rotates each round; final results use the median)`,
  );

  const scenarioFilter = args.scenarios ? args.scenarios.split(",") : null;
  const scenarios = SCENARIOS.filter(
    (s) => !scenarioFilter || scenarioFilter.includes(s.name),
  );

  const alive = await validate();
  if (alive.length < 2) {
    console.error(
      "\n❌ At least two servers must be running and returning the same response. Please start them first (see README).",
    );
    process.exit(1);
  }

  const total =
    scenarios.length *
    ROUNDS *
    alive.length *
    (DURATION + WARMUP + COOLDOWN_MS / 1000);
  console.log(`Estimated time : ~${Math.ceil(total / 60)} minutes`);

  const idleRss = {};
  for (const fw of alive) idleRss[fw.name] = await readRss(fw);

  // raw[scenario][framework] = [ {rps, avgLat, p99, ...}, ... ]
  const raw = {};
  for (const s of scenarios) {
    raw[s.name] = {};
    for (const fw of alive) raw[s.name][fw.name] = [];
  }

  for (let round = 0; round < ROUNDS; round += 1) {
    // Rotate the order so no server has an advantage by being first or last (CPU heat)
    const order = alive.map((_, i) => alive[(i + round) % alive.length]);

    for (const scenario of scenarios) {
      console.log(`\n━━━ Round ${round + 1}/${ROUNDS} — ${scenario.title} ━━━`);

      for (const fw of order) {
        process.stdout.write(`  🚀 ${fw.name.padEnd(18)} `);
        try {
          const r = await measure(fw, scenario);
          raw[scenario.name][fw.name].push(r);
          console.log(
            `${fmt(r.rps).padStart(9)} req/s | avg ${r.avgLat.toFixed(1)}ms | p99 ${r.p99.toFixed?.(1) ?? r.p99}ms | err ${r.errors} | timeouts ${r.timeouts} | non2xx ${r.non2xx} | rss ${r.peakRss.toFixed(0)}MB`,
          );
        } catch (e) {
          console.log(`FAILED: ${e.message}`);
          raw[scenario.name][fw.name].push({
            rps: 0,
            avgLat: 0,
            p99: 0,
            maxLat: 0,
            mbps: 0,
            errors: 1,
            timeouts: 0,
            non2xx: 0,
            peakRss: 0,
          });
        }
        await sleep(COOLDOWN_MS);
      }
    }
  }

  console.log("\n⏳ Waiting 5s before the final memory reading...");
  await sleep(5000);
  const finalRss = {};
  for (const fw of alive) finalRss[fw.name] = await readRss(fw);

  /* ---------------- aggregate ---------------- */

  const summary = {};
  const scoreBoard = Object.fromEntries(alive.map((f) => [f.name, []]));
  const peakByFramework = Object.fromEntries(alive.map((f) => [f.name, 0]));

  for (const s of scenarios) {
    const rows = alive.map((fw) => {
      const runs = raw[s.name][fw.name];
      const peakRss = Math.max(...runs.map((r) => r.peakRss));
      if (peakRss > peakByFramework[fw.name]) {
        peakByFramework[fw.name] = peakRss;
      }
      return {
        Framework: fw.name,
        rps: median(runs.map((r) => r.rps)),
        avgLat: median(runs.map((r) => r.avgLat)),
        p99: median(runs.map((r) => r.p99)),
        maxLat: Math.max(...runs.map((r) => r.maxLat)),
        mbps: median(runs.map((r) => r.mbps)),
        errors: sum(runs.map((r) => r.errors)),
        timeouts: sum(runs.map((r) => r.timeouts)),
        non2xx: sum(runs.map((r) => r.non2xx)),
        peakRss,
      };
    });
    rows.sort((a, b) => b.rps - a.rps);
    const best = rows[0].rps || 1;
    rows.forEach((r) => scoreBoard[r.Framework].push((r.rps / best) * 100));
    summary[s.name] = rows;
  }

  const memoryRows = alive
    .map((fw) => ({
      Framework: fw.name,
      idle: idleRss[fw.name],
      peak: peakByFramework[fw.name],
      final: finalRss[fw.name],
    }))
    .sort((a, b) => a.peak - b.peak);

  const memoryScored = memoryRows.every((m) => m.peak > 0);
  if (memoryScored) {
    const lowest = memoryRows[0].peak;
    for (const m of memoryRows) {
      scoreBoard[m.Framework].push((lowest / m.peak) * 100);
    }
  }
  const columns = [...scenarios.map((s) => s.name)];
  if (memoryScored) columns.push("memory");

  /* ---------------- report ---------------- */

  console.log("\n\n========================================");
  console.log("            FINAL RESULTS");
  console.log("========================================");

  for (const s of scenarios) {
    console.log(`\n📊 ${s.title}`);
    console.table(
      summary[s.name].map((r, i) => ({
        "#": i + 1,
        Framework: r.Framework,
        [s.kind === "ws" ? "Msg/s" : "Req/s"]: fmt(r.rps),
        "Avg lat (ms)": r.avgLat.toFixed(2),
        "P99 (ms)": Number(r.p99).toFixed(1),
        "Max (ms)": Number(r.maxLat).toFixed(1),
        "MB/s": r.mbps.toFixed(2),
        "Peak RSS (MB)": r.peakRss.toFixed(0),
        Errors: r.errors,
        Timeouts: r.timeouts,
        "Non-2xx": r.non2xx,
      })),
    );
  }

  console.log("\n🧠 Memory usage (RSS, lower is better)");
  console.table(
    memoryRows.map((m, i) => ({
      "#": i + 1,
      Framework: m.Framework,
      "Idle (MB)": m.idle.toFixed(1),
      "Peak under load (MB)": m.peak.toFixed(1),
      "After load + 5s (MB)": m.final.toFixed(1),
      "Growth vs idle (MB)": (m.final - m.idle).toFixed(1),
    })),
  );

  const overall = alive
    .map((fw) => ({
      Framework: fw.name,
      score: sum(scoreBoard[fw.name]) / scoreBoard[fw.name].length,
      perScenario: scoreBoard[fw.name],
    }))
    .sort((a, b) => b.score - a.score);

  console.log("\n🏆 Final Rankings (100 = best in each scenario)");
  console.table(
    overall.map((o, i) => {
      const row = {
        "#": i + 1,
        Framework: o.Framework,
        "Overall score": o.score.toFixed(1),
      };
      columns.forEach((c, idx) => (row[c] = o.perScenario[idx].toFixed(0)));
      return row;
    }),
  );
  console.log(`\n🔥 The winner is: ${overall[0].Framework}`);

  fs.writeFileSync(
    "results.json",
    JSON.stringify(
      {
        config: { DURATION, WARMUP, ROUNDS, WORKERS, WS_CLIENTS },
        summary,
        memory: memoryRows,
        overall,
        raw,
      },
      null,
      2,
    ),
  );

  let md = `# Benchmark Results\n\nDuration ${DURATION}s, warmup ${WARMUP}s, rounds ${ROUNDS} (median), client workers ${WORKERS}\n\n`;
  md += `## Overall\n\n| # | Framework | Score |\n|---|---|---|\n`;
  overall.forEach(
    (o, i) => (md += `| ${i + 1} | ${o.Framework} | ${o.score.toFixed(1)} |\n`),
  );
  for (const s of scenarios) {
    md += `\n## ${s.title}\n\n| # | Framework | ${s.kind === "ws" ? "Msg/s" : "Req/s"} | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |\n|---|---|---|---|---|---|---|---|---|\n`;
    summary[s.name].forEach((r, i) => {
      md += `| ${i + 1} | ${r.Framework} | ${fmt(r.rps)} | ${r.avgLat.toFixed(2)} | ${Number(r.p99).toFixed(1)} | ${r.peakRss.toFixed(0)} | ${r.errors} | ${r.timeouts} | ${r.non2xx} |\n`;
    });
  }
  md += `\n## Memory usage (RSS)\n\n| # | Framework | Idle MB | Peak MB | After load MB |\n|---|---|---|---|---|\n`;
  memoryRows.forEach((m, i) => {
    md += `| ${i + 1} | ${m.Framework} | ${m.idle.toFixed(1)} | ${m.peak.toFixed(1)} | ${m.final.toFixed(1)} |\n`;
  });
  fs.writeFileSync("results.md", md);
  console.log("\n💾 Results saved to results.json and results.md");
  console.log("🏁 Benchmark completed!");
}

/* ------------------------------------------------------------------ */
/* Entry: main thread runs the benchmark, workers run Socket.IO clients */
/* ------------------------------------------------------------------ */

if (isMainThread) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  runWsClients(workerData).then((result) => {
    parentPort.postMessage(result);
  });
}
