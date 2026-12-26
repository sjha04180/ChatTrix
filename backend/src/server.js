import express from 'express';
import "dotenv/config"
import { connectDB } from './lib/db.js';
const app = express()
const port = process.env.PORT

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