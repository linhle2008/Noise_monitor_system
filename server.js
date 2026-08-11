const express = require("express");


const mqtt = require("mqtt");
const { Pool } = require("pg"); // Thêm thư viện PostgreSQL

const app = express();
const PORT = 3000;
// CẤU HÌNH KẾT NỐI POSTGRESQL
const pool = new Pool({
    user: "postgres",         // Giữ nguyên tài khoản mặc định này
    host: "localhost",        // Chạy trên máy tính của bạn
    database: "noise_db",     // Tên database bạn vừa tạo
    password: "1",       // THAY BẰNG MẬT KHẨU bạn đặt lúc cài đặt PostgreSQL
    port: 5432,               // Cổng mặc định
});

// Kiểm tra bắt tay kết nối
pool.connect((err, client, release) => {
    if (err) {
        return console.error("❌ Lỗi kết nối PostgreSQL:", err.stack);
    }
    console.log("✅ Đã kết nối thành công tới PostgreSQL Server!");
    release();
});

app.use(express.static(__dirname));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


const client = mqtt.connect("mqtt://broker.hivemq.com:1883");
client.on("connect", () => {
    console.log("✅ MQTT Connected");
});

client.on("error", (err) => {
    console.log("❌ MQTT Error:", err);
});

client.on("offline", () => {
    console.log("⚠ MQTT Offline");
});

client.on("reconnect", () => {
    console.log("🔄 MQTT Reconnecting...");
});

client.on("close", () => {
    console.log("❌ MQTT Closed");
});


const TOPIC_COMMAND = "linhle123/noise/command";
const TOPIC_TIME = "linhle123/noise/time";
const TOPIC_STATUS = "linhle123/noise/status";
const TOPIC_LAEQ = "linhle123/noise/laeq";
const TOPIC_MEASUREMENT = "linhle123/noise/measurement";

let latestStatus = "OFFLINE";
let latestLaeq = 0;
let latestMeasurementStatus = "READY";

let lastStatusTime = 0;

client.on("connect", () => {

    console.log("Đã kết nối HiveMQ Broker");

    client.subscribe(TOPIC_STATUS);
    client.subscribe(TOPIC_LAEQ);
    client.subscribe(TOPIC_MEASUREMENT);

});

// Khi nhận dữ liệu MQTT

client.on("message", (topic, message) => {

    const value = message.toString().trim();

    if (topic === TOPIC_STATUS) {

        latestStatus = value;
        lastStatusTime = Date.now();

        console.log("STATUS:", value);

    }

    else if (topic === TOPIC_LAEQ) {

        latestLaeq = parseFloat(value);

        console.log("LAEQ:", latestLaeq);

    }

    else if (topic === TOPIC_MEASUREMENT) {

        latestMeasurementStatus = value;

        console.log("MEASUREMENT:", value);

    }

});

// ==========================================================
// API STATUS
// ==========================================================

app.get("/api/status", (req, res) => {

    const diff = (Date.now() - lastStatusTime) / 1000;

    if (diff > 15) {

        res.json({
            status: "OFFLINE"
        });

    }

    else {

        res.json({
            status: latestStatus
        });

    }

});

// ==========================================================
// API START
// ==========================================================

app.get("/api/start", (req, res) => {

    try {

        client.publish(TOPIC_COMMAND, "START");

        res.json({

            ok: true,

            status: "RUNNING"

        });

    }

    catch (err) {

        console.log(err);

        res.json({

            ok: false,

            status: "ERROR"

        });

    }

});

// ==========================================================
// API TIME
// ==========================================================

app.get("/api/time", (req, res) => {

    try {

        const time = req.query.value || 300;

        client.publish(TOPIC_TIME, String(time));

        res.json({

            ok: true

        });

    }

    catch (err) {

        console.log(err);

        res.json({

            ok: false

        });

    }

});

// ==========================================================
// API MEASUREMENT STATUS
// ==========================================================

app.get("/api/measurement-status", (req, res) => {

    res.json({

        measurementStatus: latestMeasurementStatus

    });

});

// ==========================================================
// API LAEQ
// ==========================================================

app.get("/api/get-laeq", (req, res) => {

    res.json({

        laeq: latestLaeq

    });

});

app.get("/api/history", async (req, res) => {
    try {

        const sql = `
        SELECT
            s.shift_id,
            s.company_name,
            s.lex_8h,
            s.created_at,
            t.task_name,
            t.laeq,
            t.exposure_hours,
            t.contribution_percent
        FROM company_shifts s
        JOIN company_tasks t
        ON s.shift_id = t.shift_id
        ORDER BY s.created_at DESC;
        `;

        const result = await pool.query(sql);

        res.json(result.rows);

    } catch(err) {

        console.error(err);

        res.status(500).json({
            error:"Database Error"
        });

    }
});
app.post("/api/save-measurement", async (req, res) => {
    try {
        const { companyName, lex8h, tasks } = req.body;

        if (!tasks || tasks.length === 0) {
            return res.status(400).json({
                ok: false,
                error: "Không có dữ liệu tác vụ để lưu!"
            });
        }

        const shiftQuery = `
            INSERT INTO company_shifts (company_name, lex_8h)
            VALUES ($1, $2)
            RETURNING shift_id
        `;

        const shiftResult = await pool.query(shiftQuery, [
            companyName,
            parseFloat(lex8h)
        ]);

        const shiftId = shiftResult.rows[0].shift_id;

        const taskQuery = `
            INSERT INTO company_tasks
            (shift_id, task_name, laeq, exposure_hours, contribution_percent)
            VALUES ($1, $2, $3, $4, $5)
        `;

        for (const task of tasks) {
            await pool.query(taskQuery, [
                shiftId,
                task.task,
                task.laeq,
                task.exposure,
                task.contribution
            ]);
        }

        res.json({
            ok: true
        });

    } catch (err) {
        console.error(err);

        res.status(500).json({
            ok: false,
            error: err.message
        });
    }
});
// ==========================================================

app.listen(PORT, () => {

    console.log(`Server running at http://localhost:${PORT}`);

});