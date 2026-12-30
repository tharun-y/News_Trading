import Parser from "rss-parser";

const parser = new Parser();

const RSS_FEEDS = [
    { name: "Top Stories", url: "https://economictimes.indiatimes.com/rssfeedstopstories.cms" },
    { name: "Markets", url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms" },
    { name: "Stocks", url: "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms" },
    { name: "Companies", url: "https://economictimes.indiatimes.com/news/company/rssfeeds/2143429.cms" },
    { name: "Industry (All)", url: "https://economictimes.indiatimes.com/industry/rssfeeds/13352306.cms" },
    { name: "Economy", url: "https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms" },
    { name: "Tech", url: "https://economictimes.indiatimes.com/tech/rssfeeds/13357270.cms" }
];

const getLatestArticles = async () => {
    const results = await Promise.allSettled(
        RSS_FEEDS.map(async (feedConfig) => {
            const feed = await parser.parseURL(feedConfig.url);
            return feed.items.map((article) => ({
                title: article.title,
                link: article.link,
                description: article.contentSnippet || "",
                publishedDate: article.pubDate
                    ? new Date(article.pubDate)
                    : null
            }));
        })
    );

    const seenLinks = new Set();
    const allArticles = [];

    results.forEach((result, idx) => {
        const feedName = RSS_FEEDS[idx].name;
        if (result.status === "fulfilled") {
            for (const article of result.value) {
                if (article.link && !seenLinks.has(article.link)) {
                    seenLinks.add(article.link);
                    allArticles.push(article);
                }
            }
        } else {
            console.error(`RSS fetching failed (${feedName}):`, result.reason?.message || result.reason);
        }
    });

    return allArticles;
};

export default getLatestArticles;
