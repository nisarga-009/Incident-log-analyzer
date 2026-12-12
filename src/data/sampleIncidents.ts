import type { SampleIncident } from '../types/incident.ts';

function repeatLines(factory: (index: number) => string, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(factory(i));
  }
  return out;
}

const paymentsApiLogs = [
  '2026-12-11T10:12:04.102Z INFO [payments-api] [worker-1] Health check passed db_pool_active=14/30 latency=11ms',
  '2026-12-11T10:13:18.440Z INFO [payments-api] [worker-2] Traffic surge detected on POST /v1/checkout/confirm rpm=4820',
  '2026-12-11T10:13:51.019Z WARN [payments-api] [worker-1] Slow DB connection acquisition wait_ms=1840 active=28/30 req_id=req_9012a1',
  '2026-12-11T10:13:59.220Z WARN [payments-api] [worker-3] Slow DB connection acquisition wait_ms=2610 active=30/30 req_id=req_9012b8',
  ...repeatLines((i) => {
    const sec = String(2 + (i % 40)).padStart(2, '0');
    const ms = String(110 + i * 29).padStart(3, '0').slice(0, 3);
    const req = `req_${(9100 + i).toString(16)}ab`;
    const worker = (i % 4) + 1;
    return [
      `2026-12-11T10:14:${sec}.${ms}Z ERROR [payments-api] [worker-${worker}] Database connection timeout while checking out connection from pool req_id=${req}`,
      'Traceback (most recent call last):',
      '  File "/app/payments/api/routes/checkout.py", line 142, in confirm_payment',
      '    tx = db.session.execute(select_order_stmt).scalar_one()',
      '  File "/usr/local/lib/python3.11/site-packages/sqlalchemy/pool/impl.py", line 168, in _do_get',
      '    raise exc.TimeoutError(',
      'sqlalchemy.exc.TimeoutError: QueuePool limit of size 20 overflow 10 reached, connection timed out, timeout 30.00 (Background on this error at: https://sqlalche.me/e/20/3o7r)',
    ].join('\n');
  }, 14),
  ...repeatLines((i) => {
    const sec = String(12 + (i % 45)).padStart(2, '0');
    const ms = String(200 + i * 31).padStart(3, '0').slice(0, 3);
    const req = `req_${(9200 + i).toString(16)}cd`;
    const attempt = (i % 3) + 1;
    return `2026-12-11T10:14:${sec}.${ms}Z WARN [payments-api] [worker-${(i % 4) + 1}] Retrying payment authorization attempt=${attempt}/3 backoff=500ms req_id=${req}`;
  }, 16),
  ...repeatLines((i) => {
    const sec = String(5 + (i % 50)).padStart(2, '0');
    const conn = 4810 + i;
    const ip = `10.24.8.${12 + (i % 20)}:${41000 + i}`;
    return `2026/12/11 10:15:${sec} [error] 1204#1204: *${conn} upstream timed out (110: Connection timed out) while reading response header from upstream, client: ${ip}, server: payments.internal, request: "POST /v1/checkout/confirm HTTP/1.1", upstream: "http://10.24.0.15:8000/v1/checkout/confirm", host: "api.acme-pay.com"`;
  }, 18),
  ...repeatLines((i) => {
    const sec = String(10 + (i % 45)).padStart(2, '0');
    const ms = String(140 + i * 17).padStart(3, '0').slice(0, 3);
    const order = 77810 + i;
    return `2026-12-11T10:15:${sec}.${ms}Z ERROR [payments-api] [worker-${(i % 4) + 1}] Checkout failed with HTTP 504 for order_id=${order}: database pool exhausted after 3 retries`;
  }, 12),
  '2026-12-11T10:16:08.902Z CRITICAL [payments-api] [worker-2] Circuit breaker OPEN for postgres-primary-cluster error_rate=94.2%',
].join('\n');

const authServiceLogs = [
  '2026-12-11T14:01:45.002Z INFO [auth-service] [deploy-hook] Rolling out release v2.14.0 (commit 8f31c9a) across 6 pods',
  '2026-12-11T14:02:11.318Z INFO [auth-service] [worker-1] Started worker pid=4102 release=v2.14.0',
  '2026-12-11T14:02:12.110Z INFO [auth-service] [worker-2] Started worker pid=4109 release=v2.14.0',
  ...repeatLines((i) => {
    const sec = String(20 + (i % 38)).padStart(2, '0');
    const ms = String(105 + i * 23).padStart(3, '0').slice(0, 3);
    const dur = 5002 + i * 14;
    return `2026-12-11T14:02:${sec}.${ms}Z WARN [auth-service] [worker-${(i % 3) + 1}] Slow query detected on table user_sessions_audit duration=${dur}ms trace_id=tr_${1000 + i}`;
  }, 10),
  ...repeatLines((i) => {
    const sec = String(5 + (i % 50)).padStart(2, '0');
    const ms = String(310 + i * 19).padStart(3, '0').slice(0, 3);
    const trace = `tr_${2000 + i}`;
    return [
      `2026-12-11T14:03:${sec}.${ms}Z ERROR [auth-service] [worker-${(i % 3) + 1}] Statement timeout during session token refresh trace_id=${trace}`,
      'Traceback (most recent call last):',
      '  File "/app/auth/services/session_store.py", line 89, in refresh_user_session',
      '    cursor.execute("SELECT * FROM user_sessions_audit WHERE lookup_token = %s ORDER BY created_at DESC", (token_hash,))',
      '  File "/usr/local/lib/python3.11/site-packages/psycopg2/extras.py", line 236, in execute',
      '    return super().execute(query, vars)',
      'psycopg2.errors.QueryCanceled: canceling statement due to statement timeout',
    ].join('\n');
  }, 15),
  ...repeatLines((i) => {
    const sec = String(8 + (i % 48)).padStart(2, '0');
    const conn = 8820 + i;
    const ip = `172.18.4.${30 + (i % 15)}:${52000 + i}`;
    return `2026/12/11 14:04:${sec} [error] 902#902: *${conn} upstream prematurely closed connection while reading response header from upstream, client: ${ip}, server: auth.internal, request: "POST /oauth/token/refresh HTTP/1.1", upstream: "http://172.18.0.44:8080/oauth/token/refresh", host: "auth.acme-pay.com"`;
  }, 16),
  ...repeatLines((i) => {
    const sec = String(15 + (i % 40)).padStart(2, '0');
    const ms = String(401 + i * 11).padStart(3, '0').slice(0, 3);
    return `2026-12-11T14:04:${sec}.${ms}Z ERROR [auth-service] [worker-${(i % 3) + 1}] Returned 502 Bad Gateway on /oauth/token/refresh: worker killed after db timeout`;
  }, 11),
].join('\n');

