// cache-terraform's step: restores the archive of the folders it lists, or of the whole repository. The action is
// JavaScript only so that save.js can run as its post step; ../s3-cache.js explains.
const { run, shouldSave, terraformTarget } = require("../s3-cache.js");

const { scope, folders, error } = terraformTarget();
if (error) {
  console.log(`::error::Terraform cache: ${error}`);
  process.exitCode = 1;
} else {
  // Every repository's Terraform checks on a runner share one folder, so a job that saves starts it empty: its
  // archive then holds only its own folders' providers and modules.
  process.exitCode = run("terraform", "restore", scope, { fresh: shouldSave(), folders });
}
