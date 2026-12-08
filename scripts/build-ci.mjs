// Build entry point for Cloudflare Workers Builds (`npm run build:ci`).
//
// Production branch: deploy the Convex backend to prod, then build the
// frontend against it (needs CONVEX_DEPLOY_KEY in the build variables).
// Any other branch (e.g. `develop` for the herda-dev Worker, or previews):
// if the build variables carry a
// CONVEX_DEPLOY_KEY (meant to be the *dev* deployment's key), deploy the
// backend there; otherwise only build the frontend. The production key must
// only ever be set for production builds.
import { execSync } from "node:child_process";

const productionBranch = process.env.PRODUCTION_BRANCH ?? "main";
const branch = process.env.WORKERS_CI_BRANCH;
const isPreview = branch !== undefined && branch !== productionBranch;

const hasKey = Boolean(process.env.CONVEX_DEPLOY_KEY);
const command = isPreview && !hasKey
  ? "npm run build"
  : `npx convex deploy --cmd "npm run build"`;

console.log(
  isPreview
    ? hasKey
      ? `Preview build for branch "${branch}": deploying Convex backend with this build's deploy key (dev).`
      : `Preview build for branch "${branch}": no CONVEX_DEPLOY_KEY, skipping Convex deploy.`
    : "Production build: deploying Convex backend.",
);
execSync(command, { stdio: "inherit" });
