// cache-uv's step: restores the project's archive, or the archive of the projects it lists. The action is JavaScript
// only so that save.js can run as its post step; ../s3-cache.js explains.
const { run, shouldSave, uvTarget } = require("../s3-cache.js");

const { scope, projects, error } = uvTarget();
if (error) {
  console.log(`::error::uv cache: ${error}`);
  process.exitCode = 1;
} else {
  // Every project's uv cache is the same folder, so a job that saves starts it empty: its archive then holds only its
  // own projects' packages.
  process.exitCode = run("uv", "restore", scope, { fresh: shouldSave(), projects });
}
