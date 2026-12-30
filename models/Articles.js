
import mongoose from "mongoose";

const articleSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },

    link: {
        type: String,
        required: true,
        unique: true
    },

    description: {
        type: String
    },

    publishedDate: {
        type: Date
    },

    isHighImpact: {
        type: Boolean,
        default: false
    },

    impactLevel: {
        type: String,
        enum: ["HIGH", "MEDIUM", "LOW"],
        default: "LOW"
    },

    direction: {
        type: String,
        enum: ["POSITIVE", "NEGATIVE", "NEUTRAL"],
        default: "NEUTRAL"
    },

    catalystType: {
        type: String
    },

    affectedEntities: {
        type: [String],
        default: []
    },

    reasoning: {
        type: String
    }

}, { timestamps: true });

// Automatically delete articles from MongoDB 30 days (2,592,000 seconds) after creation
articleSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const Article = mongoose.model("Article", articleSchema);

export default Article;
