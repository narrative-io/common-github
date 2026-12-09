// cache-terraform's post step, the reason the action is JavaScript (../s3-cache.js explains): it runs when the job
// ends, after nio's checks have initialised every folder, and only if every step passed (post-if: success() in
// action.yml). A list without its scope failed the main step, so the post step doesn't run.
const { saveIfAsked, terraformTarget } = require("../s3-cache.js");

const { scope, folders } = terraformTarget();
process.exitCode = saveIfAsked("terraform", scope, { folders });
