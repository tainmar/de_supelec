// Railway project as code: https://docs.railway.com/infrastructure-as-code
//   railway config plan    shows what would change
//   railway config apply   changes it, after confirmation
// Applying reverts what was changed in the dashboard and not here: plan first.
//
// PR environments are a project setting this file cannot express. They are
// switched on in Railway: Project Settings > Environments > PR Environments.
import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

export default defineRailway(() => {
  // Nicknames reserved with an email address. In the same place as the game, in Europe.
  // With another name, even "postgres", applying this file would delete this database and create an empty one.
  const db = postgres("Postgres", {
    region: "europe-west4-drams3a",
    volume: { backupSchedules: ["DAILY", "WEEKLY", "MONTHLY"] },
  });

  const game = service("game", {
    // checkSuites is "Wait for CI" in the dashboard. It makes a deployment wait for
    // .github/workflows/wait-for-matches.yml, which ends when nobody is in a match.
    source: github("tainmar/de_supelec", { branch: "main", checkSuites: true }),
    // railpack.json says how the server is built.
    // Every deployment ends the games in progress: none for what players never see.
    build: { builder: "RAILPACK", watchPatterns: ["**", "!**/*.md", "!/test/**", "!/.github/**"] },
    // sleepApplication is "Serverless" in the dashboard.
    deploy: { sleepApplication: true },
    // Rooms live in the server's memory: with a second replica, players who
    // join the same code could land on different servers.
    replicas: { "europe-west4-drams3a": 1 },
    // Railway gives the server its OTEL_EXPORTER_OTLP_* variables.
    tracing: { enabled: true },
    // Without this line, applying this file would turn the CDN off.
    cdn: { enabled: true },
    // Railway only receives traces, and exporting metrics every minute would keep the
    // service from sleeping.
    env: {
      NODE_ENV: preserve(),
      OTEL_METRICS_EXPORTER: "none",
      OTEL_LOGS_EXPORTER: "none",
      DATABASE_URL: db.env.DATABASE_URL,
      // Made by Railway the first time, then kept. It turns addresses into what the database holds of them:
      // with another one, nobody could sign in again.
      ACCOUNTS_KEY: { generator: "${{secret(64)}}", isSealed: true },
      // Set once by hand, never here: this repository is public. Without it there are no accounts.
      RESEND_API_KEY: preserve(),
      EMAIL_FROM: "de_supelec <pseudo@supelec.procrastination.land>",
    },
  });

  return project("de_supelec", {
    id: "c6cd6f32-5f43-46e1-bde3-ca7f23fb418c",
    resources: [db, game],
  });
});
