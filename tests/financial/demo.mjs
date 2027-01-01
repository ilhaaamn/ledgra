import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHmac, randomBytes, randomUUID } from "node:crypto"
import { mkdtempSync, readFileSync, readdirSync, rmdirSync } from "node:fs"
import { createInterface } from "node:readline"
import { setTimeout as sleep } from "node:timers/promises"

const socket = "unix:///var/run/docker.sock"
const project = "ledgra-demo-" + randomUUID()
const label = "ledgra.demo=" + project
const secret = randomBytes(32).toString("hex")

function docker(...args) {
  return execFileSync("docker", ["--host", socket, ...args], { encoding: "utf8" }).trim()
}

function cleanup() {
  const ids = docker("ps", "-aq", "--no-trunc", "--filter", "label=" + label)
  if (ids) docker("rm", "-fv", ...ids.split("\n"))
  assert.equal(docker("ps", "-aq", "--filter", "label=" + label), "")
  console.log("Reset verified:", project)
}

function start(image, env, ...options) {
  const id = docker("run", "-d", "--label", label, ...options,
    ...Object.entries(env).flatMap(([key, value]) => ["-e", key + "=" + value]), image)
  assert.match(id, /^[a-f0-9]{64}$/)
  assert.equal(docker("inspect", "-f", '{{index .Config.Labels "ledgra.demo"}}', id), project)
  return id
}

function token(role) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url")
  const payload = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ role })
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url")
}

async function ready(id, probe) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await probe()) return
    await sleep(200)
  }
  throw new Error("Local service unavailable: " + id)
}

export async function startDemo() {
  assert.equal(process.argv.length, 3, "No demo arguments allowed")
  assert.equal(process.env.DOCKER_HOST || socket, socket, "Local Docker required")
  // An explicit local host can mask a remote context during inspection.
  delete process.env.DOCKER_HOST
  assert.equal(execFileSync("docker", ["context", "inspect", "--format",
    "{{.Endpoints.docker.Host}}"], { encoding: "utf8" }).trim(), socket, "Local Docker required")
  // Pin every later CLI call (including the fault-injection helpers) to this socket.
  // A blank config also keeps registry credentials and Docker proxy defaults out.
  const config = mkdtempSync("/tmp/ledgra-demo-")
  process.on("exit", () => rmdirSync(config))
  process.env.DOCKER_CONFIG = config
  delete process.env.DOCKER_CONTEXT
  process.env.DOCKER_HOST = socket
  process.env.NO_PROXY = process.env.no_proxy = "127.0.0.1"
  const input = createInterface({ input: process.stdin, terminal: false })
  const lines = input[Symbol.asyncIterator]()
  async function prompt(expected) {
    console.log("Enter", expected)
    assert.equal((await lines.next()).value, expected, "Expected " + expected)
  }
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => process.exit(1))
  }
  await prompt("seed")
  console.log("Disposable project:", project)
  process.prependListener("exit", cleanup)
  const password = randomBytes(24).toString("hex")
  const uri = "postgres://postgres:" + password + "@127.0.0.1:5432/postgres"
  const db = start("postgres:17-alpine", { POSTGRES_PASSWORD: password },
    "--name", "supabase_db_" + project, "--tmpfs", "/var/lib/postgresql/data",
    "-p", "127.0.0.1::9999", "-p", "127.0.0.1::3000")
  // GoTrue and PostgREST share this namespace. Only their random loopback ports are published.
  const network = "container:" + db
  await ready(db, () => docker("exec", db, "sh", "-c", "pg_isready -h 127.0.0.1 -U postgres || true").endsWith("accepting connections"))
  function sql(input) {
    execFileSync("docker", ["exec", "-i", db, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], { input })
  }
  sql("create schema auth")
  async function endpoint(id, port, path) {
    const binding = docker("port", db, port + "/tcp")
    assert.match(binding, /^127\.0\.0\.1:\d+$/)
    const url = "http://" + binding
    await ready(id, () => fetch(url + path, { redirect: "error", signal: AbortSignal.timeout(1000) })
      .then(r => r.ok, () => false))
    return url
  }
  const auth = await endpoint(start("supabase/gotrue:v2.177.0", {
    GOTRUE_DB_DRIVER: "postgres", GOTRUE_DB_DATABASE_URL: uri + "?search_path=auth",
    GOTRUE_API_HOST: "0.0.0.0", GOTRUE_API_PORT: "9999", GOTRUE_SITE_URL: "http://127.0.0.1",
    API_EXTERNAL_URL: "http://127.0.0.1", GOTRUE_JWT_SECRET: secret,
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: "true",
    GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_JWT_AUD: "authenticated",
  }, "--network", network), 9999, "/health")
  sql(readFileSync(new URL("demo.sql", import.meta.url)))
  const migrations = new URL("../../supabase/migrations/", import.meta.url)
  for (const file of readdirSync(migrations).filter(f => f.endsWith(".sql")).sort()) {
    if (file === "20261231000000_atomic_household_creation.sql") {
      // Simulate the legacy grants before the fence takes effect.
      sql(readFileSync(new URL("grants.sql", import.meta.url)))
    }
    sql(readFileSync(new URL(file, migrations)))
  }
  sql(execFileSync(process.execPath, [new URL("creation-gate.mjs", import.meta.url).pathname]))
  console.log("Household creation gate regression passed")
  const release = readFileSync(new URL("../operations/release-household-creation.sql", migrations), "utf8")
  sql(`begin; set local ledgra.verified_departures = '[]';\n${release}\ncommit;`)
  const rest = await endpoint(start("postgrest/postgrest:v12.2.12", {
    PGRST_DB_MAX_ROWS: "1000", PGRST_DB_URI: uri, PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: secret,
  }, "--network", network), 3000, "/")
  const API_URL = "http://127.0.0.1"
  // Route Supabase client paths directly, without a gateway or redirects.
  async function localFetch(url, options) {
    const { origin, pathname, search } = new URL(url)
    assert.equal(origin, API_URL)
    assert.match(pathname, /^\/(auth|rest)\/v1\//)
    const base = pathname.startsWith("/auth/") ? auth : rest
    return fetch(base + pathname.slice(8) + search, { ...options, redirect: "error" })
  }
  return { project, API_URL, ANON_KEY: token("anon"), SERVICE_ROLE_KEY: token("service_role"),
    global: { fetch: localFetch }, prompt, close: () => input.close() }
}
