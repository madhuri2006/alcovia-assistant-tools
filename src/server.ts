import express from "express";
import toolsRouter from "./routes/tools.routes";

const app = express();

app.use(express.json());
app.use(toolsRouter);

app.get("/", (_req, res) => {
  res.json({ message: "Alcovia Tools API is running." });
});

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`Alcovia Tools API running on port ${PORT}`);
  });
}

export default app;