const webhookWorkerLogs = [
  '2026-12-11T18:40:02.100Z INFO [billing-webhooks] [worker-1] Polling outbound webhook queue depth=142',
  ...repeatLines((i) => {
    const sec = String(10 + (i % 45)).padStart(2, '0');
    const ms = String(210 + i * 27).padStart(3, '0').slice(0, 3);
    const evt = `evt_${5000 + i}`;
    return [
      `2026-12-11T18:41:${sec}.${ms}Z ERROR [billing-webhooks] [worker-${(i % 4) + 1}] TLS handshake failed delivering webhook event_id=${evt} target=https://hooks.partner-bank.example/v2/events`,
      'Traceback (most recent call last):',
      '  File "/app/webhooks/dispatcher.py", line 64, in send_webhook',
      '    resp = session.post(endpoint_url, json=payload, timeout=5.0)',
      '  File "/usr/local/lib/python3.11/site-packages/urllib3/connectionpool.py", line 714, in urlopen',
      '    raise SSLError(e)',
      'ssl.SSLCertVerificationError: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed: certificate has expired (_ssl.c:1006)',
    ].join('\n');
  }, 12),
  ...repeatLines((i) => {
    const sec = String(4 + (i % 52)).padStart(2, '0');
    const conn = 3100 + i;
    const ip = `10.90.2.${5 + (i % 10)}:${39000 + i}`;
    return `2026/12/11 18:42:${sec} [error] 411#411: *${conn} SSL_do_handshake() failed (SSL: error:0A000086:SSL routines::certificate verify failed) while SSL handshaking to upstream, client: ${ip}, server: webhook-egress.internal, request: "POST /egress/partner-bank HTTP/1.1", upstream: "https://203.0.113.45:443/v2/events"`;
  }, 14),
  ...repeatLines((i) => {
    const sec = String(18 + (i % 38)).padStart(2, '0');
    const ms = String(118 + i * 13).padStart(3, '0').slice(0, 3);
    return `2026-12-11T18:42:${sec}.${ms}Z WARN [billing-webhooks] [worker-${(i % 4) + 1}] Queue retry storm: dead-letter queue backlog grew to ${320 + i * 45} messages`;
  }, 10),
  '2026-12-11T18:43:12.004Z CRITICAL [billing-webhooks] [worker-1] Outbound webhook delivery halted: 100% TLS verification failure on partner-bank endpoint',
].join('\n');

export const SAMPLE_INCIDENTS: SampleIncident[] = [
  {
    id: 'payments-db-pool',
    label: 'Payments DB Pool Exhaustion',
    service: 'payments-api',
    window: 'Last 1 hour',
    description: 'Traffic surge triggers SQLAlchemy QueuePool exhaustion, retries, and Nginx 504 timeouts.',
    plantedRootCause: 'PostgreSQL QueuePool exhausted (size 20, overflow 10) during checkout traffic surge.',
    logs: paymentsApiLogs,
  },
  {
    id: 'auth-deploy-timeout',
    label: 'Auth Post-Deploy Query Timeout',
    service: 'auth-service',
    window: 'Last 15 minutes',
    description: 'Release v2.14.0 introduces slow session audit query, psycopg2 timeouts, and Nginx 502s.',
    plantedRootCause: 'Unindexed/slow query in release v2.14.0 causing psycopg2 statement timeout and upstream 502s.',
    logs: authServiceLogs,
  },
  {
    id: 'webhook-tls-expiry',
    label: 'Webhook Upstream TLS Expiry',
    service: 'billing-webhooks',
    window: 'Last 1 hour',
    description: 'Expired upstream SSL certificate triggers Python SSLError tracebacks and Nginx handshake failures.',
    plantedRootCause: 'Expired SSL certificate on upstream partner-bank endpoint causing TLS verification failures and queue backlog.',
    logs: webhookWorkerLogs,
  },
];
