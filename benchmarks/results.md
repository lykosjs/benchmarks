# Benchmark Results

Duration 10s, warmup 3s, rounds 2 (median), client workers 4

## Overall

| # | Framework | Score |
|---|---|---|
| 1 | Gin (Go) | 88.2 |
| 2 | Elysia (Bun) | 80.0 |
| 3 | LykosJS (Bun) | 68.2 |
| 4 | Express (Node) | 33.0 |
| 5 | NestJS (Node) | 29.9 |

## Hello World (256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 68,263 | 3.25 | 8.5 | 98 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 60,317 | 3.91 | 7.5 | 52 | 0 | 0 | 0 |
| 3 | LykosJS (Bun) | 50,065 | 5.07 | 9.0 | 50 | 0 | 0 | 0 |
| 4 | Express (Node) | 26,526 | 9.52 | 17.5 | 129 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 24,328 | 10.43 | 17.5 | 154 | 0 | 0 | 0 |

## JSON 50 items (256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Elysia (Bun) | 45,436 | 5.37 | 8.5 | 47 | 0 | 0 | 0 |
| 2 | LykosJS (Bun) | 36,473 | 7.09 | 11.0 | 44 | 0 | 0 | 0 |
| 3 | Gin (Go) | 35,773 | 6.71 | 36.5 | 98 | 0 | 0 | 0 |
| 4 | Express (Node) | 16,702 | 15.22 | 30.0 | 104 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 15,115 | 16.86 | 29.5 | 163 | 0 | 0 | 0 |

## Large payload ~400KB (64 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Elysia (Bun) | 2,057 | 31.13 | 71.0 | 47 | 0 | 0 | 0 |
| 2 | LykosJS (Bun) | 1,657 | 39.39 | 91.0 | 44 | 0 | 0 | 0 |
| 3 | Gin (Go) | 1,563 | 40.84 | 139.5 | 110 | 0 | 0 | 0 |
| 4 | NestJS (Node) | 776 | 82.03 | 100.0 | 164 | 0 | 0 | 0 |
| 5 | Express (Node) | 742 | 85.72 | 113.0 | 108 | 0 | 0 | 0 |

## CPU-bound fib(25) (100 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 16,467 | 5.96 | 51.5 | 110 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 2,450 | 40.45 | 52.0 | 49 | 0 | 0 | 0 |
| 3 | LykosJS (Bun) | 2,437 | 40.58 | 50.0 | 47 | 0 | 0 | 0 |
| 4 | NestJS (Node) | 1,609 | 61.57 | 80.0 | 121 | 0 | 0 | 0 |
| 5 | Express (Node) | 1,605 | 61.75 | 83.5 | 93 | 0 | 0 | 0 |

## Dynamic routes /users/:id/posts/:postId (256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 72,512 | 3.03 | 8.5 | 110 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 61,280 | 3.99 | 9.5 | 52 | 0 | 0 | 0 |
| 3 | LykosJS (Bun) | 49,059 | 4.88 | 10.5 | 50 | 0 | 0 | 0 |
| 4 | Express (Node) | 25,046 | 10.00 | 26.0 | 91 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 22,026 | 11.47 | 20.5 | 116 | 0 | 0 | 0 |

## JWT verify (HS256, 256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 68,788 | 3.23 | 23.5 | 111 | 0 | 0 | 0 |
| 2 | LykosJS (Bun) | 28,653 | 8.88 | 13.5 | 50 | 0 | 0 | 0 |
| 3 | Elysia (Bun) | 27,891 | 8.71 | 13.5 | 58 | 0 | 0 | 0 |
| 4 | Express (Node) | 8,030 | 31.53 | 55.5 | 91 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 7,722 | 32.64 | 48.0 | 116 | 0 | 0 | 0 |

## POST body validation (256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 66,540 | 3.35 | 10.5 | 111 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 49,253 | 5.10 | 10.5 | 53 | 0 | 0 | 0 |
| 3 | Express (Node) | 19,646 | 12.82 | 24.0 | 103 | 0 | 0 | 0 |
| 4 | NestJS (Node) | 13,350 | 19.66 | 32.5 | 129 | 0 | 0 | 0 |
| 5 | LykosJS (Bun) | 13,078 | 19.11 | 30.0 | 48 | 0 | 0 | 0 |

## Pipelining x10 (256 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Gin (Go) | 60,840 | 41.39 | 314.5 | 111 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 57,104 | 44.44 | 72.5 | 48 | 0 | 0 | 0 |
| 3 | LykosJS (Bun) | 50,792 | 49.99 | 83.5 | 46 | 0 | 0 | 0 |
| 4 | Express (Node) | 21,764 | 117.03 | 611.5 | 121 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 20,699 | 122.62 | 423.0 | 158 | 0 | 0 | 0 |

## Socket.IO echo (50 clients)

| # | Framework | Msg/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | LykosJS (Bun) | 66,161 | 0.76 | 2.0 | 55 | 0 | 0 | 0 |
| 2 | Elysia (Bun) | 59,294 | 0.84 | 2.5 | 58 | 0 | 0 | 0 |
| 3 | Gin (Go) | 43,295 | 1.16 | 4.6 | 111 | 0 | 0 | 0 |
| 4 | Express (Node) | 34,070 | 1.47 | 4.3 | 152 | 0 | 0 | 0 |
| 5 | NestJS (Node) | 30,127 | 1.66 | 4.1 | 151 | 0 | 0 | 0 |

## STRESS JSON (1000 conn)

| # | Framework | Req/s | Avg ms | P99 ms | Peak RSS MB | Errors | Timeouts | Non-2xx |
|---|---|---|---|---|---|---|---|---|
| 1 | Elysia (Bun) | 38,757 | 26.27 | 50.0 | 50 | 0 | 0 | 0 |
| 2 | Gin (Go) | 38,606 | 31.60 | 62.0 | 111 | 454 | 0 | 0 |
| 3 | LykosJS (Bun) | 34,454 | 29.68 | 48.0 | 48 | 0 | 0 | 0 |
| 4 | Express (Node) | 16,409 | 106.97 | 1559.0 | 135 | 1624 | 0 | 0 |
| 5 | NestJS (Node) | 14,501 | 121.41 | 873.5 | 158 | 1508 | 0 | 0 |

## Memory usage (RSS)

| # | Framework | Idle MB | Peak MB | After load MB |
|---|---|---|---|---|
| 1 | LykosJS (Bun) | 40.2 | 55.3 | 45.2 |
| 2 | Elysia (Bun) | 39.8 | 58.4 | 47.9 |
| 3 | Gin (Go) | 16.5 | 110.5 | 110.5 |
| 4 | Express (Node) | 70.8 | 151.7 | 117.7 |
| 5 | NestJS (Node) | 85.2 | 163.5 | 131.8 |
