import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const AGENT_SCRIPT = path.join(ROOT_DIR, "Agent", "agents.py");
const VENV_PYTHON_WIN = path.join(ROOT_DIR, "Agent", ".venv", "Scripts", "python.exe");
const VENV_PYTHON_UNIX = path.join(ROOT_DIR, "Agent", ".venv", "bin", "python");

const resolvePythonExecutable = () => {
    if (fs.existsSync(VENV_PYTHON_WIN)) return VENV_PYTHON_WIN;
    if (fs.existsSync(VENV_PYTHON_UNIX)) return VENV_PYTHON_UNIX;
    return process.platform === "win32" ? "python" : "python3";
};

/**
 * Analyze an RSS article using the Python LangChain agent.
 * Returns structured impact analysis or null if analysis fails.
 */
const analyzeArticleImpact = (article, timeoutMs = 60000) => {
    return new Promise((resolve) => {
        const pythonExe = resolvePythonExecutable();
        const child = spawn(pythonExe, [AGENT_SCRIPT], {
            cwd: path.join(ROOT_DIR, "Agent"),
            stdio: ["pipe", "pipe", "pipe"]
        });

        let stdout = "";
        let stderr = "";
        let settled = false;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                child.kill();
                console.error(`Agent analysis timed out for: ${article.title}`);
                resolve(null);
            }
        }, timeoutMs);

        child.stdout.on("data", (chunk) => {
            stdout += chunk.toString();
        });

        child.stderr.on("data", (chunk) => {
            const text = chunk.toString();
            stderr += text;
            process.stdout.write(text);
        });

        child.on("error", (err) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                console.error("Failed to start Python agent:", err.message);
                resolve(null);
            }
        });

        child.on("close", (code) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);

            if (code !== 0) {
                console.error(
                    `Agent exited with code ${code} for "${article.title}": ${stderr.trim()}`
                );
                resolve(null);
                return;
            }

            try {
                const lines = stdout
                    .trim()
                    .split(/\r?\n/)
                    .filter(Boolean);
                const lastLine = lines[lines.length - 1];
                const parsed = JSON.parse(lastLine);
                resolve(parsed);
            } catch (parseErr) {
                console.error(
                    `Failed to parse agent output for "${article.title}":`,
                    parseErr.message,
                    stdout
                );
                resolve(null);
            }
        });

        child.stdin.write(
            JSON.stringify({
                title: article.title || "",
                link: article.link || "",
                description: article.description || "",
                publishedDate: article.publishedDate
                    ? new Date(article.publishedDate).toISOString()
                    : ""
            })
        );
        child.stdin.end();
    });
};

export default analyzeArticleImpact;
