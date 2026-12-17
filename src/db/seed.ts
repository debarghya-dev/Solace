import "dotenv/config";
import { pool } from "@/db";
import { ensureDemoUserSeeded } from "@/db/seed-data";

async function main() {
  const forceReset = process.argv.includes("--reset");
  const user = await ensureDemoUserSeeded({ forceReset });
  console.log(
    `Seeded Solace demo workspace for ${user.displayName} (${user.email})${
      forceReset ? " [reset]" : " [idempotent]"
    }.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
