require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { initRedis } = require('./config/redis');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    initRedis();

    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
