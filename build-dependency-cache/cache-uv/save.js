// cache-uv's post step, the reason the action is JavaScript (../s3-cache.js explains): it runs when the job ends,
// after uv has synced the projects, and only if every step passed (post-if: success() in action.yml). A list without
// its scope failed the main step, so the post step doesn't run.
const { saveIfAsked, uvTarget } = require("../s3-cache.js");

const { scope, projects } = uvTarget();
process.exitCode = saveIfAsked("uv", scope, { projects });
