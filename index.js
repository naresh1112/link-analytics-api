
const express = require('express');
const { nanoid } = require('nanoid');
const AWS = require('aws-sdk');
const app = express();
app.use(express.json());


// --- AWS Configuration ---
AWS.config.update({ region: 'eu-north-1' });
const dynamoDb = new AWS.DynamoDB.DocumentClient();
const TABLE_NAME = 'link-analytics'; // The name of your DynamoDB table

// 1. Create a new shortened link
app.post('/links', async (req, res) => {
    const { longUrl } = req.body;
    if (!longUrl) {
        return res.status(400).json({ error: 'longUrl is required' });
    }
    const shortCode = nanoid(7);

    const params = {
        TableName: TABLE_NAME,
        Item: {
            shortCode: shortCode,
            longUrl: longUrl,
            clicks: 0,
            createdAt: new Date().toISOString()
        }
    };

    try {
        await dynamoDb.put(params).promise();
        // IMPORTANT: Replace YOUR_API_URL if you deploy this later. For now, localhost is fine.
        res.status(201).json({ shortCode, shortUrl: `https://localhost:3000/${shortCode}` });
    } catch (error) {
        console.error("Error creating link:", error);
        res.status(500).json({ error: 'Could not create link', details: error.message });
    }
});

// 2. Redirect and track clicks
app.get('/:shortCode', async (req, res) => {
    const { shortCode } = req.params;
    const updateParams = {
        TableName: TABLE_NAME,
        Key: { shortCode: shortCode },
        // Atomically increment the 'clicks' attribute by 1
        UpdateExpression: 'SET clicks = clicks + :inc',
        ExpressionAttributeValues: { ':inc': 1 },
        ReturnValues: 'ALL_NEW' // Return the item's new values
    };

    try {
        const { Attributes } = await dynamoDb.update(updateParams).promise();
        if (Attributes) {
            res.redirect(Attributes.longUrl);
        } else {
            res.status(404).send('Link not found');
        }
    } catch (error) {
        console.error("Error redirecting link:", error);
        res.status(500).json({ error: 'Could not retrieve link' });
    }
});

// 3. Get analytics for a link
app.get('/links/:shortCode/stats', async (req, res) => {
    const { shortCode } = req.params;
    const getParams = {
        TableName: TABLE_NAME,
        Key: {
            shortCode: shortCode
        }
    };

    try {
        const { Item } = await dynamoDb.get(getParams).promise();
        if (Item) {
            res.json(Item);
        } else {
            res.status(404).json({ error: 'Link not found' });
        }
    } catch (error) {
        console.error("Error fetching stats:", error);
        res.status(500).json({ error: 'Could not retrieve link stats' });
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
