const fs = require("fs");
const path = require("path");

const ALLOWED_IMPORTERS = [
  "src/app/api/stripe/webhook/route.ts",
  "src/app/accept-invite/[token]/page.tsx",
  "src/lib/auth/invitation-accept.ts",
  "scripts/seed.ts",
  "scripts/verify-integrity.ts"
];

function findImports(dir, results = []) {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const file of files) {
    const fullPath = path.join(dir, file.name);
    if (file.isDirectory()) {
      if (file.name !== "node_modules" && file.name !== ".next") {
        findImports(fullPath, results);
      }
    } else if (file.name.endsWith(".ts") || file.name.endsWith(".tsx") || file.name.endsWith(".js")) {
      // Don't check the service file itself or test files
      if (fullPath.includes("supabase/service.ts") || fullPath.includes("tests/")) {
        continue;
      }
      const content = fs.readFileSync(fullPath, "utf8");
      if (content.includes("supabase/service") || content.includes("@/lib/supabase/service")) {
        results.push(path.relative(process.cwd(), fullPath).replace(/\\/g, "/"));
      }
    }
  }
  return results;
}

const srcDir = path.join(__dirname, "..", "src");
const importedFiles = fs.existsSync(srcDir) ? findImports(srcDir) : [];

console.log("Checking service-role client import allowlist...");
console.log("Found imports in:", importedFiles);

const violations = importedFiles.filter((f) => !ALLOWED_IMPORTERS.includes(f));
if (violations.length > 0) {
  console.error("VIOLATION: SUPABASE_SERVICE_ROLE_KEY client imported outside allowlist:");
  violations.forEach((v) => console.error(" - " + v));
  process.exit(1);
}

console.log("All service-role imports are within the strict allowlist. OK.");
