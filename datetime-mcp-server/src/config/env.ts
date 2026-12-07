import fs from "node:fs"
import path from "node:path"
import dotenv from "dotenv"

const nodeEnv = process.env.NODE_ENV || "development"
const envFilePath = path.resolve(process.cwd(), `.env.${nodeEnv}`)

if (fs.existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath })
}
