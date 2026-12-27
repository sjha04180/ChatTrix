import "dotenv/config";
import express from 'express';
import { clerkMiddleware } from '@clerk/express';
import { connectDB } from './lib/db.js';
import cors from 'cors'

import fs from "fs";
import path from "path";

const app = express()

const port = process.env.PORT
const FRONTEND_URL = process.env.FRONTEND_URL;

const publicDir = path.join(process.cwd(), "public")

app.use(express.json())
app.use(cors({ origin: FRONTEND_URL, credentials: true }))
app.use(clerkMiddleware());

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true })
})

// if the public directory exists, serve the static files
// this is for the production build
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));

  app.get("/{*any}", (req, res, next) => {
    res.sendFile(path.join(publicDir, "index.html"), (err) => next(err));
  });
}

if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
    connectDB();
    console.log(`Server is listening on port ${port}`)
  })
}
