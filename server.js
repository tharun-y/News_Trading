
import "dotenv/config";

import express from "express";
import cron from "node-cron";

import connectDB from "./config/mongodb.js";
import monitorNews from "./services/monitorService.js";

const app = express();

const PORT = process.env.PORT || 5000;

app.use(express.json());

// Prevent overlapping monitoring runs
let isMonitoring = false;

const runMonitoring = async () => {

    if (isMonitoring) {
        console.log("Previous monitoring is still running.");
        return;
    }

    isMonitoring = true;

    try {
        await monitorNews();
    } finally {
        isMonitoring = false;
    }
};

const startServer = async () => {

    await connectDB();

    app.get("/", (req, res) => {
        res.send("News Monitoring Application is running!");
    });

    // Run once when the server starts
    await runMonitoring();

    // Check every 5 minutes
    cron.schedule("*/5 * * * *", runMonitoring);

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
        console.log("News monitoring scheduled every 5 minutes.");
    });
};

startServer();
