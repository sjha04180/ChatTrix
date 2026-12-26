import "dotenv/config";
import express from 'express';
import { clerkMiddleware } from '@clerk/express';
import { connectDB } from './lib/db.js';
import cors from 'cors'
const app = express()

const port = process.env.PORT
const FRONTEND_URL = process.env.FRONTEND_URL;

app.use(express.json())
app.use(cors({ origin: FRONTEND_URL, credentials: true }))
app.use(clerkMiddleware());

app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true })
})

app.listen(port, () => {
  connectDB();
  console.log(`Server is listening on port ${port}`)
})