import { createApp } from "./app.js";
import { env } from "./lib/env.js";

createApp().listen(env.port, () => {
  console.log(`API escuchando en http://localhost:${env.port}`);
});
