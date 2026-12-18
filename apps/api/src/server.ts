import { createApp } from "./app.js";
import { env } from "./lib/env.js";
import { sendDueReminders } from "./jobs/reminders.js";

const TEN_MINUTES = 10 * 60 * 1000;

createApp().listen(env.port, () => {
  console.log(`API escuchando en http://localhost:${env.port}`);
});

if (env.remindersEnabled) {
  const run = () =>
    sendDueReminders()
      .then((n) => n > 0 && console.log(`[recordatorios] Enviados: ${n}`))
      .catch((err) => console.error("[recordatorios]", err));
  run();
  setInterval(run, TEN_MINUTES);
}
