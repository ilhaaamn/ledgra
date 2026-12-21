import assert from "node:assert/strict"
import test from "node:test"
import { recoverPassword } from "../src/app/login/forgot-password/actions.ts"

const email = "someone@example.com"
const password = "new-password"

function submit(fields) {
  const form = new FormData()
  for (const [key, value] of Object.entries({ email, ...fields })) form.set(key, value)
  return recoverPassword({ step: "request" }, form)
}

test("only a verified recovery code authorizes the password update", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://auth.example.com"
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "public-test-key"
  const calls = []
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname
    calls.push(path)
    const body = JSON.parse(init.body || "{}")
    if (path === "/auth/v1/recover") {
      assert.equal(body.email, email)
      return Response.json({})
    }
    if (path === "/auth/v1/verify") {
      assert.equal(body.type, "recovery")
      assert.equal(body.email, email)
      if (body.token !== "012345") {
        return Response.json({ message: "Expired" }, { status: 403 })
      }
      return Response.json({
        access_token: "recovery-access", refresh_token: "refresh",
        expires_in: 3600, token_type: "bearer", user: { id: "test" },
      })
    }
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer recovery-access")
    if (path === "/auth/v1/user") {
      if (body.password === "reused") return Response.json({ message: "Same password" }, { status: 422 })
      assert.equal(body.password, password)
      return Response.json({ id: "test" })
    }
    assert.equal(path, "/auth/v1/logout")
    return new Response(null, { status: 204 })
  })

  const fields = { intent: "reset", code: "012345", password, confirm: password }
  assert.equal((await submit({ ...fields, confirm: "different" })).step, "reset")
  assert.deepEqual(calls, [])
  assert.equal((await submit({ intent: "request" })).step, "reset")
  assert.ok((await submit({ ...fields, code: "999999" })).error)
  assert.deepEqual(calls, ["/auth/v1/recover", "/auth/v1/verify"])
  assert.equal((await submit(fields)).step, "done")
  assert.deepEqual(calls.slice(2), ["/auth/v1/verify", "/auth/v1/user", "/auth/v1/logout"])
  const rejected = await submit({ ...fields, password: "reused", confirm: "reused" })
  assert.equal(rejected.step, "request")
  assert.ok(rejected.error)
})
