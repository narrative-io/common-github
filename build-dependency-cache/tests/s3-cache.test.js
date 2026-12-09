// Tests ../s3-cache.js, which the JavaScript actions run, with fakes for spawnSync and console.log. Run with
// `node --test tests/s3-cache.test.js` from the folder above.
const assert = require("node:assert/strict");
const { test } = require("node:test");

const { input, shouldSave, uvTarget, terraformTarget, run, saveIfAsked } = require("../s3-cache.js");

const MAIN = { GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" };

// Records each spawn, and answers with result.
function fakeSpawn(result) {
  const calls = [];
  const spawn = (command, args, options) => {
    calls.push({ command, args, env: options.env });
    return result;
  };
  return { calls, spawn };
}

test("input reads INPUT_<NAME>, trimmed, and is empty when unset", () => {
  assert.equal(input("working_directory", { INPUT_WORKING_DIRECTORY: " sub \n" }), "sub");
  assert.equal(input("scope", {}), "");
});

test("saves only with save: true on a push to main", () => {
  assert.equal(shouldSave({ ...MAIN, INPUT_SAVE: "true" }), true);
  assert.equal(shouldSave({ ...MAIN, INPUT_SAVE: "false" }), false);
  assert.equal(
    shouldSave({ INPUT_SAVE: "true", GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/1/merge" }),
    false,
  );
  assert.equal(
    shouldSave({ INPUT_SAVE: "true", GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/feature" }),
    false,
  );
});

test("run passes the kind, mode, url and scope to s3_cache.py", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  const env = { INPUT_URL: "s3://bucket/prefix", PATH: "/bin" };
  assert.equal(run("uv", "restore", "sub", { env, spawn, log: () => {} }), 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, "python3");
  assert.match(calls[0].args[0], /s3_cache\.py$/);
  assert.deepEqual(calls[0].args.slice(1), ["restore", "--kind", "uv"]);
  assert.equal(calls[0].env.S3_CACHE_URL, "s3://bucket/prefix");
  assert.equal(calls[0].env.S3_CACHE_SCOPE, "sub");
  assert.equal(calls[0].env.PATH, "/bin");
});

test("a fresh restore passes --fresh to s3_cache.py", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  run("uv", "restore", "sub", { env: {}, spawn, log: () => {}, fresh: true });
  assert.deepEqual(calls[0].args.slice(1), ["restore", "--kind", "uv", "--fresh"]);
});

test("run passes the uv projects a scope's archive is keyed on to s3_cache.py", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  run("uv", "restore", "group", { env: {}, spawn, log: () => {}, projects: "a\nb" });
  assert.equal(calls[0].env.S3_CACHE_SCOPE, "group");
  assert.equal(calls[0].env.S3_CACHE_UV_PROJECTS, "a\nb");
});

test("uv caches the one project working_directory names, without a list", () => {
  assert.deepEqual(uvTarget({ INPUT_WORKING_DIRECTORY: "sub" }), { scope: "sub", projects: "" });
});

test("uv caches the projects working_directories lists under their scope", () => {
  assert.deepEqual(uvTarget({ INPUT_WORKING_DIRECTORIES: "a\nb\n", INPUT_SCOPE: "group" }), {
    scope: "group",
    projects: "a\nb",
  });
});

test("a list of uv projects without a scope is an error", () => {
  assert.match(uvTarget({ INPUT_WORKING_DIRECTORIES: "a\nb" }).error, /needs a scope/);
});

test("run passes the Terraform folders a scope's archive is keyed on to s3_cache.py", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  run("terraform", "restore", "group", { env: {}, spawn, log: () => {}, folders: "a\nshared/m" });
  assert.equal(calls[0].env.S3_CACHE_SCOPE, "group");
  assert.equal(calls[0].env.S3_CACHE_TERRAFORM_FOLDERS, "a\nshared/m");
});

test("Terraform caches every folder of the repository, under an optional scope, without a list", () => {
  assert.deepEqual(terraformTarget({}), { scope: "", folders: "" });
  assert.deepEqual(terraformTarget({ INPUT_SCOPE: "quick" }), { scope: "quick", folders: "" });
});

test("Terraform caches the folders working_directories lists under their scope", () => {
  assert.deepEqual(terraformTarget({ INPUT_WORKING_DIRECTORIES: "a\nshared/m\n", INPUT_SCOPE: "group" }), {
    scope: "group",
    folders: "a\nshared/m",
  });
});

test("a list of Terraform folders without a scope is an error", () => {
  assert.match(terraformTarget({ INPUT_WORKING_DIRECTORIES: "a" }).error, /needs a scope/);
});

test("run fails the step, and says why, when s3_cache.py fails", () => {
  const lines = [];
  const { spawn } = fakeSpawn({ status: 1 });
  assert.equal(run("sbt", "restore", "", { env: {}, spawn, log: (line) => lines.push(line) }), 1);
  assert.match(lines[0], /^::error::sbt cache: couldn't restore, .*s3_cache\.py failed: exit status 1$/);
});

test("run fails the step, and says why, when python3 can't start", () => {
  const lines = [];
  const { spawn } = fakeSpawn({ status: null, error: new Error("spawnSync python3 ENOENT") });
  assert.equal(run("sbt", "restore", "", { env: {}, spawn, log: (line) => lines.push(line) }), 1);
  assert.match(lines[0], /failed: spawnSync python3 ENOENT$/);
});

test("saveIfAsked runs a save only when asked, on main", () => {
  const skipped = fakeSpawn({ status: 0 });
  assert.equal(saveIfAsked("sbt", "", { env: { INPUT_SAVE: "true" }, spawn: skipped.spawn }), 0);
  assert.equal(skipped.calls.length, 0);

  const saved = fakeSpawn({ status: 0 });
  assert.equal(saveIfAsked("sbt", "agg", { env: { ...MAIN, INPUT_SAVE: "true" }, spawn: saved.spawn }), 0);
  assert.deepEqual(saved.calls[0].args.slice(1), ["save", "--kind", "sbt"]);
  assert.equal(saved.calls[0].env.S3_CACHE_SCOPE, "agg");
});

// Records each append to a file.
function fakeAppend() {
  const writes = [];
  return { writes, append: (file, text) => writes.push({ file, text }) };
}

test("a restore keeps the region it ran with in the step's state", () => {
  const { writes, append } = fakeAppend();
  const env = { GITHUB_STATE: "/state", AWS_REGION: "us-east-1", AWS_DEFAULT_REGION: "us-east-1" };
  run("sbt", "restore", "", { env, spawn: fakeSpawn({ status: 0 }).spawn, log: () => {}, append });
  assert.deepEqual(writes, [{ file: "/state", text: "AWS_REGION=us-east-1\nAWS_DEFAULT_REGION=us-east-1\n" }]);
});

test("a restore without a region keeps nothing", () => {
  const { writes, append } = fakeAppend();
  run("sbt", "restore", "", { env: { GITHUB_STATE: "/state" }, spawn: fakeSpawn({ status: 0 }).spawn, append });
  assert.deepEqual(writes, []);
});

test("a restore that can't keep the region warns and still restores", () => {
  const lines = [];
  const { calls, spawn } = fakeSpawn({ status: 0 });
  const append = () => {
    throw new Error("EACCES");
  };
  const env = { GITHUB_STATE: "/state", AWS_REGION: "us-east-1" };
  assert.equal(run("sbt", "restore", "", { env, spawn, log: (line) => lines.push(line), append }), 0);
  assert.equal(calls.length, 1);
  assert.match(lines[0], /^::warning::couldn't keep the AWS region for the save: EACCES$/);
});

test("a save gets back the region configure-aws-credentials blanked", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  const env = {
    ...MAIN,
    INPUT_SAVE: "true",
    AWS_REGION: "",
    AWS_DEFAULT_REGION: "",
    STATE_AWS_REGION: "us-east-1",
    STATE_AWS_DEFAULT_REGION: "us-east-1",
  };
  saveIfAsked("sbt", "", { env, spawn });
  assert.equal(calls[0].env.AWS_REGION, "us-east-1");
  assert.equal(calls[0].env.AWS_DEFAULT_REGION, "us-east-1");
});

test("a save unsets a region that was unset when the restore ran", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  const env = { ...MAIN, INPUT_SAVE: "true", AWS_REGION: "", AWS_DEFAULT_REGION: "" };
  saveIfAsked("sbt", "", { env, spawn });
  assert.equal("AWS_REGION" in calls[0].env, false);
  assert.equal("AWS_DEFAULT_REGION" in calls[0].env, false);
});

test("a save keeps a region that's still set", () => {
  const { calls, spawn } = fakeSpawn({ status: 0 });
  const env = { ...MAIN, INPUT_SAVE: "true", AWS_REGION: "eu-west-1", STATE_AWS_REGION: "us-east-1" };
  saveIfAsked("sbt", "", { env, spawn });
  assert.equal(calls[0].env.AWS_REGION, "eu-west-1");
  assert.equal(calls[0].env.AWS_DEFAULT_REGION, undefined);
});
