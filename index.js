const express = require("express");
const mysql = require("mysql2/promise");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const dbConfig = {
  host: "localhost",
  user: "root",
  password: "",
  database: "sensor_db",
};

const pool = mysql.createPool(dbConfig);

async function initDatabase() {
  try {
    const connection = await pool.getConnection();

    await connection.query(`
      CREATE TABLE IF NOT EXISTS data_sensor (
        id INT AUTO_INCREMENT PRIMARY KEY,
        suhu FLOAT NOT NULL,
        humidity FLOAT NOT NULL,
        lux FLOAT NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_timestamp (timestamp)
      )
    `);

    connection.release();
    console.log("Database initialized successfully");
  } catch (error) {
    console.error("Database initialization error:", error);
  }
}

app.get("/api/sensor/all", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT * FROM data_sensor ORDER BY timestamp DESC LIMIT 10
    `);

    res.json(rows);
  } catch (error) {
    console.error("Error fetching summary:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/sensor/summary", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        MAX(suhu) as suhumax,
        MIN(suhu) as suhumin,
        AVG(suhu) as suhurata
      FROM data_sensor
    `);

    res.json(rows[0]);
  } catch (error) {
    console.error("Error fetching summary:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/sensor/month-year-max", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT DISTINCT
        DATE_FORMAT(timestamp, '%c-%Y') as month_year
      FROM data_sensor
      WHERE suhu = (SELECT MAX(suhu) FROM data_sensor)
         OR humidity = (SELECT MAX(humidity) FROM data_sensor)
      LIMIT 2
    `);

    res.json({
      month_year_max: rows,
    });
  } catch (error) {
    console.error("Error fetching month-year:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/sensor/data", async (req, res) => {
  try {
    const { suhu, humidity, lux } = req.body;

    if (suhu === undefined || humidity === undefined || lux === undefined) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [result] = await pool.query(
      "INSERT INTO data_sensor (suhu, humidity, lux) VALUES (?, ?, ?)",
      [suhu, humidity, lux]
    );

    res.json({
      success: true,
      id: result.insertId,
      message: "Data inserted successfully",
    });
  } catch (error) {
    console.error("Error inserting data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/sensor/data", async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const [rows] = await pool.query(
      `SELECT id, suhu, humidity, lux, timestamp 
       FROM data_sensor 
       ORDER BY timestamp DESC 
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [count] = await pool.query(
      "SELECT COUNT(*) as total FROM data_sensor"
    );

    res.json({
      data: rows,
      total: count[0].total,
    });
  } catch (error) {
    console.error("Error fetching data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.get("/api/sensor/latest", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, suhu, humidity, lux, timestamp 
       FROM data_sensor 
       ORDER BY timestamp DESC 
       LIMIT 1`
    );

    res.json(rows[0] || null);
  } catch (error) {
    console.error("Error fetching latest data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

const PORT = process.env.PORT || 3001;

initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
    console.log(`API endpoints available at http://localhost:${PORT}/api`);
  });
});

module.exports = app;
