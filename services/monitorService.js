
import Article from "../models/Articles.js";
import getLatestArticles from "./newsService.js";
import sendArticleEmail from "./emailService.js";
import analyzeArticleImpact from "./agentService.js";

const monitorNews = async () => {
    try {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`\n[${timestamp}] Checking for new articles...`);

        const articles = await getLatestArticles();
        console.log(`Fetched ${articles.length} articles from RSS feed.`);

        if (articles.length === 0) {
            console.log("No articles fetched.");
            return;
        }

        // First run: save existing articles without analyzing or sending notifications
        const existingCount = await Article.countDocuments();

        if (existingCount === 0) {
            const initialArticles = articles
                .filter(article => article.link);

            await Article.insertMany(initialArticles, {
                ordered: false
            });

            console.log(
                `Initial setup complete. Saved ${initialArticles.length} existing articles (skipped analysis on first run).`
            );

            return;
        }

        let skippedCount = 0;
        let newCount = 0;
        let highImpactCount = 0;

        // Check each article
        for (const article of articles) {

            if (!article.link) continue;

            const existingArticle = await Article.findOne({
                link: article.link
            });

            if (existingArticle) {
                skippedCount++;
                continue;
            }

            newCount++;
            console.log(`\n[NEW #${newCount}] ${article.title}`);

            const analysis = await analyzeArticleImpact(article);

            if (!analysis) {
                console.warn(
                    `Skipping save for "${article.title}" due to agent analysis failure; will retry next run.`
                );
                continue;
            }

            await Article.create({
                ...article,
                isHighImpact: analysis.is_high_impact,
                impactLevel: analysis.impact_level,
                direction: analysis.direction,
                catalystType: analysis.catalyst_type,
                affectedEntities: analysis.affected_entities || [],
                reasoning: analysis.reasoning
            });
            console.log(`Saved to MongoDB (${analysis.catalyst_type}).`);

            if (analysis.is_high_impact) {
                highImpactCount++;
                console.log(
                    `HIGH IMPACT [${analysis.direction}] -> Sending email for: ${article.title}`
                );
                await sendArticleEmail(article, analysis);
            } else {
                console.log(
                    `Filtered out [${analysis.impact_level} / ${analysis.direction}] -> No email sent.`
                );
            }
        }

        console.log(
            `News monitoring completed. Fetched: ${articles.length} | Skipped (already in DB): ${skippedCount} | New analyzed: ${newCount} | High-impact emailed: ${highImpactCount}`
        );

    } catch (error) {
        console.error("Monitoring error:", error.message);
    }
};

export default monitorNews;
