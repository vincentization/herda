// Build entry point for Cloudflare Workers Builds (`npm run build:ci`).
//
// Production branch: deploy the Convex backend to prod, then build the
// frontend against it (needs CONVEX_DEPLOY_KEY in the build variables).
// Any other branch (PR previews): only build the frontend, so a pull request
// can never push its backend code to the production Convex deployment.
import { execSync } from "node:child_process";

const productionBranch = process.env.PRODUCTION_BRANCH ?? "main";
const branch = process.env.WORKERS_CI_BRANCH;
const isPreview = branch !== undefined && branch !== productionBranch;

const command = isPreview
  ? "npm run build"
  : `npx convex deploy --cmd "npm run build"`;

console.log(
  isPreview
    ? `Preview build for branch "${branch}": skipping Convex deploy.`
    : "Production build: deploying Convex backend.",
);
execSync(command, { stdio: "inherit" });
