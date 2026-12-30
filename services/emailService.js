import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

const sendArticleEmail = async (article, analysis = null) => {
    try {
        const direction = analysis?.direction || "HIGH IMPACT";
        const impactLevel = analysis?.impact_level || "HIGH";
        const catalystType = analysis?.catalyst_type || "Market Catalyst";
        const affectedEntities =
            analysis?.affected_entities?.length > 0
                ? analysis.affected_entities.join(", ")
                : "See article";
        const reasoning = analysis?.reasoning || "";

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: process.env.NOTIFY_EMAIL,

            subject: `[${impactLevel} IMPACT - ${direction}] ${article.title}`,

            html: `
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
        });

        console.log("Email sent:", article.title);
        return true;

    } catch (error) {
        console.error("Email sending failed:", error.message);
        return false;
    }
};

export default sendArticleEmail;
