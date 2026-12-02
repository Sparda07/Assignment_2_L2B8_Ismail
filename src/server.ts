import app from "./app";
import config from "./config/env";
import { initDB } from "./config/db";

const main = async () => {
  try {
    await initDB();
    app.listen(config.port, () => {
      console.log(`Server is running on port ${config.port}`);
    });
  } catch (err) {
    console.log("Failed to start server", err);
    process.exit(1);
  }
};

main();

export default app;
