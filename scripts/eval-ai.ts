import { runAiEvalSuite } from "../lib/ai-eval";

const result = runAiEvalSuite();
console.log(
  `AI eval suite · ${result.passed}/${result.total} passed (${result.passRate}%)`
);
for (const entry of result.cases.filter((item) => !item.passed)) {
  console.log(
    `FAIL ${entry.id} | expected ${entry.expectedIntent} got ${entry.actualIntent} | missing ${entry.missingTerms.join(", ") || "none"} | forbidden ${entry.forbiddenTermsFound.join(", ") || "none"}`
  );
}
if (result.failed > 0) {
  process.exitCode = 1;
}
