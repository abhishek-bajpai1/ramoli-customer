import { app } from "./app";
import { connectMongo } from "./db/mongodb";

const PORT = Number(process.env.PORT || 4001);

app.listen(PORT, async () => {
  await connectMongo();
  console.log(`[Ramoli Backend] Listening on http://localhost:${PORT}`);
});
