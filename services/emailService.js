const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

const sendArticleEmail = async (article, analysis = null) => {
    try {
        const apiKey = process.env.BREVO_API_KEY;
        const senderEmail = process.env.EMAIL_USER;
        const notifyEmail = process.env.NOTIFY_EMAIL;

        if (!apiKey || !senderEmail || !notifyEmail) {
            throw new Error(
                "Missing required email env vars (BREVO_API_KEY, EMAIL_USER, NOTIFY_EMAIL)."
            );
        }

        const direction = analysis?.direction || "HIGH IMPACT";
        const impactLevel = analysis?.impact_level || "HIGH";
        const catalystType = analysis?.catalyst_type || "Market Catalyst";
        const affectedEntities =
            analysis?.affected_entities?.length > 0
                ? analysis.affected_entities.join(", ")
                : "See article";
        const reasoning = analysis?.reasoning || "";

        const response = await fetch(BREVO_API_URL, {
            method: "POST",
            headers: {
                accept: "application/json",
                "api-key": apiKey,
                "content-type": "application/json"
            },
            body: JSON.stringify({
                sender: {
                    name: "News Trading Alerts",
                    email: senderEmail
                },
                to: [{ email: notifyEmail }],
                subject: `[${impactLevel} IMPACT - ${direction}] ${article.title}`,
                htmlContent: `
                    <h2>High-Impact Stock News Alert (${direction})</h2>

                    <h3>${article.title}</h3>

                    <p><strong>Catalyst:</strong> ${catalystType}</p>
                    <p><strong>Affected Companies / Sectors:</strong> ${affectedEntities}</p>
                    ${reasoning ? `<p><strong>LLM Analysis:</strong> ${reasoning}</p>` : ""}

                    <hr />

                    <p>${article.description}</p>

                    <p>
                        <a href="${article.link}">
                            Read Full Article
                        </a>
                    </p>

                    <p>
                        Published: ${article.publishedDate || "Not available"}
                    </p>
                `
            })
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`Brevo API error (${response.status}): ${errorBody}`);
        }

        console.log("Email sent:", article.title);
        return true;

    } catch (error) {
        console.error("Email sending failed:", error.message);
        return false;
    }
};

export default sendArticleEmail;
