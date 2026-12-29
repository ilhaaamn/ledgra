import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"

for (const [name, args, expected] of [
  ["a target argument", ["https://example.invalid"], /No demo arguments allowed/],
  ["a remote Docker host", [], /Local Docker required/],
]) {
  test("demo refuses " + name + " before starting services", () => {
    const run = spawnSync(process.execPath, ["tests/financial/fixtures.mjs", "--demo", ...args], {
      env: { ...process.env, DOCKER_HOST: "tcp://example.invalid:2375" },
      input: "seed\n", encoding: "utf8",
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, expected)
    assert.doesNotMatch(run.stdout, /Disposable project/)
  })
}
